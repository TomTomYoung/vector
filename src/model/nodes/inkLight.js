import {assert,category,choices,color,colorMix,count,geometry,lerp,limit,number,port,resample,sequence,wholePath} from './kit.js';
import {sample,sweep} from './lines.js';
import {sampleSurface,surface} from './surfaces.js';
import {direction,light,strength,specular,rim} from './lighting.js';
import {ringsOf,maskOf,setMask} from './contours.js';
import {unit,series} from './series.js';

const inspect=category('線上の照明','series'),profile=category('光と筆圧','series');
const brush=category('光で描く線');
const steps=count('標本数',65,513,3);
const guide={geometry,surface,count:steps},lit={...guide,light};
const response=number('反応の指数',1,.01,32);
const percent=(label,v)=>number(label+' %',v,0,100);
const source=port('明るさ','series'),colors=port('色列','colors');
const ink=color('照明色','#fff3cf');
const control=choices('光の基準',{diffuse:'面の向き',edge:'線の左側',reverse:'線の右側',rim:'縁の光',shine:'光沢'},'diffuse');
function openLine(s){
  assert(!ringsOf(s.points),'複合輪郭は「輪郭を取り出す」で1本ずつにしてください。');
  if(!s.closed)return s;
  const points=wholePath(s);
  if(maskOf(s.points))setMask(points,maskOf(s.points));
  return {...s,closed:false,points};
}
// Include the seam of a closed path twice, once at each end of the profile.
function along(p,mode){
  assert(p.geometry.length===1,'測定する線を1本だけ接続してください。');
  const ps=resample(openLine(p.geometry[0]),p.count);
  const loop=Math.hypot(ps[0].x-ps.at(-1).x,ps[0].y-ps.at(-1).y)<1e-7;
  return ps.map((v,i)=>{
    const {normal,z}=sampleSurface(p.surface[0],v);
    if(mode==='z')return z;
    if(mode==='slope')return 1-unit(normal.z);
    const l=direction(p.light[0],v,z);
    if(mode==='edge'||mode==='reverse'){
      const a=ps[i-1]??(loop?ps.at(-2):v),b=ps[i+1]??(loop?ps[1]:v);
      const x=b.x-a.x,y=b.y-a.y;
      const side=(y*l.x-x*l.y)/(Math.hypot(x,y)||1);
      return Math.max(0,mode==='edge'?side:-side)*l.power;
    }
    if(mode==='shine')return specular(normal,l,p.gloss??32);
    if(mode==='rim')return rim(normal,l,p.power??1);
    return strength(normal,l);
  });
}
function tint(c,t,lightColor,amount){return colorMix(c,lightColor,unit(t)*amount/100);}
function paint(p,tracked){
  const count=tracked?Math.max(p.count,p.left.length,p.right.length,p.colors.length,p.alpha.length):p.count;
  limit(p.geometry.reduce((n,s)=>n+s.points.length+count,0),2048);
  return p.geometry.map(original=>{
    const geometry=[openLine(original)];
    const values=along({...p,geometry,count},p.mode).map(v=>unit(v)**p.gamma);
    const left=[],right=[],colors=[],alpha=[];
    for(const [i,t] of values.entries()){
      const f=i/(values.length-1),width=lerp(p.shadow,p.bright,t);
      const opacity=lerp(p.darkAlpha,p.litAlpha,t)/100;
      if(tracked){
        left.push(width*sample(p.left,f));right.push(width*sample(p.right,f));
        colors.push(tint(sample(p.colors,f,colorMix),t,p.ink,p.tint));
        alpha.push(opacity*sample(p.alpha,f));
      }else{
        left.push(width/2);right.push(width/2);
        colors.push(colorMix(p.dark,p.ink,t));alpha.push(opacity);
      }
    }
    return sweep({geometry,left,right,colors,alpha,scale:1,opacity:100})[0];
  });
}
const shading={...lit,mode:control,gamma:response,darkAlpha:percent('影側の濃度',100),litAlpha:percent('光側の濃度',58)};
export const inkLightNodes={
  lightAlong:inspect('線上の拡散光',lit,p=>along(p,'diffuse'),'線を等距離で標本化し、補助立体の法線と光源から拡散光を求めます。'),
  glintAlong:inspect('線上の光沢',{...lit,gloss:number('光沢の指数',32,1,512)},p=>along(p,'shine'),
    '線が反射の中心を通る位置で値が高くなります。光沢の指数で広がりを調整します。'),
  rimAlong:inspect('線上の縁の光',{...lit,power:number('縁の指数',1,.01,32)},p=>along(p,'rim'),
    '光が当たる縁を数列にします。内側の線より輪郭を強調できます。'),
  edgeAlong:inspect('線の左右からの光',{...lit,side:choices('向き',{edge:'左から',reverse:'右から'},'edge')},p=>along(p,p.side),
    '線の進行方向から見た左右の法線と光源方向で明るさを求めます。点光源の距離には立体の奥行きを使います。'),
  depthAlong:inspect('線上の奥行き',guide,p=>along(p,'z'),'立体の手前側のZを線に沿って読み取ります。'),
  slopeAlong:inspect('線上の面の傾き',guide,p=>along(p,'slope'),'正面を向く部分が0、横を向く縁が1です。視線に対する面の傾きで線幅を変えられます。'),
  lightResponse:profile('明暗から強弱を作る',{source,dark:number('影側',9),bright:number('光側',1),gamma:response},
    p=>p.source.map(v=>lerp(p.dark,p.bright,unit(v)**p.gamma)),'明るさを0〜1に収め、反応の指数を適用して影側と光側の値を補間します。'),
  pressureMod:profile('筆圧に強弱を掛ける',{series,weight:port('倍率の列','series')},p=>{
    const n=Math.max(p.series.length,p.weight.length);
    return sequence(n,i=>{const f=i/Math.max(1,n-1);return sample(p.series,f)*sample(p.weight,f);});
  },'長さが違う2列を始点から終点まで補間して掛けます。元の入り抜きと光の変化を重ねられます。'),
  tintByLight:category('光と筆圧','colors')('光に合わせて色を混ぜる',{colors,source,ink,amount:percent('色の強さ',75)},p=>{
    const n=Math.max(p.source.length,p.colors.length);
    return sequence(n,i=>{
      const f=i/Math.max(1,n-1);
      return tint(sample(p.colors,f,colorMix),sample(p.source,f),p.ink,p.amount);
    });
  },'明るい位置ほど照明色を強く混ぜます。元の色列と明るさの列は別の長さでも使えます。'),
  litStroke:brush('光で線幅と色を変える',{...shading,shadow:number('影側の幅',9,0,1000),bright:number('光側の幅',1,0,1000),
    dark:color('影側の色','#18234d'),ink},p=>paint(p,false),
    '面や線の向きで幅、濃度、色を一緒に変えます。開いた線、閉じた輪郭、複数の線を使えます。'),
  relightStroke:brush('筆圧を残して照らす',{...shading,left:port('左幅の列','series'),right:port('右幅の列','series'),colors,
    alpha:port('濃度の列','series'),shadow:number('影側の倍率',1.3,0,100),bright:number('光側の倍率',.45,0,100),
    ink,tint:percent('色の強さ',52)},p=>paint(p,true),
    '左右の幅と濃度に光に応じた倍率を掛け、元の色列に照明色を混ぜます。画像から推定した標本も使えます。')
};
