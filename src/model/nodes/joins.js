import {category,choices,geometry,port,number,pt,limit,mix,assert,count} from './kit.js';
import {rememberCurve,segmentsOf,maskOf,setMask} from './contours.js';
import {cubicLine} from './drawing.js';
import {distance} from './series.js';
import {openLine,oneLine,edges,nearest,at,checkPairs} from './proximity.js';

const draw=category('線端と接線');
const steps=count('曲線の分割数',24,128,3);
const pair={a:port('前の線 A'),b:port('後の線 B'),order:choices('Bの向き',{same:'そのまま',reverse:'逆にする'},'same'),steps};
const add=(p,v,k=1)=>pt(p.x+k*v.x,p.y+k*v.y);
const diff=(p,q)=>pt(p.x-q.x,p.y-q.y);
function direction(a,b){
  const d=distance(a,b);
  assert(d>1e-10,'線端の向きを決められません。制御点の位置を確認してください。');
  return pt((b.x-a.x)/d,(b.y-a.y)/d);
}
function spans(s,reverse=false){
  openLine(s);
  let v=s.points[0];
  const parts=segmentsOf(s.points)??s.points.slice(1).map(p=>[p]);
  const list=[];
  for(const segment of parts){
    if(segment.length>1||distance(v,segment[0])>0)list.push([v,...segment]);
    v=segment.at(-1);
  }
  assert(list.length,'長さのある線を接続してください。');
  return reverse?list.reverse().map(c=>c.reverse()):list;
}
function cubic(c){
  return c.length===4?c:[c[0],mix(...c,1/3),mix(...c,2/3),c[1]];
}
function render(source,list,n){
  limit(1+list.reduce((m,c)=>m+(c.length===2?1:n),0));
  const points=[list[0][0]];
  for(const c of list){
    if(c.length===2)points.push(c[1]);
    else points.push(...cubicLine(c,n).points.slice(1));
  }
  rememberCurve(points,list.map(c=>c.slice(1)),false);
  if(maskOf(source.points))setMask(points,maskOf(source.points));
  return {...source,points};
}
function join(p,bridge){
  const source=oneLine(p.a);
  const a=spans(source),b=spans(oneLine(p.b),p.order==='reverse');
  const left=cubic(a.at(-1)),right=cubic(b[0]),l=left[3],r=right[0];
  const u=direction(left[2],l),v=direction(r,right[1]);
  if(bridge){
    const size=distance(l,r)*p.handle/100;
    assert(size>0,'線端が重なる場合は「接線をそろえて接続」を使ってください。');
    return [render(source,[...a,[l,add(l,u,size),add(r,v,-size),r],...b],p.steps)];
  }
  const joint=mix(l,r,p.at/100);
  const dir=p.direction==='a'?u:p.direction==='b'?v:direction(pt(0,0),add(u,v));
  // Identical end/start derivative 3*h*dir in the two cubic parameters.
  const h=(distance(left[2],l)+distance(r,right[1]))/2*p.strength/100;
  left[2]=add(joint,dir,-h);left[3]=joint;
  right[0]=joint;right[1]=add(joint,dir,h);
  return [render(source,[...a.slice(0,-1),left,right,...b.slice(1)],p.steps)];
}
function snap(p){
  const target=edges(p.b);
  checkPairs(p.a.length*2,target.length);
  limit(p.a.reduce((n,s)=>n+(segmentsOf(s.points)?.length??0)*p.steps+s.points.length,0));
  return p.a.map(s=>{
    const curves=spans(s);
    for(const start of [true,false]){
      if(p.which===(start?'end':'start'))continue;
      const c=start?curves[0]:curves.at(-1),i=start?0:c.length-1,j=start?1:2;
      const h=nearest(c[i],target);
      if(h.d>p.range)continue;
      const dest=at(h.edge,h.t);
      if(c.length===4)c[j]=add(c[j],diff(dest,c[i]));
      c[i]=dest;
    }
    return render(s,curves,p.steps);
  });
}
function roundTurns(p){
  limit(p.geometry.reduce((n,s)=>n+2+Math.max(0,s.points.length-2)*(1+p.steps),0));
  return p.geometry.map(s=>{
    openLine(s);
    const pts=s.points.filter((v,i,a)=>!i||distance(v,a[i-1])>1e-10);
    assert(pts.length>=2,'長さのある折れ線を接続してください。');
    const curves=[];
    let prev=pts[0];
    for(let i=1;i<pts.length-1;i++){
      const a=pts[i-1],b=pts[i],c=pts[i+1];
      const d=Math.min(p.trim,distance(a,b)/2,distance(b,c)/2);
      const x=add(b,direction(b,a),d),y=add(b,direction(b,c),d);
      if(distance(prev,x)>1e-10)curves.push([prev,x]);
      curves.push([x,mix(x,b,2/3),mix(y,b,2/3),y]);
      prev=y;
    }
    curves.push([prev,pts.at(-1)]);
    return render(s,curves,p.steps);
  });
}
export const joinNodes={
  snapEnds:draw('線端を輪郭に吸着',{a:port('移動する線 A'),b:port('吸着先 B'),
    which:choices('線端',{both:'両端',start:'始点',end:'終点'},'both'),range:number('吸着距離',24,0,1e5),steps},snap,
    '範囲内にある線端をBの最寄りの線分上へ移動します。ベジェでは隣の制御点も同じ量だけ移動します。'),
  bridgeEnds:draw('線端を曲線でつなぐ',{...pair,handle:number('制御点の長さ %',33,.01,200)},p=>join(p,true),
    'Aの終点とBの始点を両端の接線に沿う3次ベジェで結びます。制御点の長さは端点間の距離に対する割合です。線の外観はAを使います。'),
  smoothJoin:draw('接線をそろえて接続',{...pair,at:number('接続位置 %',50,0,100),
    direction:choices('接線の向き',{mean:'両方の中間',a:'Aを優先',b:'Bを優先'},'mean'),strength:number('接線の長さ %',100,.01,400)},p=>join(p,false),
    'Aの終点とBの始点を1点に集め、前後の3次ベジェの一次微分を一致させます。接続位置0%でA、100%でBの端に合わせます。外観はAを使います。'),
  roundTurns:draw('折れ線の角を丸める',{geometry,trim:number('角からの距離',16,.001,1e5),steps},roundTurns,
    '開いた折れ線の角を接線が連続するベジェに置き換えます。短い辺では長さの半分までに抑えます。')
};
