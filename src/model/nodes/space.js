import {category,number,positive,port,choices,geometry,center,assert,deg} from './kit.js';
import {wrap} from './layers.js';
import {wrappers} from './contours.js';

// World and local axes: X right, Y down, Z towards the camera at azimuth 0.
// A rigid frame is an origin and three column vectors. No camera information
// enters the kinematic solve. All values here are derived, never deserialized.
const add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]);
const mul=(a,k)=>a.map(x=>x*k),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const unit=a=>mul(a,1/Math.hypot(...a));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const rad=a=>(a%360)*deg;
const world=(f,v)=>add(add(mul(f.right,v[0]),mul(f.down,v[1])),mul(f.front,v[2]));
function axes(yaw,pitch,roll){
  const a=rad(yaw),p=rad(pitch),r=rad(roll);
  const front=[Math.sin(a)*Math.cos(p),-Math.sin(p),Math.cos(a)*Math.cos(p)];
  const x=[Math.cos(a),0,-Math.sin(a)],y=cross(front,x);
  const right=add(mul(x,Math.cos(r)),mul(y,Math.sin(r)));
  return {right,down:cross(front,right),front};
}
function frame({x,y,z,yaw,pitch,roll,parent}){
  const local=axes(yaw,pitch,roll),origin=[x,y,z];
  if(!parent)return [{origin,...local}];
  const f=parent[0];
  return [{origin:add(f.origin,world(f,origin)),right:world(f,local.right),
    down:world(f,local.down),front:world(f,local.front)}];
}
function joint({base:[a],target:[b],first:u,second:v,px,py,pz,part}){
  const delta=sub(b.origin,a.origin),d=Math.hypot(...delta);
  const axis=d>1e-10?unit(delta):a.front;
  const reach=Math.max(Math.abs(u-v),Math.min(d,u+v));
  if(part==='end')return [{...b,origin:add(a.origin,mul(axis,reach))}];
  const project=p=>sub(p,mul(axis,dot(p,axis)));
  let pole=project(world(a,[px,py,pz]));
  if(Math.hypot(...pole)<1e-8)pole=project(Math.abs(dot(axis,a.down))<.9?a.down:a.right);
  const along=reach?(reach+(u-v)*(u+v)/reach)/2:0;
  const high=Math.sqrt(Math.max(0,u*u-along*along));
  return [{...a,origin:add(a.origin,add(mul(axis,along),mul(unit(pole),high)))}];
}
function orbit({target:[f],yaw,pitch,roll,distance,zoom,x,y,height,resolution,mode}){
  const basis=axes(yaw,pitch,roll);
  return [{...basis,eye:add(f.origin,mul(basis.front,distance)),distance,zoom,x,y,
    density:resolution/height,perspective:mode==='perspective'}];
}
function project({frame:[f],camera:[c]}){
  const delta=sub(c.eye,f.origin),depth=dot(delta,c.front);
  assert(depth>.001,'投影点がカメラの背後または近すぎる位置にあります。距離を増やしてください。');
  const scale=c.zoom*(c.perspective?c.distance/depth:1),ray=c.perspective?unit(delta):c.front;
  const u=dot(ray,f.right),v=dot(ray,f.down),w=dot(ray,f.front);
  // For upright cut-outs, use local down. If looking along down, use right.
  const dx=dot(f.down,c.right),dy=dot(f.down,c.down);
  const roll=Math.hypot(dx,dy)>1e-9?Math.atan2(-dx,dy):Math.atan2(dot(f.right,c.down),dot(f.right,c.right));
  return [{x:c.x-dot(delta,c.right)*scale,y:c.y-dot(delta,c.down)*scale,depth:c.distance-depth,
    scale,pixels:scale*c.density,yaw:Math.hypot(u,w)<1e-10?0:Math.atan2(u,w)/deg,
    pitch:Math.atan2(-v,Math.hypot(u,w))/deg,roll:roll/deg}];
}
function layer(shapes,depth,x,y,a,sx,sy){
  const cos=Math.cos(a),sin=Math.sin(a);
  const matrix=[sx*cos,sx*sin,-sy*sin,sy*cos,x,y];
  assert(matrix.every(v=>Number.isFinite(v)&&Math.abs(v)<=1e7),'投影先の座標または倍率が大きすぎます。');
  return wrap(shapes,{matrix,depth});
}
function pin({geometry,view:[p],bias,mirror,align,size}){
  const s=p.scale*size;
  return layer(geometry,p.depth+bias,p.x,p.y,align==='down'?rad(p.roll):0,
    mirror==='negative'&&p.yaw<0?-s:s,s);
}
function span({geometry,a:[p],b:[q],length,width,bias,mode}){
  const dx=q.x-p.x,dy=q.y-p.y,s=(p.scale+q.scale)/2;
  return layer(geometry,(p.depth+q.depth)/2+bias,p.x,p.y,Math.atan2(-dx,dy),
    width*s,mode==='stretch'?Math.hypot(dx,dy)/length:s);
}
// Stable ordering of *whole* compositing runs. Never separate a mask or a
// blend from the other paths sharing its outer wrapper.
function order({geometry}){
  const runs=[];
  for(const shape of geometry){
    const outer=shape[wrappers]?.[0];
    if(!runs.length||runs.at(-1).outer!==outer)runs.push({outer,depth:outer?.depth??0,items:[]});
    runs.at(-1).items.push(shape);
  }
  return runs.sort((a,b)=>a.depth-b.depth).flatMap(r=>r.items);
}
const space=category('3D座標と投影','frame3'),draw=category('視点と作画');
const framePort=label=>port(label,'frame3'),viewPort=label=>port(label,'view3');
const angles={yaw:number('方位 °',0),pitch:number('仰角 °',0,-90,90),roll:number('傾き °',0)};
const xyz={x:number('位置 X',0),y:number('位置 Y',0),z:number('位置 Z',0),...angles};
const bias=number('奥行き補正',0);
export const spaceNodes={
  sliderValue:category('時間と動き','number')('操作スライダー',{value:number('値',0),low:number('下限',-90),high:number('上限',90)},
    ({value,low,high})=>{
      assert(low<high,'下限は上限より小さくしてください。');
      return Math.min(high,Math.max(low,value));
    },'再生欄のスライダーで値を変更できます。出力は下限と上限の範囲内です。'),
  frame3D:space('3D座標系',xyz,frame,'位置と向きの基準を作ります。Xが右、Yが下、Zが手前です。'),
  local3D:space('親からの位置と向き',{parent:framePort('親'),...xyz},frame,
    '移動も回転も親の座標系で指定します。子をつなぐと向きも引き継ぎます。'),
  joint3D:space('3Dの2リンク逆運動学',{base:framePort('根元'),target:framePort('目標'),first:positive('根元の長さ',120),
    second:positive('先の長さ',110),px:number('曲げ方向 X',0),py:number('曲げ方向 Y',1),pz:number('曲げ方向 Z',0),
    part:choices('取得',{joint:'関節',end:'届く先端'},'joint')},joint,
    '根元の座標系で曲げ方向を指定します。関節は根元の向き、先端は目標の向きを保ちます。可動域外では先端を制限します。'),
  orbitCamera:category('3D座標と投影','camera3')('周回カメラ',{target:framePort('注視点'),...angles,distance:positive('距離',1400),
    zoom:positive('倍率',1),...center,height:positive('画面の高さ',600),resolution:positive('出力高 px',720),
    mode:choices('投影',{perspective:'透視',parallel:'平行'},'perspective')},orbit,
    '注視点の位置を中心に周回します。倍率は注視点での倍率です。画面の高さは図面単位、出力高はピクセル単位です。'),
  project3D:category('3D座標と投影','view3')('カメラに投影',{frame:framePort('座標系'),camera:port('カメラ','camera3')},project,
    '位置、手前を正とする奥行き、倍率と、部位から見たカメラの方向を計算します。'),
  viewData:category('3D座標と投影','number')('投影値を読む',{view:viewPort('投影'),key:choices('成分',
    {x:'画面 X',y:'画面 Y',depth:'奥行き',scale:'倍率',pixels:'単位長のピクセル数',yaw:'方位 °',absolute:'方位の絶対値 °',pitch:'仰角 °',roll:'傾き °'},'yaw')},
    ({view:[p],key})=>key==='absolute'?Math.abs(p.yaw):p[key],'投影の成分を数値として取り出し、他の入力に渡します。'),
  pinView:draw('投影位置に描く',{geometry,view:viewPort('投影'),size:positive('大きさ',1),bias,
    align:choices('上下',{down:'局所の下方向',screen:'画面に固定'},'down'),
    mirror:choices('反転',{off:'しない',negative:'負の方位で左右反転'},'off')},pin,'図形の原点を投影位置に置き、倍率と奥行きを渡します。'),
  spanView:draw('投影点の間に描く',{geometry,a:viewPort('始点'),b:viewPort('終点'),length:positive('元の長さ',100),width:positive('幅倍率',1),bias,
    mode:choices('長さ',{stretch:'終点に合わせる',fixed:'向きだけ合わせる'},'stretch')},span,'原点から下向きの原画を使います。奥行きと幅の倍率は両端の平均です。'),
  depthOrder:draw('奥行き順に重ねる',{geometry},order,
    '投影した部品をまとめて接続します。奥の部品から描き、同じ奥行きでは入力順を保ちます。未投影の図形は奥行き0です。')
};
