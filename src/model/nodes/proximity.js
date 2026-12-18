import {assert,pt,lerp} from './kit.js';
import {ringsOf} from './contours.js';
import {unit} from './series.js';

// Work on real edges, never on an artificial connector between successive
// rings of a compound path. Lengths elsewhere in the graph use these samples.
export function edges(shapes){
  const list=[];
  for(const shape of shapes){
    const sizes=ringsOf(shape.points)?.sizes??[shape.points.length];
    let first=0;
    for(const n of sizes){
      let start=0;
      for(let i=0;i<n-(shape.closed?0:1);i++){
        const a=shape.points[first+i],b=shape.points[first+(i+1)%n];
        const x=b.x-a.x,y=b.y-a.y,len=Math.hypot(x,y);
        if(!len)continue;
        list.push({a,b,x,y,len,inv:1/(len*len),start,shape});
        start+=len;
      }
      first+=n;
    }
  }
  assert(list.length,'長さのある線か輪郭を指定してください。');
  return list;
}
export const total=list=>list.at(-1).start+list.at(-1).len;
export const at=(e,t)=>pt(lerp(e.a.x,e.b.x,t),lerp(e.a.y,e.b.y,t));
export function checkPairs(n,m){
  assert(n*m<=16000000,'計算量が大きすぎます。格子や曲線の分割数を減らしてください。');
}
export function nearest(p,list){
  let edge,t,best=Infinity;
  for(const e of list){
    const x=p.x-e.a.x,y=p.y-e.a.y;
    const u=unit((x*e.x+y*e.y)*e.inv),dx=x-e.x*u,dy=y-e.y*u;
    const d=dx*dx+dy*dy;
    if(d<best){edge=e;t=u;best=d;}
  }
  return {edge,t,d:Math.sqrt(best)};
}
export function inside(p,list){
  let parity=false;
  for(const e of list){
    if((e.a.y>p.y)!==(e.b.y>p.y)&&p.x<e.a.x+(p.y-e.a.y)*e.x/e.y)parity=!parity;
  }
  return parity;
}
// Parameter on segment a at a unique intersection. Collinear overlap
// has no single crossing. Occlusion still handles the full overlap.
export function crossing(a,b){
  const det=a.x*b.y-a.y*b.x;
  if(Math.abs(det)<=1e-12*a.len*b.len)return null;
  const x=b.a.x-a.a.x,y=b.a.y-a.a.y;
  const t=(x*b.y-y*b.x)/det,u=(x*a.y-y*a.x)/det;
  return t>=-1e-10&&t<=1+1e-10&&u>=-1e-10&&u<=1+1e-10?unit(t):null;
}
export function openLine(s){
  assert(!s.closed&&!ringsOf(s.points),'開いた線を指定してください。');
}
export function oneLine(list){
  assert(list.length===1,'線を1本だけ指定してください。');
  openLine(list[0]);
  return list[0];
}
