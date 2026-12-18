// A series is a non-empty, ordered list of finite numbers. Geometry and point
// consumers pair it by index, repeating shorter lists without copying them.
import {category,geometry,points,port,center,number,count,positive,choices,sequence,seed,randomSequence,
  assert,limit,bounds,deg,tau,lerp} from './kit.js';
import {polylineLength,signedArea} from '../measurements.js';
import {pointBounds} from '../polygons.js';

export const series=port('数列','series');
export const pairSeries={a:port('数列 A','series'),b:port('数列 B','series')};
export const cycle=(list,i)=>list[i%list.length];
export const unit=t=>Math.min(1,Math.max(0,t));
export const distance=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
const generate=category('数列を作る','series'),read=category('図形・点を数列に','series');
const process=category('数列を計算','series'),edit=category('数列を編集','series');
const measure=category('数列を集計','number');
const amount=count('個数',48,4096),start=number('初項',1),index=count('番号',1,32768);
const range={low:number('下端',0),high:number('上端',1)};
const phase=number('位相 °',0);
const sample=(n,fn)=>sequence(n,i=>fn(i/Math.max(1,n-1),i));
const min=a=>a.reduce((m,v)=>Math.min(m,v)),max=a=>a.reduce((m,v)=>Math.max(m,v));
const sum=a=>a.reduce((s,v)=>s+v,0);
const sorted=a=>[...a].sort((x,y)=>x-y);
const ramp=t=>t*t*(3-2*t);
const delta=(p,q)=>Math.atan2(q.y-p.y,q.x-p.x);
function noise(x,y,seed){
  const cell=(a,b)=>{
    let n=Math.imul(a,374761393)^Math.imul(b,668265263)^Math.imul(seed+1,1597334677);
    n=Math.imul(n^(n>>>13),1274126177);
    return ((n^(n>>>16))>>>0)/4294967296;
  };
  const i=Math.floor(x),j=Math.floor(y),t=ramp(x-i);
  const row=k=>lerp(cell(i,k),cell(i+1,k),t);
  return lerp(row(j),row(j+1),ramp(y-j));
}
const repeating='長い方の個数に合わせ、短い方は先頭から繰り返して使います。';
const wave={sin:t=>Math.sin(t*tau),triangle:t=>1-4*Math.abs(t-.5),saw:t=>2*t-1,square:t=>t<.5?1:-1};
const operations={add:(x,y)=>x+y,sub:(x,y)=>x-y,mul:(x,y)=>x*y,div:(x,y)=>{
  assert(y!==0,'数列 B に0が含まれています。');return x/y;
},min:Math.min,max:Math.max};
const unary={abs:Math.abs,sqrt:Math.sqrt,sin:x=>Math.sin(x*deg),cos:x=>Math.cos(x*deg),floor:Math.floor,
  ceil:Math.ceil,round:Math.round,fract:x=>x-Math.floor(x),sign:Math.sign,log:Math.log};
const statistics={
  sum,mean:a=>sum(a)/a.length,min,max,range:a=>max(a)-min(a),
  median:a=>{const b=sorted(a),k=Math.floor(b.length/2);return (b[k]+b[Math.floor((b.length-1)/2)])/2;},
  sigma:a=>{const m=sum(a)/a.length;return Math.sqrt(sum(a.map(x=>(x-m)**2))/a.length);}
};
const empty='数列に値が残りません。条件を調整してください。';
const requireValues=a=>{assert(a.length,empty);return a;};
const span=(a,t)=>{
  const pos=unit(t)*(a.length-1),i=Math.floor(pos);
  return lerp(a[i],a[Math.min(i+1,a.length-1)],pos-i);
};

