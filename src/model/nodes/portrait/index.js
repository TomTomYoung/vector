import {node,category,port,center,color,count,choices,number,seed,geometry,points,assert,randomSequence,
  deg} from '../kit.js';
import {brush,linear,radial,stop,soft} from './brush.js';
import {palette,lock} from './locks.js';
import {backHair,foreHair} from './hair.js';
import {costume} from './costume.js';
import {face} from './face.js';
import {eyes,singleEye} from './eyes.js';

const pose=port('人物','portrait');
const percent=(label,x)=>number(label,x,0,100);
const hair=color('髪色','#6899e0'),skin=color('肌色','#ffdacb');
const gloss=percent('髪の艶 %',95),fibers=count('細い毛の本数',3,4,0);
const eyeSettings={iris:color('虹彩','#13dcfb'),size:number('目の倍率',1,.7,1.12),
  opening:percent('目の開き %',100),gaze:number('視線 X',0,-14,14),lookY:number('視線 Y',0,-8,8),
  shine:percent('瞳の光 %',98),brow:number('眉の高さ',0,-16,16)};
const art=category('イラスト');
const width=number('太さ',18,.01,1000);
const part=(label,fields,fn,help)=>node('人物作画',label,'geometry',{pose,...fields},
  v=>v.pose.flatMap(p=>fn(p,v)),help);
const faceAngles={sheet:'3方向',front:'正面',quarter:'斜め',side:'横顔'};
const viewIndex={front:0,quarter:1,side:2};
function poses(v){
  const views=v.view==='sheet'?[0,1,2]:[viewIndex[v.view]];
  const scale=v.height/800;
  return views.map((view,i)=>({
    x:v.x+(i-(views.length-1)/2)*(580+v.gap)*scale,y:v.y,view,scale,flip:v.flip==='right',
    hair:v.hair,skin:v.skin
  }));
}
function four(pts){
  assert(pts.length>=4,'始点、2つの制御点、終点の4点が必要です。');
  return pts.slice(0,4).flatMap(v=>[v.x,v.y]);
}
const absolute={x:290,y:440,scale:1,flip:false};
const fillFields={geometry,mode:choices('種類',{linear:'線形',radial:'放射状'},'linear'),
  start:color('開始色','#223674'),middle:color('中間色','#70a2f1'),end:color('終了色','#dcffff'),
  offset:number('中間点 %',54,1,99),angle:number('角度 °',90)};
