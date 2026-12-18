// Read chains of quadratic/cubic SVG commands. Convert quadratics to cubic
// controls before the affine projection so both use the same shader.
export function readBezierChain(data) {
  if (!data||data.length>100000||!/[QCqc]/.test(data))return null;
  const tokens=data.match(/[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?|[^\s,]/gi)??[];
  if(!['M','m'].includes(tokens[0]))return null;
  let i=0,p={x:0,y:0},cmd;
  const curves=[];
  const raise=(a,b)=>({x:(a.x+2*b.x)/3,y:(a.y+2*b.y)/3});
  while(i<tokens.length){
    if(/^[a-z]$/i.test(tokens[i]))cmd=tokens[i++];
    if(!cmd||!['M','m','Q','q','C','c'].includes(cmd))return null;
    const read=()=>({x:Number(tokens[i++])+(cmd===cmd.toLowerCase()?p.x:0),
      y:Number(tokens[i++])+(cmd===cmd.toLowerCase()?p.y:0)});
    const a=read(),kind=cmd.toUpperCase();
    if(!Number.isFinite(a.x)||!Number.isFinite(a.y))return null;
    if(kind==='M'){p=a;cmd=null;continue;}
    const b=read(),end=kind==='Q'?b:read();
    const curve=kind==='Q'?[p,raise(p,a),raise(end,a),end]:[p,a,b,end];
    if(curves.length>=512||curve.some(q=>!Number.isFinite(q.x)||!Number.isFinite(q.y)))return null;
    curves.push(curve);p=end;
  }
  return curves.length?curves:null;
}

// The linear interpolation error on an interval of length h is bounded by
// h² max|B''|/8. B'' lies on the segment between the two second differences ×6.
export function segmentCount([a,b,c,d],tolerance=.2){
  const second=(p,q,r)=>6*Math.hypot(p.x-2*q.x+r.x,p.y-2*q.y+r.y);
  return Math.max(1,Math.ceil(Math.sqrt(Math.max(second(a,b,c),second(b,c,d))/(8*tolerance))));
}

const vertex=`#version 300 es
precision highp float;
uniform vec2 ctrl[4];
uniform vec2 size;
uniform float steps;
uniform float radius;
flat out vec2 startPixel;
flat out vec2 endPixel;
vec2 curve(float t){
  vec2 a=mix(ctrl[0],ctrl[1],t),b=mix(ctrl[1],ctrl[2],t),c=mix(ctrl[2],ctrl[3],t);
  return mix(mix(a,b,t),mix(b,c,t),t);
}
void main(){
  float i=float(gl_InstanceID);
  vec2 a=curve(i/steps),b=curve((i+1.)/steps);
  startPixel=a; endPixel=b;
  vec2 unit=length(b-a)>0.00001?normalize(b-a):vec2(1.,0.);
  vec2 side=vec2(-unit.y,unit.x);
  bool right=gl_VertexID>=2;
  vec2 p=(right?b:a)+(radius+1.)*((right?1.:-1.)*unit+((gl_VertexID%2==0)?1.:-1.)*side);
  gl_Position=vec4(2.*p/size-1.,0.,1.);
}`;
const fragment=`#version 300 es
precision highp float;
flat in vec2 startPixel;
flat in vec2 endPixel;
uniform float radius;
out vec4 color;
void main(){
  vec2 v=endPixel-startPixel,w=gl_FragCoord.xy-startPixel;
  float t=clamp(dot(w,v)/max(dot(v,v),1.e-12),0.,1.);
  float alpha=1.-smoothstep(radius-.6,radius+.6,length(w-t*v));
  color=vec4(vec3(.02,.54,.77)*alpha,alpha);
}`;

export function createBezierRenderer(canvas) {
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:false,premultipliedAlpha:true,preserveDrawingBuffer:true});
  if(!gl)throw Error('WebGL 2 を使用できません。SVG表示を維持します。');
  const program=gl.createProgram();
  for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  const loc=name=>gl.getUniformLocation(program,name);
  const ctrl=loc('ctrl[0]'),size=loc('size'),steps=loc('steps'),radius=loc('radius');
  return curves=>{
    const {width,height}=canvas;
    gl.viewport(0,0,width,height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(program);gl.enable(gl.BLEND);gl.blendEquation(gl.MAX);
    gl.uniform2f(size,width,height);gl.uniform1f(radius,1.75*Math.min(2,window.devicePixelRatio||1));
    let total=0;
    for(const curve of curves){
      const n=segmentCount(curve);
      if(!Number.isFinite(n)||n>8192||total+n>65536||curve.some(p=>Math.max(Math.abs(p.x),Math.abs(p.y))>1e6))
        throw Error('拡大率または曲線の分割数が描画上限を超えました。');
      gl.uniform2fv(ctrl,new Float32Array(curve.flatMap(p=>[p.x,height-p.y])));
      gl.uniform1f(steps,n);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,n);
      total+=n;
    }
    if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('WebGL 描画を停止しました。');
    return total;
  };
}
