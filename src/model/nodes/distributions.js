import {category,points,geometry,center,angle,radius,count,number,positive,seed,randomSequence,pt,polar,sequence,deg,tau,
  wholePath,limit,assert,choices} from './kit.js';
import {distance} from './series.js';
import {pointAtLength} from '../polyline.js';
import {closestOnSegment} from '../../utils/geometry.js';
import {polylineLength} from '../measurements.js';

const make=category('点の分布','points'),edit=category('点群を加工','points');
const amount=count('個数',96,4096);
const frame={...center,w:positive('幅',460),h:positive('高さ',320)};
const array={cols:count('列',12,96),rows:count('行',8,96)};
const inBox=(p,u,v)=>pt(p.x+(u-.5)*p.w,p.y+(v-.5)*p.h);
function radicalInverse(i,base){
  let v=0,d=base;
  while(i){v+=(i%base)/d;i=Math.floor(i/base);d*=base;}
  return v;
}
function minimumSpacing(p){
  const cells=new Map(),output=[],rng=randomSequence(p.seed),d=p.spacing;
  const close=(v,x,y)=>{
    for(let i=x-1;i<=x+1;i++)for(let j=y-1;j<=y+1;j++){
      const cell=cells.get(i+','+j);
      if(cell?.some(w=>distance(v,w)<d))return true;
    }
    return false;
  };
  for(let i=0;i<Math.min(20000,p.count*40)&&output.length<p.count;i++){
    const v=inBox(p,rng(),rng()),x=Math.floor(v.x/d),y=Math.floor(v.y/d);
    if(close(v,x,y))continue;
    const key=x+','+y;
    if(!cells.has(key))cells.set(key,[]);
    cells.get(key).push(v);output.push(v);
  }
  return output;
}

export const distributions={
  ellipsePoints:make('楕円上の点',{...frame,count:amount,angle},p=>sequence(p.count,i=>{
    const a=i*tau/p.count+p.angle*deg;
    return {x:p.x+p.w*Math.cos(a)/2,y:p.y+p.h*Math.sin(a)/2,angle:Math.atan2(p.h*Math.cos(a),-p.w*Math.sin(a))};
  }),'楕円をパラメータの等間隔でたどり、接線方向を記録します。'),
  ringPoints:make('同心円状の点',{...center,radius,rings:count('輪の数',6,48),count:count('最初の個数',8,96),angle,
    mode:choices('各輪の個数',{expand:'輪ごとに増加',fixed:'一定'},'expand')},p=>{
    const n=p.rings;limit(p.count*n*(p.mode==='expand'?(n+1)/2:1));
    return sequence(n,k=>{
      const m=p.count*(p.mode==='expand'?k+1:1);
      return sequence(m,i=>{
        const a=tau*i/m+k*p.angle*deg;
        return {...polar(p,p.radius*(k+1)/n,a),angle:a};
      });
    }).flat();
  }),
  trianglePoints:make('三角形に配列',{...center,rows:count('段数',12,128),spacing:positive('間隔',24)},p=>
    sequence(p.rows,row=>sequence(row+1,i=>pt(p.x+(i-row/2)*p.spacing,p.y+(row-(p.rows-1)/2)*p.spacing*Math.sqrt(3)/2))).flat()),
  stratified:make('区画ごとに散布',{...frame,...array,seed},p=>{
    const rng=randomSequence(p.seed);
    return sequence(p.rows*p.cols,i=>inBox(p,(i%p.cols+rng())/p.cols,(Math.floor(i/p.cols)+rng())/p.rows));
  },'矩形を等分し、各区画に1点ずつランダムに置きます。'),
  separated:make('間隔を保って散布',{...frame,count:count('上限個数',140,1024),spacing:positive('最小間隔',25),seed},minimumSpacing,
    '既にある点に近すぎる候補を除きます。領域や最小間隔によって上限個数より少なくなります。'),
  halton:make('ハルトン列の点',{...frame,count:amount,skip:count('読み飛ばす',0,100000,0)},p=>
    sequence(p.count,i=>inBox(p,radicalInverse(i+p.skip+1,2),radicalInverse(i+p.skip+1,3)))),
  globe:make('球面を投影',{...center,radius,count:amount,angle,tilt:number('傾き °',25)},p=>{
    const c=Math.cos(p.tilt*deg),s=Math.sin(p.tilt*deg);
    return sequence(p.count,i=>{
      const a=i*Math.PI*(3-Math.sqrt(5))+p.angle*deg;
      const y=2*(i+.5)/p.count-1,r=Math.sqrt(1-y*y),z=r*Math.sin(a);
      return pt(p.x+p.radius*r*Math.cos(a),p.y+p.radius*(c*y-s*z));
    });
  },'フィボナッチ格子で球面に点を配り、裏側も含め平面へ正投影します。'),
  sectorPoints:make('扇状の格子',{...center,radius,angle,spread:number('開き角 °',100,-360,360),
    rows:count('段数',7,96),cols:count('列',11,96,2)},p=>sequence(p.rows*p.cols,i=>{
      const a=(p.angle+p.spread*((i%p.cols)/(p.cols-1)-.5))*deg;
      return {...polar(p,p.radius*(1+Math.floor(i/p.cols))/p.rows,a),angle:a};
  })),
  projectPoints:edit('輪郭へ投影',{points,geometry},p=>{
    const lines=p.geometry.map(wholePath);
    limit(p.points.length*lines.reduce((sum,a)=>sum+a.length,0),400000);
    return p.points.map(v=>{
      let best=Infinity,result;
      for(const a of lines)for(let i=1;i<a.length;i++){
        const {point}=closestOnSegment(v,a[i-1],a[i]),d=distance(v,point);
        if(d<best){best=d;result=point;}
      }
      return result;
    });
  },'各点に最も近い輪郭上の位置を返します。'),
  pointOnPath:make('輪郭上の位置',{geometry,at:number('位置 %',50,0,100)},p=>p.geometry.map(s=>
    pointAtLength({points:wholePath(s),length:polylineLength(s)*p.at/100}))),
  reflectPoints:edit('点群を鏡映',{points,...center,angle:number('軸の角度 °',90)},p=>{
    const a=2*p.angle*deg,c=Math.cos(a),s=Math.sin(a);
    return p.points.map(v=>{
      const x=v.x-p.x,y=v.y-p.y;
      return {x:p.x+c*x+s*y,y:p.y+s*x-c*y,angle:a-(v.angle??0)};
    });
  })
};