export const seriesNodes={
  progression:generate('等差数列',{count:amount,start,step:number('公差',1)},p=>sequence(p.count,i=>p.start+i*p.step)),
  linspace:generate('両端を等分',{count:amount,first:number('最初',0),last:number('最後',1)},p=>
    sample(p.count,t=>lerp(p.first,p.last,t)),'最初と最後の値を含めます。個数が1なら最初の値だけを返します。'),
  geometric:generate('等比数列',{count:amount,start,ratio:number('公比',.95)},p=>sequence(p.count,i=>p.start*p.ratio**i)),
  sequence4:generate('4つの値',{a:number('値 A',1),b:number('値 B',.4),c:number('値 C',.7),d:number('値 D',.4)},p=>[p.a,p.b,p.c,p.d],
    '4つの値を順に出力します。図形の個数が多い場合はこの順に繰り返します。'),
  waveSeries:generate('波形の数列',{count:amount,cycles:number('周期数',3),phase,amp:number('振幅',.5),base:number('中心値',.5),
    mode:choices('波形',{sin:'正弦波',triangle:'三角波',saw:'のこぎり波',square:'矩形波'},'sin')},p=>sequence(p.count,i=>{
      const a=i*p.cycles/p.count+p.phase/360;
      return p.base+p.amp*wave[p.mode](a-Math.floor(a));
    }),'周期の終点を含めずにサンプルします。円形に配置すると始点と終点が重なりません。'),
  bellSeries:generate('釣鐘型の数列',{count:amount,peak:number('中心 %',50),width:positive('標準偏差 %',17)},p=>
    sample(p.count,t=>Math.exp(-.5*((t*100-p.peak)/p.width)**2))),
  randomSeries:generate('乱数列',{count:amount,...range,seed},p=>{
    const rng=randomSequence(p.seed);
    return sequence(p.count,()=>lerp(p.low,p.high,rng()));
  }),
  noiseSeries:generate('滑らかな乱数列',{count:amount,scale:positive('区間数',7),offset:number('開始位置',0),seed},p=>
    sample(p.count,t=>noise(p.offset+t*p.scale,0,p.seed))),
  fibonacci:generate('フィボナッチ数列',{count:count('個数',10,58)},p=>{
    let a=0,b=1;return sequence(p.count,()=>{[a,b]=[b,a+b];return a;});
  }),
  binomial:generate('二項係数',{n:count('次数',8,42,0)},p=>{
    let c=1;return sequence(p.n+1,i=>{if(i)c=Math.round(c*(p.n-i+1)/i);return c;});
  }),
  rhythm:generate('均等なリズム',{count:amount,hits:count('強拍の数',7,4096),offset:count('ずらす',0,4096,0)},p=>{
    assert(p.hits<=p.count,'強拍の数を個数以下にしてください。');
    return sequence(p.count,i=>Number(((i+p.offset)*p.hits)%p.count<p.hits));
  },'指定した個数の1をできるだけ均等に置き、残りを0にします。選別にも使えます。'),

  pointData:read('点ごとの数値',{points,mode:choices('取得',{x:'X 座標',y:'Y 座標',angle:'向き °',i:'番号',t:'進み具合'},'x')},p=>
    sample(p.points.length,(t,i)=>({x:p.points[i].x,y:p.points[i].y,angle:(p.points[i].angle??0)/deg,i:i+1,t})[p.mode])),
  distanceField:read('基準点からの距離',{points,...center},p=>p.points.map(v=>distance(v,p))),
  angleField:read('基準点からの角度',{points,...center},p=>p.points.map(v=>delta(p,v)/deg)),
  proximity:read('点群までの距離',{points,target:port('相手の点群','points')},p=>{
    limit(p.points.length*p.target.length,500000);
    return p.points.map(v=>p.target.reduce((m,w)=>Math.min(m,distance(v,w)),Infinity));
  }),
  noiseField:read('位置のノイズ',{points,scale:positive('格子間隔',75),seed},p=>p.points.map(v=>noise(v.x/p.scale,v.y/p.scale,p.seed)),
    '近い点ほど似た値をとる0〜1の数列に変換します。点の順序を変えても同じ位置では同じ値になります。'),
  pointGaps:read('前の点との距離',{points},p=>p.points.map((v,i)=>i?distance(v,p.points[i-1]):0)),
  turnAngles:read('点ごとの曲がり角',{points,mode:choices('両端',{open:'開く',close:'閉じる'},'open')},p=>{
    const a=p.points,n=a.length;
    return a.map((v,i)=>{
      if(p.mode==='open'&&(!i||i===n-1))return 0;
      const angle=delta(v,a[(i+1)%n])-delta(a[(i+n-1)%n],v);
      return Math.atan2(Math.sin(angle),Math.cos(angle))/deg;
    });
  }),
  shapeData:read('図形ごとの数値',{geometry,mode:choices('取得',{length:'輪郭の長さ',area:'面積',n:'頂点数',width:'幅',height:'高さ',x:'中心 X',y:'中心 Y',stroke:'線幅',i:'番号'},'length')},p=>p.geometry.map((s,i)=>{
    if(p.mode==='length')return polylineLength(s);
    if(p.mode==='area')return s.closed?Math.abs(signedArea(s)):0;
    if(p.mode==='n')return s.points.length;
    if(p.mode==='stroke')return s.width;
    if(p.mode==='i')return i+1;
    if(p.mode==='x'||p.mode==='y')return bounds([s])[p.mode];
    return pointBounds(s)[p.mode];
  })),
  edgeLengths:read('各辺の長さ',{geometry},p=>p.geometry.flatMap(s=>sequence(s.points.length-Number(!s.closed),
    i=>distance(s.points[i],s.points[(i+1)%s.points.length])))),

  seriesMath:process('数列どうしの計算',{...pairSeries,op:choices('演算',{add:'＋',sub:'−',mul:'×',div:'÷',min:'小さい方',max:'大きい方'},'mul')},p=>
    sequence(Math.max(p.a.length,p.b.length),i=>operations[p.op](cycle(p.a,i),cycle(p.b,i))),repeating),
  scaleValues:process('数列の倍率と加算',{series,scale:number('倍率',2),offset:number('加算',0)},p=>p.series.map(x=>x*p.scale+p.offset)),
  seriesFunction:process('数列に関数を適用',{series,fn:choices('関数',{abs:'絶対値',sqrt:'平方根',sin:'sin（度）',cos:'cos（度）',floor:'切り下げ',ceil:'切り上げ',round:'四捨五入',fract:'小数部',sign:'符号',log:'自然対数'},'abs')},p=>p.series.map(unary[p.fn])),
  exponentSeries:process('数列のべき乗',{series,power:number('指数',2)},p=>p.series.map(x=>x**p.power)),
  normalizeSeries:process('数列を正規化',{series,...range},p=>{
    const lo=min(p.series),hi=max(p.series);
    return p.series.map(x=>lerp(p.low,p.high,hi===lo ? .5 : (x-lo)/(hi-lo)));
  },'最小値と最大値を指定した両端に合わせます。全て同じ値の場合は中央の値を返します。'),
  clampSeries:process('数列に上下限',{series,...range},p=>{
    assert(p.low<=p.high,'上下限を確認してください。');
    return p.series.map(x=>Math.max(p.low,Math.min(p.high,x)));
  }),
  easeSeries:process('数列に緩急',{series,mode:choices('曲線',{smooth:'滑らか',in:'加速',out:'減速',cos:'余弦'},'smooth')},p=>p.series.map(x=>{
    const t=unit(x);
    return p.mode==='in'?t*t:p.mode==='out'?1-(1-t)**2:p.mode==='cos'?(1-Math.cos(t*Math.PI))/2:ramp(t);
  }),'0〜1の範囲の値に加速や減速をつけます。'),
  threshold:process('しきい値で判定',{series,cut:number('しきい値',.5),mode:choices('条件',{above:'以上',below:'未満'},'above')},p=>
    p.series.map(v=>Number((v>=p.cut)===(p.mode==='above')))),
  accumulate:process('累積和',{series,initial:number('初期値',0)},p=>{
    let total=p.initial;return p.series.map(v=>total+=v);
  }),
  differences:process('数列の差分',{series},p=>p.series.map((v,i)=>i?v-p.series[i-1]:0)),
  averageSeries:process('移動平均',{series,radius:count('前後の個数',2,1024)},p=>{
    const sums=[0];
    for(const x of p.series)sums.push(sums.at(-1)+x);
    return p.series.map((_,i)=>{
      const a=Math.max(0,i-p.radius),b=Math.min(p.series.length,i+p.radius+1);
      return (sums[b]-sums[a])/(b-a);
    });
  }),
  sortSeries:edit('数列を並べ替え',{series,mode:choices('順序',{up:'昇順',down:'降順',reverse:'逆順'},'up')},p=>
    p.mode==='reverse'?[...p.series].reverse():p.mode==='down'?sorted(p.series).reverse():sorted(p.series)),
  shiftSeries:edit('数列をずらす',{series,shift:number('ずらす個数',1,-32768,32768,true)},p=>{
    const n=p.series.length;return sequence(n,i=>cycle(p.series,i+n-p.shift%n));
  }),
  concatSeries:edit('数列を連結',pairSeries,p=>[...p.a,...p.b]),
  weaveSeries:edit('数列を交互に編む',pairSeries,p=>{
    const result=[];
    for(let i=0;i<Math.max(p.a.length,p.b.length);i++){
      if(i<p.a.length)result.push(p.a[i]);if(i<p.b.length)result.push(p.b[i]);
    }
    return result;
  }),
  repeatSeries:edit('数列を反復',{series,times:count('回数',3,1024),mode:choices('対象',{list:'列全体',item:'各要素'},'list')},p=>{
    const n=p.times*p.series.length;limit(n);
    return sequence(n,i=>p.mode==='list'?cycle(p.series,i):p.series[Math.floor(i/p.times)]);
  }),
  sliceSeries:edit('数列を切り出す',{series,index,count:amount},p=>requireValues(p.series.slice(p.index-1,p.index-1+p.count))),
  resampleSeries:edit('数列を補間',{series,count:count('個数',64,32768)},p=>sample(p.count,t=>span(p.series,t))),
  filterSeries:edit('数列を選別',{series,mask:port('条件列','series')},p=>requireValues(p.series.filter((_,i)=>cycle(p.mask,i)!==0))),
  seriesLength:measure('数列の個数',{series},p=>p.series.length),
  seriesStats:measure('数列の統計',{series,mode:choices('統計量',{sum:'合計',mean:'平均',min:'最小',max:'最大',range:'範囲',median:'中央値',sigma:'標準偏差'},'mean')},p=>statistics[p.mode](p.series)),
  seriesAt:measure('番号で値を取得',{series,index},p=>{
    assert(p.index<=p.series.length,'番号が数列の個数を超えています。');return p.series[p.index-1];
  }),
  seriesSample:measure('途中の値を取得',{series,t:number('位置 %',50,0,100)},p=>span(p.series,p.t/100)),
  peakIndex:measure('最大・最小の番号',{series,mode:choices('対象',{min:'最小',max:'最大'},'max')},p=>p.series.indexOf(statistics[p.mode](p.series))+1),
  dotSeries:measure('数列の内積',pairSeries,p=>{
    assert(p.a.length===p.b.length,'2つの数列の個数をそろえてください。');
    return sum(p.a.map((v,i)=>v*p.b[i]));
  })
};
