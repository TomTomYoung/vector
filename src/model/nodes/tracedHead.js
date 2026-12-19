// Registration space: a 366-unit square, y down. At 20° the controls were
// traced against the standard artwork. Remove the tilt about (194,183) here
// so changing the camera and the head roll remain independent operations.
// The front, 3/4, profile and back use the turnaround sheets. The two angles
// between profile and back are constructed in-betweens, not photographs.
const tilt=11*Math.PI/180,c=Math.cos(tilt),s=Math.sin(tilt);
function register(path){
  return path.map((v,i)=>i%2?183+c*(v-183)-s*(path[i-1]-194):c*(v-194)+s*(path[i+1]-183));
}
const points=(path,fx,fy)=>path.map((p,i)=>i%2?fy(p):fx(p));
const ink='#1c3157',line='#8a493c';
const blue=['#b3d3ff','#80a4dd','#35588d'];
const mix=(a,b,t)=>a+(b-a)*t;
// Jaw anchors proceed from chin to the visible ear. The return contour
// follows forehead, nose, lips and chin in the same order in every key.
// Eye records: outer aperture center, height center, half width, iris
// center, iris radius. Other measurements are not a rotation of the eyes.
const keys=[
  {a:0,chin:[0,330],jaw:[12,330,55,304,67,293,81,281,88,261,94,241],
    cheek:[-94,208,-92,237,-90,250,-87,257,-85,264,-82,273,-77,280,-73,286,-71,289,-67,293,-56,304,-14,330,0,330],
    near:[55,229,27,49,16],far:[-55,229,27,-49,16],nose:[0,262],mouth:[0,286,21],ear:[88,244,18],outer:[-149,143],root:[16,49],part:[-59,-34,-4,24,49,70],side:[87,267,115],nape:[-77,70],fringe:[-78,237]},
  {a:20,chin:register([152,325]),jaw:register([176,324,223,315,248,286,259,273,268,258,271,246]),
    cheek:register([85,209,85,227,86,239,87,246,88,253,91,261,94,269,98,278,102,284,108,292,119,305,145,325,152,325]),
    near:[43,227,29,39,18],far:[-66,225,25,-62,17],nose:register([162,255]),mouth:[-16,286,23],ear:[98,242,16],outer:[-154,156],root:[-5,27],part:[-87,-57,-22,25,43,74],side:[82,257,115],nape:[-73,74],fringe:[-95,246]},
  {a:38,chin:[-48,326],jaw:[-26,326,18,315,41,295,58,282,67,258,78,242],
    cheek:[-100,206,-98,237,-97,246,-95,260,-94,268,-91,278,-84,288,-80,295,-76,300,-70,306,-60,316,-57,326,-48,326],
    near:[19,233,32,11,17],far:[-77,216,18,-71,12.5],nose:[-56,256],mouth:[-44,284,18],ear:[74,251,23],outer:[-149,152],root:[21,47],part:[-85,-64,-43,3,24,48],side:[43,273,86],nape:[-73,68],fringe:[-95,242]},
  {a:66,chin:[-76,325],jaw:[-53,325,-10,313,5,293,20,273,31,250,40,238],
    cheek:[-102,211,-104,234,-113,246,-118,254,-108,260,-106,267,-102,274,-102,279,-102,282,-97,286,-94,290,-85,324,-76,325],
    near:[-37,228,28,-46,13],far:[-98,219,7,-98,4.7],nose:[-113,247],mouth:[-85,284,12],ear:[38,247,24],outer:[-149,151],root:[8,45],part:[-110,-96,-79,-55,-35,-17],side:[-10,278,40],nape:[-31,63],fringe:[-114,238]},
  {a:90,chin:[-86,326],jaw:[-62,325,-30,314,-15,294,-6,282,-3,265,10,242],
    cheek:[-104,220,-104,242,-124,253,-123,261,-108,269,-112,282,-110,286,-106,287,-103,289,-103,295,-94,300,-98,326,-86,326],
    near:[-69,227,21,-80,5.6],far:[-96,222,1,-96,.6],nose:[-124,254],mouth:[-96,288,9],ear:[13,248,22],outer:[-150,150],root:[2,43],part:[-107,-95,-82,-61,-42,-31],side:[-38,285,8],nape:[-10,72],fringe:[-99,238]},
  {a:114,chin:[-94,304],jaw:[-84,314,-65,301,-50,286,-44,274,-42,256,-33,239],
    cheek:[-110,214,-114,232,-119,244,-119,251,-117,265,-118,272,-117,277,-116,281,-115,285,-115,291,-113,300,-111,308,-94,304],
    near:[-75,214,2,-75,.75],far:[-108,221,1,-108,.5],nose:[-118,245],mouth:[-112,280,3],ear:[-45,241,17],outer:[-149,149],root:[-4,44],part:[-134,-129,-124,-118,-112,-103],side:[-86,286,-48],nape:[-31,63],fringe:[-136,235]},
  {a:145,chin:[-85,300],jaw:[-81,301,-74,300,-69,282,-65,267,-64,249,-63,239],
    cheek:[-105,203,-107,232,-109,239,-108,249,-107,255,-106,266,-105,270,-103,274,-100,281,-97,288,-95,296,-89,300,-85,300],
    near:[-99,224,1,-99,.5],far:[-103,223,1,-103,.5],nose:[-109,239],mouth:[-97,279,1],ear:[-95,244,9],outer:[-146,147],root:[-11,48],part:[-134,-130,-126,-121,-117,-110],side:[-108,285,-74],nape:[-56,76],fringe:[-132,244]},
  {a:180,chin:[-76,295],jaw:[-68,293,-61,286,-59,282,-57,270,-55,253,-54,233],
    cheek:[-99,209,-99,222,-99,239,-98,245,-97,258,-95,267,-93,271,-91,274,-89,279,-87,286,-85,291,-79,296,-76,295],
    near:[-93,222,1,-93,.5],far:[-98,222,1,-98,.5],nose:[-97,239],mouth:[-90,279,1],ear:[-88,240,2],outer:[-144,144],root:[0,47],part:[-133,-130,-126,-121,-115,-110],side:[-107,285,-87],nape:[-74,74],fringe:[-131,240]}
];

