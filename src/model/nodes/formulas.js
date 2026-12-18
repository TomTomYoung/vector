import {category,center,radius,angle,count,number,positive,steps,sequence,pt,shape,polar,deg,tau,assert} from './kit.js';

const curve=category('曲線・数式');
const width=positive('幅',460),fine=count('分割数',540,2048,12);
function trace(p,fn,closed=false){
  return [shape(sequence(p.steps+Number(!closed),i=>fn(i/p.steps)),closed)];
}

export const formulas={
  involute:curve('円の伸開線',{...center,radius:positive('基礎円半径',40),angle,turns:number('巻き数',.72,-10,10),steps},p=>
    trace(p,t=>{
      const u=t*tau*p.turns,a=p.angle*deg+u;
      return polar(polar(p,p.radius,a),-u*p.radius,a+Math.PI/2);
    }),'円に巻いた糸をほどいたときの先端の軌跡です。'),
  clothoid:curve('クロソイド',{...center,length:positive('長さ',290),angle,turn:number('方向の変化 °',160),steps},p=>{
    const list=[pt(p.x,p.y)],ds=p.length/p.steps;
    for(let i=0;i<p.steps;i++){
      const t=(i+.5)/p.steps;
      list.push(polar(list.at(-1),ds,(p.angle+p.turn*t*t)*deg));
    }
    return [shape(list,false)];
  },'始点からの距離に比例して曲率が変わります。等長の微小区間ごとに中央の接線方向に進みます。'),
  epitrochoid:curve('外トロコイド',{...center,fixed:count('固定円の比',7,40),rolling:count('動円の比',2,40),radius,
    pen:positive('ペン半径',51),steps:fine},p=>{
    const gcd=(a,b)=>b?gcd(b,a%b):a;
    const period=tau*p.rolling/gcd(p.fixed,p.rolling);
    return trace(p,t=>polar(polar(p,p.radius,t*period),-p.pen,t*period*(p.fixed+p.rolling)/p.rolling),true);
  },'外側で転がる円上の点の軌跡です。「半径」は動円の中心が回る半径です。'),
  trochoid:curve('直線上の転がり曲線',{...center,radius:positive('車輪半径',24),pen:positive('ペン半径',24),turns:positive('回転数',3),steps:fine},p=>
    trace(p,t=>{
      const a=tau*t*p.turns;
      return pt(p.x+p.radius*(a-Math.PI*p.turns)-p.pen*Math.sin(a),p.y+p.pen*Math.cos(a));
    }),'車輪とペンの半径が等しいとサイクロイドになります。'),
  lemniscate:curve('ベルヌーイの双紐線',{...center,radius,angle,steps},p=>trace(p,t=>{
    const a=t*tau,s=Math.sin(a);
    return polar(p,p.radius*Math.cos(a)/Math.sqrt(1+s*s),p.angle*deg+Math.atan(s));
  },true)),
  superformula:curve('スーパー楕円曲線',{...center,radius,m:count('対称数',6,64),n1:positive('指数 1',.45),
    n2:positive('指数 2',1.4),n3:positive('指数 3',1.4),angle,steps:fine},p=>trace(p,t=>{
    const a=tau*t,v=a*p.m/4;
    const r=p.radius*(Math.abs(Math.cos(v))**p.n2+Math.abs(Math.sin(v))**p.n3)**(-1/p.n1);
    return polar(p,r,a+p.angle*deg);
  },true),'ギーリスの式による輪郭です。対称数が奇数のときは指数2と3をそろえると継ぎ目が滑らかになります。'),
  catenary:curve('懸垂線',{...center,w:width,a:positive('係数',185),steps},p=>{
    assert(p.w/(2*p.a)<30,'係数を大きくしてください。');
    return trace(p,t=>{
      const x=p.w*(t-.5);return pt(p.x+x,p.y-p.a*(Math.cosh(x/p.a)-1));
    });
  },'指定した中心を最下点にして、両側からつるした鎖の形を描きます。'),
  butterfly:curve('蝶の曲線',{...center,scale:positive('倍率',48),angle,steps:count('分割数',1800,4096,24)},p=>trace(p,t=>{
    const a=t*12*Math.PI;
    return polar(p,p.scale*(Math.exp(Math.cos(a))-2*Math.cos(4*a)-Math.sin(a/12)**5),a-Math.PI/2+p.angle*deg);
  },true),'フェイの蝶曲線を描きます。線だけを残すには「線と塗り」で塗りを0%にします。')
};
