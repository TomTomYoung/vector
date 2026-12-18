import {category,choices,points,geometry,port,number,center,count,color,shape,assert,deg} from './kit.js';
import {unit} from './series.js';
import {normalize,sampleSurface,projectShadow,surface} from './surfaces.js';
import {grid,maskedField} from './curveFields.js';

const lamp=category('光源','light'),measure=category('陰影の計算','series'),draw=category('陰影の描画');
export const light=port('光源','light');
const sample={points,surface,light};
const percent=(name,n,max=100)=>number(name+' %',n,0,max);
const energy=percent('強さ',100,500);
const gloss=number('光沢の指数',36,1,512);
const ambient=percent('環境光',14);
const steps=count('明暗の段階',3,16,2);
const bias=number('境界の調整',0,-1,1);
const modes=choices('塗り方',{smooth:'滑らか',cell:'セル塗り',specular:'光沢だけ',rim:'縁の光だけ'},'smooth');
export function direction(l,v,z){
  if(l.kind==='sun')return l;
  const x=l.x-v.x,y=l.y-v.y,d=l.z-z;
  return {...normalize(x,y,d),power:l.power/(1+(x*x+y*y+d*d)/(l.range*l.range))};
}
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
export function strength(n,l){
  return Math.max(0,dot(n,l))*l.power;
}
export function specular(n,l,exponent){
  if(dot(n,l)<=0||l.z<=-1)return 0;
  const h=normalize(l.x,l.y,l.z+1);
  return Math.pow(unit(dot(n,h)),exponent)*l.power;
}
export function rim(n,l,power){
  return (1-unit(n.z))**power*strength(n,l);
}
const quantize=(v,n,b)=>Math.round(unit(v+b)*(n-1))/(n-1);
function illuminate(ps,p,fn){
  const s=p.surface[0],l=p.light[0];
  return ps.map(v=>{
    const h=sampleSurface(s,v);
    return fn(h.normal,direction(l,v,h.z));
  });
}
function shade(p){
  assert(p.geometry.every(s=>s.closed),'塗る範囲に閉じた図形を接続してください。');
  const ps=grid(p);
  const values=illuminate(ps,p,(n,l)=>{
    if(p.mode==='rim')return rim(n,l,2);
    const highlight=specular(n,l,p.gloss);
    if(p.mode==='specular')return highlight;
    const v=unit(p.ambient/100+(1-p.ambient/100)*strength(n,l)+p.shine/100*highlight);
    // maskedField thresholds interpolated values. Keep sub-cell crossings smooth.
    return p.mode==='cell'?v+p.bias:v;
  });
  return maskedField({...p,from:0,to:1,levels:p.mode==='cell'?p.steps:p.levels},ps,values);
}
export const lightingNodes={
  sunLight:lamp('平行光源',{azimuth:number('方位角 °',-135),elevation:number('仰角 °',42,-90,90),energy},p=>{
    const a=p.azimuth*deg,e=p.elevation*deg;
    return [{kind:'sun',x:Math.cos(a)*Math.cos(e),y:Math.sin(a)*Math.cos(e),z:Math.sin(e),power:p.energy/100}];
  },'光源の方位角は右0°、上−90°、左180°です。仰角90°で正面から照らします。'),
  pointLight:lamp('点光源',{...center,z:number('光源 Z',400),range:number('半減距離',450,.01,1e5),energy},
    p=>[{kind:'point',x:p.x,y:p.y,z:p.z,range:p.range,power:p.energy/100}],
    '図面のX・Yと手前への高さZで位置を決めます。半減距離の位置で強さが半分になります。'),
  diffuseLight:measure('拡散光の強さ',{...sample,ambient},p=>illuminate(p.points,p,(n,l)=>p.ambient/100+(1-p.ambient/100)*strength(n,l)),
    '法線と光源方向の内積の正の部分に光の強さと環境光を反映します。'),
  specularLight:measure('光沢の強さ',{...sample,gloss},p=>illuminate(p.points,p,(n,l)=>specular(n,l,p.gloss)),
    '正面の視線と光源方向の中間を向くほど強く反射します。指数を上げると光沢が狭まります。'),
  rimLight:measure('縁の光の強さ',{...sample,power:number('縁の指数',2,.01,32)},
    p=>illuminate(p.points,p,(n,l)=>rim(n,l,p.power)),
    '光源に向いた側で、視線と法線が直角に近い部分を強調します。'),
  cellTone:measure('明暗を段階化',{series:port('明るさ','series'),steps,bias},
    p=>p.series.map(v=>quantize(v,p.steps,p.bias)),
    '明るさを0〜1の等間隔の段階に丸めます。境界の調整を上げると明部が広がります。'),
  shadeSurface:draw('立体に沿って塗る',{geometry,surface,light,palette:port('パレット','palette'),mode:modes,
    ambient,shine:percent('光沢',44,200),gloss,steps,bias,resolution:count('長辺の分割数',72,176,4),levels:count('色の段階',36,96,2)},shade,
    '補助立体で照明を計算し、指定した2D輪郭の中に塗ります。セル塗りでは明暗の段階と境界の調整、滑らかでは色の段階を使います。'),
  castShadow:draw('平面に落ちる影',{surface,light,floor:number('受け面 Z',0),ink:color('影の色','#243054'),opacity:percent('濃度',35)},p=>{
    const points=projectShadow(p.surface[0],p.light[0],p.floor);
    return [{...shape(points),fill:p.ink,stroke:'none',width:0,opacity:p.opacity/100}];
  },'立体表面の標本点を光の方向に投影し、凸包を影にします。光源は立体の上、受け面は下に置きます。')
};
