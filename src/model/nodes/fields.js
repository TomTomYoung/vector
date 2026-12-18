import {category,geometry,points,port,number,count,positive,center,color,colorMix,choices,angle,sequence,deg,tau,
  assert,limit,graphLimits,pt,polar,shape,place,bounds} from './kit.js';
import {series,cycle,unit} from './series.js';

const shapes=category('数列で図形を加工'),scatter=category('数列で点を加工','points'),plot=category('数列を描く');
const strength=number('倍率',1);
const two={xs:port('X の数列','series'),ys:port('Y の数列','series')};
const polarPair={radii:port('距離の列','series'),angles:port('角度の列 °','series')};
const pair=(a,b,fn)=>sequence(Math.max(a.length,b.length),i=>fn(cycle(a,i),cycle(b,i)));
const eachShape=(p,fn)=>p.geometry.map((s,i)=>fn(s,cycle(p.series,i),i));
const eachPoint=(p,fn)=>p.points.map((v,i)=>fn(v,cycle(p.series,i),i));
const pointSet={points,series};
const shapeSet={geometry,series};
const test='値が0以外のものだけ残します。短い数列は繰り返して使います。';
const sortBy=(list,values)=>list.map((item,i)=>({item,key:cycle(values,i)})).sort((a,b)=>a.key-b.key).map(x=>x.item);
const shifted=(v,w)=>({...v,x:v.x+w.x,y:v.y+w.y});
function selected(list,values){
  const result=list.filter((_,i)=>cycle(values,i)!==0);
  assert(result.length,'全て除かれました。条件を見直してください。');
  return result;
}
function local(s,a,sx,sy){
  const o=bounds([s]);
  return place([s],o,o,a,sx,sy)[0];
}
function checkCount(n,m){limit(n,graphLimits.shapes);limit(n*m);}
const width=positive('幅',460),height=positive('高さ',140);
const graph={series,...center,w:width,h:height};
const baseline='値0を基準に、正の値を上へ、負の値を下へ描きます。「高さ」は値1の高さです。';
const base=number('基準半径',100,0),gain=number('変化幅',60);
const radial={series,...center,base,gain,angle};
const ray=(p,i)=>p.angle*deg+tau*i/p.series.length;
const atRadius=(p,x,i)=>polar(p,p.base+x*p.gain,ray(p,i));
const endpoints=(p,i)=>pt(p.x+p.w*(i/(p.series.length-1)-.5),p.y-p.h*p.series[i]);
function chart(p){
  assert(p.series.length>=2,'2つ以上の値を入力してください。');
  return p.series.map((_,i)=>endpoints(p,i));
}

