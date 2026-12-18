import {category,geometry,port,number,count,choices,color,colorMix,sequence,deg,pt,
  assert,limit,lerp,mix,graphLimits,resample} from './kit.js';
import {maskOf,setMask,ringsOf,rememberBands} from './contours.js';
import {distance} from './series.js';
import {linear} from './portrait/brush.js';

const measure=category('線の解析','series'),draw=category('筆圧と線色');
const steps=count('標本数',65,1024,3);
const source={geometry,count:steps};
const widths=port('線幅の列','series');
const brush={scale:number('幅倍率',1,0,1000),ink:color('線色','#192958'),opacity:number('濃度 %',100,0,100)};
const open=s=>assert(!s.closed&&!ringsOf(s.points),'開いた線を接続してください。閉じた輪郭は「輪郭を開閉」で開けます。');

// Analysis uses stations equally spaced in distance, independent of the
// original control parameter. The coordinate system has Y pointing down.
function inspect(p,fn){
  assert(p.geometry.length===1,'解析する線を1本だけ接続してください。');
  const [s]=p.geometry;open(s);
  const points=resample(s,p.count);
  return points.map((v,i)=>{
    const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)];
    return fn(a,v,b,i);
  });
}
export function sample(values,t,blend=lerp){
  const x=t*(values.length-1),i=Math.floor(x);
  return blend(values[i],values[Math.min(i+1,values.length-1)],x-i);
}
export function offset(v,d){return pt(v.x+v.nx*d,v.y+v.ny*d);}