function eyes(k,near,layer,dot){
  const [cx,y,r,x,rx]=near?k.near:k.far;
  const sign=near?1:-1,f=sign*r/29,px=v=>cx+v*f;
  const p=path=>points(path,px,v=>y+v);
  const profile=k.a===90&&near;
  const alpha=(near?k.a<=114:k.a<90)?100:0;
  function add(title,paths,fill,stroke=ink,w=0,opacity=100){
    layer(title,paths,fill,stroke,w,opacity*alpha/100);
  }
  const sclera=k.a===20?register(near?[199,231,210,218,238,217,258,230,250,251,240,263,219,255,210,252,203,244,199,231]:
    [145,218,135,199,112,192,98,195,102,217,109,235,125,232,136,232,144,228,145,218]):
    p(profile?[-29,-11,-21,-18,13,-16,29,-9,12,0,-6,15,-23,15,-25,13,-28,-3,-29,-11]:
      [-29,-2,-20,-17,5,-20,29,-10,22,10,10,18,-5,17,-20,17,-27,10,-29,-2]);
  add('白目と上まぶたの影',sclera,['#727092','#fffcfd','#ffffff',40,93],'#744050',.65);
  const Y=y+(k.a===20?(near?3.15:2.2):0),scale=rx/17;
  const iris=a=>points(a,u=>x+u*scale,v=>Y+v*(k.a===20?(near?1.18:1.09):1.04));
  const pup=x+(k.a>=66?-1.5:1.1)*scale;
  add('虹彩の藍色の縁',iris([-17,-6,-16,-20,11,-21,16,-9,19,4,12,16,0,16,-13,17,-18,7,-17,-6]),
    ['#050924','#153785','#36eff8',50,90],'#17254e',1.1);
  add('青緑の透過光',iris([-14,6,-14,-5,11,-10,14,4,11,18,-11,21,-14,6]),
    ['#0576bb','#12dfef','#95fffb',55,90]);
  add('縦長の瞳孔',dot(pup,Y-5,4*scale,10.8),['#162344','#07102c','#01030e']);
  add('瞳孔の反射',dot(pup+.4*scale,Y-7,.84*scale,4.1),'#eaffff');
  add('キャッチライト',[dot(x-10*scale,Y-7,3.15*scale,2.5),dot(x-5.7*scale,Y-5,1.3*scale,1.25),
    dot(x+9*scale,Y+10,2.12*scale,2.2)],'#ffffff');
  add('二重の線',p([-27,-10,-12,-25,12,-25,20,-21]),null,'#995449',.69,75);
  add('上まつげ',p([-32,2,-26,-15,-10,-25,17,-18,24,-16,29,-14,42,-16,35,-13,31,-10,25,-9,
    29,-9,32,-9,36,-10,33,-7,27,-5,22,-4,25,-6,26,-9,26,-9,4,-15,-18,-14,-32,2]),
    ['#423242','#191934','#060a1b',46,97],'#100e24',.42);
  add('目尻の筆先',[
    p([-31,0,-27,-11,-13,-17,3,-18,-13,-20,-28,-13,-31,0]),
    p([15,-16,20,-16,27,-18,29,-21,27,-17,23,-15,19,-14]),
    p([3,-17,9,-17,12,-20,17,-23,14,-19,12,-17,8,-16])
  ],'#342134');
  add('下まつげ',[k.a===20?register(near?[257,231,250,249,239,261,222,256,239,262,250,251,257,231]:
      [99,195,103,218,110,233,123,232,107,236,101,213,99,195]):p([27,-9,21,8,11,15,1,16,15,17,24,3,27,-9]),
    ...[0,1,2,3].map(j=>p([9+j*3,15-j*2,10+j*3,16-j*2,12+j*3,16-j*2,13+j*3,16-j*2,
      11+j*3,16-j*2,9+j*3,15-j*2,9+j*3,14-j*2]))],'#4b2935',ink,0,profile?18:72);
  add('眉',p([-26,-28,-19,-39,9,-43,30,-35,12,-40,-13,-32,-26,-28]),'#25335a','#202849',.56);
}
function skin(k,layer,dot){
  const {a,chin:[X,Y],cheek:[u,v,...cheek],jaw,nose:[nx,ny],mouth:[mx,my,w],ear:[ex,ey,ew]}=k;
  const skin=100;
  const face=points([X,Y,...jaw,jaw[10]+18,119,u+1,77,u,v,...cheek],
    x=>a<145?x:Math.max(-46,x*.48),y=>a<145?y:y*.58+35);
  layer('頬・顎・鼻の輪郭',face,['#ef9b81','#ffd2ca','#ffebde',58,78],line,1.1,skin);
  layer('輪郭の照り返し',[X,Y,...jaw,jaw[10]-3,jaw[11]-16,jaw[10]-3.8,jaw[11]-6,jaw[10]-3.8,jaw[11],
    jaw[4]-1,jaw[5]+4,X+35,Y-12,X,Y],'#fffce8',ink,0,a<=38?70:0);
  layer('頬の赤み',[dot(k.near[0],k.near[1]+27,k.near[2]*1.16,12),
    dot(k.far[0],k.far[1]+27,k.far[2],10)],'#f48279',ink,0,a<90?4:0);
  for(const side of [-1,1]){
    const x=side>0?(a>=145?-38:ex):-91,y=side>0?(a>=145?152:ey):242,r=side>0?ew:15;
    const opacity=side>0?(a<145?100:0):a<38?100:0;
    const e=path=>points(path,v=>x+side*v*r/22,v=>y+v);
    layer(side>0?'耳の輪郭':'反対側の耳',e([-15,24,-10,12,-17,-11,-6,-21,5,-34,24,-21,23,-3,23,14,3,20,-4,28,-11,31,-13,29,-15,24]),
      ['#ce7758','#ffb99e','#ffe1c5',60,60],line,.86,opacity);
    layer('耳輪の影',e([-11,16,-4,7,-10,-10,1,-16,10,-27,21,-2,11,8,7,13,1,12,-11,16]),
      ['#85412e','#dd8262','#f7ae8b'],ink,0,opacity);
    layer('耳のひだ',e([-8,-2,4,-6,10,6,2,10,17,-1,4,-3,0,-11,-8,-15,-11,-8,-8,-2]),'#ffcdad',line,.49,opacity);
  }
  layer('鼻先の影',[nx+1,ny+5,nx-1,ny+1,nx-1,ny-2,nx+1,ny-4,nx,ny,nx+2,ny+3,nx+1,ny+5],
    '#a25840',ink,0,a<90?91:0);
  layer('鼻筋の光',[nx-1,ny,nx,ny-6,nx+3,ny-5,nx+6,ny-10,nx+1,ny-1,nx+2,ny-6,nx-1,ny],
    '#fffdf7',ink,0,a<90?99:0);
  const smile=[mx-w,my-2,mx-w*.62,my+1,mx+w*.5,my+1,mx+w,my-1,mx+w+1.7,my-2,mx+w+2,my+1,mx+w,my+1,
    mx+w*.45,my+2,mx-w*.3,my+2,mx-w,my,mx-w-2,my,mx-w-1,my-2,mx-w,my-2];
  layer('唇の陰',dot(mx,my+1,w+2,4),'#ff8f76',ink,0,a<90?19:0);
  layer('口角と微笑み',smile,'#a55842','#673624',.32,a<114?100:0);
  layer('唇の光',dot(mx,my+6,4,.76),'#fffcf0',ink,0,a<90?92:0);
}

