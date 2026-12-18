import {category,geometry,graphLimits,port,count,number,choices,seed,randomSequence,
  sequence,color,assert,limit,lerp,mix} from './kit.js';
import {unit} from './series.js';
import {maskOf,setMask} from './contours.js';
import {stations,offset,sample,capacity,sweep} from './lines.js';

const stroke=category('線束と濃淡');
const percent=(name,value)=>number(name,value,0,100);
const span=(name,value)=>number(name,value,0,10000);
const widths=port('線幅の列','series'),alpha=port('濃度の列','series');
const settings={scale:number('幅倍率',1,0,1000),opacity:percent('全体濃度 %',100)};
const sampling={count:count('標本数',33,512,3),cycles:count('揺れの区間',6,128),seed};
function noise(random,n){
  const values=sequence(n+1,()=>random()*2-1);
  return t=>{
    const x=t*n,i=Math.min(n-1,Math.floor(x)),u=x-i;
    return lerp(values[i],values[i+1],u*u*(3-2*u));
  };
}
function replace(s,points){
  if(maskOf(s.points))setMask(points,maskOf(s.points));
  return {...s,points};
}
function bundle(p){
  const random=randomSequence(p.seed),copies=p.copies??1;
  limit(p.geometry.length*copies,graphLimits.shapes);
  capacity(p.geometry,[p.count],copies);
  return p.geometry.flatMap(s=>{
    const line=stations(s,[p.count]);
    return sequence(copies,i=>{
      const amount=copies===1?0:i/(copies-1)-.5;
      const wave=noise(random,p.cycles);
      return replace(s,line.map(v=>{
        // Two parabolas meet with zero slope at the widest/narrowest station.
        const t=v.t,spread=amount?lerp(p.middle,t<.5?p.start:p.end,(2*t-1)**2):0;
        const jitter=p.amplitude*wave(t)*(p.ends==='free'?1:4*t*(1-t));
        return offset(v,spread*amount+jitter);
      }));
    });
  });
}
// Split at the interpolated threshold crossing. Keep a real break in the
// centerline so later width, brush and endpoint operations see separate runs.
function split(p){
  capacity(p.geometry,[p.alpha.length],2);
  const result=[];
  const emit=(s,points)=>{
    if(points.length<2)return;
    limit(result.length+1,graphLimits.shapes);
    result.push(replace(s,points));
  };
  for(const s of p.geometry){
    let run=[],prev,d;
    for(const v of stations(s,[p.alpha.length])){
      const delta=sample(p.alpha,v.t)-p.threshold;
      if(prev&&(d>0)!==(delta>0)){
        const edge=mix(prev,v,d/(d-delta));
        run.push(edge);
        if(d>0){emit(s,run);run=[];}
      }
      if(delta>0)run.push({x:v.x,y:v.y});
      prev=v;d=delta;
    }
    emit(s,run);
  }
  assert(result.length,'すべての区間が消えました。しきい値を下げてください。');
  return result;
}
export const textureNodes={
  lineBundle:stroke('線束を作る',{geometry,copies:count('本数',6,128,2),start:span('始点の広がり',0),
    middle:span('中央の広がり',60),end:span('終点の広がり',0),amplitude:span('揺れ幅',0),...sampling},bundle,
    '開いた線を左右に複製します。広がりは両外端の間隔です。3か所を同じ値にすると平行、0にすると収束します。2本で二重線になります。'),
  wobbleLine:stroke('線に揺らぎを付ける',{geometry,amplitude:span('揺れ幅',4),
    ends:choices('両端',{fixed:'固定',free:'自由'},'fixed'),...sampling},bundle,
    '開いた線を法線方向にずらします。シードを固定すると同じ揺れを再現できます。'),
  dryInk:category('線束と濃淡','series')('かすれの濃度',{count:count('標本数',65,1024,3),cycles:sampling.cycles,
    amount:percent('かすれ %',70),grain:percent('粒の強さ %',40),seed},p=>{
    const random=randomSequence(p.seed),wave=noise(random,p.cycles);
    return sequence(p.count,i=>unit(1-p.amount/100*(1+lerp(wave(i/(p.count-1)),random()*2-1,p.grain/100))));
  },'連続する濃淡と粒状の乱れを混ぜて0〜1の数列にします。かすれ0%で全区間が1になります。'),
  breakLine:stroke('薄い区間を切り離す',{geometry,alpha,threshold:number('しきい値',.3,0,1)},split,
    'しきい値を超えた部分だけを独立した線として残します。切れ目は数列から補間します。'),
  fadeStroke:stroke('線に沿って濃淡',{geometry,widths,alpha,ink:color('線色','#1d3961'),...settings},sweep,
    '濃度は0で透明、1で不透明です。線幅と濃度を長さに沿って別々に補間します。'),
  tintStroke:stroke('線に沿って色と濃淡',{geometry,widths,colors:port('色列','colors'),alpha,...settings},sweep,
    '幅、色、不透明度を開いた線の長さに合わせます。全体濃度は各位置の不透明度に掛け合わせます。')
};
