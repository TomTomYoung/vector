import {assert,category,color,geometry,number,choices,deg} from './kit.js';
import {blend,hex,rgb} from './colors.js';
import {wrap} from './layers.js';
import {linear} from './portrait/brush.js';
import {unit} from './series.js';

const extract=category('色の逆算','color'),measure=category('色の逆算','number'),draw=category('下塗りと補正');
const base=color('下地の色','#92bae0'),target=color('仕上がり色','#43629d');
const tone=color('重ねる色','#244276');
const mode=choices('合成方法',{normal:'通常',multiply:'乗算',screen:'スクリーン'},'multiply');
const amount=number('強さ %',100,0,100);
const diff=(name,n)=>number(name,n,-255,255);

// All inverses operate in the same 8-bit sRGB channels as the layer editor.
// With a zero coefficient every top value gives the same result; use neutral.
export function inverseColor(a,b,mode){
  return hex(b.map((v,i)=>{
    const x=a[i];
    if(mode==='multiply')return x?255*v/x:255;
    if(mode==='screen')return x===255?0:255*(v-x)/(255-x);
    return v;
  }));
}
function alphaFit(p){
  const a=rgb(p.base),b=rgb(blend({a:p.base,b:p.tone,mode:p.mode,amount:100})),t=rgb(p.target);
  let dot=0,sq=0;
  for(let i=0;i<3;i++){
    const d=b[i]-a[i];dot+=(t[i]-a[i])*d;sq+=d*d;
  }
  return sq?100*unit(dot/sq):0;
}
function gradient(p){
  const x=Math.cos(p.angle*deg),y=Math.sin(p.angle*deg);
  const k=(Math.abs(x)+Math.abs(y))*.5;
  return p.geometry.map(s=>{
    assert(s.closed&&typeof s.fill==='string'&&s.fill!=='none','単色で塗った閉じた図形を接続してください。');
    const base=rgb(s.fill),delta=[p.r,p.g,p.b];
    const end=sign=>hex(base.map((v,i)=>v+sign*delta[i]*p.amount/200));
    const fill=linear([end(-1),end(1)],.5-k*x,.5-k*y,.5+k*x,.5+k*y);
    return {...s,fill};
  });
}
export const paintNodes={
  recoverMultiply:extract('影の乗算色を逆算',{base,target},p=>inverseColor(rgb(p.base),rgb(p.target),'multiply'),
    '不透明な下地に乗算して仕上がり色に近づく色です。下地より明るい成分は白に制限します。'),
  recoverScreen:extract('光のスクリーン色を逆算',{base,target},p=>inverseColor(rgb(p.base),rgb(p.target),'screen'),
    '不透明な下地にスクリーン合成して仕上がり色に近づく色です。下地より暗い成分は黒に制限します。'),
  recoverOpacity:measure('重ねる濃度を逆算',{base,target,tone,mode},alphaFit,
    '仕上がりとのRGBの二乗誤差が最小になる濃度を0〜100で返します。重ねても変化しない場合は0です。'),
  blendError:measure('合成後の色差',{base,target,tone,mode,amount},p=>{
    const result=rgb(blend({a:p.base,b:p.tone,mode:p.mode,amount:p.amount}));
    return Math.hypot(...rgb(p.target).map((v,i)=>v-result[i]))/Math.sqrt(3);
  },'仕上がり色と合成結果のRGBの二乗平均平方根誤差を0〜255で示します。'),
  matchTint:extract('基準色からの差を移す',{base,target,ink:color('新しい下地','#ef8b66'),amount},p=>{
    const a=rgb(p.base),b=rgb(p.target);
    return hex(rgb(p.ink).map((v,i)=>v+(b[i]-a[i])*p.amount/100));
  },'元の下地と仕上がりの成分差を新しい下地に加えます。色の偏りを別の配色に移せます。'),
  slopeFill:draw('下塗りに色の傾きを付ける',{geometry,angle:number('方向 °',90),r:diff('赤の差',-62),
    g:diff('緑の差',-49),b:diff('青の差',-35),amount},gradient,
    '下地を中央色とし、外接枠の中で始点から終点までのRGB差を指定します。強さ0で下塗りの色に戻ります。'),
  layerStrength:draw('合成全体の濃度',{geometry,amount},p=>wrap(p.geometry,{blend:'normal',opacity:p.amount/100,isolate:true}),
    '重なった絵を一つにまとめてから濃度を変えます。重なりごとの濃度の重複を防ぎます。')
};
