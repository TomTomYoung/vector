import {category,center,radius,angle,count,number,positive,choices,sequence,seed,randomSequence,pt,shape,polar,deg,tau,mix} from './kit.js';

const draw=category('フラクタル');
const depth=(value,max)=>count('反復回数',value,max,0);
const side=positive('一辺',340);
const box=(x,y,w,h)=>shape([pt(x,y),pt(x+w,y),pt(x+w,y+h),pt(x,y+h)]);
function gasket(tri,depth,items){
  if(!depth){items.push(shape(tri));return;}
  for(let i=0;i<3;i++){
    const a=tri[i];
    gasket([a,mix(a,tri[(i+1)%3],.5),mix(a,tri[(i+2)%3],.5)],depth-1,items);
  }
}
// Integer Hilbert index to grid point, using rotations of the smaller squares.
function hilbert(i,n){
  let x=0,y=0;
  for(let s=1;s<n;s*=2){
    const rx=i>>1&1,ry=(i^rx)&1;
    if(!ry){
      if(rx){x=s-1-x;y=s-1-y;}
      [x,y]=[y,x];
    }
    x+=s*rx;y+=s*ry;i>>=2;
  }
  return pt(x,y);
}

export const fractals={
  koch:draw('コッホ雪片',{...center,radius,depth:depth(4,6)},p=>{
    let a=sequence(3,i=>polar(p,p.radius,tau*i/3-Math.PI/2));
    for(let j=0;j<p.depth;j++){
      a=a.flatMap((v,i)=>{
        const w=a[(i+1)%a.length],b=mix(v,w,1/3),c=mix(v,w,2/3),m=mix(b,c,.5);
        return [v,b,pt(m.x+(c.y-b.y)*Math.sqrt(3)/2,m.y-(c.x-b.x)*Math.sqrt(3)/2),c];
      });
    }
    return [shape(a)];
  }),
  dragon:draw('ドラゴン曲線',{...center,w:side,depth:depth(10,14),turn:choices('折る側',{left:'左',right:'右'},'left')},p=>{
    let a=[pt(p.x-p.w/2,p.y),pt(p.x+p.w/2,p.y)];
    for(let j=0;j<p.depth;j++){
      const next=[a[0]];
      for(let i=1;i<a.length;i++){
        const b=a[i-1],c=a[i],m=mix(b,c,.5),s=(i%2?1:-1)*(p.turn==='left'?1:-1);
        next.push(pt(m.x+s*(c.y-b.y)/2,m.y-s*(c.x-b.x)/2),c);
      }
      a=next;
    }
    return [shape(a,false)];
  }),
  hilbert:draw('ヒルベルト曲線',{...center,w:side,order:count('次数',4,7)},p=>{
    const n=2**p.order;
    return [shape(sequence(n*n,i=>{
      const a=hilbert(i,n);
      return pt(p.x+(a.x/(n-1)-.5)*p.w,p.y+(a.y/(n-1)-.5)*p.w);
    }),false)];
  }),
  tree:draw('枝分かれの木',{...center,length:positive('幹の長さ',105),scale:number('縮小率',.72,.05,1),
    angle:number('向き °',-90),spread:number('開き角 °',26),depth:depth(7,9),width:positive('幹の太さ',6)},p=>{
    const a=[];
    function branch(v,k,d){
      const w=polar(v,p.length*p.scale**k,d);
      a.push({...shape([v,w],false),width:p.width*.73**k});
      if(k<p.depth)for(const sign of [-1,1])branch(w,k+1,d+sign*p.spread*deg);
    }
    branch(pt(p.x,p.y),0,p.angle*deg);
    return a;
  },'中心座標は幹の根元です。反復回数が増えるごとに枝が二股に分かれます。'),
  gasket:draw('シェルピンスキー三角形',{...center,radius,angle,depth:depth(4,6)},p=>{
    const result=[];
    gasket(sequence(3,i=>polar(p,p.radius,tau*i/3-Math.PI/2+p.angle*deg)),p.depth,result);
    return result;
  }),
  carpet:draw('シェルピンスキー絨毯',{...center,w:side,depth:depth(3,3)},p=>{
    const result=[];
    function tile(x,y,w,d){
      if(!d){result.push(box(x,y,w,w));return;}
      for(let i=0;i<9;i++)if(i!==4)tile(x+w*(i%3)/3,y+w*Math.floor(i/3)/3,w/3,d-1);
    }
    tile(p.x-p.w/2,p.y-p.w/2,p.w,p.depth);
    return result;
  }),
  cantor:draw('カントール集合',{...center,w:positive('幅',540),height:positive('帯の高さ',15),gap:positive('行間隔',36),depth:depth(4,9)},p=>{
    const result=[];
    function third(x,w,d){
      result.push(box(x,p.y+(d-p.depth/2)*p.gap-p.height/2,w,p.height));
      if(d<p.depth){third(x,w/3,d+1);third(x+2*w/3,w/3,d+1);}
    }
    third(p.x-p.w/2,p.w,0);
    return result;
  }),
  fern:category('フラクタル','points')('シダの点群',{...center,h:positive('高さ',390),count:count('点数',900,16384),seed},p=>{
    const random=randomSequence(p.seed);
    let x=0,y=0;
    return sequence(p.count,()=>{
      const t=random();
      if(t<.01)[x,y]=[0,.16*y];
      else if(t<.86)[x,y]=[.85*x+.04*y,-.04*x+.85*y+1.6];
      else if(t<.93)[x,y]=[.2*x-.26*y,.23*x+.22*y+1.6];
      else [x,y]=[-.15*x+.28*y,.26*x+.24*y+.44];
      return pt(p.x+x*p.h/10,p.y+(.5-y/10)*p.h);
    });
  },'バーンズリーのシダを生成します。「点ごとに円」や「点に配置」に渡すときは1024点以下にします。')
};
