import {category,number,geometry,pair,choices,assert,tau,deg,mix,lerp} from './kit.js';
import {segmentsOf,rememberCurve,maskOf,ringsOf,bandsOf,wrappers} from './contours.js';
import {wrap} from './layers.js';

const scalar=category('時間と動き','number'),draw=category('時間と動き');
const t=number('時間 t（秒）',0,-1e6,1e6);
const gain=number('倍率',1),offset=number('加算',0);
export const defaultTimeline={duration:12,time:0,loop:true};
export function checkTimeline(s){
  assert(s&&typeof s==='object'&&!Array.isArray(s)&&Number.isFinite(s.duration)&&s.duration>=.1&&s.duration<=3600&&
    Number.isFinite(s.time)&&s.time>=0&&s.time<=s.duration&&typeof s.loop==='boolean','長さは0.1〜3600秒、時刻は再生範囲内で指定してください。');
}
export function advanceTime(s,delta){
  const value=s.time+delta;
  return s.loop?value%s.duration:Math.min(value,s.duration);
}

// Flat time/value pairs, with a hold before the first key and after the last.
// The cubic has zero velocity at each end, including stops and sharp reversals.
export function interpolateKeys(keys,time,mode){
  if(time<=keys[0])return keys[1];
  for(let i=2;i<keys.length;i+=2){
    if(time>=keys[i])continue;
    const u=(time-keys[i-2])/(keys[i]-keys[i-2]);
    return lerp(keys[i-1],keys[i+1],mode==='hold'?0:mode==='linear'?u:u*u*(3-2*u));
  }
  return keys.at(-1);
}

function blendPaths({a,b,amount}){
  assert(a.length===b.length,'同じ本数の輪郭を接続してください。');
  return a.map((s,i)=>{
    const other=b[i],A=s.points,B=other.points;
    assert(s.closed===other.closed&&A.length===B.length&&[s,other].every(c=>
      !c[wrappers]&&!maskOf(c.points)&&!ringsOf(c.points)&&!bandsOf(c)),
      '重ね合わせる前の、開閉・頂点数が同じ輪郭を使ってください。');
    const points=A.map((v,j)=>mix(v,B[j],amount));
    const left=segmentsOf(A),right=segmentsOf(B);
    if(left&&right&&left.length===right.length&&left.every((v,k)=>v.length===right[k].length)){
      rememberCurve(points,left.map((v,k)=>v.map((p,j)=>mix(p,right[k][j],amount))),s.closed);
    }
    return {...s,points};
  });
}

// This is a compositing operation. The coordinate systems for gradients,
// alpha masks and stroke bands all travel with their containing layer.
function pose(p){
  const c=Math.cos(p.angle*deg),s=Math.sin(p.angle*deg);
  const a=c*p.sx,b=s*p.sx,h=Math.tan(p.shear*deg);
  const u=(c*h-s)*p.sy,v=(s*h+c)*p.sy;
  return wrap(p.geometry,{matrix:[a,b,u,v,p.dx+p.cx-a*p.cx-u*p.cy,p.dy+p.cy-b*p.cx-v*p.cy]});
}
export const motionNodes={
  time:scalar('時間 t',{speed:number('倍率',1,-100,100),offset:number('開始秒',0)},(p,n,clock)=>clock.time*p.speed+p.offset,
    '再生位置を秒で出力します。倍率と開始秒を変えて、複数の動きに時間差をつけられます。'),
  oscillate:scalar('周期で揺らす',{t,period:number('周期 秒',3,.001,1e5),amplitude:number('振幅',1),phase:number('位相 °',0),
    harmonic:number('第2波の割合',0,-2,2),offset},p=>{
    const a=tau*p.t/p.period+p.phase*deg;
    return p.offset+p.amplitude*(Math.sin(a)+p.harmonic*Math.sin(2*a));
  },'時間 t を接続します。周期、振幅と位相で揺らし、第2波で往復の速さを変えます。'),
  keyframes:scalar('キーフレーム',{t,mode:choices('補間',{smooth:'緩急をつける',linear:'直線',hold:'保持'},'smooth'),gain,offset},
    (p,n)=>p.offset+p.gain*interpolateKeys(n.samples,p.t,p.mode),
    '秒と値を指定します。キーの前後は端の値を保ちます。補間後に倍率と加算を適用します。'),
  inputLevel:scalar('マイク音量',{fallback:number('オフ時の値',0,0,1),gain:number('感度',1,0,100),floor:number('しきい値',.025,0,1)},
    (p,n,clock)=>Math.min(1,p.gain*(clock.mic==null?p.fallback:Math.max(0,clock.mic-p.floor))),
    '再生バーでマイクをオンにした間だけ、端末内で測った音量を0〜1で出力します。オフの時は代わりの値を使います。'),
  blendPaths:draw('輪郭を補間',{...pair,amount:number('変化量',0,0,1)},blendPaths,
    '0で図形A、1で図形Bの形です。色と線はAを使います。同じ構成の連続ベジェパスでは制御点も補間します。'),
  layerPose:draw('支点で動かす',{geometry,cx:number('支点 X',0),cy:number('支点 Y',0),dx:number('移動 X',0),dy:number('移動 Y',0),
    angle:number('回転 °',0),shear:number('傾斜 °',0,-85,85),sx:number('倍率 X',1,-100,100),sy:number('倍率 Y',1,-100,100)},pose,
    '支点を固定して拡縮、横への傾斜、回転、移動を順に適用します。マスクと塗りを含む表示用の変形です。計測する座標は元のままです。')
};
