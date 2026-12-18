import {category,geometry,port,number,count,choices,color,sequence,deg,pt,shape,
  assert,resample,limit,lerp,mix,seed,randomSequence,size} from './kit.js';
import {segmentsOf,rememberCurve,withMask,maskOf,rememberRings,ringsOf} from './contours.js';

const draw=category('曲線と着色');
const percent=(label,value)=>number(label,value,0,100);
const pair={a:port('曲線 A'),b:port('曲線 B'),order:choices('Bの向き',{same:'そのまま',reverse:'逆にする'},'same')};
const alpha=percent('濃度 %',100);

function split([a,b,c,d],t){
  const ab=mix(a,b,t),bc=mix(b,c,t),cd=mix(c,d,t);
  const left=mix(ab,bc,t),right=mix(bc,cd,t),point=mix(left,right,t);
  return [[a,ab,left,point],[point,right,cd,d]];
}
export function cubicLine(controls,n){
  const points=sequence(n+1,i=>split(controls,i/n)[0][3]);
  rememberCurve(points,[controls.slice(1)],false);
  return shape(points,false);
}
function cubic(s){
  const segments=segmentsOf(s.points);
  return !s.closed&&segments?.length===1&&segments[0].length===3?[s.points[0],...segments[0]]:null;
}
function pairOf(p){
  assert(p.a.length===1&&p.b.length===1,'曲線を1本ずつ接続してください。');
  const a=p.a[0],b=p.b[0];
  const left=cubic(a),right=cubic(b);
  const exact=!!(left&&right);
  const n=Math.max(a.points.length,b.points.length);
  const A=exact?left:resample(a,n),B=exact?right:resample(b,n);
  if(p.order==='reverse')B.reverse();
  return {A,B,exact,n};
}
function bridge(p){
  const {A,B,exact,n}=pairOf(p);
  const start=A[0],end=A.at(-1);
  const all=exact?[...cubicLine(A,n-1).points,...cubicLine(B,n-1).points.reverse()]:[...A,...B.reverse()];
  const equal=(a,b)=>a.x===b.x&&a.y===b.y;
  const points=all.filter((v,i)=>!i||!equal(v,all[i-1]));
  if(equal(points[0],points.at(-1)))points.pop();
  assert(points.length>=3,'2本の曲線を離してください。');
  if(exact){
    const commands=[A.slice(1)];
    if(!equal(end,B[3]))commands.push([B[3]]);
    commands.push([B[2],B[1],B[0]]);
    if(!equal(start,B[0]))commands.push([start]);
    rememberCurve(points,commands,true);
  }
  return [{...shape(points),fill:p.fill,stroke:p.ink,width:p.width,opacity:p.opacity/100}];
}
function interpolate(p){
  const {A,B,exact,n}=pairOf(p);
  limit(n*p.count);
  const random=randomSequence(p.seed);
  const at=i=>(i+1+(random()-.5)*p.jitter/100)/(p.count+1);
  return sequence(p.count,i=>{
    const t=at(i);
    const ps=A.map((v,j)=>mix(v,B[j],t));
    const line=exact?cubicLine(ps,n-1):shape(ps,false);
    return {...line,stroke:p.ink,width:p.width,strokeOpacity:p.opacity/100};
  });
}
function clip({geometry,b}){
  assert(b.length===1&&b[0].closed,'切り抜き枠に閉じた輪郭を1個つないでください。');
  assert(!maskOf(b[0].points)&&geometry.every(s=>!maskOf(s.points)),'切り抜き枠を重ねることはできません。');
  return geometry.map(s=>({...s,points:withMask(s.points,b[0].points)}));
}
function section(p){
  assert(p.from<p.to,'開始を終了より小さくしてください。');
  const a=p.from/100,b=p.to/100;
  limit(p.geometry.length*(p.steps+1));
  return p.geometry.map(s=>{
    const controls=cubic(s);
    let path;
    if(controls){
      const c=split(split(controls,b)[0],a/b)[1];
      path=cubicLine(c,p.steps);
    }else{
      const ps=resample(s,Math.max(2,s.points.length)+1);
      path=shape(sequence(p.steps+1,i=>{
        const t=lerp(a,b,i/p.steps)*(ps.length-1),j=Math.min(ps.length-2,Math.floor(t));
        return mix(ps[j],ps[j+1],t-j);
      }),false);
    }
    return {...path,stroke:p.ink,width:p.width,strokeOpacity:p.opacity/100};
  });
}
function profile(p){
  limit(size(p.geometry)*2);
  const peak=p.peak/100;
  return p.geometry.map(s=>{
    const line=s.points.filter((v,i,a)=>!i||v.x!==a[i-1].x||v.y!==a[i-1].y);
    assert(line.length>1,'長さのある曲線を接続してください。');
    const ps=line.length===2?[line[0],mix(...line,peak),line[1]]:line;
    const left=[],right=[],lengths=[0];
    for(let i=1;i<ps.length;i++)lengths.push(lengths.at(-1)+Math.hypot(ps[i].x-ps[i-1].x,ps[i].y-ps[i-1].y));
    for(let i=0;i<ps.length;i++){
      const t=lengths[i]/lengths.at(-1);
      const r=t<peak?lerp(p.start,p.middle,t/peak):lerp(p.middle,p.end,(t-peak)/(1-peak));
      const before=ps[Math.max(0,i-1)],after=ps[Math.min(ps.length-1,i+1)];
      const a=Math.atan2(after.y-before.y,after.x-before.x);
      const dx=Math.sin(a)*r/2,dy=-Math.cos(a)*r/2;
      left.push(pt(ps[i].x+dx,ps[i].y+dy));
      if(r>0||i>0&&i<ps.length-1)right.push(pt(ps[i].x-dx,ps[i].y-dy));
    }
    return {...shape(left.concat(right.reverse())),fill:p.ink,stroke:'none',width:0,opacity:p.opacity/100};
  });
}
const stroke={ink:color('線色','#1f3054'),width:number('線幅',1.6,0,1000),opacity:alpha};
const width=(label,v)=>number(label,v,0,5000);
// Direction of maximum variance of the filled area, modulo 180 degrees.
// Integrating moments over edges avoids bias from unevenly sampled vertices.
export function principalAngle(points){
  const o=points[0];
  let a=0,mx=0,my=0,xx=0,yy=0,xy=0;
  for(let i=0;i<points.length;i++){
    const u=points[i],v=points[(i+1)%points.length];
    const x=u.x-o.x,y=u.y-o.y,s=v.x-o.x,t=v.y-o.y,c=x*t-s*y;
    a+=c;mx+=(x+s)*c;my+=(y+t)*c;
    xx+=(x*x+x*s+s*s)*c;yy+=(y*y+y*t+t*t)*c;
    xy+=(2*x*y+x*t+s*y+2*s*t)*c;
  }
  if(!a)return null;
  const x=mx/(3*a),y=my/(3*a),vx=xx/(6*a)-x*x,vy=yy/(6*a)-y*y,w=xy/(12*a)-x*y;
  if(Math.hypot(vx-vy,2*w)<1e-9*Math.max(1,Math.abs(vx),Math.abs(vy)))return null;
  return Math.atan2(2*w,vx-vy)/(2*deg);
}
export const drawingNodes={
  principalAngle:category('計測','number')('輪郭の主軸角度',{geometry,i:count('輪郭番号',1,8192)},p=>{
    const shape=part(p)[0];
    assert(shape.closed,'閉じた輪郭を接続してください。');
    const angle=principalAngle(shape.points);
    assert(angle!=null,'面積がないか、向きが一意に決まりません。');
    return angle;
  },'面積の分布から長軸の向きを測ります。図面の右を0°とする時計回りの角度です。'),
  penPaths:draw('連続ベジェパス',{form:choices('輪郭',{open:'開く',closed:'閉じる'},'open'),fill:color('塗り色','#8dc4de'),
    ...stroke,steps:count('区間の分割数',18,80,4)},paths,'編集する曲線を選んで「点を編集」で動かします。区間を伸ばしたり、独立した曲線を追加できます。'),
  interleave:draw('順に重ね合わせる',{a:port('下の組'),b:port('上の組')},p=>{
    assert(p.b.length%p.a.length===0,'上の組の個数は下の組の整数倍にしてください。');
    const k=p.b.length/p.a.length;
    return p.a.flatMap((s,i)=>[s,...p.b.slice(k*i,k*(i+1))]);
  },'Aの各図形にBの同数ずつの図形を順番に重ねます。'),
  pathLayer:draw('複合輪郭',{ink:color('色','#287db5'),opacity:alpha,x:number('移動 X',0),y:number('移動 Y',0),
    scale:number('倍率',1,.0001,10000),angle:number('回転 °',0),round:percent('角の丸み %',25),
    bleed:number('縁の拡張',0,0,100)},layer,'複数の閉じた輪郭を1つの色面にします。内側の輪郭は穴になります。輪郭編集で頂点を動かせます。'),
  pathPart:draw('輪郭を取り出す',{geometry,i:count('輪郭番号',1,8192)},part,'複合輪郭から1本を取り出します。面積が大きい順に1から指定します。'),
  curveFace:draw('2曲線で面を作る',{...pair,fill:color('塗り色','#95bcf4'),...stroke},p=>pairwise(p,bridge),
    'Aを進み、Bを戻って面を閉じます。2本の3次ベジェの制御点を保ち、端が離れていれば直線で結びます。'),
  curveBlend:draw('曲線の間に線を引く',{...pair,count:count('本数',8,256),jitter:percent('間隔の揺れ %',0),seed,...stroke},p=>pairwise(p,interpolate),
    '2本の3次ベジェの対応する制御点を補間します。ほかの図形は輪郭の長さで対応付けます。'),
  curveSection:draw('曲線の一部を描く',{geometry,from:percent('開始 %',26),to:percent('終了 %',57),steps:count('分割数',32,256,3),...stroke},section,
    '3次ベジェはパラメーターで正確に切り出し、ほかの輪郭は長さで区切ります。'),
  strokeProfile:draw('線の太さを変えて面に',{geometry,start:width('始点の幅',0),middle:width('中間の幅',18),peak:number('中間位置 %',42,1,99),
    end:width('終点の幅',0),ink:stroke.ink,opacity:alpha},profile,
    '線に沿って幅を補間し、左右の輪郭を作ります。閉じた図形は最終頂点までの線を使います。'),
  clipInside:draw('輪郭で切り抜く',{geometry:port('中に描く図形'),b:port('切り抜き枠')},clip,
    '枠の内側だけ表示します。枠は1つの閉じた輪郭です。中の図形は枠の外も残り、元のノードで移動できます。'),
  colorWash:draw('透明度つきグラデーション',{geometry,mode:choices('種類',{linear:'線形',radial:'放射状'},'linear'),
    start:color('開始色','#113261'),alpha0:percent('開始の濃度 %',94),end:color('終了色','#abcaff'),alpha1:percent('終了の濃度 %',0),
    cx: number('起点 X %',50,-150,250),cy:number('起点 Y %',0,-150,250),angle:number('角度 °',90),length:number('広がり %',85,1,400)},p=>{
    assert(p.geometry.some(s=>s.closed),'閉じた輪郭を接続してください。');
    const x=p.cx/100,y=p.cy/100,r=p.length/100,stops=[{at:0,color:p.start,alpha:p.alpha0/100},{at:1,color:p.end,alpha:p.alpha1/100}];
    const fill=p.mode==='linear'?{type:'linear',x1:x,y1:y,x2:x+r*Math.cos(p.angle*deg),y2:y+r*Math.sin(p.angle*deg),stops}:
      {type:'radial',cx:x,cy:y,r,stops};
    return p.geometry.map(s=>s.closed?{...s,fill,opacity:1}:s);
  },'起点と広がりは各図形の外接枠に対する割合です。光や影を端で透明にできます。')
};

