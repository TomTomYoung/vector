import {category,geometry,points,center,positive,number,count,choices,pair,pt,polar,shape,sequence,assert,
  limit,polygon,allPoints,graphLimits,tau} from './kit.js';
import {pointBounds} from '../polygons.js';
import {minimumEnclosingCircle,fitCircle,fitLine,closestPair} from '../pointSets.js';
import {polygonBoolean,voronoiCells} from '../regions.js';
import {regionBoundary} from '../regionBoundary.js';

const region=category('領域・分割'),fit=category('近似・外接');
const operation=choices('集合演算',{union:'和集合',difference:'差 A − B',intersection:'共通部分',xor:'排他的論理和'},'difference');
function cells(p){
  const first=polygon(p.a),second=polygon(p.b);
  limit(Math.max(first.length,second.length),64);
  const parts=polygonBoolean({first,second,operation:p.operation});
  assert(parts?.length,'結果が空か、輪郭が自己交差しています。');
  limit(parts.length,graphLimits.shapes);
  return parts;
}
function fittedCircle(c){
  assert(c?.radius>0,'円を決められる点を入力してください。');
  return [shape(sequence(96,i=>polar(c.center,c.radius,tau*i/96)))];
}
function edge(a,b){return shape([a,b],false);}
function voronoi(p){
  limit(p.points.length,160);
  return voronoiCells({sites:p.points,box:{x:p.x-p.w/2,y:p.y-p.h/2,width:p.w,height:p.h}})
    .filter(c=>c.points.length>=3);
}
const windowBox={points,...center,w:positive('幅',560),h:positive('高さ',420)};

export const regions={
  boolean:region('多角形の集合演算',{...pair,operation},p=>cells(p).map(ps=>({...shape(ps),stroke:'none',opacity:1})),
    '各64頂点までの単純多角形が対象です。穴を塗らずに残すため、重ならない凸領域に分けて返します。'),
  booleanOutline:region('集合演算の境界線',{...pair,operation},p=>{
    const parts=cells(p);
    limit(parts.length,128);
    const result=regionBoundary({cells:parts});
    assert(result?.rings.length,'境界が複雑です。入力頂点を減らしてください。');
    return result.rings.map(r=>({...shape(r.points),fill:'none'}));
  },'内部の分割線を消し、外周と穴の輪郭を別々の閉じた線として返します。'),
  voronoi:region('ボロノイ分割',windowBox,p=>voronoi(p).map(c=>shape(c.points)),
    '与えた点のうち最も近い点が同じ領域を作ります。最大160点です。'),
  radialLines:region('中心から結ぶ',{points,...center},p=>{
    limit(p.points.length,graphLimits.shapes);
    return p.points.map(v=>edge(pt(p.x,p.y),v));
  }),
  chords:region('飛び越し結線',{points,step:count('飛び幅',5,1024)},p=>{
    const n=p.points.length,k=p.step%n;
    limit(n,graphLimits.shapes);
    assert(k,'点数の倍数以外の飛び幅を指定してください。');
    return sequence(k*2===n?n/2:n,i=>edge(p.points[i],p.points[(i+k)%n]));
  },'各点と、指定した個数だけ先の点を結びます。円周上の点から星形や弦の模様を作れます。'),
  nearLines:region('近くの点を結ぶ',{points,distance:positive('最大距離',95)},p=>{
    limit(p.points.length,320);
    const lines=[];
    for(let i=0;i<p.points.length;i++)for(let j=i+1;j<p.points.length;j++){
      const a=p.points[i],b=p.points[j],d=Math.hypot(a.x-b.x,a.y-b.y);
      if(d>0&&d<=p.distance){
        lines.push(edge(a,b));limit(lines.length,graphLimits.shapes);
      }
    }
    assert(lines.length,'最大距離を大きくしてください。');return lines;
  }),
  closest:fit('最近点対',{points},p=>{
    limit(p.points.length,1024);
    const pair=closestPair(p);
    assert(pair?.indices,'2点以上必要です。');
    return [edge(...pair.indices.map(i=>p.points[i]))];
  }),
  box:fit('外接長方形',{geometry,pad:number('余白',10)},p=>{
    const {x,y,width,height}=pointBounds({points:allPoints(p.geometry)});
    const a=x-p.pad,b=y-p.pad,c=x+width+p.pad,d=y+height+p.pad;
    assert(c>a&&d>b,'余白を大きくしてください。');
    return [shape([pt(a,b),pt(c,b),pt(c,d),pt(a,d)])];
  }),
  enclosingCircle:fit('最小包含円',{points},p=>{
    limit(p.points.length,256);return fittedCircle(minimumEnclosingCircle(p));
  }),
  fitCircle:fit('円の当てはめ',{points},p=>fittedCircle(fitCircle(p))),
  fitLine:fit('直線の当てはめ',{points,length:positive('線の長さ',420)},p=>{
    const axis=fitLine(p);
    assert(axis,'直線の方向を決められません。');
    const end=k=>pt(axis.point.x+k*axis.direction.x,axis.point.y+k*axis.direction.y);
    return [edge(end(-p.length/2),end(p.length/2))];
  })
};