// Every strand is a real cubic in the saved pen node. Sample the ribbon
// between the two edges to follow the same lock with fine strokes and light.
function strand([x,y,u,v,h,j,a,b,l,m,z,r]){
  return [x,y,u,v,h,j,a,b,l,m,z,r,x,y];
}
function edge(path,t){
  const [x,y,u,v,h,j,a,b,l,m,z,r]=path;
  return [x,y,mix(u,z,t),mix(v,r,t),mix(h,l,t),mix(j,m,t),a,b];
}
function point([x,y,u,v,h,j,a,b],t){
  const w=1-t;
  return [w**3*x+3*w*w*t*u+3*w*t*t*h+t**3*a,w**3*y+3*w*w*t*v+3*w*t*t*j+t**3*b];
}
function band(path,t,q,h,w){
  const l=edge(path,t),r=edge(path,t+q);
  return [...point(l,h),...point(l,h+w*.38),...point(l,h+w*.65),...point(l,h+w),
    ...point(r,h+w*.48),...point(r,h+w*.56),...point(l,h)];
}

function base(k,layer){
  const [l,r]=k.outer,[u,v]=k.nape,[x,y]=k.root;
  const crown=k.a===20?19:34;
  const nape=[l,199,l-2,102,l*.45,crown-2,x,crown,x+68,crown,r+3,105,r,199,
    r,276,v+20,269,v,331];
  for(let i=0;i<14;i++){
    const a=mix(v,u,(i+1)/14),d=(v-u)/14,bend=5*Math.cos(i*1.3);
    const tip=330+8*Math.sin(i*4.3)-(k.a<66&&a> -48&&a<25?29:0);
    nape.push(a+d+bend,317,a+d*.65+bend,313,a+d*.55+bend,307,a+d*.35+bend,318,a-2,tip-3,a,tip);
  }
  nape.push(u-4,277,l+1,285,l,199);
  layer('ボブと細い襟足',nape,['#82b1ee','#24487a','#173565',61,93],'#28436f',.91);
  const cut=Array.from({length:14},(_,i)=>{
    const a=mix(v,u,(i+.1)/14),tip=k.a<66&&a> -48&&a<25?296:323;
    return [a,tip,a+3,296,a+17,275,a+27,269,a+11,276,a-3,302,a,tip];
  });
  layer('襟足の青い反射',cut,'#6795d1',ink,0,43);
  layer('外周の縁光',[[l+6,222,l-14,117,l*.48,crown-4,x,crown,l*.31,crown+3,l-11,114,l+6,222],
    [r-7,227,r+11,124,r*.57,crown,x,crown,r*.58,crown+6,r+8,137,r-7,227]],'#f7ffff');
  const arcs=[-1,1].map((q,i)=>{
    const xx=i?r:l,b=i?v:u;
    return [x,y,xx*.69,18,xx*1.22,190,xx*.86,247,xx*.75,271,b,287,b+q*12,324];
  });
  layer('浮いた外側の毛',arcs,null,'#285184',.68);
}

