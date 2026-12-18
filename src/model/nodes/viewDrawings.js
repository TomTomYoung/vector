import {assert,choices,category,number,port,pair,geometry,colorMix,lerp} from './kit.js';
import {segmentsOf,rememberCurve,maskOf,ringsOf,bandsOf,wrappers} from './contours.js';

const sheets=category('視点と作画','views'),draw=category('視点と作画');
const keys=port('方向別原画','views'),view=port('投影','view3');
const degrees=(label,n)=>number(label,n,-360,360);
const fields={keys,view,axis:choices('方向',{absolute:'方位の絶対値',cycle:'方位を一周',pitch:'仰角'},'absolute'),
  error:number('許容差 px',.5,.001,100)};
const layout=s=>[s.closed,s.points.length,...(segmentsOf(s.points)??[]).map(c=>c.length)].join('/');
function insert(keys,angle,geometry){
  assert(keys.length<64&&!keys.some(k=>k.angle===angle),'原画は異なる角度で64枚まで指定してください。');
  assert(geometry.length&&geometry.every(s=>!s[wrappers]&&!maskOf(s.points)&&!ringsOf(s.points)&&!bandsOf(s)),
    '原画には変形やマスク合成前の単純な輪郭を接続してください。');
  if(keys.length){
    const first=keys[0].geometry;
    assert(first.length===geometry.length&&first.every((s,i)=>layout(s)===layout(geometry[i])),
      '原画の輪郭数・開閉・頂点数・ベジェの区間構成を合わせてください。');
  }
  return [...keys,{angle,geometry}].sort((a,b)=>a.angle-b.angle);
}
function interval(keys,v,axis){
  const cyclic=axis==='cycle',a=keys[0],b=keys.at(-1);
  let t=axis==='pitch'?v.pitch:Math.abs(v.yaw),list=keys;
  if(cyclic){
    assert(b.angle-a.angle<360,'一周の原画は360°未満の範囲で指定してください。0°と360°は同じ方向です。');
    t=a.angle+((v.yaw-a.angle)%360+360)%360;
    list=[{...b,angle:b.angle-360},...keys,{...a,angle:a.angle+360},{...keys[1],angle:keys[1].angle+360}];
  }else t=Math.max(a.angle,Math.min(b.angle,t));
  const i=list.findIndex(k=>k.angle>t);
  const j=i<0?list.length-1:i,A=list[j-1],B=list[j],C=list[j-2]??A,D=list[j+1]??B;
  const range=B.angle-A.angle;
  assert(range>0,'原画の角度差が小さすぎます。');
  return {A,B,C,D,u:(t-A.angle)/range,h0:(A.angle-C.angle)/range,h1:(D.angle-B.angle)/range};
}

// Cubic Hermite tracks with monotone tangents. For a coordinate f on a
// uniform subinterval of length 1/N the linear interpolation error is at
// most max |f''| / (8 N²). The second derivative is affine, hence both
// endpoints suffice. Bound x and y together; Bezier weights are convex.
function slope(delta,h,d){
  if(!h)return d;
  if(d*delta<=0)return 0;
  return 2*d*delta/(delta+h*d);
}
function curve(c,a,b,d,h0,h1){
  const diff=b-a,m=slope(a-c,h0,diff),n=slope(d-b,h1,diff);
  return [a,m,3*diff-2*m-n,m+n-2*diff];
}
function curvature([,,b,c]){return Math.max(Math.abs(2*b),Math.abs(2*b+6*c));}
function at([a,b,c,d],u){return a+u*(b+u*(c+u*d));}
function style(a,b,t){
  if(a===b)return a;
  if(typeof a==='string'&&typeof b==='string'&&a!=='none'&&b!=='none')return colorMix(a,b,t);
  return t<.5?a:b;
}
function sample({keys,view:[v],axis,error},countOnly=false){
  const {A,B,C,D,u,h0,h1}=interval(keys,v,axis);
  const tracks=[];
  let bound=0;
  function track(a,b,c,d){
    const x=curve(c.x,a.x,b.x,d.x,h0,h1),y=curve(c.y,a.y,b.y,d.y,h0,h1);
    bound=Math.max(bound,Math.hypot(curvature(x),curvature(y)));
    const point={};tracks.push({point,x,y});return point;
  }
  const shapes=A.geometry.map((s,i)=>{
    const [a,b,c,d]=[s,B.geometry[i],C.geometry[i],D.geometry[i]];
    const points=a.points.map((p,j)=>track(p,b.points[j],c.points[j],d.points[j]));
    const [aa,bb,cc,dd]=[a,b,c,d].map(k=>segmentsOf(k.points));
    if(aa)rememberCurve(points,aa.map((seg,j)=>seg.map((p,k)=>track(p,bb[j][k],cc[j][k],dd[j][k]))),s.closed);
    return {...s,points,fill:style(a.fill,b.fill,u),stroke:style(a.stroke,b.stroke,u),
      width:lerp(a.width,b.width,u),opacity:lerp(a.opacity,b.opacity,u),
      strokeOpacity:lerp(a.strokeOpacity??1,b.strokeOpacity??1,u)};
  });
  const n=Math.max(1,Math.ceil(Math.sqrt(bound*v.pixels/(8*error))));
  assert(Number.isSafeInteger(n),'補間精度または投影倍率を確認してください。');
  if(countOnly)return n;
  if(u===0)return A.geometry;
  if(u===1)return B.geometry;
  // Only instantiate the two adjacent virtual samples, never a table of N drawings.
  const k=Math.floor(n*u),l=k/n,r=(k+1)/n,t=n*u-k;
  for(const {point,x,y} of tracks){
    point.x=lerp(at(x,l),at(x,r),t);
    point.y=lerp(at(y,l),at(y,r),t);
  }
  return shapes;
}
export const viewNodes={
  viewPair:sheets('方向別原画を作る',{...pair,first:degrees('Aの角度 °',0),second:degrees('Bの角度 °',90)},
    p=>insert(insert([],p.first,p.a),p.second,p.b),'同じ構成の輪郭を角度と一緒に2枚登録します。色や濃度、座標は変えられます。'),
  viewAdd:sheets('原画を追加',{keys,geometry,angle:degrees('角度 °',180)},p=>insert(p.keys,p.angle,p.geometry),
    '方向別原画に別の角度を追加します。角度順に並べます。'),
  viewSample:draw('方向別に輪郭を補間',fields,p=>sample(p),
    '局所の方位か仰角で原画を選び、対応する頂点と制御点を補間します。許容差は投影時の補間曲線に対する位置誤差です。'),
  viewDivisions:category('視点と作画','number')('方向の分割数',fields,p=>sample(p,true),
    '現在の2枚の原画間の分割数です。曲がり方、投影倍率、出力高、許容差から計算します。'),
  viewSwitch:draw('方向で絵を切り替える',{...pair,view,axis:fields.axis,from:degrees('開始 °',-45),to:degrees('終了 °',45)},
    ({a,b,view:[v],from,to,axis})=>{
      const x=axis==='pitch'?v.pitch:axis==='cycle'?v.yaw:Math.abs(v.yaw);
      const inside=from<=to?x>=from&&x<=to:x>=from||x<=to;
      return inside?a:b;
    },'範囲内はA、範囲外はB。輪郭数の違う絵にも使えます。一周の方位は−180〜180°で、開始が終了より大きい場合は背面をまたぎます。')
};