export const fields={
  scaleBy:shapes('数列で拡縮',{...shapeSet,axis:choices('方向',{both:'縦横',x:'横だけ',y:'縦だけ'},'both')},p=>
    eachShape(p,(s,x)=>local(s,0,p.axis==='y'?1:x,p.axis==='x'?1:x)),
    '各図形の中心を固定し、対応する数値を倍率にします。短い数列は先頭から繰り返します。'),
  rotateBy:shapes('数列で回転',{...shapeSet,angle: number('角度倍率',90)},p=>eachShape(p,(s,x)=>local(s,x*p.angle*deg,1,1))),
  translateBy:shapes('数列で移動',{...shapeSet,dx:number('移動 X',0),dy:number('移動 Y',-50)},p=>eachShape(p,(s,x)=>({
    ...s,points:s.points.map(v=>pt(v.x+x*p.dx,v.y+x*p.dy))
  }))),
  colorBy:shapes('数列で着色',{...shapeSet,start:color('色 0','#214c90'),end:color('色 1','#e56b3a'),
    part:choices('対象',{both:'線と塗り',stroke:'線',fill:'塗り'},'both')},p=>eachShape(p,(s,x)=>{
    const c=colorMix(p.start,p.end,unit(x));
    return {...s,stroke:p.part==='fill'?s.stroke:c,fill:p.part==='stroke'||!s.closed?s.fill:c};
  }),'0〜1で2色の間を補間します。範囲が異なる場合は「数列を正規化」を手前に接続してください。'),
  widthBy:shapes('数列で線幅',{...shapeSet,scale:positive('倍率',5)},p=>eachShape(p,(s,x)=>({...s,width:Math.max(0,x*p.scale)}))),
  opacityBy:shapes('数列で塗り濃度',shapeSet,p=>eachShape(p,(s,x)=>({...s,opacity:unit(x)}))),
  maskShapes:shapes('数列で図形を選別',shapeSet,p=>selected(p.geometry,p.series),test),
  sortShapes:shapes('数列で描画順',shapeSet,p=>sortBy(p.geometry,p.series),'値の小さいものから描き、大きいものを手前に置きます。'),

  xyPoints:scatter('XY数列を点に',{...two,...center,sx:number('横倍率',100),sy:number('縦倍率',100)},p=>
    pair(p.xs,p.ys,(x,y)=>pt(p.x+x*p.sx,p.y+y*p.sy))),
  polarPoints:scatter('極座標の数列',{...polarPair,...center,scale:positive('距離倍率',100)},p=>
    pair(p.radii,p.angles,(r,a)=>({...polar(p,r*p.scale,a*deg),angle:a*deg}))),
  walk:scatter('角度を順にたどる',{series,...center,step:positive('歩幅',16),angle},p=>{
    let v=pt(p.x,p.y),a=p.angle*deg;
    return [v,...p.series.map(turn=>{a+=turn*deg;v=polar(v,p.step,a);return {...v,angle:a};})];
  },'先頭に始点を置き、値を度として加算してから1歩進みます。'),
  offsetPoints:scatter('XY数列で移動',{points,...two,scale:number('倍率',30)},p=>p.points.map((v,i)=>
    shifted(v,pt(cycle(p.xs,i)*p.scale,cycle(p.ys,i)*p.scale)))),
  alongPoints:scatter('向きに沿って移動',{...pointSet,scale:number('移動幅',40),angle},p=>eachPoint(p,(v,x)=>
    ({...v,...polar(v,x*p.scale,(v.angle??0)+p.angle*deg)}))),
  orientBy:scatter('数列で向きを指定',{...pointSet,scale:strength,angle},p=>eachPoint(p,(v,x)=>({...v,angle:(x*p.scale+p.angle)*deg}))),
  spreadBy:scatter('数列で放射変形',{...pointSet,...center,scale:number('移動幅',55)},p=>eachPoint(p,(v,x)=>
    ({...v,...polar(v,x*p.scale,Math.atan2(v.y-p.y,v.x-p.x))}))),
  maskPoints:scatter('数列で点を選別',pointSet,p=>selected(p.points,p.series),test),
  sortBy:scatter('数列で点を整列',pointSet,p=>sortBy(p.points,p.series)),
  morphPoints:scatter('点ごとに補間',{...pointSet,target:port('目標点群','points')},p=>{
    assert(p.points.length===p.target.length,'両方の点数をそろえてください。');
    return eachPoint(p,(v,x,i)=>pt(v.x+(p.target[i].x-v.x)*x,v.y+(p.target[i].y-v.y)*x));
  }),

  lineChart:plot('折れ線グラフ',graph,p=>[shape(chart(p),false)],baseline),
  areaChart:plot('面グラフ',graph,p=>[shape([pt(p.x-p.w/2,p.y),...chart(p),pt(p.x+p.w/2,p.y)])],baseline),
  barChart:plot('棒グラフ',{...graph,ratio:number('棒の幅 %',80,1,100)},p=>{
    checkCount(p.series.length,4);
    const step=p.w/p.series.length,w=step*p.ratio/200;
    return p.series.map((v,i)=>{
      const x=p.x-p.w/2+(i+.5)*step,y=p.y-v*p.h;
      return shape([pt(x-w,p.y),pt(x+w,p.y),pt(x+w,y),pt(x-w,y)]);
    });
  },baseline),
  radialPlot:plot('放射状の輪郭',radial,p=>[shape(p.series.map((x,i)=>atRadius(p,x,i)))]),
  radialBars:plot('円形の目盛り',radial,p=>{
    checkCount(p.series.length,2);
    return p.series.map((v,i)=>shape([polar(p,p.base,ray(p,i)),atRadius(p,v,i)],false));
  }),
  bubbles:plot('点ごとに円',{...pointSet,scale:positive('半径倍率',16),steps:count('分割数',24,256,3)},p=>{
    checkCount(p.points.length,p.steps);
    return eachPoint(p,(v,x)=>shape(sequence(p.steps,i=>polar(v,Math.abs(x)*p.scale,tau*i/p.steps))));
  }),
  vectors:plot('点ごとに線',{...pointSet,scale:number('長さ倍率',65),angle},p=>{
    checkCount(p.points.length,2);
    return eachPoint(p,(v,x)=>shape([v,polar(v,x*p.scale,(v.angle??0)+p.angle*deg)],false));
  }),
  ribbon:plot('幅の変わる帯',{...pointSet,scale:positive('幅倍率',40)},p=>{
    const a=p.points,n=a.length;
    assert(n>=2,'2点以上の点群を入力してください。');limit(2*n);
    const side=sign=>eachPoint(p,(v,x,i)=>{
      const b=a[Math.max(i-1,0)],c=a[Math.min(i+1,n-1)];
      return polar(v,Math.abs(x)*p.scale*sign/2,Math.atan2(c.y-b.y,c.x-b.x)+Math.PI/2);
    });
    return [shape([...side(1),...side(-1).reverse()])];
  },'点の並びに沿って幅を変えます。曲がりが急な位置では帯の端が交差する場合があります。')
};
