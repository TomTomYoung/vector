import {category,geometry,points,number,count,seed,choices,pair,randomSequence,deg,lerp,assert,allPoints,size} from './kit.js';
import {pointBounds} from '../polygons.js';
import {polylineLength,signedArea} from '../measurements.js';

const measure=category('計測','number'),math=category('数値を加工','number');
const value=number('値',12),ab={a:number('A',6),b:number('B',4)};
const low=number('下限',0),high=number('上限',100);
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const axis=choices('軸',{x:'X',y:'Y'},'x');
const condition=number('条件',1);
const tests={lt:(a,b)=>a<b,le:(a,b)=>a<=b,gt:(a,b)=>a>b,ge:(a,b)=>a>=b,eq:(a,b)=>a===b};
function indexed(p,i){
  assert(i<=p.points.length,'指定した番号の点がありません。');
  return p.points[i-1];
}
const twoPoints={points,i:count('点 A',1,32768),j:count('点 B',2,32768)};

export const parameters={
  pathLength:measure('輪郭の総延長',{geometry},p=>p.geometry.reduce((v,s)=>v+polylineLength(s),0)),
  area:measure('面積の合計',{geometry},p=>p.geometry.reduce((v,s)=>v+(s.closed?Math.abs(signedArea(s)):0),0),
    '閉じた輪郭ごとの面積の絶対値を合計します。重なりは各図形で数えます。'),
  shapeCount:measure('図形の数',{geometry},p=>p.geometry.length),
  vertexCount:measure('総頂点数',{geometry},p=>size(p.geometry)),
  dimensions:measure('外接枠の寸法',{geometry,axis},p=>pointBounds({points:allPoints(p.geometry)})[p.axis==='x'?'width':'height']),
  coordinate:measure('点の座標',{points,i:count('点番号',1,32768),axis},p=>indexed(p,p.i)[p.axis]),
  distance:measure('2点間の距離',twoPoints,p=>{
    const a=indexed(p,p.i),b=indexed(p,p.j);return Math.hypot(a.x-b.x,a.y-b.y);
  }),
  direction:measure('2点の方向角',twoPoints,p=>{
    const a=indexed(p,p.i),b=indexed(p,p.j);
    assert(a.x!==b.x||a.y!==b.y,'異なる位置の点を指定してください。');
    return Math.atan2(b.y-a.y,b.x-a.x)/deg;
  }),
  pi:math('円周率',{},()=>Math.PI),
  trig:math('三角関数',{angle:number('角度 °',30),fn:choices('関数',{sin:'sin',cos:'cos',tan:'tan'},'sin')},p=>{
    const a=p.angle*deg;
    assert(p.fn!=='tan'||Math.abs(Math.cos(a))>1e-12,'この角度ではtanを使えません。');
    return Math[p.fn](a);
  }),
  convertAngle:math('角度変換',{value,mode:choices('変換',{rad:'度 → rad',deg:'rad → 度'},'rad')},p=>p.mode==='rad'?p.value*deg:p.value/deg),
  pow:math('べき乗',{value,exponent:number('指数',2)},p=>{
    const v=p.value**p.exponent;
    assert(Number.isFinite(v),'実数の範囲で計算できません。');return v;
  }),
  absolute:math('絶対値',{value},p=>Math.abs(p.value)),
  remainder:math('剰余',{value,divisor:number('法',5)},p=>{
    assert(p.divisor!==0,'法に0は使えません。');
    const m=Math.abs(p.divisor),v=p.value%m;return v<0?v+m:v;
  }),
  round:math('丸め',{value,mode:choices('方式',{round:'四捨五入',floor:'切り下げ',ceil:'切り上げ',trunc:'整数部'},'round')},p=>Math[p.mode](p.value)),
  clamp:math('値を制限',{value,low,high},p=>{assert(p.low<=p.high,'上下限を確認してください。');return clamp(p.value,p.low,p.high);}),
  mapRange:math('範囲を変換',{value,from:number('入力始点',0),to:number('入力終点',100),a:number('出力始点',0),b:number('出力終点',1),
    mode:choices('範囲外',{clip:'端で止める',extend:'延長する'},'clip')},p=>{
    assert(p.from!==p.to,'入力の両端を異なる値にしてください。');
    const t=(p.value-p.from)/(p.to-p.from);return lerp(p.a,p.b,p.mode==='clip'?clamp(t,0,1):t);
  }),
  mix:math('数値を補間',{...ab,t:number('割合 %',50)},p=>lerp(p.a,p.b,p.t/100)),
  minMax:math('最小・最大',{...ab,mode:choices('選択',{min:'小さい方',max:'大きい方'},'min')},p=>Math[p.mode](p.a,p.b)),
  random:math('乱数',{low,high,seed},p=>{
    assert(p.low<=p.high,'上下限を確認してください。');
    return lerp(p.low,p.high,randomSequence(p.seed)());
  }),
  compare:math('比較',{...ab,op:choices('比較',{lt:'A < B',le:'A ≤ B',gt:'A > B',ge:'A ≥ B',eq:'A = B'},'gt')},
    p=>Number(tests[p.op](p.a,p.b)),'条件が成立すると1、それ以外は0を出力します。'),
  switchNumber:math('数値を選択',{condition,...ab},p=>p.condition?p.a:p.b,'条件が0ならB、0以外ならAを使います。'),
  switchGeometry:category('配置・合成')('図形を選択',{condition,...pair},p=>p.condition?p.a:p.b,'条件が0なら図形B、0以外なら図形Aを使います。両方の入力が必要です。')
};
