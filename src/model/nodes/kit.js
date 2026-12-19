import {mapContours as mapGeometry} from './contours.js';
// Common typed sockets and bounded contour operations.
export const graphLimits = {nodes:1280, shapes:1024, vertices:32768, work:180000, viewsWork:300000, compound:65536, bytes:1024000};
export const typeNames = {geometry:'図形', points:'点群', number:'数値', series:'数列', portrait:'人物', color:'色', colors:'色列', palette:'パレット', mask:'マスク',surface:'立体',light:'光源',frame3:'3D座標系',camera3:'カメラ',view3:'投影',views:'方向別原画'};
const number=(label,value,min=-1e5,max=1e5,integer=false)=>({kind:'number',label,value,min,max,integer});
const positive=(label,value)=>number(label,value,0.001);
const count=(label,value,max=256,min=1)=>number(label,value,min,max,true);
const port=(label,kind='geometry')=>({kind,label});
const color=(label,value)=>({kind:'color',label,value});
const center={x:number('中心 X',400),y:number('中心 Y',300)};
const angle=number('角度 °',0), radius=positive('半径',110);
const geometry=port('図形'),points=port('点群','points');
const pair={a:port('図形 A'),b:port('図形 B')};
const xy={dx:number('移動 X',40),dy:number('移動 Y',0)};
const choices=(label,options,value)=>({kind:'choice',label,options,value});
const deg=Math.PI/180;
const sequence=(size,fn)=>Array.from({length:size},(_,i)=>fn(i));
const pt=(x,y)=>({x,y});
const shape=(points,closed=true)=>({points,closed,stroke:'#126a80',width:2,fill:closed?'#41bfc1':'none',opacity:0.24});
const ring=({x,y,radius,count,angle})=>sequence(count,i=>{
  const a=angle*deg+i*2*Math.PI/count;
  return {x:x+radius*Math.cos(a),y:y+radius*Math.sin(a),angle:a};
});
function assert(ok,message){if(!ok)throw new Error(message);}
function bounds(list){
  let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
  for(const item of list)for(const p of item.points){
    l=Math.min(l,p.x);r=Math.max(r,p.x);t=Math.min(t,p.y);b=Math.max(b,p.y);
  }
  return {x:(l+r)/2,y:(t+b)/2};
}
function place(list,origin,target,a,sx=1,sy=sx){
  const c=Math.cos(a),s=Math.sin(a);
  return mapGeometry(list,p=>{
    const x=(p.x-origin.x)*sx,y=(p.y-origin.y)*sy;
    return pt(target.x+c*x-s*y,target.y+s*x+c*y);
  },true);
}
function size(list){return list.reduce((total,item)=>total+item.points.length,0);}
function copies(list,n,fn){
  assert(list.length*n<=graphLimits.shapes&&size(list)*n<=graphLimits.vertices,'複製が多すぎます。個数か分割数を減らしてください。');
  const center=bounds(list);
  return sequence(n,i=>fn(center,i)).flat();
}
function polygon(list){
  assert(list.length===1&&list[0].closed&&list[0].points.length<=128,'128頂点以下の閉じた輪郭を1つ接続してください。');
  return list[0].points;
}
function resample(line,count){
  const segments=[];
  let length=0;
  for(let i=0;i<line.points.length-(line.closed?0:1);i++){
    const a=line.points[i],b=line.points[(i+1)%line.points.length];
    const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
    if(!d)continue;
    segments.push({a,dx,dy,d,start:length});length+=d;
  }
  assert(length>0,'長さのある輪郭を接続してください。');
  let index=0;
  return sequence(count,i=>{
    const distance=length*i/(line.closed?count:count-1);
    while(index+1<segments.length&&segments[index+1].start<=distance)index++;
    const {a,dx,dy,d,start}=segments[index],k=(distance-start)/d;
    return {x:a.x+k*dx,y:a.y+k*dy,angle:Math.atan2(dy,dx)};
  });
}
function jitter({points,range,seed}){
  let state=seed;
  const offset=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return (state/2147483648-1)*range;};
  return points.map(p=>({...p,x:p.x+offset(),y:p.y+offset()}));
}
function triangles(cells){
  assert(cells?.length,'三角形を作れません。点の位置や輪郭を確認してください。');
  return cells.map(cell=>({...shape(cell),fill:'none'}));
}
function node(category,label,output,fields,run,help){
  return {category,label,output,fields,run,help};
}
const source=(label,fields,run,help)=>node('図形を作る',label,'geometry',fields,run,help);
const process=(label,fields,run,help)=>node('図形を加工',label,'geometry',fields,run,help);
const scatter=(label,fields,run,help)=>node('点を作る',label,'points',fields,run,help);
const numeric=(label,fields,run,help)=>node('数値',label,'number',fields,run,help);

export {
  number,positive,count,port,color,center,angle,radius,geometry,points,pair,xy,choices,deg,sequence,pt,shape,ring,
  assert,bounds,mapGeometry,place,size,copies,polygon,resample,jitter,triangles,node,source,process,scatter,numeric
};

export const tau=2*Math.PI;
export const steps=count('分割数',144,1024,3);
export const seed=count('シード',17,999999,0);
export function randomSequence(seed){
  return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
}
export function lerp(a,b,t){return a+(b-a)*t;}
export function mix(a,b,t){return pt(lerp(a.x,b.x,t),lerp(a.y,b.y,t));}
export function polar(origin,r,a){return pt(origin.x+r*Math.cos(a),origin.y+r*Math.sin(a));}
export function limit(n,max=graphLimits.vertices){
  assert(n<=max,'生成数が上限を超えます。個数や分割数を減らしてください。');
}
export function wholePath(s){return s.closed?[...s.points,s.points[0]]:s.points;}
export function allPoints(list){return list.flatMap(s=>s.points);}
export function category(group,kind='geometry'){
  return (label,fields,run,help)=>node(group,label,kind,fields,run,help);
}

export function colorMix(a,b,t){
  return '#'+[1,3,5].map(i=>{
    const read=c=>parseInt(c.slice(i,i+2),16);
    return Math.round(lerp(read(a),read(b),t)).toString(16).padStart(2,'0');
  }).join('');
}
