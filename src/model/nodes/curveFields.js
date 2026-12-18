import {category,assert,choices,color,count,number,port,geometry,points,sequence,pt,
  shape,limit,graphLimits} from './kit.js';
import {edges,nearest,at,total,inside,checkPairs} from './proximity.js';
import {rememberRings,ringsOf} from './contours.js';
import {contours,gridSize} from './isolines.js';
import {sample} from './colors.js';
import {layerNodes} from './layers.js';

const data='距離場と曲線座標',measure=category(data,'series'),scatter=category(data,'points');
const draw=category('分布による着色');
const guide=port('基準線'),two={a:port('基準線 A'),b:port('基準線 B')};
const countGrid=count('長辺の分割数',80,176,4);
const gridInput={points,series:port('各点の値','series')};
const palette=port('パレット','palette'),levels=count('色の段階',32,96,2);
const range={from:number('開始値',0),to:number('終了値',1)};
const spread={from:number('開始距離',0),to:number('終了距離',60)};
const options={palette,resolution:countGrid,levels};
const mode=choices('方向',{distance:'両側とも正',side:'進行方向の左が正'},'distance');

export function grid({geometry,resolution,pad=0}){
  let x=Infinity,y=Infinity,u=-Infinity,v=-Infinity;
  for(const s of geometry)for(const p of s.points){
    x=Math.min(x,p.x);y=Math.min(y,p.y);u=Math.max(u,p.x);v=Math.max(v,p.y);
  }
  x-=pad;y-=pad;u+=pad;v+=pad;
  const w=u-x,h=v-y;
  assert(w>0&&h>0,'格子の幅と高さが必要です。余白を追加してください。');
  const step=Math.max(w,h)/resolution;
  const cols=1+Math.max(2,Math.round(w/step)),rows=1+Math.max(2,Math.round(h/step));
  return sequence(cols*rows,i=>pt(x+i%cols*w/(cols-1),y+Math.floor(i/cols)*h/(rows-1)));
}
function project(ps,g,kind){
  const list=edges(g);
  checkPairs(ps.length,list.length);
  if(kind==='progress')assert(g.length===1&&!ringsOf(g[0].points),'進行度の基準線は1本にしてください。');
  if(kind==='signed')assert(g.length===1&&g[0].closed,'穴を含めて1つの閉じた輪郭を指定してください。');
  return ps.map(p=>{
    const {edge,t,d}=nearest(p,list);
    if(kind==='progress')return (edge.start+t*edge.len)/total(list);
    if(kind==='point')return at(edge,t);
    if(kind==='side')return (p.x-edge.a.x)*edge.y-(p.y-edge.a.y)*edge.x>=0?d:-d;
    if(kind==='signed'&&d>0&&inside(p,list))return -d;
    return d;
  });
}
function ratio(ps,a,b){
  const first=project(ps,a,'distance'),last=project(ps,b,'distance');
  return first.map((d,i)=>d+last[i]?d/(d+last[i]):.5);
}
function iso(p){
  const {cols}=gridSize(p.points,p.series);
  const result=[];
  let vertices=0;
  for(let i=0;i<p.count;i++){
    const paths=contours(p.points,p.series,cols,p.start+i*p.interval,false);
    limit(result.length+paths.length,graphLimits.shapes);
    for(const path of paths){
      vertices+=path.points.length;limit(vertices);
      result.push({...path,fill:'none',stroke:p.ink,width:p.width,opacity:1});
    }
  }
  assert(result.length,'格子内に等値線がありません。開始値か間隔を変えてください。');
  return result;
}
function mask(geometry,source,channel){
  return layerNodes.applyMask.run({geometry,mask:layerNodes[channel].run({geometry:source})});
}
// Each successively higher set paints over the preceding one. Its opacity
// is rebuilt separately in a luminance mask, so shared boundaries cannot
// accumulate opacity or leave hairline cracks. Everything is SVG geometry.
function fill(p){
  const {cols}=gridSize(p.points,p.series);
  assert(p.from!==p.to,'開始値と終了値を離してください。');
  const values=p.series.map(x=>(x-p.from)/(p.to-p.from));
  const paint=[],alpha=[];
  let vertices=0;
  const opaque=p.palette.every(s=>s.alpha===1);
  for(let i=0;i<p.levels;i++){
    const t=i/(p.levels-1);
    const paths=i?contours(p.points,values,cols,(i-.5)/(p.levels-1),true):
      [{points:[p.points[0],p.points[cols-1],p.points.at(-1),p.points.at(-cols)]}];
    if(!paths.length)continue;
    const ps=paths.flatMap(path=>path.points);
    vertices+=ps.length;limit(vertices,graphLimits.compound);
    rememberRings(ps,{sizes:paths.map(path=>path.points.length),round:0});
    const s={...shape(ps),opacity:1,fill:sample(p.palette,t),stroke:'none',width:0};
    paint.push(s);
    if(!opaque){
      const gray=Math.round(sample(p.palette,t,true)*255).toString(16).padStart(2,'0');
      alpha.push({...s,fill:'#'+gray.repeat(3)});
    }
  }
  return opaque?paint:mask(paint,alpha,'lumaMask');
}
function shade(p,kind){
  assert(p.geometry.every(s=>s.closed),'塗る図形には閉じた輪郭を接続してください。');
  const ps=grid(p);
  const values=kind==='ratio'?ratio(ps,p.a,p.b):project(ps,p.guide??p.geometry,kind);
  return maskedField(p,ps,values);
}
export function maskedField(p,ps,values){
  const colors=fill({...p,points:ps,series:values});
  // Use a single coordinate system across all targets, including disjoint
  // shapes. Preserve curved clip boundaries and even-odd holes.
  const targets=p.geometry.map(s=>({...shape(s.points),stroke:'none',width:0,opacity:1,fill:'#ffffff'}));
  return mask(colors,targets,'alphaMask');
}