function hair(k,layer){
  const {a,root:[x,y],fringe:[f,g],part:p,side:[u,v,t],outer:[l,r]}=k;
  const profile=Math.min(1,a/90),rear=Math.max(0,Math.min(1,(a-90)/55));
  const crown=a===20?20:35;
  const fore=a>=145?0:100;
  const left=[x,y,l*.68,crown-30,l-31,171,l+29,244-25*profile,l+37,257-25*profile,l+53,265-26*profile,l+65-16*profile,281-52*profile,
    l+47-16*profile,259-30*profile,l+44-14*profile,226,l+52-8*profile,208,f-7,226,f-4,g-10,f,g,f-3,219,p[0]-6,183,p[0],153];
  const plate=[...left,p[0]+3,166,p[0]+1,177,p[0]+12,196,p[1]-2,179,p[1],168,p[1],147,
    p[1]+3,185,p[2],185,p[2]+11,198,p[2]+2,177,p[2]+1,167,p[2]+1,152,
    p[2]+10,185,p[2]+19,192,p[3]-5,205,p[3]-4,187,p[3]-1,174,p[3],151,
    p[3]+3,165,p[3]+4,181,p[3]+2,191,p[4]-4,175,p[4],162,p[4],146,
    p[4]+9,165,p[5]-8,185,p[5]-4,192,p[5],184,p[5]+2,167,p[5],149,
    p[5]+8,193,t-18,222,u,v,t+15,245,t-9,217,t+4,207,t+8,212,t+11,219,t+12,227,
    r-15,229,r-25,251,r-52,283,r+27,240,r+22,100,76,54,54,crown,19,crown-2,x,y];
  const shadow=points(plate,v=>v-1,v=>v+6);
  layer('前髪の落ち影',shadow,'#9b423a',ink,0,a>=114?0:16);
  // The same painted silhouette covers the ear from behind as the cheek leaves view.
  layer('前髪の地色',plate,['#315986','#295688','#96bafa',46,-23],'#213e68',.54,fore);
  const tips=[p[0]+1,p[0]+11,p[1]+9,p[2]+15,p[2]+31,p[3]-6,p[4]-11,p[4]-3,u];
  const depths=[240,216,211,214,220,225,201,215,v];
  const locks=tips.map((b,i)=>{
    const h=depths[i]-(a>60&&i<6?4:0);
    const w=[24,15,15,27,26,32,14,17,25][i]*(1-.47*profile);
    const dx=[30,23,24,45,46,33,-10,-12,-30][i]*(1-.75*profile);
    return strand([x,y-6,b-dx*1.7,40,b-dx-w*.68,h-42,b,h,b-dx+w*.98,h-36,b-dx*1.7+w*1.9,58]);
  });
  // At the reference angle the split at the eyebrow and the sweep across
  // the forehead are specified directly in the original pencil coordinate frame.
  if(a===20){
    const controls=[
      [217,28,98,37,37,162,91,235,52,142,147,50],
      [217,31,117,38,65,154,107,207,90,152,133,62],
      [217,30,136,37,78,143,128,203,92,130,169,48],
      [217,28,135,29,101,119,151,213,132,141,165,41],
      [217,33,144,33,106,154,182,219,146,160,176,53],
      [217,28,161,27,139,155,200,229,243,131,208,75],
      [216,30,185,83,229,138,207,200,230,178,249,68],
      [217,29,232,90,243,177,229,215,268,178,264,84],
      [218,28,277,68,277,228,259,268,335,166,265,32]];
    controls.forEach((d,i)=>locks[i]=register(strand(d)));
  }
  const sideLocks=[
    strand([x,y,l*.71,17,l*1.2,191,l+44,256,l+2,193,l*.74,51]),
    strand([x,y,l*.63,24,l-23,161,l+70-24*profile,273-40*profile,l+14,211,l+27,66]),
    strand([x,y,l+30,55,l+17,200,f+14,g+4-14*profile,f-12,206,l+53,61]),
    strand([x,y,r*.69,22,r+62,211,t-2,305,r+22,209,r*.58,63]),
    strand([x,y,r*.74,50,r+32,227,t-7,283,r-11,214,r*.51,23]),
    strand([x,y,r*.39,68,t+62,132,t+12,231,t+22,159,r*.32,92])
  ];
  const sideAlpha=fore;
  const deep=['#6898d0','#335885','#25456e',64,87];
  layer('外側の濃い毛束',sideLocks.slice(0,3),deep,'#17355a',.59,sideAlpha);
  layer('光を受ける横髪',sideLocks.slice(3),blue,'#2a4b7a',.68,sideAlpha);
  layer('前髪の暗部',locks.slice(0,5),deep,'#213a63',.57,fore);
  layer('前髪の明部',locks.slice(5),blue,'#344f78',.56,fore);
  // The outer cap rolls over the forehead on the way to the back view.
  const hide=Math.min(1,Math.max(0,(a-90)/24));
  const q=mix(p[5]+4,l+8,hide),tip=mix(u+3,l+44,hide);
  const cap=[x,y,x+32,crown-21,r+9,81,r-2,204,r-6,266,k.nape[1]+9,266,k.nape[1],323,
    k.nape[1]-2,305,k.nape[1]+2,287,k.nape[1]+16,269,
    mix(t+60,14,hide),mix(234,274,hide),mix(t+25,-40,hide),mix(202,242,hide),mix(t+5,-54,hide),mix(210,225,hide),
    mix(t-4,-63,hide),239,mix(t-8,-76,hide),247,tip,mix(v-10,274,hide),
    mix(t-17,l-4,hide),226,q+11,176,q,149,q+10,92,mix(x+11,l*.42,hide),mix(82,33,hide),x,y];
  layer('耳から後頭部への面',cap,blue,'#2c5086',.62);
  const earLock=strand([x,y,q-10,151,t-20,190,mix(u+8,-40,hide),mix(v-18,289,hide),t+28,202,q,106]);
  layer('耳の前の毛先',earLock,blue,'#243c66',.66,a>=114?100:0);
  const scroll=[];
  for(let i=0;i<6;i++){
    const m=i/5,en=mix(mix(t+17,r*.6,rear),mix(t-8,l+36,rear),m);
    const ey=mix(284,mix(244,269,rear),m);
    const tipX=a>=114?mix(87,-75,m):en;
    const ax=mix(x+86,mix(5,-110,rear),m),bend=mix(r+13,mix(t-38,-126,rear),m);
    scroll.push(strand([x,y,ax,55,bend,ey-77,tipX,ey,bend+40,ey-81,ax+16,47]));
  }
  const curl=strand([x,y,x-46,26,p[2]-44,138,p[3],188,p[2]-10,148,x-12,87]);
  layer('横に流れる毛束',scroll,blue,'#345588',.51);
  const temple=[
    strand([x,y,p[5]+26,64,t-17,192,u-9,v+5,t+3,203,p[5]+36,97]),
    strand([x,y,p[5]+42,64,t,201,u+9,v-10,t+21,197,p[5]+42,61])];
  if(a===20){
    temple[0]=register(strand([219,29,265,72,295,188,254,269,301,204,288,87]));
    temple[1]=register(strand([219,29,273,47,318,184,273,254,320,196,273,33]));
  }
  layer('耳にかかる細い横髪',temple,['#c4e1ff','#749bd7','#2e4f86'],'#29447b',.42,fore);
  layer('前髪の重なり',curl,['#adceff','#83a7e1','#31568b',44,78],'#264879',.43,fore*.89);
  function shadeLines(paths,opacity){
    const darks=[],lights=[],streaks=[],fibres=[];
    for(const [i,path] of paths.entries()){
      darks.push(band(path,.04,.36,.14,.83));
      lights.push(band(path,.72,.2,.05,.85));
      for(let j=0;j<5;j++){
        const z=.12+j*.16;
        fibres.push(edge(path,z));
        const phase=.5+.5*Math.sin(7.2*i+6.1*j+j*i);
        streaks.push(band(path,z,.19,.22+phase*.09,.09+.07*Math.sin(i*33+j+9)**2));
      }
    }
    layer('束の境目',darks,'#183860',ink,0,opacity*.25);
    layer('毛先までの細い光',lights,'#d6f0ff',ink,0,opacity*.39);
    layer('毛流れの細線',fibres,null,'#203f77',.27,opacity*.33);
    layer('水色のハイライト',streaks,'#d6ffff',ink,0,opacity*.64);
  }
  shadeLines([...sideLocks,...locks,curl],fore*.73);
  shadeLines(scroll,100);
  layer('左の輪郭光',[edge(sideLocks[0],.18),edge(sideLocks[1],.6)],null,'#eafaff',1.36,fore*.86);
  layer('右の輪郭光',edge(sideLocks[3],.72),null,'#eafaff',1.12,fore);
  const cover=rear;
  const back=Array.from({length:12},(_,j)=>{
    const u=j/11,b=mix(l+30,r-30,u),d=25*Math.cos(u*Math.PI);
    return strand([x,y,b*1.35-15,49,b*1.2+d+55*Math.sin(5*u),236,b*.62,320,
      b*1.32+25+d+55*Math.sin(5*u),223,b*1.39+28,47]);
  });
  layer('後頭部から襟足の束',back,blue,'#2a4876',.55,100*cover);
  shadeLines(back,100*cover);
  // Fine diagonal accents follow the shadow triangle in the standard crop.
  // Keep the same number of paths at hidden angles for interpolation.
  const hatch=Array.from({length:44},(_,j)=>{
    const fraction=j/43,px=49+fraction*50+8*Math.cos(fraction*6),py=38+fraction*144;
    const length=Math.sin(fraction*Math.PI)*48;
    return register([px+96,py,px+96+length*.3,py+length*.34,px+96+length*.65,py+length*.67,px+96+length,py+length*.99]);
  });
  layer('前髪の斜線',hatch,null,'#163562',.89,a===20?28:0);
  const sheen=Array.from({length:14},(_,j)=>{
    const px=211+6.8*j,py=65+(px-211)*.12,len=12+13*Math.sin(3.9*j)**2;
    return register([px,py,px+7,py+7,px+9,py+len*.66,px+12,py+len,px+7,py+len*.69,px+3,py+10,px,py]);
  });
  layer('前髪の光の筋',sheen,'#d4ffff',ink,0,a===20?53:0);
  const sweep=[x,y,r*.65,31,r+38,178,k.nape[1]-9,316,r+17,164,r*.69,58,x,y];
  layer('右の外周の反射',sweep,['#f0ffff','#91bdff','#204376'],ink,0,76);
  layer('後れ毛',[edge(sweep,.36),edge(sweep,.69)],null,'#244677',.45,69);
  const fly=[
    strand([x,y,x-8,y-66,x-96,y-46,x-103,y+12,x-95,y-37,x-12,y-51]),
    strand([x,y,x+7,y-46,x+57,y-31,x+79,y+3,x+55,y-22,x+11,y-39])];
  if(a===20){
    fly[0]=register(strand([219,31,208,-12,143,6,123,41,145,8,208,-6]));
    fly[1]=register(strand([218,32,236,-2,285,22,301,45,283,28,241,3]));
  }
  layer('頭頂から跳ねる二本',fly,['#b0dcff','#3867a4','#153654',44,83],'#184375',.57);
  layer('浮き毛の細い光',fly.map(path=>edge(path,.67)),null,'#dcffff',.64,80);
}


