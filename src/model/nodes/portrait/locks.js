import {curveAt,between,joinCurves,linear,radial,stop,dark,light} from './brush.js';
import {colorMix as mix} from '../kit.js';

// Parameterize a tapered lock by the two cubics sharing its root and tip.
// Reflections are cut out of the same ruled surface as the strand highlights.
export function palette(hair){
  const cool=Math.max(0,Math.min(1,(parseInt(hair.slice(5),16)-parseInt(hair.slice(1,3),16))/100));
  const shadow=mix(dark(hair,.51),'#064985',.4*cool);
  return {base:hair,shadow,deep:dark(shadow,.2),ink:dark(shadow,.52),
    sky:light(hair,.39),ice:mix(light(hair,.62),'#93fffe',.49*cool)};
}
export function lock(b,pal,data,rng,gloss=1,fibers=3){
  const [x,y,u,v,a,d,e,f,g,h,i,j,brightness=.78,glint=.3]=data;
  const left=[x,y,a,d,e,f,u,v],right=[x,y,g,h,i,j,u,v];
  const {shadow,deep,sky,ice}=pal;
  const color=t=>t<.4?mix(deep,shadow,Math.max(0,t)*2.5):mix(shadow,sky,Math.min(1,(t-.4)/.6));
  const shine=Math.min(.94,brightness+.28);
  const fill=linear([color(brightness*.59),stop(.12,color(shine)),stop(.37,color(brightness+.18)),
    stop(.7,color(brightness*.9)),color(brightness*.56)],0,0,.085,.99);
  const {path}=b;
  const shape=path(joinCurves(left,right),fill,shadow,1.16);
  shape.strokeOpacity=.57;
  const at=(t,k)=>curveAt(between(left,right,k),t);
  const trace=(t,k)=>[...at(t,k)];
  const filament=(k,l,w,c,o)=>{
    const a=between(left,right,k),r=between(left,right,l);
    const slices=[0,1,2,3].map(j=>between(a,r,j/3).slice(j*2,j*2+2)).flat();
    b.blade(slices,w,c,o);
  };
  filament(.024,.02,brightness>.6?2.5:1.8,light(ice,.45),.45*gloss);
  for(let q=0;q<fibers;q++){
    const k=rng()*.91+.04;
    filament(k,Math.min(.99,k+.13*rng()),.38+rng()*.95,q%2?deep:ice,q%2 ? .21 : .42*gloss);
  }
  if(!gloss||glint<=0)return;
  // A broad, soft reflection plus irregular points of specular light.
  const size=.056+.046*rng();
  const pos=k=>glint+.034+(k-.5)*.058;
  const ribbon=[...at(pos(.03)-size,.03)];
  for(let q=1;q<=7;q++){const k=.03+q*.134;ribbon.push(at(pos(k)-size,k));}
  for(let q=7;q>=0;q--){const k=.03+q*.134;ribbon.push(at(pos(k)+size*1.5,k));}
  path(ribbon,radial([stop(0,ice,.97),stop(1,ice,0)],.5,.5,.54),'none',0,.72*gloss);
  const chips=brightness>.55?4:2;
  for(let q=0;q<chips;q++){
    const k=(q+.7+rng()*.35)/(chips+1),s=(.33+rng()*.46)/chips;
    const t=pos(k)+.04*(rng()-.5),lo=t-size*(.65+rng()),hi=t+size*(.6+1.2*rng());
    const tip=at(hi,k+.014),root=at(lo,k-.04);
    path([...root,trace(t-.008,k+s*.55),tip,trace(t+.03,k),trace(t+.057,k-s*.35),trace(t,k-s*.64)],
      linear([stop(0,ice,0),stop(.31,ice),stop(.51,light(ice,.84)),stop(.74,ice,.91),stop(1,ice,0)]),'none',0,(.76+rng()*.23)*gloss);
  }
}
