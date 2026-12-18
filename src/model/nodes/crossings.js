import {assert,category,port,number,choices,count,graphLimits,limit,resample} from './kit.js';
import {maskOf,setMask} from './contours.js';
import {edges,total,openLine,oneLine,nearest,at,crossing,checkPairs} from './proximity.js';

const group='交差と遮蔽',draw=category(group),read=category(group,'series');
const pair={a:port('奥の線 A'),b:port('手前の図形 B')};
const epsilon=1e-9;
function hits(line,other){
  const result=[];
  for(const a of line)for(const b of other){
    const t=crossing(a,b);
    if(t===null)continue;
    limit(result.length+1);
    result.push({s:a.start+t*a.len,p:at(a,t)});
  }
  result.sort((x,y)=>x.s-y.s);
  return result.filter((v,i)=>!i||v.s-result[i-1].s>epsilon);
}
function intersections(p){
  const line=edges([oneLine(p.a)]),other=edges(p.b);
  checkPairs(line.length,other.length);
  return {items:hits(line,other),length:total(line)};
}
function required(p){
  const result=intersections(p);
  assert(result.items.length,'交点がありません。平行な線や重なった区間は数えません。');
  return result;
}

function merge(spans,length){
  const out=[];
  for(let [a,b] of spans.sort((u,v)=>u[0]-v[0])){
    a=Math.max(a,0);b=Math.min(b,length);
    if(b-a<=epsilon)continue;
    const prev=out.at(-1);
    if(prev&&prev[1]+epsilon>=a)prev[1]=Math.max(prev[1],b);
    else out.push([a,b]);
  }
  return out;
}
function complement(spans,length){
  const result=[];
  let pos=0;
  for(const [a,b] of spans){
    if(a-pos>epsilon)result.push([pos,a]);
    pos=b;
  }
  if(length-pos>epsilon)result.push([pos,length]);
  return result;
}
// Intersect the moving point a(t) with the finite strip and the two end
// disks of a front segment. Unlike a fixed gap, this also covers grazing,
// shallow-angle and parallel strokes.
function capsule(a,b,r,emit){
  const x=a.a.x-b.a.x,y=a.a.y-b.a.y;
  let lo=0,hi=1;
  function bound(v,d,min,max){
    if(!d)return v>=min&&v<=max;
    const t=(min-v)/d,u=(max-v)/d;
    lo=Math.max(lo,Math.min(t,u));hi=Math.min(hi,Math.max(t,u));
    return lo<hi;
  }
  if(bound(x*b.x+y*b.y,a.x*b.x+a.y*b.y,0,b.len*b.len)&&
     bound(x*b.y-y*b.x,a.x*b.y-a.y*b.x,-r*b.len,r*b.len))emit(lo,hi);
  if(!r)return;
  for(const center of [b.a,b.b]){
    const dx=center.x-a.a.x,dy=center.y-a.a.y;
    const t=(dx*a.x+dy*a.y)*a.inv,h=(dx*a.y-dy*a.x)/a.len;
    if(Math.abs(h)>=r)continue;
    const half=Math.sqrt(r*r-h*h)/a.len;
    emit(Math.max(0,t-half),Math.min(1,t+half));
  }
}
function covered(line,front){
  const spans=[];
  for(const a of line){
    function emit(lo,hi){
      if(hi<=lo)return;
      limit(spans.length+1,graphLimits.compound);
      spans.push([a.start+a.len*lo,a.start+a.len*hi]);
    }
    for(const {solid,list,r} of front){
      const cuts=[];
      for(const b of list){
        if(solid){
          // Half-open parity along the infinite supporting line, including
          // intersections outside [0,1]. This handles holes and tangencies.
          const x=b.a.x-a.a.x,y=b.a.y-a.a.y;
          const c=x*a.y-y*a.x,d=(b.b.x-a.a.x)*a.y-(b.b.y-a.a.y)*a.x;
          if((c>0)!==(d>0)){
            const t=c/(c-d);
            cuts.push(((x+b.x*t)*a.x+(y+b.y*t)*a.y)*a.inv);
          }
        }
        if(r>0||solid)capsule(a,b,r,emit);
      }
      cuts.sort((u,v)=>u-v);
      for(let i=1;i<cuts.length;i+=2)emit(Math.max(0,cuts[i-1]),Math.min(1,cuts[i]));
    }
  }
  return merge(spans,total(line));
}
function pieces(p,cover){
  const out=[];
  let vertices=0;
  for(const s of p.a){
    openLine(s);
    const line=edges([s]),length=total(line);
    const blocked=cover(line);
    const visible=p.keep==='inside'?blocked:complement(blocked,length);
    limit(out.length+visible.length,graphLimits.shapes);
    let i=0;
    for(const [a,b] of visible){
      if(!a&&b===length){out.push(s);continue;}
      while(i<line.length-1&&line[i+1].start<=a)i++;
      const points=[at(line[i],(a-line[i].start)/line[i].len)];
      while(i<line.length-1&&line[i+1].start<b-epsilon)points.push(line[i++].b);
      points.push(at(line[i],Math.min(1,(b-line[i].start)/line[i].len)));
      vertices+=points.length;limit(vertices);
      if(maskOf(s.points))setMask(points,maskOf(s.points));
      out.push({...s,points});
    }
  }
  return out;
}
function cut(p){
  const other=edges(p.b);
  checkPairs(edges(p.a).length,other.length);
  return pieces(p,line=>{
    const spans=hits(line,other).filter((v,i)=>p.which==='all'||i%2===(p.which==='odd'?0:1))
      .map(v=>[v.s-p.gap/2,v.s+p.gap/2]);
    return merge(spans,total(line));
  });
}
function occlude(p){
  const front=p.b.map(s=>{
    const solid=s.closed&&p.mode!=='stroke';
    return {solid,list:edges([s]),r:p.margin+(solid?0:s.width/2)};
  });
  checkPairs(edges(p.a).length,front.reduce((n,b)=>n+b.list.length,0));
  return pieces(p,line=>covered(line,front));
}
export const crossingNodes={
  crossingCount:category(group,'number')('交点の個数',pair,p=>intersections(p).items.length,
    '1本のAをたどってBと交わる回数を返します。共有頂点の重複を除き、交点がなければ0です。'),
  lineCrossings:category(group,'points')('線の交点',pair,p=>required(p).items.map(h=>h.p),
    '開いた線Aと線・輪郭Bの交点をAの始点から順に返します。分割後の線分で計算します。'),
  crossPositions:read('交点の位置',pair,p=>{
    const {items,length}=required(p);return items.map(h=>h.s/length);
  },'Aの全長に対する交点までの距離を0〜1で返します。同じ位置は一度だけ数えます。'),
  lineClearance:read('線同士の距離',{...pair,count:count('標本数',65,1024,2)},p=>{
    const list=edges(p.b);checkPairs(p.count,list.length);
    return resample(oneLine(p.a),p.count).map(v=>nearest(v,list).d);
  },'Aを長さで等分し、各点からBの線分または輪郭までの最短距離を測ります。'),
  cutCrossings:draw('交差部分を消す',{...pair,gap:number('すき間の全長',22,0,1e5),
    which:choices('消す交点',{all:'すべて',odd:'奇数番',even:'偶数番'},'all')},cut,
    'Aの各線で交点を中心に前後半分ずつ切り取ります。始点側を1番とし、重なるすき間はまとめます。'),
  occludeLine:draw('手前の図形で線を隠す',{...pair,margin:number('余白',0,0,1e5),
    mode:choices('閉じた図形',{fill:'面で隠す',stroke:'縁だけで隠す'},'fill'),
    keep:choices('残す側',{outside:'外側',inside:'内側'},'outside')},occlude,
    'Bの線幅または閉じた面に入るAの中心線を切り分けます。Bの色や透明度は使いません。B自体は別に重ねます。')
};