export function tracedHead({group,put,pen,dot,stack},portrait=false){
  const colors=new Map(),paints=[];
  // Scale the actual coordinates, including handles, before view sampling.
  // This keeps the resolution test in viewSample in projected pixel units.
  const unit=portrait?1:.708;
  group('portraits','標準デザインの方向別原画',()=>{
    for(const k of keys){
      const a=k.a,id='d'+a;
      let index=0;
      group('drawing'+a,a+'°の原画'+(a===20?'・標準':''),()=>{
        const items=[];
        function layer(title,paths,fill,stroke=ink,width=0,alpha=100){
          const n=id+'p'+index++,gradient=Array.isArray(fill);
          const strokes=(Array.isArray(paths[0])?paths:[paths]).map(path=>path.map((v,i)=>+(unit*(v-(i%2?183:0))).toFixed(2)));
          pen(n,title,strokes,gradient?fill[1]:fill,stroke,width*unit,alpha,4);
          if(!gradient){items.push(n);return;}
          const [start,middle,end,at=50,angle=90]=fill;
          const key=[start,middle,end,at].join('/');
          if(!colors.has(key)){
            const palette='pigment'+paints.length;
            paints.push({palette,title,values:{start,middle,end,at}});colors.set(key,palette);
          }
          put('paletteFill',n+'Ink',title+'の色',{angle,opacity:alpha},{geometry:n,palette:colors.get(key)});
          items.push(n+'Ink');
        }
        function section(key,title,draw){
          group(id+key,title,()=>{
            const start=items.length;
            draw();stack(id+key+'Ink',title+'の合成',...items.splice(start));
            items.push(id+key+'Ink');
          });
        }
        section('Base','後ろ髪と襟足',()=>base(k,layer));
        section('Face','顔と耳・鼻・口',()=>skin(k,layer,dot));
        section('Far','遠い側の目',()=>eyes(k,false,layer,dot));
        section('Near','近い側の目',()=>eyes(k,true,layer,dot));
        section('Locks','前髪・横髪・反射',()=>hair(k,layer));
        stack('sheet'+a,a+'°の合成',...items);
      });
    }
    group('pigments','全方位の共通パレット',()=>{
      for(const {palette,title,values} of paints)put('palette3',palette,title,values);
    });
    put('viewPair','faces1','正面と標準の角度',{second:20},{a:'sheet0',b:'sheet20'});
    keys.slice(2).forEach(({a},i)=>put('viewAdd','faces'+(i+2),a+'°を加える',{angle:a},{keys:'faces'+(i+1),geometry:'sheet'+a}));
    put('viewSample','features','顔と髪を背面まで補間',{error:.24},{keys:'faces7',view:'headView'});
    put('viewData','tilt','頭から見た仰角',{key:'pitch'},{view:'headView'});
    put('mapRange','lift','俯瞰とあおりの補正',{from:-50,to:50,a:-19*unit,b:19*unit},{value:'tilt'});
    if(portrait){
      put('viewData','turnMagnitude','頭から見た方位の絶対値',{key:'absolute'},{view:'headView'});
      put('mapRange','frontFalloff','正面から標準へ',{from:0,to:20,a:0,b:1},{value:'turnMagnitude'});
      put('mapRange','sideFalloff','横顔で傾きを戻す',{from:20,to:45,a:1,b:0},{value:'turnMagnitude'});
      put('math','bankAmount','傾きの割合',{},{a:'frontFalloff',b:'sideFalloff'});
      put('math','bank','原画の傾き',{},{a:'roll',b:'bankAmount'});
    }
    put('layerPose','shift','頭部の傾きと高さ',{},{geometry:'features',dy:'lift',...(portrait?{angle:'bank'}:{})});
    put('mapRange','hairFront','低い視点で襟を隠す',{from:-60,to:0,a:190,b:52},{value:'tilt'});
    put('pinView','headInk','投影した頭部',{mirror:'negative'},{geometry:'shift',view:'headView',bias:'hairFront'});
  });
}

