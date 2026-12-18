import {category,geometry,number,positive,choices,count,angle,center,color,seed,randomSequence,limit,
  graphLimits,assert,deg,tau,pt,polar,sequence,mix,lerp,bounds,place,mapGeometry,copies,wholePath,resample,size} from './kit.js';
import {offsetMiter,simplifyPolyline,dashPolyline,slicePolyline} from '../polyline.js';
import {polylineLength} from '../measurements.js';
import {pointBounds} from '../polygons.js';

const repeat=category('複製・変形'),edit=category('輪郭を加工'),style=category('図形ごとの変化');
const first=number('開始',.4),last=number('終了',1.5);
const ratio=(list,i)=>i/Math.max(1,list.length-1);
const each=(p,fn)=>p.geometry.map((s,i)=>fn(s,ratio(p.geometry,i),i));
const around=(s,a,scale)=>{const o=bounds([s]);return place([s],o,o,a,scale)[0];};
function colorMix(a,b,t){
  return '#'+[1,3,5].map(i=>{
    const read=c=>parseInt(c.slice(i,i+2),16);
    return Math.round(lerp(read(a),read(b),t)).toString(16).padStart(2,'0');
  }).join('');
}
function warp(p,fn){
  const o=bounds(p.geometry);
  return mapGeometry(p.geometry,v=>fn(o,v,v.x-o.x,v.y-o.y));
}
function smooth(s,n,amount){
  let ps=s.points;
  for(let j=0;j<n;j++){
    const next=s.closed?[]:[ps[0]];
    for(let i=0;i<ps.length-Number(!s.closed);i++){
      const a=ps[i],b=ps[(i+1)%ps.length];
      next.push(mix(a,b,amount),mix(a,b,1-amount));
    }
    if(!s.closed)next.push(ps.at(-1));
    ps=next;
  }
  return {...s,points:ps};
}
function folded(s,height){
  const parts=[],n=s.points.length;
  for(let i=0;i<n-Number(!s.closed);i++){
    const a=s.points[i],b=s.points[(i+1)%n],mid=mix(a,b,.5);
    const corner=polar(mid,height*(i%2?-1:1),Math.atan2(b.y-a.y,b.x-a.x)+Math.PI/2);
    parts.push(a,corner);
  }
  if(!s.closed)parts.push(s.points.at(-1));
  return parts;
}
function dashed(p){
  const result=[];
  for(const s of p.geometry){
    limit(result.length+Math.ceil(polylineLength(s)/(p.dash+p.gap)),graphLimits.shapes);
    const parts=dashPolyline({points:wholePath(s),pattern:[p.dash,p.gap],phase:p.phase});
    assert(parts,'破線の長さを確認してください。');
    for(const points of parts)result.push({...s,points,closed:false,fill:'none'});
    limit(result.length,graphLimits.shapes);
  }
  return result;
}
export const modifiers={
  polarArray:repeat('回転複製',{geometry,...center,count:count('個数',8),sweep:number('回転角 °',360),orient:choices('向き',{rotate:'一緒に回転',fixed:'一定'},'rotate')},p=>
    copies(p.geometry,p.count,(o,i)=>{
      const a=p.sweep*deg*i/p.count;
      const dest=polar(p,Math.hypot(o.x-p.x,o.y-p.y),Math.atan2(o.y-p.y,o.x-p.x)+a);
      return place(p.geometry,o,dest,p.orient==='fixed'?0:a);
    }),'指定した中心の周りに元の図形を含めて並べます。図形を中心からずらすと円形に並びます。'),
  gridArray:repeat('格子状に複製',{geometry,cols:count('列',4,64),rows:count('行',3,64),dx:number('列間隔',70),dy:number('行間隔',70),shift:number('偶数行ずれ',0)},p=>
    copies(p.geometry,p.cols*p.rows,(o,i)=>{
      const row=Math.floor(i/p.cols);
      return place(p.geometry,o,pt(o.x+(i%p.cols-(p.cols-1)/2)*p.dx+(row%2)*p.shift,o.y+(row-(p.rows-1)/2)*p.dy),0);
    })),
  nested:repeat('入れ子複製',{geometry,count:count('個数',12),step:positive('倍率の比',.86),angle:number('回転差 °',12)},p=>
    copies(p.geometry,p.count,(o,i)=>place(p.geometry,o,o,i*p.angle*deg,p.step**i))),
  mirror:repeat('鏡映',{geometry,...center,angle:number('軸の角度 °',90),original:choices('元の形',{keep:'残す',drop:'除く'},'keep')},p=>{
    const a=2*deg*p.angle,c=Math.cos(a),s=Math.sin(a);
    const reflected=mapGeometry(p.geometry,v=>{
      const x=v.x-p.x,y=v.y-p.y;
      return pt(p.x+c*x+s*y,p.y+s*x-c*y);
    });
    return p.original==='keep'?[...p.geometry,...reflected]:reflected;
  }),
  shear:repeat('せん断',{geometry,kx:number('横の傾き',.35),ky:number('縦の傾き',0)},p=>
    warp(p,(o,v,x,y)=>pt(v.x+p.kx*y,v.y+p.ky*x))),
  twist:repeat('ねじり',{geometry,radius:positive('影響半径',240),angle:number('角度 °',95)},p=>
    warp(p,(o,v,x,y)=>{
      const r=Math.hypot(x,y);
      return polar(o,r,Math.atan2(y,x)+p.angle*deg*Math.max(0,1-r/p.radius));
    }),'中心ほど強く回転します。直線を滑らかに曲げるには手前で「辺を細分化」を使います。'),
  bend:repeat('波形変形',{geometry,amp:number('振幅',30),period:positive('波長',140),phase:number('位相 °',0)},p=>
    warp(p,(o,v,x)=>pt(v.x,v.y+p.amp*Math.sin(x*tau/p.period+p.phase*deg)))),
  taper:repeat('先細り',{geometry,top:number('上の倍率',.2),bottom:number('下の倍率',1.5)},p=>{
    const box=pointBounds({points:p.geometry.flatMap(s=>s.points)});
    return warp(p,(o,v,x)=>pt(o.x+x*lerp(p.top,p.bottom,(v.y-box.y)/(box.height||1)),v.y));
  }),
  subdivide:edit('辺を細分化',{geometry,parts:count('辺ごとの分割',6,128)},p=>{
    limit(size(p.geometry)*p.parts);
    return p.geometry.map(s=>{
      const line=wholePath(s),points=[];
      for(let i=1;i<line.length;i++)for(let j=0;j<p.parts;j++)points.push(mix(line[i-1],line[i],j/p.parts));
      if(!s.closed)points.push(line.at(-1));
      return {...s,points};
    });
  }),
  resample:edit('輪郭を等間隔化',{geometry,count:count('頂点数',64,1024,3)},p=>{
    limit(p.geometry.length*p.count);
    return p.geometry.map(s=>({...s,points:resample(s,p.count)}));
  }),
  smooth:edit('角を滑らかに',{geometry,passes:count('回数',3,7),factor:number('切取率 %',25,1,49)},p=>{
    limit(size(p.geometry)*2**p.passes);
    return p.geometry.map(s=>smooth(s,p.passes,p.factor/100));
  },'各辺の両端を切り落とす処理を繰り返します。開いた線の始点と終点は維持します。'),
  simplify:edit('頂点を削減',{geometry,tolerance:number('許容距離',2,0)},p=>p.geometry.map(s=>{
    limit(s.points.length,2048);
    const points=simplifyPolyline({points:wholePath(s),tolerance:p.tolerance});
    if(s.closed)points.pop();
    assert(!s.closed||points.length>=3,'許容距離を小さくしてください。');
    return {...s,points};
  })),
  offset:edit('輪郭をオフセット',{geometry,amount:number('距離',12),miter:number('角の上限',8,1,200)},p=>
    p.geometry.map(s=>{
      const line=offsetMiter({...s,amount:p.amount,miterLimit:p.miter});
      assert(line,'折り返しや鋭い角があります。角の上限または輪郭を確認してください。');
      return {...s,points:line.points};
    }),'頂点の順序で移動方向が変わります。距離の符号を変えると逆側へ移動します。自己交差の解消は行いません。'),
  trim:edit('長さで切り出す',{geometry,from:number('開始 %',10,0,100),to:number('終了 %',80,0,100)},p=>
    p.geometry.map(s=>{
      const unit=polylineLength(s)/100;
      return {...s,closed:false,fill:'none',points:slicePolyline({points:wholePath(s),from:unit*p.from,to:unit*p.to})};
    })),
  dash:edit('破線に分解',{geometry,dash:positive('線の長さ',14),gap:positive('空白',7),phase:number('開始位置',0)},dashed),
  zigzag:edit('ジグザグ',{geometry,height:number('高さ',12)},p=>{
    limit(size(p.geometry)*2);
    return p.geometry.map(s=>({...s,points:folded(s,p.height)}));
  }),
  edges:edit('辺ごとに分解',{geometry},p=>{
    limit(size(p.geometry)-p.geometry.filter(s=>!s.closed).length,graphLimits.shapes);
    return p.geometry.flatMap(s=>sequence(s.points.length-Number(!s.closed),i=>({
      ...s,points:[s.points[i],s.points[(i+1)%s.points.length]],closed:false,fill:'none'
    })));
  }),
  reverse:edit('輪郭の向きを反転',{geometry},p=>p.geometry.map(s=>({...s,points:[...s.points].reverse()}))),
  closure:edit('輪郭を開閉',{geometry,mode:choices('輪郭',{close:'閉じる',open:'開く'},'close')},p=>
    p.geometry.map(s=>({...s,closed:p.mode==='close',fill:p.mode==='open'?'none':s.fill}))),
  scaleSeries:style('順に拡縮',{geometry,first,last},p=>each(p,(s,t)=>around(s,0,lerp(p.first,p.last,t))),
    '各図形をそれぞれの中心で拡縮します。先頭と末尾の倍率を指定してください。'),
  rotateSeries:style('順に回転',{geometry,angle:number('角度差 °',12)},p=>each(p,(s,t,i)=>around(s,p.angle*deg*i,1))),
  scatterStyle:style('ランダム変形',{geometry,low:positive('最小倍率',.55),high:positive('最大倍率',1.25),angle:number('回転幅 °',45),seed},p=>{
    assert(p.high>=p.low,'最大倍率を最小倍率以上にしてください。');
    const rng=randomSequence(p.seed);
    return each(p,s=>around(s,(rng()*2-1)*p.angle*deg,lerp(p.low,p.high,rng())));
  }),
  gradient:style('順に着色',{geometry,start:color('開始色','#115698'),end:color('終了色','#ef5d33'),opacity:number('塗り %',82,0,100)},p=>
    each(p,(s,t)=>{const c=colorMix(p.start,p.end,t);return {...s,stroke:c,fill:s.closed?c:'none',opacity:p.opacity/100};})),
  alternate:style('交互に着色',{geometry,a:color('色 A','#0b8278'),b:color('色 B','#f3a748'),step:count('連続個数',1)},p=>
    each(p,(s,t,i)=>{const c=Math.floor(i/p.step)%2?p.b:p.a;return {...s,stroke:c,fill:s.closed?c:'none',opacity:.85};})),
  strokeSeries:style('順に線幅を変更',{geometry,first:number('最初の幅',.5,0,1000),last:number('最後の幅',6,0,1000)},p=>
    each(p,(s,t)=>({...s,width:lerp(p.first,p.last,t)}))),
  selectShapes:style('図形を間引く',{geometry,start:count('開始番号',1,1024),step:count('間隔',2,1024)},p=>
    p.geometry.filter((s,i)=>i+1>=p.start&&(i+1-p.start)%p.step===0)),
  order:style('描画順を変更',{geometry,by:choices('手前に置く',{first:'先頭',small:'小さい図形',large:'大きい図形'},'first')},p=>{
    if(p.by==='first')return [...p.geometry].reverse();
    const items=p.geometry.map(s=>({s,length:polylineLength(s)}));
    return items.sort((a,b)=>(a.length-b.length)*(p.by==='large'?1:-1)).map(v=>v.s);
  },'輪郭の長さで図形の大小を判定します。')
};
