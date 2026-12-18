import {category,points,port,positive,number,count,choices,sequence,steps,pt,shape,assert,limit,mix,polar,tau,graphLimits} from './kit.js';
import {cycle,distance} from './series.js';
import {circumcircle,triangleIncircle,triangleOrthocenter,perpendicularBisector,circleFromDiameter,arcPoint} from '../conics.js';
import {arc} from '../drawing.js';
import {sampleBezierPoints} from '../bezier.js';
import {clampedKnots,bSplinePoint,nurbsPoint} from '../splines.js';
import {meanPoint} from '../pointSets.js';

const construct=category('幾何作図'),curves=category('点から曲線'),graph=category('点をつなぐ');
const firstThree='先頭の3点を使います。一直線上にない3点を選んでください。';
const mode=choices('終点',{open:'開く',closed:'閉じる'},'open');
const perSegment=count('辺の分割数',12,128,2);
const length=positive('長さ',75);
const two={points,target:port('相手の点群','points')};
const degree=count('次数',3,8);
const edge=(a,b)=>shape([a,b],false);
function enough(a,n=2){
  assert(a.length>=n,n+'点以上を接続してください。');
  return a;
}
function triangle(p){return {triangle:enough(p.points,3).slice(0,3)};}
function validCircle(c){
  assert(c&&c.radius>0,'円を決められる点を選んでください。');
  return c;
}
function circle(c,n){
  validCircle(c);
  return [shape(sequence(n,i=>polar(c.center,c.radius,tau*i/n)))];
}
function spline(p,weighted){
  const a=p.points,n=a.length,degree=p.degree;
  enough(a,degree+1);limit(n,256);
  const knots=clampedKnots({count:n,degree});
  const weights=weighted?sequence(n,i=>cycle(p.weights,i)):null;
  if(weights)assert(weights.every(w=>w>0),'ノードの重みには正の値を使ってください。');
  const evalPoint=weighted?nurbsPoint:bSplinePoint;
  return [shape(sequence(p.steps+1,i=>evalPoint({points:a,degree,knots,weights,t:i/p.steps})),false)];
}
function interpolate(p,smooth){
  const closed=p.mode==='closed',a=enough(p.points,closed?3:2),n=a.length;
  const get=i=>closed?a[(i+n)%n]:a[Math.max(0,Math.min(i,n-1))];
  const result=[],segments=closed||!smooth?n:n-1;
  limit(segments*p.parts+Number(!closed));
  for(let i=0;i<segments;i++){
    const v=get(i-1),b=get(i),c=get(i+1),w=get(i+2);
    const start=!closed&&!i?b:mix(v,b,.5);
    const end=!closed&&i===segments-1?c:mix(b,c,.5);
    for(let j=0;j<p.parts;j++){
      const t=j/p.parts;
      if(!smooth){
        const control=b;
        result.push(mix(mix(start,control,t),mix(control,end,t),t));
        continue;
      }
      const t2=t*t,t3=t2*t;
      const value=k=>(2*t3-3*t2+1)*b[k]+(t3-2*t2+t)*p.factor*(c[k]-v[k])+
        (-2*t3+3*t2)*c[k]+(t3-t2)*p.factor*(w[k]-b[k]);
      result.push(pt(value('x'),value('y')));
    }
  }
  if(!closed)result.push(a.at(-1));
  return [shape(result,closed)];
}
function matches(p){
  assert(p.points.length===p.target.length,'2つの点群の個数をそろえてください。');
  return p.points.length;
}
function weave(p,cells){
  const n=matches(p),closed=p.mode==='closed';
  enough(p.points,closed?3:2);
  const m=closed?n:n-1;limit(m,graphLimits.shapes);
  return sequence(m,i=>{
    const j=(i+1)%n,a=p.points[i],b=p.points[j],c=p.target[j],d=p.target[i];
    return cells?shape([a,b,c,d]):shape([a,c,b,d],false);
  });
}
// Prim's algorithm stores only the best edge from each unused vertex.
function spanningTree(a){
  const n=enough(a).length;limit(n,512);
  const best=Array(n).fill(Infinity),parent=Array(n).fill(-1),used=new Set(),out=[];
  best[0]=0;
  for(let i=0;i<n;i++){
    let k=-1;
    for(let j=0;j<n;j++)if(!used.has(j)&&(k<0||best[j]<best[k]))k=j;
    used.add(k);
    if(parent[k]>=0&&best[k]>0)out.push(edge(a[parent[k]],a[k]));
    for(let j=0;j<n;j++)if(!used.has(j)){
      const d=distance(a[j],a[k]);
      if(d<best[j]){best[j]=d;parent[j]=k;}
    }
  }
  assert(out.length,'異なる点を2つ以上指定してください。');
  return out;
}
function perpendiculars(p,normal){
  const a=enough(p.points),n=a.length,closed=p.mode==='closed';
  const m=normal?n:n-Number(!closed);limit(m,graphLimits.shapes);
  return sequence(m,i=>{
    const prev=normal?(closed?(i+n-1)%n:Math.max(0,i-1)):i;
    const next=closed?(i+1)%n:Math.min(n-1,i+1);
    const line=perpendicularBisector({start:a[prev],end:a[next]});
    assert(line,'方向を決められません。重なった点を整理してください。');
    const v=normal?a[i]:line.point;
    const step=t=>pt(v.x+line.direction.x*t*p.length,v.y+line.direction.y*t*p.length);
    return normal?edge(v,step(1)):edge(step(-.5),step(.5));
  });
}
export const constructionNodes={
  diameterCircle:construct('直径から円',{points,steps},p=>{
    const [start,end]=enough(p.points);return circle(circleFromDiameter({start,end}),p.steps);
  },'先頭の2点を直径の両端として使います。'),
  circumcircle:construct('3点を通る円',{points,steps},p=>circle(circumcircle(triangle(p)),p.steps),firstThree),
  incircle:construct('三角形の内接円',{points,steps},p=>circle(triangleIncircle(triangle(p)),p.steps),firstThree),
  centerOfTriangle:category('幾何作図','points')('三角形の中心',{points,mode:choices('種類',{centroid:'重心',circum:'外心',in:'内心',ortho:'垂心'},'centroid')},p=>{
    const tri=triangle(p);
    validCircle(circumcircle(tri));
    return [p.mode==='centroid'?meanPoint({points:tri.triangle}):p.mode==='in'?triangleIncircle(tri).center:
      p.mode==='ortho'?triangleOrthocenter(tri):circumcircle(tri).center];
  },firstThree),
  arc3:construct('3点を通る円弧',{points,steps},p=>{
    const [start,through,end]=triangle(p).triangle;
    const a=arc({start,through,end});
    assert(a,'円弧を決められる3点を選んでください。');
    return [shape(sequence(p.steps+1,i=>arcPoint({arc:a,t:i/p.steps})),false)];
  },firstThree),
  bisectors:construct('辺の垂直二等分線',{points,length,mode},p=>perpendiculars(p,false)),
  normals:construct('点ごとの法線',{points,length,mode},p=>perpendiculars(p,true),'前後の点を結ぶ方向に対して垂直な線を描きます。'),
  controlBezier:curves('点群からベジェ',{points,steps},p=>{
    limit(p.points.length,24);return [shape(sampleBezierPoints(enough(p.points),p.steps),false)];
  },'2〜24点を制御点として、1本のベジェ曲線を作ります。'),
  bSpline:curves('Bスプライン',{points,degree,steps},p=>spline(p,false),'両端を固定した一様なノット列で計算します。制御点は256点までです。'),
  nurbs:curves('NURBS曲線',{points,weights:port('重み','series'),degree,steps},p=>spline(p,true),
    '制御点は256点までです。重みは正の数列を使います。短い数列は繰り返します。両端を固定した一様なノット列で計算します。'),
  catmullRom:curves('点を通る滑らかな線',{points,parts:perSegment,factor:number('接線の強さ',.5,0,2),mode},p=>interpolate(p,true),
    '全ての点を通る3次補間です。接線の強さ0.5で一様なCatmull–Rom曲線になります。'),
  midpointCurve:curves('中点を結ぶ曲線',{points,parts:perSegment,mode},p=>interpolate(p,false),
    '隣り合う辺の中点を2次ベジェでつなぎます。開いた線の両端は保持します。'),
  staircase:curves('階段状に結ぶ',{points,first:choices('最初の辺',{x:'横',y:'縦'},'x')},p=>{
    const a=enough(p.points);limit(2*a.length-1);
    return [shape([a[0],...a.slice(1).flatMap((v,i)=>[p.first==='x'?pt(v.x,a[i].y):pt(a[i].x,v.y),v])],false)];
  }),
  bridges:graph('対応点を結ぶ',two,p=>{
    const n=matches(p);limit(n,graphLimits.shapes);
    return p.points.map((v,i)=>edge(v,p.target[i]));
  }),
  loft:graph('点群の間に面',{...two,mode},p=>weave(p,true)),
  crossLace:graph('たすき掛け',{...two,mode},p=>weave(p,false)),
  shortestTree:graph('最小全域木',{points},p=>spanningTree(p.points),'全ての位置をつなぐ辺の合計距離を最小にします。512点までです。'),
  nearestRoute:category('点をつなぐ','points')('最寄り順にたどる',{points},p=>{
    const a=[...p.points];limit(a.length,512);
    const ordered=[a.shift()];
    while(a.length){
      const v=ordered.at(-1);
      let k=0;
      for(let i=1;i<a.length;i++)if(distance(v,a[i])<distance(v,a[k]))k=i;
      ordered.push(a.splice(k,1)[0]);
    }
    return ordered;
  },'先頭から最も近い未訪問の点へ進みます。最短経路を保証する方式ではありません。'),
  completeGraph:graph('全ての点対を結ぶ',{points},p=>{
    const a=enough(p.points);limit(a.length*(a.length-1)/2,graphLimits.shapes);
    return a.flatMap((v,i)=>a.slice(i+1).map(w=>edge(v,w)));
  }),
  pointFan:graph('三角形の扇',{points,mode},p=>{
    const a=enough(p.points,3),n=a.length-1;
    limit(n,graphLimits.shapes);
    return sequence(n-Number(p.mode==='open'),i=>shape([a[0],a[i+1],a[1+(i+1)%n]]));
  },'先頭の点を中心に、2番目以降の点を順につないで三角形を並べます。')
};
