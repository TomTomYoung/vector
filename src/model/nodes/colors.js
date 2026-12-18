import {category,number,count,choices,geometry,port,color,colorMix,lerp,deg,assert} from './kit.js';
import {series,unit} from './series.js';
import {linear,radial,stop} from './portrait/brush.js';

const colorNode=category('色の演算','color');
const measure=category('色の演算','number');
const ink=color('色','#326fc5');
const palette=port('パレット','palette'),colors=port('色列','colors');
const percent=(label,n)=>number(label,n,0,100);
const pair={a:color('色 A','#154182'),b:color('色 B','#a2f5ff')};
const channel=(label,n)=>number(label,n,0,255);
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
const hex=values=>'#'+values.map(v=>Math.round(Math.min(255,Math.max(0,v))).toString(16).padStart(2,'0')).join('');
const wrap=h=>(h%360+360)%360;

function hsv(color){
  const [r,g,b]=rgb(color).map(v=>v/255);
  const v=Math.max(r,g,b),span=v-Math.min(r,g,b);
  const h=!span?0:v===r?(g-b)/span:v===g?(b-r)/span+2:(r-g)/span+4;
  return {h:wrap(h*60),s:v?span/v*100:0,v:v*100};
}
function fromHSV(h,s,v){
  const sector=wrap(h)/60,c=v/100*s/100,x=c*(1-Math.abs(sector%2-1));
  return hex([[c,x,0],[x,c,0],[0,c,x],[0,x,c],[x,0,c],[c,0,x]][Math.floor(sector)].map(a=>(a+v/100-c)*255));
}

const modes={
  normal:(a,b)=>b,multiply:(a,b)=>a*b,screen:(a,b)=>1-(1-a)*(1-b),
  overlay:(a,b)=>a<=.5?2*a*b:1-2*(1-a)*(1-b),
  add:(a,b)=>Math.min(1,a+b),subtract:(a,b)=>Math.max(0,a-b),
  darken:Math.min,lighten:Math.max,difference:(a,b)=>Math.abs(a-b)
};
function blend(p){
  const top=rgb(p.b);
  return hex(rgb(p.a).map((a,i)=>lerp(a,255*modes[p.mode](a/255,top[i]/255),p.amount/100)));
}
function sample(stops,t){
  t=unit(t);
  const i=stops.findIndex(s=>s.at>=t);
  if(i===0)return stops[0].color;
  const a=stops[i-1],b=stops[i];
  return colorMix(a.color,b.color,(t-a.at)/(b.at-a.at));
}
const index=count('番号',1,32768);
export const colorNodes={
  solidColor:colorNode('色定数',{ink},p=>p.ink,'この1色を複数の線色や塗り色の端子へ分岐できます。'),
  rgbColor:colorNode('RGB合成',{r:channel('赤',50),g:channel('緑',111),b:channel('青',197)},p=>hex([p.r,p.g,p.b]),
    '0〜255の3成分を整数に丸めます。'),
  hsvColor:colorNode('HSV合成',{h:number('色相 °',215),s:percent('彩度 %',75),v:percent('明度 %',80)},p=>fromHSV(p.h,p.s,p.v),
    '色相は360°ごとに繰り返します。'),
  colorChannel:measure('色の成分を取得',{ink,channel:choices('成分',{r:'赤',g:'緑',b:'青',h:'色相 °',s:'彩度 %',v:'明度 %'},'h')},p=>{
    const i=['r','g','b'].indexOf(p.channel);
    return i<0?hsv(p.ink)[p.channel]:rgb(p.ink)[i];
  },'RGBは0〜255、彩度と明度は0〜100。無彩色の色相は0°です。'),
  adjustColor:colorNode('色相・彩度・明度',{ink,h:number('色相差 °',0),s:number('彩度差',0,-100,100),v:number('明度差',-20,-100,100)},p=>{
    const {h,s,v}=hsv(p.ink);
    return fromHSV(h+p.h,unit((s+p.s)/100)*100,unit((v+p.v)/100)*100);
  },'HSVの値に加算します。色相差を180°にすると反対側の色相になります。'),
  blendColor:colorNode('2色の合成',{...pair,mode:choices('方法',{normal:'通常',multiply:'乗算',screen:'スクリーン',overlay:'オーバーレイ',
    add:'加算',subtract:'減算',darken:'比較暗',lighten:'比較明',difference:'差の絶対値'},'normal'),amount:percent('強さ %',50)},blend,
    'Aを下、Bを上としてRGB成分を合成し、強さでAから合成色まで補間します。'),
  colorDistance:measure('RGB色差',pair,p=>{
    const b=rgb(p.b);
    return Math.hypot(...rgb(p.a).map((a,i)=>a-b[i]));
  },'8ビットRGB空間で測った2色の直線距離です。'),
  palette3:category('配色','palette')('3色パレット',{start:color('開始色','#112754'),middle:color('中間色','#3d8ccf'),
    end:color('終了色','#b6fff8'),at:number('中間点 %',50,1,99)},p=>[stop(0,p.start),stop(p.at/100,p.middle),stop(1,p.end)],
    '3色と中間色の位置を一組にし、複数の面や線で共有します。'),
  rampColor:category('配色','color')('パレットから1色',{palette,t:number('位置',.5)},p=>sample(p.palette,p.t),
    '0〜1の位置でRGBを補間します。範囲外は最寄りの端の色です。'),
  rampColors:category('配色','colors')('カラーランプ',{palette,series},p=>p.series.map(t=>sample(p.palette,t)),
    '数列の各値を0〜1に収め、パレットに沿って色列へ変換します。'),
  colorAt:category('配色','color')('色列から1色',{colors,index},p=>{
    assert(p.index<=p.colors.length,'色列の個数以内の番号を指定してください。');
    return p.colors[p.index-1];
  },'先頭を1として番号を指定します。'),
  applyColors:category('配色')('色列で着色',{geometry,colors,target:choices('対象',{fill:'塗り',stroke:'線',both:'両方'},'fill')},p=>
    p.geometry.map((s,i)=>{
      const c=p.colors[i%p.colors.length];
      return {...s,fill:p.target!=='stroke'&&s.closed?c:s.fill,stroke:p.target!=='fill'?c:s.stroke};
    }),'図形の順に色を割り当てます。短い色列は繰り返し、元の線幅と濃度は保ちます。'),
  paletteFill:category('配色')('パレットで面を塗る',{geometry,palette,mode:choices('種類',{linear:'線形',radial:'放射'},'linear'),
    angle:number('角度 °',90),opacity:percent('濃度 %',100)},p=>{
    const dx=Math.cos(p.angle*deg)/2,dy=Math.sin(p.angle*deg)/2;
    const fill=p.mode==='radial'?radial(p.palette):linear(p.palette,.5-dx,.5-dy,.5+dx,.5+dy);
    return p.geometry.map(s=>s.closed?{...s,fill,opacity:p.opacity/100}:s);
  },'閉じた面をSVGのグラデーションで塗ります。角度は線形のときに使います。')
};
