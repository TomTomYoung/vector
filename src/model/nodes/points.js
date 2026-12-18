import {category,points,geometry,center,radius,angle,number,positive,count,seed,choices,port,sequence,
  pt,polar,mix,deg,tau,assert,limit,bounds,polygon,randomSequence} from './kit.js';
import {classifyPointInPolygon,pointBounds,polygonCentroid} from '../polygons.js';
import {meanPoint} from '../pointSets.js';

const make=category('点の分布','points'),edit=category('点群を加工','points');
const amount=count('個数',60,1024);
const extent={...center,w:positive('幅',480),h:positive('高さ',320)};
const origin={x:number('基準 X',400),y:number('基準 Y',300)};
const randomRect=(box,rng)=>pt(box.x+rng()*box.width,box.y+rng()*box.height);
const direction=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const pointPair={a:port('点群 A','points'),b:port('点群 B','points')};
function nonEmpty(list){assert(list.length,'点が残りません。条件を緩めてください。');return list;}
function scatterInPolygon({geometry,count,seed}){
  const ps=polygon(geometry),box=pointBounds({points:ps}),rng=randomSequence(seed);
  const result=[];
  for(let i=0;i<Math.min(5000,count*60)&&result.length<count;i++){
    const p=randomRect(box,rng);
    if(classifyPointInPolygon({points:ps,point:p})==='inside')result.push(p);
  }
  assert(result.length===count,'輪郭内に十分な点を置けません。輪郭かシードを変更してください。');
  return result;
}

