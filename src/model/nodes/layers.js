import {category,choices,number,port,color,geometry,pair,assert,graphLimits} from './kit.js';
import {blendNames} from './colors.js';
import {wrappers,bandsOf} from './contours.js';

const makeMask=category('マスク','mask'),draw=category('レイヤー合成');
const mask=port('マスク','mask');
const percent=(label,v)=>number(label,v,0,100);
export const wrap=(shapes,frame)=>shapes.map(s=>({...s,[wrappers]:[frame,...s[wrappers]??[]]}));
export const layerModes={normal:'normal',multiply:'multiply',screen:'screen',overlay:'overlay',softLight:'soft-light',
  hardLight:'hard-light',add:'plus-lighter',dodge:'color-dodge',burn:'color-burn',darken:'darken',lighten:'lighten',
  difference:'difference',hue:'hue',saturation:'saturation',color:'color',luminosity:'luminosity'};
const modes=Object.fromEntries(Object.keys(layerModes).map(key=>[key,blendNames[key]]));
function source(p,channel){
  assert(!p.geometry.some(s=>s[wrappers]?.some(f=>f.mask)),'マスクの素材には「マスクを適用」より前の図形を使ってください。');
  return [{...p,channel}];
}
function modify(list,step){
  assert(list.length<=12,'マスクへの加工は12回までです。');
  return [...list,step];
}

// Bound the renderer's expanded workload, including shared shapes repeated
// through arrays or used by several masks. No implicit bitmap snapshots.
export function checkLayers(shapes){
  let vertices=0,bands=0,groups=0;
  const active=[];
  for(const shape of shapes){
    bands+=bandsOf(shape)?.length??0;
    const frames=shape[wrappers]??[];
    let i=0;
    while(i<frames.length&&frames[i]===active[i])i++;
    active.length=i;
    for(;i<frames.length;i++){
      const frame=frames[i];
      active.push(frame);groups++;
      if(frame.mask)for(const s of frame.mask[0].geometry){
        vertices+=s.points.length;bands+=bandsOf(s)?.length??0;
        groups+=s[wrappers]?.length??0;
      }
    }
    assert(vertices<=graphLimits.compound&&bands<=8192&&groups<=2048,'合成する図形が多すぎます。複製数か分割数を減らしてください。');
  }
}
export const layerNodes={
  alphaMask:makeMask('透明度からマスク',{geometry},p=>source(p,'alpha'),
    '重ねた結果の不透明度を使います。完全に透明なら隠れ、不透明なら見えます。'),
  lumaMask:makeMask('明るさからマスク',{geometry},p=>source(p,'luma'),
    '明るい部分ほど強く見せます。元の不透明度も反映します。'),
  rangeMask:makeMask('色域からマスク',{geometry,ink:color('基準色','#326fc5'),tolerance:number('RGB許容差',36,0,255,true)},
    p=>source(p,'range'),'RGB各成分が基準色の許容差内にある部分を残します。許容差は0〜255です。'),
  invertMask:makeMask('マスクを反転',{mask},p=>modify(p.mask,{op:'invert'}),
    '見える部分と隠れる部分を入れ替えます。素材の外側も反転します。'),
  blurMask:makeMask('マスクをぼかす',{mask,sigma:number('ぼかし幅',6,0,100)},p=>modify(p.mask,{op:'blur',sigma:p.sigma}),
    '図面の単位でガウスぼかしの標準偏差を指定します。'),
  morphMask:makeMask('マスクの膨張・収縮',{mask,mode:choices('操作',{dilate:'膨張',erode:'収縮'},'dilate'),
    radius:number('半径',4,0,100)},p=>modify(p.mask,{op:p.mode,radius:p.radius}),
    '膨張は見える部分を広げ、収縮は狭めます。ぼかしとは接続順で結果が変わります。'),
  applyMask:draw('マスクを適用',{geometry,mask},p=>wrap(p.geometry,{mask:p.mask}),
    'マスクを入力した図形全体に掛けます。マスク素材は出力図形に含みません。'),
  blendLayers:draw('レイヤーを合成',{...pair,mode:choices('方法',modes,'multiply'),amount:percent('上の濃度 %',100)},p=>{
    const top=wrap(p.b,{blend:layerModes[p.mode],opacity:p.amount/100});
    return wrap([...p.a,...top],{isolate:true});
  },'Aの上にBを重ね、重なる部分に合成モードを適用します。2層を外部から分離し、Bの濃度を一度だけ掛けます。')
};