export const fieldNodes={
  fieldGrid:scatter('図形を覆う格子',{geometry,resolution:countGrid,pad:number('余白',0,0,1e5)},grid,
    '全図形の外接枠に左上から格子点を並べます。格子を距離の計算と「数列を色面に」の両方へつなぎます。'),
  curveDistance:measure('曲線からの距離',{points,guide,mode},p=>project(p.points,p.guide,p.mode),
    '各点から最寄りの線分までの距離です。符号を付ける場合は進行方向の左側が正、右側が負です。'),
  signedDistance:measure('輪郭の符号付き距離',{points,guide},p=>project(p.points,p.guide,'signed'),
    '閉じた輪郭の内側を負、外側を正、輪郭上を0とします。複合輪郭の穴は外側です。'),
  curveProgress:measure('曲線沿いの進行度',{points,guide},p=>project(p.points,p.guide,'progress'),
    '各点に最も近い基準線上の位置を始点0、終点1の長さの割合で返します。'),
  curveRatio:measure('2曲線間の相対位置',{points,...two},p=>ratio(p.points,p.a,p.b),
    'Aまでの距離をAとBまでの距離の和で割ります。A上は0、B上は1、両方に重なる点は0.5です。'),
  projectCurve:scatter('曲線上の最近点',{points,guide},p=>project(p.points,p.guide,'point'),
    '入力順を保ったまま、各点を基準線のいちばん近い位置に移します。'),
  fieldFill:draw('数列を色面に',{...gridInput,palette,...range,levels},fill,
    '格子点の値をパレットに対応させ、等値線で区切った色面を重ねます。開始値と終了値を入れ替えると配色が反転します。'),
  fieldIsolines:draw('等値線を描く',{...gridInput,start:number('開始値',.5),interval:number('間隔',.1),
    count:count('本数',1,64),ink:color('線色','#153668'),width:number('線幅',1.5,0,1000)},iso,
    '格子の辺上で指定値になる点を補間してつなぎます。距離を渡すと基準線から等距離の輪郭が描けます。'),
  curveShade:draw('曲線からの距離で塗る',{geometry,guide,mode,...spread,...options},p=>shade(p,p.mode),
    '基準線からの距離に沿って色を変え、複数の閉じた面に共通の光や影を通します。'),
  alongShade:draw('曲線に沿って面を塗る',{geometry,guide,...range,...options},p=>shade(p,'progress'),
    '基準線に沿った長さの割合に色を割り当てます。曲がった帯の始点から終点へ色を流せます。'),
  betweenShade:draw('2曲線の間を塗る',{geometry,...two,...range,...options},p=>shade(p,'ratio'),
    '2本の基準線までの距離の比で塗ります。線の間隔が変わっても中間色が中央を通ります。'),
  edgeShade:draw('縁からの距離で塗る',{geometry,...spread,...options},p=>shade(p,'distance'),
    '閉じた面の輪郭と穴の縁からの距離で塗ります。最も近い縁が基準です。')
};
