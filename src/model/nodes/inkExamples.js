// Plain graph recipes. Every effect remains editable after importing the SVG.
export const inkExamples={inkThreads:'線束のかすれと配色',inkVeil:'夕空と三日月のマスク',inkShine:'毛束に重ねる反射光'};
export function inkExample(name,add,cx,cy,width,height,drawingExample){
  const shine=name==='inkShine';
  const s=shine ? .9*Math.min(width/290,height/460):Math.min(width/680,height/440);
  const X=x=>cx+s*x,Y=y=>cy+s*y;
  const levels=new Map(),rows=[],groups=[];
  function put(type,id,values={},inputs={},title){
    const level=Math.max(0,...Object.values(inputs).map(k=>(levels.get(k)??-1)+1));
    levels.set(id,level);
    const n=add(type,id,275*level,(rows[level]??=0)*440,values,inputs);
    rows[level]++;
    if(title)n.title=title;
    return n;
  }
  const group=(id,title,x,y,...members)=>groups.push({id,title,x,y,members});
  function finish(geometry,x,y){
    Object.assign(put('output','end',{},{geometry}),{x,y});
    return groups;
  }
  const oval=(id,x,y,r,title)=>put('ellipse',id,{x:X(x),y:Y(y),rx:r*s,ry:r*s,steps:128},{},title);
  if(name==='inkVeil'){
    oval('sky',0,0,195,'空の輪郭');
    put('palette3','dusk',{start:'#141747',middle:'#7052b4',end:'#ffd487',at:52});
    put('insertStop','blue',{at:30,ink:'#253284'},{palette:'dusk'},'群青');
    put('insertStop','rose',{at:78,ink:'#fa8384'},{palette:'blue'},'茜色');
    put('paint','skyRim',{stroke:'#253284',width:.9*s},{geometry:'sky'});
    put('paletteFill','skyColor',{angle:82},{geometry:'skyRim',palette:'rose'});
    put('randomRect','scatter',{x:cx,y:Y(-25),w:368*s,h:330*s,count:62,seed:84});
    put('star','spark',{radius:3.3*s,inner:.8*s,count:4});
    put('instance','stars',{},{geometry:'spark',points:'scatter'});
    put('paint','white',{fill:'#fff5df',width:0,opacity:80},{geometry:'stars'});
    put('glow','halo',{x:X(-26),y:Y(-45),rx:136*s,ry:136*s,color:'#ffc58a',opacity:52});
    put('join','lights',{},{a:'white',b:'halo'});
    put('clipInside','night',{},{geometry:'lights',b:'sky'});
    oval('disc',-26,-45,82,'月の輪郭');
    put('paint','moon',{fill:'#fff1be',width:0,opacity:100},{geometry:'disc'});
    Object.assign(oval('shadow',7,-71,79,'影の位置と大きさ'),{x:0,y:290});
    put('paint','solid',{fill:'#000000',width:0,opacity:100},{geometry:'shadow'});
    put('alphaMask','silhouette',{},{geometry:'solid'});
    put('invertMask','cut',{},{mask:'silhouette'});
    put('blurMask','soft',{sigma:1.5*s},{mask:'cut'});
    put('applyMask','crescent',{},{geometry:'moon',mask:'soft'});
    Object.assign(put('join','shine',{},{a:'night',b:'crescent'}),{x:560,y:205});
    Object.assign(put('blendLayers','screen',{mode:'screen'},{a:'skyColor',b:'shine'}),{x:840,y:100});
    group('twilight','夕空の5色',0,0,'sky','skyRim','dusk','blue','rose','skyColor');
    group('sparkles','星と光輪',280,100,'scatter','spark','stars','white','halo','lights','night');
    group('eclipse','月を切り抜く',280,390,'disc','moon','solid','silhouette','cut','soft','crescent');
    return finish('screen',1120,120);
  }
  if(shine){
    const ids=[];
    drawingExample('silkStudy',(type,id,...args)=>{
      if(type==='output')return {y:0};
      ids.push(id);return add(type,id,...args);
    },cx,cy,width,height);
    group('ribbons','毛束の面と線',0,0,...ids);
    Object.assign(put('alphaMask','mask',{},{geometry:'lightBase'}),{x:275,y:70});
    put('cubic','sweep',{x1:X(-155),y1:Y(-55),x2:X(-112),y2:Y(-178),x3:X(112),y3:Y(-100),
      x4:X(153),y4:Y(-4),steps:36},{},'光の流れ');
    put('wobbleLine','wave',{amplitude:5*s,count:25,cycles:6,seed:42},{geometry:'sweep'});
    put('lineBundle','rays',{copies:5,middle:51*s,start:12*s,end:13*s,amplitude:6*s,count:25,cycles:9,seed:5},{geometry:'wave'});
    put('pressure','size',{count:25,middle:8*s,peak:42});
    put('palette2','ice',{a:'#f8ffff',b:'#8ddfff',alphaA:0,alphaB:0});
    put('insertStop','hot',{at:40,ink:'#fffcde',alpha:98},{palette:'ice'});
    put('insertStop','cool',{at:78,ink:'#68faff',alpha:54},{palette:'hot'});
    put('linspace','length',{first:0,last:1,count:25});
    put('rampColors','tones',{},{palette:'cool',series:'length'});
    put('rampOpacity','alpha',{},{palette:'cool',series:'length'});
    Object.assign(put('tintStroke','highlight',{},{geometry:'rays',widths:'size',colors:'tones',alpha:'alpha'}),{x:275,y:330});
    Object.assign(put('applyMask','inside',{},{geometry:'highlight',mask:'mask'}),{x:550,y:120});
    Object.assign(put('blendLayers','screen',{mode:'screen',amount:80},{a:'lightOut',b:'inside'}),{x:825,y:15});
    group('glare','反射光の線束',0,275,'sweep','wave','rays','size');
    group('stops','反射光の色と濃度',0,545,'ice','hot','cool','length','tones','alpha');
    return finish('screen',1100,45);
  }
  put('cubic','flow',{x1:X(-302),y1:Y(109),x2:X(-138),y2:Y(-362),x3:X(123),y3:Y(333),
    x4:X(305),y4:Y(-135),steps:42},{},'線束の中心線');
  put('lineBundle','threads',{copies:9,middle:196*s,start:0,end:5*s,amplitude:10*s,count:25,cycles:5,seed:32},{geometry:'flow'});
  put('pressure','widths',{count:25,middle:13*s,peak:49,rise:.66,fall:.78});
  Object.assign(put('dryInk','dust',{count:25,amount:37,cycles:8,grain:66,seed:83}),{x:276,y:700});
  put('palette3','gradient',{start:'#14275e',middle:'#5131a9',end:'#ed4a47',at:51});
  put('insertStop','aqua',{at:23,ink:'#0bafc8'},{palette:'gradient'});
  put('insertStop','berry',{at:77,ink:'#c5318f'},{palette:'aqua'});
  put('linspace','length',{first:0,last:1,count:25});
  put('rampColors','tones',{},{palette:'berry',series:'length'});
  Object.assign(put('tintStroke','ink',{},{geometry:'threads',widths:'widths',colors:'tones',alpha:'dust'}),{x:570,y:158});
  group('pigments','5色のグラデーション',270,495,'gradient','aqua','berry','length','tones');
  return finish('ink',850,190);
}