export const illustration={
  portrait:node('人物作画','人物の設定','portrait',{
    view:choices('表示',faceAngles,'sheet'),flip:choices('向き',{left:'左向き',right:'右向き'},'left'),
    hair,skin,...center,height:number('人物の高さ',340,1,10000),gap:number('間隔',4,-80,400)
  },poses,'赤紫の端子を各パーツに分岐すると、顔の向き・寸法・髪色・肌色を共有できます。高さは作図単位、間隔は原寸での追加幅です。'),
  hairBack:part('後ろ髪',{length:number('襟足の長さ',0,-24,45),seed},backHair,'襟足の長さと毛先のばらつきを調整します。'),
  costume:part('首とハイネック',{fabric:color('服の色','#9da7c7')},costume,'首に顎の影を落とし、襟と肩の折り目を重ねます。'),
  face:part('輪郭・耳・表情',{chin:number('顎の長さ',0,-15,16),smile:number('口角',6,-8,15),
    open:number('口の開き',0,0,28),blush:percent('頬の赤み %',33)},face,'口角は正で笑顔、負で下がります。顔の向きに応じて鼻、耳、顎の輪郭が変わります。'),
  eyes:part('目・まつ毛・眉',eyeSettings,eyes,'まぶたで虹彩を切り抜きます。開きを0にすると目を閉じます。'),
  bangs:part('前髪と横髪',{bangs:number('前髪の長さ',0,-30,30),sweep:number('流す方向',0,-23,23),
    tips:number('横髪の長さ',0,-30,32),gloss,fibers,sprout:percent('跳ね毛 %',100),seed},foreHair,
    '毛束をベジェ曲線で囲み、曲線の間に毛流れと反射を作ります。シードで艶の形を変えられます。'),
  compose:art('5層を重ねる',{back:port('奥'),lower:port('奥から2層目'),mid:port('中央'),upper:port('手前から2層目'),top:port('手前')},
    p=>[...p.back,...p.lower,...p.mid,...p.upper,...p.top],'上の入力から順に重ねます。人物以外の図形にも使えます。'),
  shadedFill:art('グラデーション塗り',fillFields,v=>{
    const c=Math.cos(v.angle*deg)/2,s=Math.sin(v.angle*deg)/2;
    const colors=[v.start,stop(v.offset/100,v.middle),v.end];
    const fill=v.mode==='linear'?linear(colors,.5-c,.5-s,.5+c,.5+s):radial(colors);
    assert(v.geometry.some(a=>a.closed),'閉じた輪郭を入力してください。');
    return v.geometry.map(a=>a.closed?{...a,fill,opacity:1}:a);
  },'1つの輪郭内で色を連続的に変化させます。開いた線はそのまま通します。'),
  glow:art('ぼかし光',{...center,rx:number('横半径',110,.1),ry:number('縦半径',42,.1),color:color('光の色','#f8bd82'),
    opacity:percent('濃度 %',85)},v=>{
    const b=brush(absolute);b.dot(v.x,v.y,v.rx,v.ry,soft(v.color),v.opacity/100);return b.items;
  }),
  penStroke:art('入り抜きの線',{points,width,ink:color('インク','#171934')},v=>{
    const b=brush(absolute);b.blade(four(v.points),v.width,v.ink);return b.items;
  },'先頭4点で3次ベジェを作ります。途中が太く両端が尖る線で、まつ毛や眉などに使えます。'),
  hairLock:art('ベジェの毛束',{points,width:number('太さ',65,.1,3000),hair,gloss,fibers,seed},v=>{
    const c=four(v.points),b=brush(absolute);
    const [x,y,a,d,e,f,u,w]=c,len=Math.hypot(u-x,w-y);
    assert(len>1e-6,'毛束の根元と先端を離してください。');
    const dx=(w-y)*v.width*.67/len,dy=(x-u)*v.width*.67/len;
    lock(b,palette(v.hair),[x,y,u,w,a+dx,d+dy,e+dx,f+dy,a-dx,d-dy,e-dx,f-dy,.83,.31],
      randomSequence(v.seed),v.gloss/100,v.fibers);
    return b.items;
  },'点群の先頭4点を根元・制御点・制御点・毛先として、独立した毛束を描きます。'),
  singleEye:art('片目を描く',{...center,width:number('基準幅',205,1,5000),side:choices('左右',{left:'左側',right:'右側'},'right'),...eyeSettings},
    v=>singleEye({...absolute,x:v.x,y:v.y,scale:v.width/100,flip:v.side==='left',skin:'#ffdacb',hair:'#6899e0',view:0},v),
    '単独で目と眉を描きます。「人物の設定」を使わずに配置できます。')
};
export const portraits={portrait:'青い髪の3方向',headFront:'正面の表情',headTurn:'斜めの表情',headSide:'横顔'};
export function fittedHeight(view,width,height){
  return Math.max(1,Math.min(10000,.917*Math.min(width*800/(view==='sheet'?1752:584),height)));
}
export function portraitExample(name,add,x,y,width,height){
  const view={portrait:'sheet',headFront:'front',headTurn:'quarter',headSide:'side'}[name];
  add('portrait','pose',0,425,{x,y,view,height:fittedHeight(view,width,height)});
  const input={pose:'pose'};
  add('hairBack','back',268,0,{seed:37},input);
  add('costume','shirt',268,195,{},input);
  add('face','face',268,349,{},input);
  add('eyes','eyes',268,606,{},input);
  add('bangs','hair',268,963,{seed:37},input);
  add('compose','layers',536,490,{},{back:'back',lower:'shirt',mid:'face',upper:'eyes',top:'hair'});
  add('output','end',799,551,{},{geometry:'layers'});
}
