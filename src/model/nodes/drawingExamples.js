import {viewStudy} from './viewStudy.js';
import {boxingStudy} from './boxingStudy.js';
import {liveStudy} from './liveStudy.js';
import {alchanStudy} from './alchanStudy.js';
import {portraitStudy} from './portraitStudy.js';
import {relightExample,relightExamples} from './relightExamples.js';
import {lightExample,lightExamples} from './lightExamples.js';
import {fieldExample,fieldExamples} from './fieldExamples.js';
import {inkExample,inkExamples} from './inkExamples.js';
// Sample drawings are recipes, not node types. This module only assembles
// editable input values and wires; none of it is used to evaluate a saved graph.
export const drawingExamples={...relightExamples,...lightExamples,...fieldExamples,...inkExamples,inkWave:'筆圧とグラデーション',inkEye:'まぶたの筆圧と瞳の配色',blueInk:'曲線と色面で描く人物',orbitTrace:'アルちゃん・標準原画の360°トレース',orbitBoxing2:'アルちゃんの360°作画 v2.1',orbitBoxing:'アルちゃんの360°作画',orbitArm:'3Dの機械アーム',boxing:'アルちゃんのシャドーボクシング',timeDemo:'時間で動く振り子',portrait2v3:'人物作例2 v3・動くアルちゃん',portrait2v2:'人物作例2 v2・アルちゃん',portrait2:'人物作例2 v1・夕風',irisStudy:'曲線と切り抜き',silkStudy:'曲線と光の帯'};
export function drawingExample(name,add,cx,cy,width,height){
  if(Object.hasOwn(relightExamples,name))return relightExample(name,add,cx,cy,width,height,drawingExample);
  if(Object.hasOwn(lightExamples,name))return lightExample(name,add,cx,cy,width,height,drawingExample);
  if(Object.hasOwn(fieldExamples,name))return fieldExample(name,add,cx,cy,width,height,drawingExample);
  if(Object.hasOwn(inkExamples,name))return inkExample(name,add,cx,cy,width,height,drawingExample);
  if(['orbitBoxing','orbitArm','orbitBoxing2','orbitTrace'].includes(name))return viewStudy(add,cx,cy,width,height,name==='orbitArm',name);
  if(name==='boxing')return boxingStudy(add,cx,cy,width,height);
  if(name==='timeDemo'){
    const r=Math.min(width,height),pivot=cy-r*.34;
    add('time','clock',0,0);
    add('oscillate','swing',265,0,{period:3,amplitude:36,phase:90},{t:'clock'});
    add('line','string',0,250,{x1:cx,y1:pivot,x2:cx,y2:cy+r*.24});
    add('ellipse','bob',0,520,{x:cx,y:cy+r*.24,rx:r*.083,ry:r*.083});
    add('join','weight',265,400,{},{a:'string',b:'bob'});
    add('layerPose','pendulum',535,95,{cx,cy:pivot},{geometry:'weight',angle:'swing'});
    add('output','end',807,160,{},{geometry:'pendulum'});
    return;
  }
  if(name==='portrait2v3')return liveStudy(add,cx,cy,width,height);
  if(name==='portrait2v2')return alchanStudy(add,cx,cy,width,height);
  if(name==='portrait2')return portraitStudy(add,cx,cy,width,height);
  if(name==='inkWave')return inkWave(add,cx,cy,width,height);
  const study=name==='inkEye',close=study||name==='irisStudy',strip=name==='silkStudy';
  const s=.9*Math.min(width/(close?150:strip?290:560),height/(close?125:strip?460:800));
  const X=x=>cx+s*(x-(close?396:strip?434:290)),Y=y=>cy+s*(y-(close?415:strip?330:440));
  const pts=c=>c.map((a,i)=>+(i%2?Y(a):X(a)).toFixed(4));
  const labels={upper:'上側の曲線',lower:'下側の曲線',rim:'白目の輪郭',white:'白目の影',iris:'虹彩の形',ocean:'虹彩の色',spark:'瞳の反射',pupil:'瞳孔の形',black:'瞳孔の色',glint:'光のにじみ',pinlights:'反射の輪郭',reflections:'虹彩の合成',window:'まぶたで切り抜く',liner:'上まつ毛の太さ',lashes:'目尻',folds:'まぶたの線',browLine:'眉の曲線',brow:'眉の太さ',ridges:'眉とまぶた',eyeLayer:'片側の合成',both:'左右に反転',back:'後ろ髪の輪郭',navy:'後ろ髪の陰影',neck:'首の輪郭',warmth:'顎下の影',fabric:'襟と肩',cloth:'布のグラデーション',pleats:'しわの曲線',foldLight:'布の反射',ears:'耳',background:'奥の合成',outline:'顔の輪郭',skin:'肌の陰影',cheek:'頬の赤み',cheeks:'頬を反転',smile:'口の線',noseLine:'鼻の線',earLines:'耳の内側',expression:'口と鼻の合成',details:'細部の合成',rimLight:'輪郭の反射',features:'顔の合成',sprouts:'跳ね毛の曲線',shimmer:'跳ね毛の反射',picture:'全体の合成'};
  for(const [key,text] of Object.entries({A:'外側の曲線',B:'内側の曲線',Base:'面を作る',Color:'色',Lines:'補間線',Slice:'反射の位置',Light:'反射の強さ',Bands:'線と反射',Out:'面と模様'})){
    labels['light'+key]='明部・'+text;labels['dark'+key]='暗部・'+text;
  }
  const depth=new Map(),rows=[];
  function put(type,id,values={},inputs={}){
    const level=Math.max(0,...Object.values(inputs).map(key=>depth.get(key)+1));
    depth.set(id,level);
    const col=rows[level]??=[];
    const n=add(type,id,265*level,col.length*414,values,inputs);
    if(labels[id])n.title=labels[id];
    col.push(n);
    return n;
  }
  function finish(id){
    put('output','end',{},{geometry:id});
    for(const col of rows)for(const n of col)n.y-=(col.length-1)*207;
  }
  const process=(type,id,geometry,v={})=>put(type,id,v,{geometry});
  const join=(id,a,b)=>put('join',id,{},{a,b});
  const stack=(id,back,lower,mid,upper,top)=>put('compose',id,{},{back,lower,mid,upper,top});
  const gradient=(id,g,start,middle,end,offset=50,angle=90,mode='linear')=>
    process('shadedFill',id,g,{start,middle,end,offset,angle,mode});
  const pen=(id,lines,fill,ink='#23344e',w=0,opacity=100)=>{
    const n=put('penPaths',id,{form:fill?'closed':'open',fill:fill||'#808080',ink,width:w*s,opacity,steps:24});
    n.strokes=lines.map(pts);
  };
  const curve=(id,raw)=>{
    const [x1,y1,x2,y2,x3,y3,x4,y4]=pts(raw);
    put('cubic',id,{x1,y1,x2,y2,x3,y3,x4,y4,steps:64});
  };
  const glow=(id,x,y,w,h,color,opacity)=>put('glow',id,{x:X(x),y:Y(y),rx:w*s,ry:h*s,color,opacity});
  const oval=(id,x,y,w,h)=>put('ellipse',id,{x:X(x),y:Y(y),rx:w*s,ry:h*s,steps:72});
  const tube=(id,g,w,ink,opacity=100)=>process('strokeProfile',id,g,{middle:w*s,ink,opacity});
  const mirror=(id,g,x)=>process('mirror',id,g,{x:X(x),y:Y(420)});
  if(!strip){
    curve('upper',[344,438,355,398,404,391,449,410]);
    curve('lower',[344,438,358,473,423,488,449,410]);
    put('curveFace','rim',{ink:'#582b36',width:s*1.1},{a:'upper',b:'lower'});
    gradient('white','rim','#241f3c','#f7edf1','#fffdf8',40);
    oval('iris',391,435,32,38);
    if(study){
      put('solidColor','base',{ink:'#196be0'}).title='瞳の基準色';
      put('adjustColor','shade',{h:14,s:4,v:-65},{ink:'base'}).title='暗部';
      put('adjustColor','light',{h:-35,s:-20,v:18},{ink:'base'}).title='反射色';
      put('palette3','ramp',{at:44},{start:'shade',middle:'base',end:'light'}).title='虹彩の配色';
      put('paletteFill','ocean',{},{geometry:'iris',palette:'ramp'});
      put('glow','spark',{x:X(391),y:Y(453),rx:31*s,ry:20*s,opacity:91},{color:'light'});
    }else{
      gradient('ocean','iris','#040824','#235aba','#47fffd',42);
      glow('spark',391,453,31,20,'#75ffff',91);
    }
    oval('pupil',391,432,7.7,17);
    process('paint','black','pupil',{stroke:'#111536',width:0,fill:'#060c26',opacity:100});
    glow('glint',375,417,14,10,'#ffffff',98);
    pen('pinlights',[
      [369,417,369,410,380,411,381,417,380,423,369,424,369,417],
      [381,422,381,418,387,418,387,422,387,426,381,425,381,422],
      [405,455,404,448,414,448,414,454,414,460,405,461,405,455],
      [391,422,393,421,393,435,391,436,390,433,390,425,391,422]
    ],'#ffffff');
    stack('reflections','ocean','spark','black','glint','pinlights');
    put('clipInside','window',{},{geometry:'reflections',b:'rim'});
    if(study){
      put('pressure','force',{start:.5,middle:10,end:4,peak:68,rise:.8,fall:1.3}).title='まぶたの筆圧';
      put('linspace','inside',{first:0,last:0,count:2}).title='内側の幅';
      put('sideStroke','liner',{ink:'#171326',scale:s},{geometry:'upper',left:'force',right:'inside'});
    }else process('strokeProfile','liner','upper',{ink:'#171326',start:s*1.3,middle:13*s,end:6*s,peak:67});
    pen('lashes',[
      [423,404,441,404,455,396,462,386,459,401,449,415,444,422],
      [432,404,449,408,458,401,465,398,455,410,449,413,439,415],
      [426,440,439,439,442,436,447,431,443,439,439,441,426,440]
    ],'#14142a');
    pen('folds',[[349,425,358,387,406,385,438,396],[415,456,426,456,432,453,437,449]],null,'#9b5752',1.5);
    pen('browLine',[[341,385,370,353,410,367,438,371]]);
    tube('brow','browLine',7,'#20375e');
    join('ridges','folds','brow');
    stack('eyeLayer','white','window','liner','lashes','ridges');
    if(close){
      finish('eyeLayer');
      if(study){
        const byId=new Map(rows.flat().map(n=>[n.id,n]));
        const place=(id,x,y)=>Object.assign(byId.get(id),{x,y});
        place('base',0,0);place('force',0,172);place('end',810,190);
        place('shade',0,0);place('light',0,236);place('ramp',270,130);
        const colors=['shade','light','ramp'];
        return [
          {id:'colorsGroup',title:'配色',x:270,y:0,members:colors},
          {id:'shapeGroup',title:'曲線と重ね順',x:540,y:102,members:[...byId.keys()].filter(id=>
            !['base','force','end',...colors].includes(id))}
        ];
      }
      return;
    }
    mirror('both','eyeLayer',307);
  }
  // A sequence of paired cubics. Each pair is editable in either source.
  const left=[
    [330,106,160,560,21,48,-85,440,89,47,-33,430],
    [335,109,108,492,81,26,-45,424,136,16,-4,388],
    [333,106,148,481,114,28,13,361,146,43,42,355],
    [335,110,181,461,107,78,57,380,199,78,98,360],
    [332,109,225,404,125,101,172,353,223,86,180,335],
    [335,113,196,449,130,70,76,363,203,38,130,363],
    [335,111,305,413,184,53,181,310,291,40,190,258],
    [336,108,347,434,186,83,232,323,343,81,302,348]];
  const right=[
    [333,109,453,571,584,32,640,444,576,109,620,426],
    [335,110,433,542,569,57,630,401,560,90,580,418],
    [333,109,437,500,509,37,594,383,498,108,537,401],
    [335,108,431,511,453,82,532,395,433,145,480,404],
    [335,110,395,421,479,111,433,347,384,155,431,311],
    [335,111,351,418,412,180,394,317,295,102,339,350],
    [335,111,373,356,221,123,242,302,281,104,304,294],
    [335,111,382,318,266,133,330,289,325,136,323,239]];
  function ribbons(k,list,bright){
    pen(k+'A',list.map(([x,y,u,v,a,b,c,d])=>[x,y,a,b,c,d,u,v]));
    pen(k+'B',list.map(([x,y,u,v,,,,,a,b,c,d])=>[x,y,a,b,c,d,u,v]));
    const pair={a:k+'A',b:k+'B'};
    put('curveFace',k+'Base',{ink:'#244576',width:1.1*s},pair);
    gradient(k+'Color',k+'Base',bright?'#557fb7':'#1e386b',bright?'#b9dcff':'#639bd6',bright?'#34578f':'#0a2c5a',19,88);
    put('curveBlend',k+'Lines',{count:6,jitter:88,ink:'#deffff',width:.96*s,opacity:bright?42:22,seed:14},pair);
    process('curveSection',k+'Slice',k+'Lines',{from:bright?20:14,to:bright?44:29,steps:14});
    tube(k+'Light',k+'Slice',bright?5:2.7,'#daffff',bright?81:55);
    put('interleave',k+'Bands',{},{a:k+'Lines',b:k+'Light'});
    put('interleave',k+'Out',{},{a:k+'Color',b:k+'Bands'});
  }
  ribbons('light',right,true);
  if(strip){finish('lightOut');return;}
  ribbons('dark',left,false);
  pen('back',[[334,111,242,42,97,137,52,253,6,390,50,478,128,530,157,554,165,587,163,613,
    180,587,173,561,175,559,190,585,186,601,181,617,200,596,200,580,200,569,
    220,591,218,612,216,622,240,578,259,588,263,573,310,538,367,582,390,630,
    388,594,415,583,420,563,416,591,413,615,423,629,420,558,514,522,543,443,
    593,317,536,171,449,119,399,88,368,87,334,111]],'#204377','#21375c',2);
  gradient('navy','back','#c4e5ff','#659adc','#133059',44);
  pen('neck',[[211,502,232,566,243,612,241,660,285,678,335,676,370,660,364,598,379,562,389,502]],'#fac4ac','#895443',1.55);
  gradient('warmth','neck','#703743','#ad5e49','#ffdfc9',70);
  pen('fabric',[[71,736,96,720,193,718,217,685,235,665,365,659,399,686,418,710,499,719,526,736,491,820,312,872,164,810,113,791,80,760,71,736],
    [221,683,218,674,235,665,232,649,230,621,234,626,245,631,271,642,345,642,371,625,
    379,629,369,650,378,661,390,675,389,692,369,699,301,719,237,709,221,683]],'#a8b3d2','#354261',1.9);
  gradient('cloth','fabric','#d8e1fa','#626e94','#c3cbe3',34,83);
  pen('pleats',[[85,734,151,708,196,731,263,739],[289,759,343,705,381,693,392,680],
    [227,680,287,714,348,668,375,682],[244,643,267,649,314,652,353,639]]);
  tube('foldLight','pleats',10,'#f4faff',58);
  pen('ears',[[124,421,82,446,143,530,174,512,196,464,153,423,124,421],[466,421,522,410,483,525,436,514,436,486,441,468,466,421]],'#ffceb7','#a0604c',1.6);
  stack('background','navy','warmth','cloth','foldLight','ears');
  pen('outline',[[129,292,121,369,138,430,157,482,185,560,219,570,276,607,295,620,302,625,315,617,
    373,590,434,553,453,479,474,411,473,321,463,265,370,133,177,143,129,292]],'#ffdacb','#854830',1.75);
  gradient('skin','outline','#ffe2d4','#ffddcf','#f4b297',78,0,'radial');
  glow('cheek',222,474,65,35,'#ff8983',44);
  mirror('cheeks','cheek',306);
  pen('smile',[[266,539,292,550,328,546,344,541]],null,'#9b5341',2);
  pen('noseLine',[[305,489,304,492,306,494,306,498]],null,'#9b5341',2);
  pen('earLines',[[126,450,142,428,139,468,151,479],[137,468,128,479,154,496,154,490],[466,446,469,471,454,485,448,485]],null,'#9b5341',2);
  pen('rimLight',[[147,461,174,538,191,550,249,589],[459,480,444,532,414,563,364,589],[295,555,303,557,308,557,318,553]],null,'#fff5ed',3);
  join('expression','smile','noseLine');
  join('details','expression','earLines');
  stack('features','skin','cheeks','rimLight','details','both');
  pen('sprouts',[[335,112,304,6,171,52,149,139,166,40,327,6,335,112],
    [335,112,361,51,438,75,479,123,434,44,346,47,335,112]],'#4978c1','#214974',1.1);
  gradient('shimmer','sprouts','#346097','#d5ffff','#194377',50,16);
  stack('picture','background','features','darkOut','lightOut','shimmer');
  finish('picture');
  const byId=new Map(rows.flat().map(n=>[n.id,n]));
  const groups=[];
  function group(id,title,members){
    const g={id,title,members,x:0,y:0};
    groups.push(g);byId.set(id,g);
  }
  // Each column lists the siblings shown when the corresponding group opens.
  function layout(...columns){
    for(const [i,col] of columns.entries())for(const [j,key] of col.entries()){
      const item=byId.get(key);
      item.x=i*272;item.y=(j-(col.length-1)/2)*(col.every(id=>byId.get(id).members)?(col.includes('hairGroup')?192:174):410);
    }
  }
  group('irisGroup','瞳',['iris','ocean','spark','pupil','black','glint','pinlights','reflections']);
  layout(['iris','pupil'],['ocean','spark','black','glint','pinlights'],['reflections']);
  group('eyesGroup','目',['upper','lower','rim','white','irisGroup','window','liner','lashes','folds','browLine','brow','ridges','eyeLayer','both']);
  layout(['upper','lower','browLine'],['rim','irisGroup','liner','lashes','brow','folds'],['white','window','ridges'],['eyeLayer'],['both']);
  group('noseGroup','鼻',['noseLine']);
  group('mouthGroup','口',['smile']);
  group('skinGroup','輪郭と肌',['outline','skin','cheek','cheeks','rimLight']);
  layout(['outline','cheek'],['skin','cheeks','rimLight']);
  group('faceGroup','顔',['eyesGroup','noseGroup','mouthGroup','skinGroup','earLines','expression','details','features']);
  layout(['mouthGroup','noseGroup','eyesGroup'],['expression','earLines'],['skinGroup','details'],['features']);
  for(const prefix of ['dark','light']){
    group(prefix+'Group',prefix==='dark'?'暗部':'明部',[...depth.keys()].filter(id=>id.startsWith(prefix)));
    layout(...[['A','B'],['Base','Lines'],['Color','Slice'],['Light'],['Bands'],['Out']].map(col=>col.map(k=>prefix+k)));
  }
  group('hairGroup','前髪',['darkGroup','lightGroup','sprouts','shimmer']);
  layout(['sprouts'],['darkGroup','lightGroup','shimmer']);
  group('clothGroup','服',['fabric','cloth','pleats','foldLight']);
  layout(['fabric','pleats'],['cloth','foldLight']);
  group('backGroup','後ろ髪・首・服',['back','navy','neck','warmth','ears','clothGroup','background']);
  layout(['back','neck'],['navy','warmth','clothGroup','ears'],['background']);
  layout(['backGroup','faceGroup','hairGroup'],['picture'],['end']);
  return groups;
}


function inkWave(add,x,y,w,h){
  const s=Math.min(w/740,h/440,10);
  add('cubic','path',0,0,{x1:x-310*s,y1:y+104*s,x2:x-25*s,y2:y-370*s,
    x3:x+14*s,y3:y+340*s,x4:x+310*s,y4:y-109*s,steps:72}).title='基準曲線';
  add('linePosition','positions',268,0,{count:65},{geometry:'path'});
  add('palette3','swatches',268,165,{start:'#151a64',middle:'#127dcf',end:'#04dad4',at:48});
  add('rampColors','colors',536,66,{},{palette:'swatches',series:'positions'});
  add('pressure','pressure',536,230,{start:0,middle:72,end:0,peak:40,rise:.8,fall:1.4});
  add('colorStroke','stroke',804,74,{scale:s},{geometry:'path',widths:'pressure',colors:'colors'});
  add('output','end',1072,74,{},{geometry:'stroke'});
}