export function checkLoops(loops){
  assert(Array.isArray(loops)&&loops.length&&loops.length<=8192,'輪郭を1〜8192本指定してください。');
  let count=0;
  for(const r of loops){
    assert(Array.isArray(r)&&r.length>=6&&r.length%2===0&&r.every(v=>Number.isFinite(v)&&Math.abs(v)<=1e6),'輪郭の座標を確認してください。');
    count+=r.length/2;
  }
  limit(count);
}
function layer(p,n){
  const a=p.angle*deg,c=Math.cos(a)*p.scale,s=Math.sin(a)*p.scale;
  const points=[],sizes=[];
  for(const r of n.loops){
    for(let i=0;i<r.length;i+=2)points.push(pt(p.x+c*r[i]-s*r[i+1],p.y+s*r[i]+c*r[i+1]));
    sizes.push(r.length/2);
  }
  rememberRings(points,{sizes,round:p.round/200});
  return [{points,closed:true,stroke:p.bleed?p.ink:'none',width:p.bleed,strokeOpacity:p.opacity/100,fill:p.ink,opacity:p.opacity/100}];
}
function part(p){
  const paths=[];
  for(const s of p.geometry){
    let j=0;
    for(const n of ringsOf(s.points)?.sizes??[s.points.length]){
      const points=s.points.slice(j,j+n);
      let area=0,prev=points.at(-1);
      for(const v of points){area+=prev.x*v.y-prev.y*v.x;prev=v;}
      paths.push({area:Math.abs(area),shape:{...s,points}});
      j+=n;
    }
  }
  assert(p.i<=paths.length,'輪郭は'+paths.length+'本です。');
  return [paths.sort((a,b)=>b.area-a.area)[p.i-1].shape];
}

