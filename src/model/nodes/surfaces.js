import {category,center,angle,number,choices,points,port,geometry,pt,shape,sequence,deg,tau,assert,lerp} from './kit.js';
import {gridSize} from './isolines.js';
import {unit} from './series.js';
import {convexHull} from '../polygons.js';

// Orthographic projection, +x right, +y down, +z toward the viewer.
// These descriptors stay in the evaluation cache, never in saved node inputs.
const build=category('補助立体','surface');
export const surface=port('補助立体','surface');
const measure=category('立体の計測','series');
const radius=(label,value)=>number(label,value,.001,1e5);
const origin={...center,z:number('中心 Z',100)};
const axes={rx:radius('半径 X',110),ry:radius('半径 Y',145),rz:radius('半径 Z',92)};
const dims={...origin,...axes,angle};
export function normalize(x,y,z){
  const length=Math.hypot(x,y,z);
  return length?{x:x/length,y:y/length,z:z/length}:{x:0,y:0,z:1};
}
function descriptor(kind,p){
  const a=(p.angle??0)*deg;
  return [{...p,kind,c:Math.cos(a),s:Math.sin(a)}];
}
function relief(p){
  const {cols,rows}=gridSize(p.points,p.series);
  const xs=p.points.slice(0,cols).map(q=>q.x),ys=sequence(rows,i=>p.points[i*cols].y);
  const heights=p.series.map(v=>v*p.scale+p.z);
  assert(heights.every(v=>Number.isFinite(v)&&Math.abs(v)<1e7),'高さを下げてください。');
  const x=(xs[0]+xs.at(-1))/2,y=(ys[0]+ys.at(-1))/2;
  return descriptor('height',{x,y,rx:x-xs[0],ry:y-ys[0],xs,ys,heights,cols,z:p.z});
}
function interval(values,v){
  let lo=0,hi=values.length-1;
  while(hi-lo>1){
    const m=(lo+hi)>>1;
    if(values[m]<=v)lo=m;else hi=m;
  }
  const width=values[hi]-values[lo];
  return [lo,width,unit((v-values[lo])/width)];
}
function sampleHeight(s,p){
  const [i,dx,u]=interval(s.xs,p.x),[j,dy,v]=interval(s.ys,p.y);
  const k=j*s.cols+i,h=s.heights;
  const a=h[k],b=h[k+1],c=h[k+s.cols],d=h[k+s.cols+1];
  const z=lerp(lerp(a,b,u),lerp(c,d,u),v);
  const normal=normalize(-lerp(b-a,d-c,v)/dx,-lerp(c-a,d-b,u)/dy,1);
  return {z,normal,inside:Math.abs(p.x-s.x)<=s.rx&&Math.abs(p.y-s.y)<=s.ry};
}
export function sampleSurface(s,p){
  if(s.kind==='height')return sampleHeight(s,p);
  const dx=p.x-s.x,dy=p.y-s.y;
  const u=(dx*s.c+dy*s.s)/s.rx,v=(dy*s.c-dx*s.s)/s.ry;
  let nx,ny,nz,z,inside;
  if(s.kind==='plane'){
    nx=-s.dx;ny=-s.dy;nz=1;
    z=s.z+u*s.rx*s.dx+v*s.ry*s.dy;
    inside=Math.abs(u)<=1&&Math.abs(v)<=1;
  }else{
    // F = u² + w² - radius(v)² = 0 for cylinders and cones.
    const cap=s.kind==='ellipsoid',cone=s.kind==='cone';
    const radius=cone?unit((v+1)/2):1;
    const q=radius*radius-u*u-(cap?v*v:0),w=Math.sqrt(Math.max(0,q));
    inside=q>=-1e-12&&Math.abs(v)<=1;
    z=s.z+s.rz*w;
    nx=u/s.rx;ny=cap?v/s.ry:cone?-radius/(2*s.ry):0;nz=w/s.rz;
    if(cone&&!radius){ny=-1/(2*s.ry);nz=1/s.rz;}
  }
  return {z,normal:normalize(nx*s.c-ny*s.s,nx*s.s+ny*s.c,nz),inside};
}
function world(s,x,y,z=0){
  return {x:s.x+x*s.c-y*s.s,y:s.y+x*s.s+y*s.c,z:s.z+z};
}
export function silhouette(s){
  const {rx:x,ry:y}=s;
  if(s.kind==='ellipsoid')return sequence(112,i=>world(s,x*Math.cos(i*tau/112),y*Math.sin(i*tau/112)));
  if(s.kind==='cone')return [world(s,0,-y),world(s,x,y),world(s,-x,y)];
  return [world(s,-x,-y),world(s,x,-y),world(s,x,y),world(s,-x,y)];
}
function vertices(s){
  if(s.kind==='plane')return silhouette(s).map(p=>({...p,z:sampleSurface(s,p).z}));
  if(s.kind==='height')throw Error('高さの格子では落ち影を作れません。補助立体を接続してください。');
  const ring=(v,r)=>sequence(64,i=>world(s,s.rx*r*Math.cos(tau*i/64),v*s.ry,s.rz*r*Math.sin(tau*i/64)));
  if(s.kind==='cone')return [world(s,0,-s.ry),...ring(1,1)];
  if(s.kind==='cylinder')return [...ring(-1,1),...ring(1,1)];
  return sequence(33,i=>ring(Math.sin(Math.PI*i/32-Math.PI/2),Math.sin(Math.PI*i/32))).flat();
}
export function projectShadow(s,light,z){
  const vertices3=vertices(s);
  assert(vertices3.every(p=>p.z>=z-1e-7),'受け面のZを立体の底面以下に下げてください。');
  if(light.kind==='sun')assert(light.z>1e-5,'平行光の仰角を0度より大きくしてください。');
  else assert(vertices3.every(p=>light.z-p.z>1e-5),'点光源のZを立体の手前まで上げてください。');
  const points=vertices3.map(p=>{
    const v=light.kind==='sun'?light:{x:light.x-p.x,y:light.y-p.y,z:light.z-p.z};
    return pt(p.x-(p.z-z)*v.x/v.z,p.y-(p.z-z)*v.y/v.z);
  });
  const hull=convexHull({points});
  assert(hull.length>=3,'影に面積がありません。光源の位置を変えてください。');
  return hull;
}
const read=(p,fn)=>p.points.map(v=>fn(sampleSurface(p.surface[0],v)));
export const surfaceNodes={
  sphereSurface:build('球の補助立体',{...origin,radius:radius('半径',90)},
    p=>descriptor('ellipsoid',{...p,rx:p.radius,ry:p.radius,rz:p.radius}),
    '球の手前の面を計算します。Zは画面の手前に向かって増えます。'),
  ellipsoidSurface:build('楕円体の補助立体',dims,p=>descriptor('ellipsoid',p),
    '横、縦、奥行きの半径を別々に指定します。回転は図面上で時計回りです。'),
  fitSurface:build('輪郭に楕円体を合わせる',{geometry,z:origin.z,depth:radius('奥行きの比率 %',85)},p=>{
    let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
    for(const s of p.geometry)for(const v of s.points){
      l=Math.min(l,v.x);r=Math.max(r,v.x);t=Math.min(t,v.y);b=Math.max(b,v.y);
    }
    const rx=(r-l)/2,ry=(b-t)/2;
    assert(rx>0&&ry>0,'縦横の広がりがある図形を接続してください。');
    return descriptor('ellipsoid',{x:(l+r)/2,y:(t+b)/2,z:p.z,rx,ry,rz:Math.min(rx,ry)*p.depth/100});
  },'図形の外接枠に楕円体の投影を合わせます。短い方の半径を奥行きの基準にします。'),
  cylinderSurface:build('円柱の補助立体',dims,p=>descriptor('cylinder',p),
    'Y軸に沿った円柱です。Y半径は高さの半分、XとZの半径は断面の大きさです。'),
  coneSurface:build('円錐の補助立体',dims,p=>descriptor('cone',p),
    '上端が頂点、下端が底面の円錐です。回転で頂点の向きを変えられます。'),
  planeSurface:build('傾いた平面',{...origin,rx:axes.rx,ry:axes.ry,dx:number('X方向の傾き',.3,-100,100),
    dy:number('Y方向の傾き',.1,-100,100),angle},p=>descriptor('plane',p),
    '図面の1単位ごとのZの増分を指定します。面を傾けると全体の法線が変わります。'),
  heightSurface:build('格子から高さを作る',{points,series:port('高さの列','series'),scale:number('高さ倍率',1),z:number('基準 Z',0)},relief,
    '格子点に高さを与えます。各セル内で高さを双線形補間し、傾きから法線を作ります。'),
  surfaceOutline:category('立体の計測')('立体の投影輪郭',{surface},p=>[shape(silhouette(p.surface[0]).map(v=>pt(v.x,v.y)))],
    '補助立体を正面から見た閉じた輪郭にします。塗りやマスクの範囲に使えます。'),
  surfaceDepth:measure('面の奥行き',{points,surface},p=>read(p,h=>h.z),
    '各点の手前側のZを返します。投影の内外は「立体の内外」で調べます。'),
  surfaceNormal:measure('面の法線成分',{points,surface,component:choices('成分',{x:'X',y:'Y',z:'Z'},'z')},
    p=>read(p,h=>h.normal[p.component]),'単位法線の成分を−1〜1で返します。正面を向く面ではZが1です。'),
  surfaceInside:measure('立体の内外',{points,surface},p=>read(p,h=>Number(h.inside)),
    '各点が立体の投影内なら1、外なら0です。')
};
