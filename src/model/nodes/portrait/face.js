import {brush,dark,light,radial,linear,soft,stop} from './brush.js';
import {colorMix as mix} from '../kit.js';

function ear(b,s,cx,cy,w,h,flip=false){
  const {path,blade,dot}=b.local((x,y)=>[cx+(flip?-x:x)*w/40,cy+y*h/51]);
  const shade=mix(s,'#a34126',.62),ink=mix(s,'#622111',.77);
  path([-32,-14,[-18,-58,31,-62,37,-22],[44,9,17,33,-5,46],[-18,55,-37,41,-35,26]],
    linear([light(s,.42),s,mix(s,shade,.32),s],.2,.1,.8,1),ink,1.6);
  path([-23,23,[-18,7,-29,-4,-13,-26],[6,-56,35,-27,22,-5],[13,14,8,18,-8,23]],
    radial([shade,mix(s,shade,.45),s],.43,.27,.74));
  blade([-22,6,-19,-34,12,-58,25,-15],4,ink,.86);
  path([-7,-20,[0,-11,17,-14,10,1],[9,-5,-12,-5,-8,8],[-27,-6,-13,-25,-7,-20]],
    linear([ink,shade,s]),'none',0,.83);
  blade([-9,-20,-2,-13,7,-17,14,-10],4,light(s,.72));
  blade([-26,32,-14,15,-4,20,-2,5],5,shade);
  blade([7,34,25,22,37,1,34,-19],5,light(s,.77));
  dot(-14,36,9,6,soft('#ffe2d0'),.7);
}

export function face(p,v){
  const side=p.view===2,q=p.view===1,s=p.skin;
  const b=brush(p),{path,line,blade,dot}=b;
  const ink=mix(s,'#581a0c',.79),shade=mix(s,'#ae4028',.42),rim=light(s,.85);
  if(!side&&!q){ear(b,s,144,463,36,58,true);ear(b,s,459,467,37,56);}
  if(q)ear(b,s,448,482,43,56);
  const jaw=v.chin;
  const base=side?[104,280,[102,348,127,381,113,413],[112,425,110,427,107,439],
    [102,455,86,474,71,480],[65,484,80,495,89,512],
    [95,522,89,530,94,534],[98,539,108,540,108,544],
    [106,550,107,554,111,559],[125,577,122,603+jaw,129,608+jaw],
    [143,616+jaw,202,597+jaw,227,584],[255,567,271,554,290,523],
    [350,544,436,368,407,232],[296,130,170,175,104,280]]:
    q?[119,299,[112,348,132,380,127,419],[123,463,123,494,140,517],
      [151,541,187,582,211,607+jaw],[217,617+jaw,272,600+jaw,305,592],
      [364,578,398,544,423,499],[458,424,468,325,442,241],[324,133,151,169,119,299]]:
    [129,292,[121,369,138,430,157,482],[185,560,219,570,276,607+jaw],
      [295,620+jaw,302,625+jaw,315,617+jaw],[373,590+jaw,434,553,453,479],
      [474,411,473,321,463,265],[370,133,177,143,129,292]];
  path(base,radial([light(s,.18),stop(.56,s),stop(.88,mix(s,shade,.32)),mix(s,shade,.7)],side ? .28 : .5,.72,.64),ink,1.7);
  if(side){
    path([124,584,[131,600,185,596,242,563],[216,597,142,610+jaw,131,607+jaw]],linear([s,shade]),'none',0,.41);
    blade([72,481,85,480,87,495,88,509],4,rim,.9);
    blade([113,435,109,465,92,468,80,478],3.2,rim,.88);
    blade([87,501,90,501,92,503,94,504],1.2,shade);
    dot(169,486,72,37,soft('#fc7d73'),v.blush/120);
    dot(116,517,30,20,soft('#fffbf2'),.52);
    ear(b,s,319,472,45,60);
  }else{
    if(q){
      blade([131,449,107,523,182,553,195,585],4,rim);
      blade([138,512,158,550,195,582,211,607+jaw],3,rim,.85);
    }else{
      blade([146,441,167,523,189,554,240,584],5,rim);
      blade([456,459,441,541,400,563,370,584],4,rim,.87);
    }
    const a=q?204:306,y=q?486:497;
    const tint=mix(s,'#e68672',.65);
    for(const [x,h,w] of q?[[158,469,37],[347,492,78]]:[[206,479,68],[401,484,68]]){
      dot(x,h,w,36,soft('#f57376'),v.blush/115);
      for(let i=-2;i<=2;i++)blade([x+6*i-3,h+5,x+6*i-2,h+2,x+6*i+1,h-2,x+6*i+4,h-6],1.05,tint,Math.min(1,v.blush/85));
    }
    dot(a,y+3,13,20,soft('#d56f54'),.22);
    if(q){
      path([a-2,y-1,[a+6,y-5,a+6,y-6,a+12,y-10],[a+5,y+4]],linear([shade,s]),'none',0,.63);
      blade([a-2,y-1,a,y+2,a+2,y+8,a+3,y+16],1.9,ink,.92);
      blade([a-6,y,a-3,y-5,a+5,y-9,a+7,y-14],4.2,rim);
    }else{
      blade([a,y-6,a-.6,y-2,a+1,y+3,a+.3,y+7],1.7,ink,.92);
      blade([a-4,y-9,a-4,y-7,a-4,y-3,a-4,y],2.6,rim);
    }
  }
  // Lip contour and reflected light. Smile lifts only the corners.
  const x=side?119:q?224:305,y=side?544:q?539:545;
  const k=v.smile,open=v.open;
  const a=side?99:q?192:266,d=side?137:q?259:344;
  const l=side?541:q?534-k:y-k,r=side?544-k*.5:q?547-k:y+3-k;
  dot(x,y+4,side?25:48,14,soft('#e67262'),.31);
  const upper=[a,l,[x-13,y+1,x+14,y+3,d,r]];
  if(open>0){
    path([...upper,[d-8,y+open+6,a+9,y+open+5,a,l]],linear(['#633344','#c8545b','#ff9383']),ink,1.2);
    if(open>9)blade([a+5,l+2,x-8,y+5,x+10,y+6,d-4,r+2],4,'#fff0e9',.94);
  }
  line(upper,ink,1.9);
  dot(d-1,r,1.9,1.55,dark(ink,.44));if(!side)dot(a+1,l+.5,1.6,1.45,ink);
  blade([x-8,y+10+open,x-5,y+12+open,x+5,y+11+open,x+8,y+10+open],2.2,rim,.92);
  return b.items;
}
