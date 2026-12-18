import {cubicLine} from './drawing.js';
import {category,center,angle,radius,number,positive,count,steps,sequence,pt,shape,polar,deg,tau,assert,lerp} from './kit.js';

const draw=category('記号・輪郭');
const curve=category('曲線・数式');
const dimensions={...center,w:positive('幅',240),h:positive('高さ',140)};
const arcFields={...center,radius,start:number('開始角 °',-120),sweep:number('回転角 °',240,-360,360),steps};
const turns=number('巻き数',5,-50,50);
const frequency=count('周波数',5,100);
function path(n,fn,closed=false){
  return [shape(sequence(n+Number(!closed),i=>fn(i/n)),closed)];
}
function arc(p,r){
  assert(p.sweep!==0,'回転角を0以外にしてください。');
  return sequence(p.steps+1,i=>polar(p,r,(p.start+p.sweep*i/p.steps)*deg));
}
function outline(p,list){
  return [shape(list.map(([x,y])=>pt(p.x+x,p.y+y)))];
}
const spin=(p,t)=>p.angle*deg+p.turns*t*tau;

export const generators={
  arc:curve('円弧',arcFields,p=>[shape(arc(p,p.radius),false)]),
  sector:draw('扇形',arcFields,p=>{
    if(Math.abs(p.sweep)===360)return [shape(arc(p,p.radius).slice(0,-1))];
    return [shape([pt(p.x,p.y),...arc(p,p.radius)])];
  }),
  annularSector:draw('帯状の円弧',{...arcFields,inner:positive('内半径',76)},p=>{
    assert(p.inner<p.radius&&Math.abs(p.sweep)<360,'内半径を小さくし、回転角は一周未満にしてください。');
    return [shape([...arc(p,p.radius),...arc(p,p.inner).reverse()])];
  }),
  roundRect:draw('角丸長方形',{...dimensions,corner:positive('角半径',30),n:count('角の分割',12,64)},p=>{
    const r=Math.min(p.corner,p.w/2,p.h/2);
    const corners=sequence(4,i=>pt(p.x+(i===0||i===3?1:-1)*(p.w/2-r),p.y+(i<2?1:-1)*(p.h/2-r)));
    return [shape(corners.flatMap((c,i)=>{
      const next=corners[(i+1)%4];
      const samples=p.n+Number(c.x!==next.x||c.y!==next.y);
      return sequence(samples,j=>polar(c,r,(i+j/p.n)*Math.PI/2));
    }))];
  }),
  gear:draw('歯車',{...center,radius,depth:positive('歯の高さ',18),teeth:count('歯数',14,100,3),angle},p=>{
    assert(p.depth<p.radius,'歯の高さを半径より小さくしてください。');
    return path(4*p.teeth,t=>polar(p,Math.round(t*4*p.teeth)%4<2?p.radius-p.depth:p.radius,t*tau+p.angle*deg),true);
  },'台形の歯を並べる図案用の輪郭です。機械設計用の歯形ではありません。'),
  cross:draw('十字形',{...dimensions,bar:positive('太さ',44)},p=>{
    const a=p.w/2,b=p.h/2,t=p.bar/2;
    assert(t<Math.min(a,b),'太さを幅と高さより小さくしてください。');
    return outline(p,[[-t,-b],[t,-b],[t,-t],[a,-t],[a,t],[t,t],[t,b],[-t,b],[-t,t],[-a,t],[-a,-t],[-t,-t]]);
  }),
  arrow:draw('矢印',{...dimensions,tip:positive('先端長',80),bar:positive('軸の太さ',45)},p=>{
    const a=p.w/2,b=p.h/2,t=p.bar/2,c=a-p.tip;
    assert(p.tip<p.w&&t<b,'先端長と軸の太さを小さくしてください。');
    return outline(p,[[-a,-t],[c,-t],[c,-b],[a,0],[c,b],[c,t],[-a,t]]);
  }),
  heart:draw('ハート',{...center,radius,steps},p=>path(p.steps,t=>{
    const a=t*tau;
    return pt(p.x+p.radius*Math.sin(a)**3,p.y-p.radius*(13*Math.cos(a)-5*Math.cos(2*a)-2*Math.cos(3*a)-Math.cos(4*a))/16);
  },true)),
  superellipse:curve('超楕円',{...dimensions,power:number('指数',4,.1,20),steps},p=>{
    const f=x=>Math.abs(x)<1e-12?0:Math.sign(x)*Math.abs(x)**(2/p.power);
    return path(p.steps,t=>pt(p.x+p.w*f(Math.cos(t*tau))/2,p.y+p.h*f(Math.sin(t*tau))/2),true);
  },'指数2で楕円、1で菱形、2より大きいと四隅が丸い矩形に近づきます。'),
  spiral:curve('らせん',{...center,inner:number('開始半径',5,0),radius,turns,angle,steps},p=>
    path(p.steps,t=>polar(p,lerp(p.inner,p.radius,t),spin(p,t)))),
  logSpiral:curve('対数らせん',{...center,inner:positive('開始半径',2),radius,turns:number('巻き数',2.5,-50,50),angle,steps},p=>
    path(p.steps,t=>polar(p,p.inner*(p.radius/p.inner)**t,spin(p,t)))),
  rose:curve('バラ曲線',{...center,radius,frequency,angle,steps:count('分割数',360,1024,8)},p=>
    path(p.steps,t=>{
      const a=t*(p.frequency%2?Math.PI:tau);
      return polar(p,p.radius*Math.cos(p.frequency*a),a+p.angle*deg);
    },true),'周波数が奇数ならその数、偶数なら2倍の花びらを描きます。'),
  lissajous:curve('リサージュ曲線',{...dimensions,fx:count('横の周波数',3,80),fy:count('縦の周波数',4,80),phase:number('位相 °',90),steps},p=>
    path(p.steps,t=>pt(p.x+p.w/2*Math.sin(p.fx*t*tau+p.phase*deg),p.y+p.h/2*Math.sin(p.fy*t*tau)),true)),
  hypotrochoid:curve('内トロコイド',{...center,fixed:count('外の円',7,40,2),rolling:count('内の円',3,39),radius,pen:positive('ペン半径',76),steps:count('分割数',480,1024,12)},p=>{
    assert(p.fixed>p.rolling,'外の円の値を大きくしてください。');
    const gcd=(a,b)=>b?gcd(b,a%b):a;
    return path(p.steps,t=>{
      const a=t*tau*p.rolling/gcd(p.fixed,p.rolling);
      return polar(polar(p,p.radius,a),p.pen,-a*(p.fixed-p.rolling)/p.rolling);
    },true);
  },'内側で転がる円の軌跡です。2つの円の整数比で閉じる周期を決めます。'),
  sine:curve('正弦波',{...center,w:positive('幅',420),amp:number('振幅',45),cycles:number('波の数',3),phase:number('位相 °',0),steps},p=>
    path(p.steps,t=>pt(p.x+p.w*(t-.5),p.y+p.amp*Math.sin(t*tau*p.cycles+p.phase*deg)))),
  cubic:curve('3次ベジェ',{x1:number('始点 X',150),y1:number('始点 Y',360),x2:number('制御1 X',280),y2:number('制御1 Y',20),
    x3:number('制御2 X',480),y3:number('制御2 Y',560),x4:number('終点 X',630),y4:number('終点 Y',200),steps},p=>
    [cubicLine([1,2,3,4].map(i=>pt(p['x'+i],p['y'+i])),p.steps)],
    'プレビューの点をドラッグして形を変えます。分割数は頂点を使う加工の精度です。SVGには3次ベジェとして出力します。'),
  flower:curve('波打つ円',{...center,radius,amp:number('振幅',22),frequency,phase:number('位相 °',0),steps},p=>
    path(p.steps,t=>polar(p,p.radius+p.amp*Math.sin(t*tau*p.frequency+p.phase*deg),t*tau),true)),
};