export const pointNodes={
  point:make('点を置く',{...center,angle},p=>[{x:p.x,y:p.y,angle:p.angle*deg}]),
  linePoints:make('線上の点',{x1:number('始点 X',150),y1:number('始点 Y',300),x2:number('終点 X',650),y2:number('終点 Y',300),count:count('個数',12,1024,2)},p=>{
    const a=pt(p.x1,p.y1),b=pt(p.x2,p.y2);
    return sequence(p.count,i=>({...mix(a,b,i/(p.count-1)),angle:direction(a,b)}));
  }),
  spiralPoints:make('らせん上の点',{...center,radius,turns:number('巻き数',3),count:amount,angle},p=>sequence(p.count,i=>{
    const t=i/Math.max(1,p.count-1),a=p.angle*deg+tau*t*p.turns;
    return {...polar(p,p.radius*t,a),angle:a+Math.atan(tau*p.turns*t)};
  })),
  sunflower:make('ひまわり配列',{...center,radius:positive('半径',210),count:count('個数',160,1024),step:number('開き角 °',137.508),angle},p=>
    sequence(p.count,i=>{
      const a=(p.angle+i*p.step)*deg;
      return {...polar(p,p.radius*Math.sqrt((i+.5)/p.count),a),angle:a};
    }),'黄金角に近い開き角で中心から外へ点を置きます。個数と角度で並び方が変わります。'),
  hexPoints:make('六角格子',{...center,cols:count('列',9,64),rows:count('行',7,64),spacing:positive('点間隔',45)},p=>
    sequence(p.cols*p.rows,i=>{
      const row=Math.floor(i/p.cols),offset=p.rows===1?0:(row%2)*.5-.25;
      return pt(p.x+(i%p.cols-(p.cols-1)/2+offset)*p.spacing,p.y+(row-(p.rows-1)/2)*p.spacing*Math.sqrt(3)/2);
    })),
  randomRect:make('矩形内に散布',{...extent,count:amount,seed},p=>{
    const rng=randomSequence(p.seed),box={x:p.x-p.w/2,y:p.y-p.h/2,width:p.w,height:p.h};
    return sequence(p.count,()=>randomRect(box,rng));
  }),
  randomDisk:make('円内に散布',{...center,radius,count:amount,seed},p=>{
    const rng=randomSequence(p.seed);
    return sequence(p.count,()=>polar(p,p.radius*Math.sqrt(rng()),rng()*tau));
  }),
  scatterInside:make('輪郭内に散布',{geometry,count:count('個数',64,256),seed},scatterInPolygon,'閉じた輪郭の内側に指定個数の点を置きます。凹多角形にも使えます。'),
  centers:make('各図形の中心',{geometry,mode:choices('基準',{box:'外接枠',mean:'頂点の平均',area:'面積重心'},'box')},p=>
    p.geometry.map(s=>{
      if(p.mode==='box')return bounds([s]);
      if(p.mode==='mean')return meanPoint(s);
      const c=s.closed&&polygonCentroid(s);
      assert(c,'重心には面積のある閉じた図形が必要です。');return c;
    })),
  midpoints:make('辺の中点',{geometry},p=>p.geometry.flatMap(s=>sequence(s.points.length-Number(!s.closed),i=>{
    const a=s.points[i],b=s.points[(i+1)%s.points.length];
    return {...mix(a,b,.5),angle:direction(a,b)};
  }))),
  mergePoints:edit('点群を連結',pointPair,p=>[...p.a,...p.b]),
  mixPoints:edit('点群を補間',{...pointPair,factor:number('割合 %',50,0,100)},p=>{
    assert(p.a.length===p.b.length,'点群 A と B の個数を合わせてください。');
    return p.a.map((a,i)=>mix(a,p.b[i],p.factor/100));
  },'同じ番号の点を直線で結び、その途中の位置を求めます。0%でA、100%でBになります。'),
  sortPoints:edit('点の並べ替え',{points,by:choices('順番',{x:'X 座標',y:'Y 座標',near:'中心に近い順',rotation:'中心まわり',reverse:'逆順'},'x')},p=>{
    const list=[...p.points];
    if(p.by==='reverse')return list.reverse();
    const c=meanPoint(p);
    const key=a=>p.by==='near'?distance(c,a):p.by==='rotation'?direction(c,a):a[p.by];
    return list.sort((a,b)=>key(a)-key(b));
  }),
  stridePoints:edit('点を間引く',{points,step:count('間隔',2,32768),start:count('開始番号',1,32768)},p=>
    nonEmpty(p.points.filter((_,i)=>i+1>=p.start&&(i+1-p.start)%p.step===0))),
  slicePoints:edit('点の範囲',{points,start:count('先頭番号',1,32768),count:count('個数',6,32768)},p=>
    nonEmpty(p.points.slice(p.start-1,p.start-1+p.count))),
  uniquePoints:edit('近い点を整理',{points,tolerance:number('最小間隔',18,0)},p=>{
    limit(p.points.length,1024);
    const kept=[];
    for(const q of p.points)if(!kept.some(a=>distance(a,q)<=p.tolerance))kept.push(q);
    return kept;
  },'先頭から順に、残した点の近くにある点を除きます。間隔0では同じ位置の点だけを除きます。'),
  inShape:edit('図形で点を選別',{points,geometry,mode:choices('残す点',{inside:'内側と境界',outside:'外側'},'inside')},p=>{
    const poly=polygon(p.geometry);
    limit(poly.length*p.points.length,400000);
    return nonEmpty(p.points.filter(v=>(classifyPointInPolygon({point:v,points:poly})!=='outside')===(p.mode==='inside')));
  }),
  movePoints:edit('点群の変換',{points,dx:number('移動 X',25),dy:number('移動 Y',0),angle,scale:positive('倍率',1)},p=>{
    const c=meanPoint(p),a=p.angle*deg;
    return p.points.map(v=>({...polar(pt(c.x+p.dx,c.y+p.dy),distance(c,v)*p.scale,direction(c,v)+a),angle:(v.angle??0)+a}));
  }),
  orientPoints:edit('点の向きを指定',{points,...origin,mode:choices('向き',{toward:'基準へ向く',away:'外向き',next:'次の点へ',fixed:'固定'},'toward'),angle},p=>
    p.points.map((v,i)=>({...v,angle:p.angle*deg+(p.mode==='fixed'?0:p.mode==='toward'?direction(v,p):
      p.mode==='away'?direction(p,v):direction(v,p.points[(i+1)%p.points.length]))}))),
  attract:edit('点を引き寄せる',{points,...origin,radius:positive('影響半径',240),strength:number('強さ %',60,-500,100)},p=>
    p.points.map(v=>({...v,...mix(v,p,Math.max(0,1-distance(p,v)/p.radius)*p.strength/100)})),
    '基準に近いほど強く動かします。強さを負にすると点が離れます。'),
  wavePoints:edit('点を波打たせる',{points,amp:number('振幅',30),period:positive('周期（点）',12),phase:number('位相 °',0),angle:number('方向 °',90)},p=>
    p.points.map((v,i)=>({...v,...polar(v,p.amp*Math.sin(tau*i/p.period+p.phase*deg),p.angle*deg)}))),
  snapPoints:edit('点を格子に吸着',{points,dx:positive('横間隔',24),dy:positive('縦間隔',24)},p=>
    p.points.map(v=>({...v,x:Math.round(v.x/p.dx)*p.dx,y:Math.round(v.y/p.dy)*p.dy}))),
  shufflePoints:edit('点の順番を混ぜる',{points,seed},p=>{
    const arr=[...p.points],random=randomSequence(p.seed);
    for(let i=arr.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[arr[i],arr[j]]=[arr[j],arr[i]];}
    return arr;
  })
};
