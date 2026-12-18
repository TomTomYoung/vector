export const relightExamples={
  relitPortrait:'線と塗りを一緒に照らす',relitInk:'筆圧を残して照らす',orbitalInk:'光で描く等高線',
  inkExposure:'光と筆圧の掛け合わせ',paintStudy:'下塗りから影と光を逆算'
};
export function relightExample(name,add,cx,cy,w,h,draw){
  const s=Math.min(w/780,h/520,8),X=x=>cx+x*s,Y=y=>cy+y*s;
  const groups=[],byId=new Map();
  const group=(id,title,x,y,...members)=>groups.push({id,title,x,y,members});
  const finish=(geometry,x=1100,y=0)=>add('output','end',x,y,{},{geometry});
  function reuse(name){
    groups.push(...draw(name,(type,id,...args)=>{
      const n=add(type,id,...args);byId.set(id,n);return n;
    },cx,cy,w,h));
  }
  if(name==='relitPortrait'){
    reuse('litPortrait');
    const k=.9*Math.min(w/560,h/800);
    byId.get('sun').title='線と塗りの共通光源';
    function border(id,title,geometry,surface,base,parent,x,y,values){
      const ink=id+'Line',join=id+'Together';
      add('litStroke',ink,0,0,values,{geometry,surface,light:'sun'});
      add('join',join,275,0,{},{a:base,b:ink});
      group(id,title,x,y,ink,join);
      groups.find(g=>g.id===parent).members.push(id);
      return join;
    }
    byId.get('outline').values.width=0;
    byId.get('features').inputs.back=border('skinEdge','顔の線と面','outline','faceLampForm','faceLampLit','skinGroup',830,0,
      {shadow:3.9*k,bright:.65*k,dark:'#78342f',ink:'#efb899',count:145,litAlpha:68});
    byId.get('picture').inputs.upper=border('hairEdge','前髪の線と面','lightA','hairLampForm','hairLampLit','hairGroup',830,0,
      {shadow:3.2*k,bright:.6*k,dark:'#162f5b',ink:'#c6faff',count:31,litAlpha:85});
    byId.get('picture').inputs.mid=border('backEdge','暗部の線と面','darkA','hairLampForm','darkOut','hairGroup',830,230,
      {shadow:2.7*k,bright:.45*k,dark:'#152448',ink:'#82cdff',count:31});
  }else if(name==='relitInk'){
    reuse('inkSamples');
    const pen=byId.get('ink');
    const lamp=add('pointLight','spot',0,-350,{x:X(-162),y:Y(-175),z:340*s,range:380*s,energy:155});
    lamp.title='光の位置';
    add('ellipsoidSurface','form',0,345,{x:cx,y:cy,z:112*s,rx:335*s,ry:186*s,rz:110*s});
    const ink=add('relightStroke','lit',556,-125,{count:97,shadow:1.18,bright:.54,litAlpha:80,ink:'#b8fbff'},
      {...pen.inputs,light:'spot',surface:'form'});
    // Keep the unlit drawing available on the same graph for comparison.
    Object.assign(pen,{x:555,y:528,title:'元の筆圧と色'});
    byId.get('end').inputs.geometry=ink.id;
  }else if(name==='orbitalInk'){
    add('sunLight','sun',0,0,{azimuth:-48,elevation:25}).title='光の方位';
    add('sphereSurface','ball',0,265,{x:cx,y:cy,radius:s*216});
    const ids=[];
    for(let i=0;i<11;i++){
      const t=(i-5)/5.6,id='arc'+i;
      const r=Math.sqrt(1-t*t);
      add('ellipse',id,0,i*300,{x:cx,y:Y(t*180),rx:r*212*s,ry:r*69*s,steps:72});
      ids.push(id);
    }
    const stack=(id,parts,x,y)=>add('compose',id,x,y,{},Object.fromEntries(
      ['back','lower','mid','upper','top'].map((key,j)=>[key,parts[j]])));
    stack('first',ids,275,580);stack('last',ids.slice(5),275,2070);
    add('join','ten',553,1340,{},{a:'first',b:'last'});
    add('join','rings',831,1550,{},{a:'ten',b:ids.at(-1)});
    group('guide','11本の輪郭',278,0,...ids,'first','last','ten','rings');
    add('litStroke','lit',555,0,{shadow:6.5*s,bright:.85*s,dark:'#172457',ink:'#16bed1',litAlpha:100,count:73},
      {geometry:'rings',light:'sun',surface:'ball'});
    finish('lit',836);
  }else if(name==='inkExposure'){
    add('sunLight','sun',0,-300,{azimuth:-125,elevation:33});
    add('ellipsoidSurface','form',0,10,{x:cx,y:cy,rx:s*325,ry:s*180,rz:s*212});
    const n=add('penPaths','line',0,420,{steps:48});
    n.strokes=[[-302,153,-368,-172,-42,-212,107,-66,242,73,3,219,-95,81,-219,-88,198,-195,310,109]
      .map((v,i)=>i%2?Y(v):X(v))];
    add('lightAlong','diffuse',278,0,{count:129},{geometry:'line',surface:'form',light:'sun'});
    add('pressure','pressure',277,280,{middle:68*s,peak:40,rise:.45,fall:.8});
    add('lightResponse','size',550,174,{dark:1.2,bright:.2,gamma:1.4},{source:'diffuse'});
    add('pressureMod','widths',824,174,{},{series:'pressure',weight:'size'});
    const colors=add('colorList','inks',550,-162);
    colors.samples=['#302351','#84394d','#d35939','#6a2a67','#232359'];
    add('tintByLight','glow',824,-162,{ink:'#ffdd71',amount:96},{source:'diffuse',colors:'inks'});
    add('colorStroke','out',1100,8,{},{geometry:'line',colors:'glow',widths:'widths'});
    finish('out',1378);
  }else{
    add('solidColor','reference',0,0,{ink:'#439fd2'}).title='見本の下塗り';
    add('solidColor','tint',0,-180,{ink:'#439fd2'}).title='塗り替える色';
    add('recoverMultiply','shade',272,115,{target:'#27377b'},{base:'reference'});
    add('recoverScreen','glow',272,372,{target:'#d7ffff'},{base:'reference'});
    add('ellipse','oval',0,0,{x:cx,y:cy,rx:205*s,ry:205*s,steps:128});
    add('paint','base',272,0,{width:0,opacity:100},{geometry:'oval',fill:'tint'});
    add('slopeFill','ramp',547,0,{angle:65,r:-31,g:-102,b:-65},{geometry:'base'});
    const paths=(id,y,coords,color)=>{
      const n=add('penPaths',id,270,y,{form:'closed',steps:40,width:0},{fill:color});
      n.strokes=coords.map(c=>c.map((v,i)=>i%2?Y(v):X(v)));
    };
    paths('cool',360,[[146,-144,285,-5,150,239,-50,183,-132,161,-178,106,-198,42,
      -128,111,62,109,139,-33,160,-72,163,-117,146,-144]],'shade');
    add('alphaMask','mask',552,349,{},{geometry:'oval'});
    add('applyMask','cut',821,315,{},{geometry:'cool',mask:'mask'});
    add('blendLayers','shaded',1095,0,{mode:'multiply'},{a:'ramp',b:'cut'});
    paths('spark',695,[[-157,-26,-184,-114,-26,-212,43,-144,16,-114,-97,-73,-157,-26],
      [56,-112,42,-139,92,-155,95,-119,95,-105,70,-95,56,-112]],'glow');
    add('blendLayers','gem',1372,0,{mode:'screen'},{a:'shaded',b:'spark'});
    group('layers','下塗りと合成',552,40,'oval','base','ramp','cool','mask','cut','shaded','spark','gem');
    finish('gem',828);
  }
  return groups;
}