// A list of ordinary cubic splines, stored only as editable coordinates.
// One initial anchor followed by (handle, handle, anchor) triples per span.
export function checkStrokes(strokes){
  assert(Array.isArray(strokes)&&strokes.length&&strokes.length<=128,'曲線は1〜128本です。');
  let total=0;
  for(const controls of strokes){
    assert(Array.isArray(controls)&&controls.length>=8&&(controls.length-2)%6===0&&
      controls.every(v=>Number.isFinite(v)&&Math.abs(v)<=1e6),'始点と各区間の制御点2個・終点を指定してください。');
    total+=(controls.length-2)/6;
  }
  assert(total<=768,'曲線の区間が多すぎます。');
}
function paths(p,n){
  limit(n.strokes.reduce((s,a)=>s+1+(a.length-2)/6*p.steps,0));
  return n.strokes.map(a=>{
    const points=[pt(a[0],a[1])],segments=[];
    for(let i=2;i<a.length;i+=6){
      const segment=[pt(a[i],a[i+1]),pt(a[i+2],a[i+3]),pt(a[i+4],a[i+5])];
      segments.push(segment);
      const curve=[points.at(-1),...segment];
      // Keep coincident endpoints exact even when subdivision rounds a coordinate.
      for(let j=1;j<p.steps;j++)points.push(split(curve,j/p.steps)[0][3]);
      points.push(segment[2]);
    }
    const closed=p.form==='closed';
    if(closed&&points[0].x===points.at(-1).x&&points[0].y===points.at(-1).y)points.pop();
    rememberCurve(points,segments,closed);
    return {points,closed,stroke:p.ink,width:p.width,fill:closed?p.fill:'none',opacity:p.opacity/100,strokeOpacity:p.opacity/100};
  });
}
function pairwise(p,fn){
  const n=p.a.length;
  assert(n===p.b.length,'AとBの曲線を同じ本数にしてください。');
  limit(n*(p.count??1),1024);
  limit((size(p.a)+size(p.b))*(p.count??1));
  const rng=randomSequence(p.seed);
  return p.a.flatMap((s,i)=>fn({...p,seed:Math.floor(rng()*100000),a:[s],b:[p.b[i]]}));
}
