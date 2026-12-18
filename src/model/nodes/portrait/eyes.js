import {brush,linear,radial,soft,stop,light,dark,inside} from './brush.js';
import {colorMix as mix} from '../kit.js';

function iris(b,c,glow){
  const {dot,blade}=b;
  const edge=dark(c,.75),core=dark(c,.94),ice=mix(c,'#dfffff',.62);
  dot(0,0,32,38,linear([edge,stop(.32,dark(c,.68)),stop(.59,mix(c,'#1d59a9',.5)),stop(.84,c),light(c,.48)]),1,edge,1.9);
  dot(0,14,30,24,radial([light(c,.58),stop(.55,c,.8),stop(1,c,0)]),.94);
  dot(0,0,31,37,radial([stop(0,c,0),stop(.73,c,0),stop(1,edge,.73)]));
  for(let i=0;i<11;i++){
    const a=.27+i*.26,x=Math.cos(a),y=Math.sin(a);
    blade([x*12,y*13,x*18,y*16,x*20,y*25,x*28,y*32],i%3===0?1.6:.66,i%2?ice:light(c,.73),i%3===0 ? .56 : .35);
  }
  dot(0,-1,9,17,soft(core),.78);
  dot(0,-1,7.1,15.8,linear(['#090c25','#020719','#192044']));
  blade([-1,-12,-.8,-8,.3,3,.1,7],2.3,'#ffffff',.95);
  if(glow>0){
    dot(-18,-13,13,9,soft('#ffffff'),glow*.73);
    dot(-18,-13,5.7,4.2,'#ffffff',glow);
    dot(-10,-9,2.6,2.1,'#fbffff',glow);
    dot(16,20,7,7,soft('#ffffff'),glow*.97);
    dot(16,20,3.9,3.7,'#ffffff',glow);
    dot(21,14,1.45,1.5,'#ffffff',glow);
    blade([-15,27,-9,34,7,34,11,27],2,light(c,.78),glow*.76);
  }
}

function eye(p,v,b,x,y,sx,sy,side){
  const {brow,opening,gaze,shine,iris:color}=v;
  const k=opening/100,m=sx<0?-1:1,ink='#16192d',outer='#352431',crease=mix(p.skin,'#ac5440',.59);
  const base=b.local((a,h)=>[x+a*sx*v.size,y+h*sy*v.size]);
  base.blade([-47,-54-brow,-15,-68-brow,27,-69,65,-57],7.3,dark(p.hair,.65),.97);
  base.blade([-48,-54-brow,-25,-62-brow,16,-65,38,-62],2.5,dark(p.hair,.22),.8);
  const lift=(1-k)*14;
  const upper=base.local((x,y)=>[x,y+lift]);
  upper.dot(9,-17,65,29,soft('#a64148'),.23);
  upper.blade([-43,-4,-28,-36,12,-48,48,-31],2.3,crease,.78);
  upper.blade([-41,-4,-23,-30,13,-39,36,-28],1.5,light(p.skin,.72));
  if(k<.055){
    base.blade([-45,8,-28,24,20,29,59,0],7,ink);
    for(let i=0;i<3;i++)base.blade([27+i*7,16-i*3,33+i*8,17-i*3,40+i*9,16-i*3,44+i*10,11-i*4],2,ink);
    return;
  }
  const shell=base.local((x,y)=>[x,(y-10)*k+10]);
  const {path,blade,line}=shell;
  const contour=side?[-38,-6,[-24,-23,20,-31,52,-20],[35,8,-1,26,-31,26],[-35,17,-37,7,-38,-6]]:
    [-44,6,[-32,-25,12,-32,54,-21],[48,9,30,36,1,32],[-21,31,-42,22,-44,6]];
  const white=path(contour,linear(['#33304d',stop(.32,'#cfccdc'),stop(.6,'#fffbf8'),'#fffefa']),outer,1.25);
  inside(b,white,()=>{
    const ix=side?-19+gaze*.47:m*gaze-(p.view===1?m*7:1);
    const ib=base.local((x,h)=>[ix+x*(side ? .42 : m),h+1+v.lookY]);
    path([-47,-22,[-13,-40,26,-38,58,-29],[53,-1],[10,-8,-27,-1,-46,14]],linear([stop(0,'#0a0a2a',.64),stop(1,'#070a29',0)]));
    iris(ib,color,shine/100);
  });
  if(!side)blade([4,32,28,34,45,18,53,-16],1.8,'#623640',.85);
  if(!side)for(let j=0;j<4;j++)blade([30+4*j,24-4*j,32+4*j,26-4*j,37+4*j,26-5*j,38+4*j,25-6*j],1.1,outer,.74);
  if(!side)line([-27,24,[-13,29,-4,31,5,32]],'#fff6ee',1.2,.76);
  const lash=base.local((x,h)=>[x,10+(h-10)*k]);
  lash.path([-46,8,[-37,-28,3,-42,42,-31],[53,-28,64,-27,75,-30],
    [66,-24,56,-17,51,-8],[45,-22,16,-23,0,-21],[-21,-19,-36,-11,-46,8]],
    linear(['#3c2233',ink,'#070b20'],.63,0,.4,.9),ink,1);
  lash.blade([-47,6,-29,-33,14,-30,63,-24],4.6,'#0b0f24');
  lash.blade([5,-29,32,-35,42,-23,65,-45],3.3,outer);
  lash.blade([31,-28,49,-30,55,-28,75,-38],2.7,ink);
  lash.blade([39,-23,56,-20,65,-23,82,-23],2.3,ink);
  lash.blade([47,-17,56,-18,63,-16,68,-18],3.4,'#382134');
  lash.blade([-41,-6,-32,-23,-15,-30,1,-33],1.5,'#f9e5ee',.32);
}

export function eyes(p,v){
  const b=brush(p);
  if(p.view===0){
    eye(p,v,b,226,428,-.98,.97,false);eye(p,v,b,393,435,1,1,false);
  }else if(p.view===1){
    eye(p,v,b,176,417,-.73,.96,false);eye(p,v,b,328,443,1.01,.98,false);
  }else eye(p,v,b,159,435,.79,.94,true);
  return b.items;
}

export function singleEye(p,v){
  const b=brush(p);
  eye(p,v,b,290,440,1,1,false);
  return b.items;
}
