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
export const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
export const hex=values=>'#'+values.map(v=>Math.round(Math.min(255,Math.max(0,v))).toString(16).padStart(2,'0')).join('');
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

export const blendNames={normal:'通常',multiply:'乗算',screen:'スクリーン',overlay:'オーバーレイ',
  softLight:'ソフトライト',hardLight:'ハードライト',add:'加算',subtract:'減算',dodge:'覆い焼き',burn:'焼き込み',
  darken:'比較暗',lighten:'比較明',difference:'差の絶対値',hue:'色相',saturation:'彩度',color:'カラー',luminosity:'輝度'};

const lum=([r,g,b])=>.3*r+.59*g+.11*b;
const sat=c=>Math.max(...c)-Math.min(...c);
function setLum(c,l){
  const shift=l-lum(c),out=c.map(v=>v+shift);
  const lo=Math.min(...out),hi=Math.max(...out);
  if(lo<0)return out.map(v=>l+(v-l)*l/(l-lo));
  if(hi>1)return out.map(v=>l+(v-l)*(1-l)/(hi-l));
  return out;
}
function setSat(c,s){
  const spread=sat(c),lo=Math.min(...c);
  return c.map(v=>spread?(v-lo)*s/spread:0);
}
const nonSeparating={
  hue:(a,b)=>setLum(setSat(b,sat(a)),lum(a)),
  saturation:(a,b)=>setLum(setSat(a,sat(b)),lum(a)),
  color:(a,b)=>setLum(b,lum(a)),
  luminosity:(a,b)=>setLum(a,lum(b))
};
const modes={
  normal:(a,b)=>b,multiply:(a,b)=>a*b,screen:(a,b)=>1-(1-a)*(1-b),
  overlay:(a,b)=>a<=.5?2*a*b:1-2*(1-a)*(1-b),
  add:(a,b)=>Math.min(1,a+b),subtract:(a,b)=>Math.max(0,a-b),
  hardLight:(a,b)=>b<=.5?2*a*b:1-2*(1-a)*(1-b),
  softLight:(a,b)=>b<=.5?a-(1-2*b)*a*(1-a):a+(2*b-1)*((a<=.25?((16*a-12)*a+4)*a:Math.sqrt(a))-a),
  dodge:(a,b)=>!a?0:b===1?1:Math.min(1,a/(1-b)),
  burn:(a,b)=>a===1?1:!b?0:1-Math.min(1,(1-a)/b),
  darken:Math.min,lighten:Math.max,difference:(a,b)=>Math.abs(a-b)
};
export function blend(p){
  const top=rgb(p.b);
  if(Object.hasOwn(nonSeparating,p.mode)){
    const bottom=rgb(p.a),result=nonSeparating[p.mode](bottom.map(v=>v/255),top.map(v=>v/255));
    return hex(bottom.map((a,i)=>lerp(a,result[i]*255,p.amount/100)));
  }
  return hex(rgb(p.a).map((a,i)=>lerp(a,255*modes[p.mode](a/255,top[i]/255),p.amount/100)));
}
export function sample(stops,t,alpha=false){
  t=unit(t);
  const i=stops.findIndex(s=>s.at>=t);
  if(i===0)return alpha?stops[0].alpha:stops[0].color;
  const a=stops[i-1],b=stops[i];
  const ratio=(t-a.at)/(b.at-a.at);
  return alpha?lerp(a.alpha,b.alpha,ratio):colorMix(a.color,b.color,ratio);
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
  blendColor:colorNode('2色の合成',{...pair,mode:choices('方法',blendNames,'normal'),amount:percent('強さ %',50)},blend,
    'Aを下、Bを上として17通りの方法から選び、強さでAから合成色まで補間します。'),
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

const grad=category('多点グラデーション','palette');
export const gradientNodes={
  palette2:grad('両端の色と濃度',{...pair,alphaA:percent('開始濃度 %',100),alphaB:percent('終了濃度 %',0)},
    p=>[stop(0,p.a,p.alphaA/100),stop(1,p.b,p.alphaB/100)],'両端に色と濃度を配置します。途中の色は「色と濃度を挿入」で追加します。'),
  insertStop:grad('色と濃度を挿入',{palette,at:percent('位置 %',30),ink,alpha:percent('濃度 %',100)},p=>{
    const pos=p.at/100;
    const out=p.palette.filter(s=>Math.abs(s.at-pos)>1e-10);
    assert(out.length<12,'パレットは12点までです。既存の位置に重ねると置き換えられます。');
    return [...out,stop(pos,p.ink,p.alpha/100)].sort((a,b)=>a.at-b.at);
  },'色と不透明度を位置順に挿入します。同じ位置は置き換え、両端を含めて最大12点です。'),
  paletteFromColors:grad('色列からパレット',{colors},p=>{
    assert(p.colors.length>=2&&p.colors.length<=12,'色列の個数を2〜12にしてください。');
    return p.colors.map((c,i)=>stop(i/(p.colors.length-1),c));
  },'2〜12個の色を等間隔に配置します。'),
  stopOpacity:grad('各色の濃度',{palette,series},p=>p.palette.map((s,i)=>{
    const x=i/(p.palette.length-1)*(p.series.length-1);
    return stop(s.at,s.color,unit(lerp(p.series[Math.floor(x)],p.series[Math.ceil(x)],x%1)));
  }),'濃度の列を色数に合わせて補間します。0は透明、1は不透明です。'),
  rampOpacity:category('多点グラデーション','series')('濃度ランプ',{palette,series},p=>p.series.map(t=>sample(p.palette,t,true)),
    'カラーランプと同じ位置で不透明度を取り出します。色列と一緒に「線に沿って色と濃淡」へ渡せます。')
};