// A second use of the exact same set of keys, at the scale of the source
// portrait. All controls are ordinary graph inputs, also in saved files.
export function closeUp(recipe,cx,cy,width,height){
  const {put,group,pen,stack,shade,groups}=recipe;
  const scale=Math.min(width,height)/366;
  group('optics','視点と首の向き',()=>{
    put('sliderValue','azimuth','カメラ方位 °',{value:20,low:0,high:360});
    put('sliderValue','roll','標準角の傾き °',{value:11,low:-25,high:25});
    put('sliderValue','turn','首の向き °',{value:0,low:-85,high:85});
    put('sliderValue','elevation','仰角 °',{value:0,low:-45,high:45});
    put('sliderValue','pixels','出力高 px',{value:1440,low:240,high:4320});
    put('frame3D','center','首の軸');
    put('local3D','head','頭の向き',{},{parent:'center',yaw:'turn'});
    put('orbitCamera','lens','原画の画角',{x:cx+11*scale,y:cy,distance:1600,zoom:scale,height},
      {target:'center',yaw:'azimuth',pitch:'elevation',resolution:'pixels'});
    put('project3D','headView','頭の投影',{},{frame:'head',camera:'lens'});
    put('project3D','torsoView','襟の投影',{},{frame:'center',camera:'lens'});
  });
  tracedHead(recipe,true);
  group('neckwear','首と銀灰のハイネック',()=>{
    pen('neck','首の陰',[[-62,110,-56,137,-58,143,-61,160,-41,168,-4,169,12,156,11,146,14,128,20,105]],
      '#ffdacc','#793c37',.72);
    shade('throat','顎の落ち影','neck','#9a4437','#da876d','#ffdac3',77,78);
    pen('collar','ハイネックの輪郭',[[-94,183,-72,175,-64,166,-65,144,-62,140,-65,146,-60,150,
      -39,154,-9,153,11,150,14,148,13,138,16,139,16,165,18,174,37,183]],'#8393b2','#4d496b',.8);
    shade('cloth','銀灰の布','collar','#c8cfe7','#7e87ac','#585d83',61,25);
    pen('folds','折り目の反射',[[-61,151,-45,155,-4,154,11,150,5,156,-38,158,-61,151],
      [-58,161,-26,158,-35,165,7,155,-10,170,-52,164,-58,161],
      [-60,179,-43,179,-21,173,1,164,-4,178,-25,174,-51,183]],'#eaeeff',ink,0,75);
    stack('sweater','襟と首を重ねる','throat','cloth','folds');
    put('viewData','clavicle','体の向き',{key:'yaw'},{view:'torsoView'});
    put('mapRange','neckShift','首の中心を合わせる',{from:-20,to:20,a:51,b:0},{value:'clavicle'});
    put('mapRange','neckBack','背面で中心に戻す',{from:150,to:180,a:0,b:25.5},{value:'clavicle'});
    put('mapRange','neckReturn','逆側から背面へ',{from:-150,to:-180,a:0,b:-25.5},{value:'clavicle'});
    put('math','collarX','首の中心',{op:'add'},{a:'neckShift',b:'neckBack'});
    put('math','collarOffset','反対側の補正',{op:'add'},{a:'collarX',b:'neckReturn'});
    put('layerPose','placedCollar','襟の位置',{},{geometry:'sweater',dx:'collarOffset'});
    put('pinView','collarInk','首を配置',{},{geometry:'placedCollar',view:'torsoView'});
  });
  stack('portrait','顔と襟','collarInk','headInk');
  put('output','end','図面へ出力',{},{geometry:'portrait'});
  return groups;
}