// Preserve the input vertices AND insert the knots of the supplied profiles.
// Even a two-point straight line can now carry a many-peaked pressure curve.
export function stations(s,profiles){
  open(s);
  const points=[],ts=[];
  let length=0;
  for(const v of s.points){
    const d=points.length?distance(points.at(-1),v):0;
    if(points.length&&!d)continue;
    length+=d;
    points.push(v);ts.push(length);
  }
  assert(length>0,'長さのある線を指定してください。');
  const knots=ts.map(d=>d/length);
  const keys=new Set(knots);
  for(const n of profiles)for(let i=1;i<n-1;i++)keys.add(i/(n-1));
  let j=1;
  const sorted=[...keys].sort((a,b)=>a-b);
  const loop=points.length>3&&distance(points.at(-1),points[0])<1e-8;
  return sorted.filter((v,i)=>!i||v===1||v-sorted[i-1]>1e-12).map(t=>{
    while(j<knots.length-1&&knots[j]<t)j++;
    const a=points[j-1],b=points[j],q=mix(a,b,(t-knots[j-1])/(knots[j]-knots[j-1]));
    const angle=Math.atan2(b.y-a.y,b.x-a.x);
    let turn=0;
    if(loop&&(t===0||t===1)){
      // Both copies of the seam on a traced loop must use the same miter.
      const u=points.at(-2),v=points[0],w=points[1];
      const diff=Math.atan2(w.y-v.y,w.x-v.x)-Math.atan2(v.y-u.y,v.x-u.x);
      turn=Math.atan2(Math.sin(diff),Math.cos(diff))*(t===0?-.5:.5);
    }else if(t===knots[j]&&j+1<points.length){
      const c=points[j+1],diff=Math.atan2(c.y-b.y,c.x-b.x)-angle;
      turn=Math.atan2(Math.sin(diff),Math.cos(diff))/2;
    }
    // Clockwise screen angles. Positive offsets move to the left of motion.
    const miter=Math.min(3,1/Math.cos(turn));
    return {...q,t,nx:Math.sin(angle+turn)*miter,ny:-Math.cos(angle+turn)*miter};
  });
}
function outline(s,points,fill,opacity){
  const mask=maskOf(s.points);
  if(mask)setMask(points,mask);
  return {...s,points,closed:true,fill,opacity,stroke:'none',width:0};
}
export function sweep(p){
  const {geometry,colors,alpha,scale,opacity}=p;
  const left=p.left??p.widths,right=p.right??p.widths;
  const factor=scale*(p.widths ? .5 : 1);
  for(const list of [left,right])assert(list.every(x=>x>=0&&x*factor<=1e5),'幅を0以上にし、大きすぎる場合は幅倍率を下げてください。');
  const profiles=[...new Set([left.length,right.length,colors?.length??1,alpha?.length??1])];
  const sections=capacity(geometry,profiles,2);
  if(colors||alpha)limit(sections-geometry.length,graphLimits.shapes);
  return geometry.map(s=>{
    const line=stations(s,profiles);
    const a=line.map(v=>offset(v,factor*sample(left,v.t)));
    const b=line.map(v=>offset(v,-factor*sample(right,v.t)));
    const points=a.concat(b.reverse());
    const fill=colors?linear([colors[0],colors.at(-1)],0,0,1,0):p.ink;
    if(colors||alpha)rememberBands(points,fill,line.map(v=>colors?sample(colors,v.t,colorMix):p.ink),
      alpha&&line.map(v=>Math.max(0,Math.min(1,sample(alpha,v.t)))));
    return outline(s,points,fill,opacity/100);
  });
}
export function capacity(geometry,profiles,multiplier){
  const extra=profiles.reduce((n,k)=>n+Math.max(0,k-2),0);
  const n=geometry.reduce((sum,s)=>sum+s.points.length+extra,0);
  limit(n*multiplier);
  return n;
}
export const lineNodes={
  linePosition:measure('線上の位置',{...source,mode:choices('出力',{ratio:'等分した比率',length:'等分した距離',vertices:'頂点の比率'},'ratio')},p=>{
    assert(p.geometry.length===1,'解析する線を1本だけ接続してください。');
    const [s]=p.geometry;open(s);
    const along=[0];
    for(let i=1;i<s.points.length;i++)along.push(along.at(-1)+distance(s.points[i-1],s.points[i]));
    const length=along.at(-1);
    assert(length>0,'長さのある線を指定してください。');
    if(p.mode==='vertices')return along.map(d=>d/length);
    return sequence(p.count,i=>i/(p.count-1)*(p.mode==='length'?length:1));
  },'開いた線を長さで等分した比率または距離を返します。「頂点の比率」では各頂点までの距離を全長で割ります。'),
  lineAngle:measure('接線・法線の角度',{...source,mode:choices('方向',{tangent:'接線',left:'左法線',right:'右法線'},'tangent')},p=>
    inspect(p,(a,v,b)=>{
      const angle=Math.atan2(b.y-a.y,b.x-a.x)/deg+({tangent:0,left:-90,right:90})[p.mode];
      return (angle+540)%360-180;
    }),'等間隔の隣接点から角度を求めます。右向きを0°、時計回りを正とし、左右は線の進行方向に対する向きです。'),
  lineCurvature:measure('線の曲率',source,p=>inspect(p,(a,v,b)=>{
    const d=distance(a,v)*distance(v,b)*distance(a,b);
    return d?2*((v.x-a.x)*(b.y-v.y)-(v.y-a.y)*(b.x-v.x))/d:0;
  }),'等間隔の3点を通る円から曲率を近似します。時計回りは正、両端と一直線の部分は0です。'),
  pressure:category('筆圧と線色','series')('筆圧カーブ',{count:steps,start:number('始点の幅',0,0),middle:number('中間の幅',16,0),
    end:number('終点の幅',0,0),peak:number('中間位置 %',60,1,99),rise:number('入りの指数',1,.1,8),fall:number('抜きの指数',1,.1,8)},
    p=>sequence(p.count,i=>{
      const t=i/(p.count-1),peak=p.peak/100;
      return t<peak?lerp(p.start,p.middle,(t/peak)**p.rise):lerp(p.end,p.middle,((1-t)/(1-peak))**p.fall);
    }),'中間位置までとその後の幅を別々に調整します。指数が大きいほど先端が細長くなります。'),
  variableStroke:draw('線内の幅を変える',{geometry,widths,...brush},sweep,
    '幅の数列を開いた線の全長に合わせて補間し、中心線の左右に半分ずつ広げます。複数の線では各線に同じ列を使います。'),
  sideStroke:draw('左右別の線幅',{geometry,left:port('左幅の列','series'),right:port('右幅の列','series'),...brush},sweep,
    '進行方向の左と右の幅を別々に補間します。片側をすべて0にすると基準線がそのまま片側の縁になります。'),
  shiftLine:draw('法線方向にずらす',{geometry,offsets:port('変位の列','series'),scale:number('変位倍率',1)},p=>{
    capacity(p.geometry,[p.offsets.length],1);
    return p.geometry.map(s=>{
      const points=stations(s,[p.offsets.length]).map(v=>offset(v,p.scale*sample(p.offsets,v.t)));
      const mask=maskOf(s.points);
      if(mask)setMask(points,mask);
      return {...s,points};
    });
  },'正の値は進行方向の左、負の値は右へ動かします。最初と最後の値を0にすると両端を固定できます。'),
  colorStroke:draw('線に沿って着色',{geometry,widths,colors:port('色列','colors'),scale:brush.scale,opacity:brush.opacity},sweep,
    '線の長さに沿って幅と色を補間し、一つの輪郭の内側をSVGのグラデーションで塗ります。')
};
