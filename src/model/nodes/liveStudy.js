import {alchanStudy} from './alchanStudy.js';

// Twelve seconds, including rests. Only this recipe knows about anatomy.
// The evaluator and the player see numeric inputs, curves and ordinary layers.
export function liveStudy(add,cx,cy,width,height){
  const s=Math.min(width,height)/366;
  const X=x=>cx+(x-183)*s,Y=y=>cy+(y-183)*s;
  const items=new Map(),register=(...args)=>{
    const n=add(...args);
    items.set(n.id,n);return n;
  };
  const groups=alchanStudy(register,cx,cy,width,height);
  groups.forEach(g=>items.set(g.id,g));
  const get=id=>items.get(id);
  function group(id,title,parent,members=[]){
    const g={id,title,x:0,y:0,members};
    groups.push(g);items.set(id,g);
    if(parent)get(parent).members.push(id);
  }
  function put(parent,type,id,title,values={},inputs={}){
    const n=register(type,id,0,0,values,inputs);
    n.title=title;
    if(parent)get(parent).members.push(id);
    return n;
  }
  function keys(parent,id,title,samples,gain=1){
    const n=put(parent,'keyframes',id,title,{gain},{t:'clock'});
    n.samples=samples;
  }
  function wave(parent,id,title,period,amplitude,phase=0,harmonic=0,offset=0){
    put(parent,'oscillate',id,title,{period,amplitude,phase,harmonic,offset},{t:'clock'});
  }
  function pose(parent,id,title,geometry,x,y,links){
    put(parent,'layerPose',id,title,{cx:X(x),cy:Y(y)}, {geometry,...links});
  }
  function curve(parent,id,title,paths,values){
    const n=put(parent,'penPaths',id,title,values);
    n.strokes=paths.map(path=>path.map((v,i)=>+(i%2?Y(v):X(v)).toFixed(5)));
  }
  function change(parent,id,title,source,paths,amount){
    curve(parent,id+'Target',title+'の終形',paths,get(source).type==='blendPaths'?get(get(source).inputs.a).values:get(source).values);
    put(parent,'blendPaths',id,title,{},{a:source,b:id+'Target',amount});
  }
  function range(parent,id,title,value,a,b){
    put(parent,'mapRange',id,title,{from:0,to:1,a,b},{value});
  }

  // Reserve work for the animated branches even with overhead lighting.
  get('shine').values.resolution=66;
  get('round').values.resolution=56;
  put(null,'time','clock','時間 t（秒）');
  group('rhythm','呼吸と首の動き',null);
  wave('rhythm','breath','胸の上下',4,-1.55*s,-22,.16);
  wave('rhythm','rise','呼吸に伴う上下',4,-1.25*s,-38,.12);
  keys('rhythm','nod','うなずき',[
    0,0,.8,0,1.12,-.55,1.41,1.68,1.72,.2,2.4,0,3.04,-1.15,3.4,-.1,4.8,-.66,
    5.11,1.34,5.47,0,6.25,-.62,7.6,-.81,7.89,1.38,8.2,.13,9.7,0,10.12,-1,10.56,.56,11.65,0,12,0
  ],s);
  put('rhythm','math','lift','頭の上下',{op:'add'},{a:'rise',b:'nod'});
  keys('rhythm','turn','首を傾ける',[
    0,0,.45,0,1.36,-1.25,2.55,-1.03,3.4,.6,4.9,1.45,5.54,.7,
    6.5,.95,7.52,-.6,8.62,-1.63,9.38,-1.26,10.3,.9,11.82,0,12,0
  ]);
  pose('collarGroup','chest','息に合わせて肩を上げる','outfit',168,366,{sy:'stretch'});
  range('collarGroup','stretch','襟の伸び','chestRise',1.01,.93);
  put('collarGroup','mapRange','chestRise','呼吸の深さ',{from:-2*s,to:2*s},{value:'breath'});

  group('attention','視線とまばたき','faceGroup');
  keys('attention','blink','まばたき',[
    0,0,1.32,0,1.41,1,1.46,1,1.62,0,3.52,0,3.6,.16,3.88,0,
    4.96,0,5.05,1,5.1,1,5.24,0,5.33,0,5.4,.96,5.53,0,
    7.69,0,7.83,.12,8.07,0,9.84,0,9.93,1,9.99,1,10.16,0,11.9,0,12,0
  ]);
  keys('attention','scanX','左右を見る',[
    0,0,.58,0,.71,-2.1,1.35,-2.24,1.51,1.86,2.98,1.9,3.12,2.7,4.12,2.6,
    4.23,.4,4.95,.32,5.13,-3.5,6.49,-3.68,6.65,-1.9,7.72,-2,7.86,1.13,
    9.83,1.2,10.06,-.3,11.07,-.25,11.25,0,12,0
  ],s);
  keys('attention','scanY','上下を見る',[
    0,0,.62,0,.76,-.7,1.45,-.5,1.6,.47,3.12,.43,3.29,-.72,4.92,-.78,5.14,1.85,
    6.43,1.64,6.68,.22,7.74,.24,7.92,-.86,9.9,-.7,10.1,0,12,0
  ],s);
  put('attention','math','eyeX','視線に加算',{op:'add'},{a:'look',b:'scanX'});
  get('gaze').inputs={geometry:'pair',dx:'eyeX',dy:'scanY'};
  keys('attention','raise','眉を上げる',[
    0,0,.4,0,.77,-1.85,1.28,-1.22,1.48,.9,1.91,-.3,2.82,-.18,3.29,-2.3,4.5,-1.2,5.07,.6,5.74,0,
    6.5,.85,7.1,-1.6,7.95,-.4,8.52,-2.55,9.18,-1.4,9.99,.9,10.34,-1.66,11.46,0,12,0
  ],s);
  pose('eyeGroup','expressionBrow','眉の上下','brows',176,186,{dy:'raise'});
  get('eyes1').inputs.mid='expressionBrow';
  // Two independent lid curves narrow the mask over the stationary eyeballs.
  group('lids','まぶたの開閉','eyeGroup');
  change('lids','opening','目の開き','white',[
    [98,210,108,219,129,227,145,225,139,226,131,225,124,223,114,220,104,216,98,210],
    [199,240,216,254,243,254,258,240,249,249,234,252,224,250.8,213,249.4,205,245,199,240]
  ],'blink');
  get('aperture').inputs.geometry=get('whiteShade').inputs.geometry='opening';
  change('lids','upperLids','上まぶたの動き','lashes',[
    [87,204,92,207,98,208,103,210,104,210,98,204,97,202,
      108,214,124,222,145,224,145,224,146,224,147,224,
      146,225,146,226,144,226,129,230,112,224,99,216,
      103,218,104,221,108,224,99,222,98,217,94,214,
      92,213,87,209,85,207,90,210,94,210,96,210],
    [197,239,203,241,209,244,211,244,222,248,242,250,252,241,
      259,236,264,236,271,232,269,235,266,238,263,239,
      266,239,268,238,271,237,268,242,262,244,259,244,
      254,249,253,249,248,250,251,248,250,247,248,248,
      233,258,207,252,197,239]
  ],'blink');
  get('lashInk').inputs.geometry='upperLids';
  change('lids','tipMotion','まつげの動き','lashTipsPath',[
    [89,201,97,212,115,216,126,220],[92,212,101,216,126,230,145,224],
    [101,208,108,215,128,224,137,224],[201,241,221,253,241,251,260,237],
    [234,250,247,248,258,241,269,231],[220,249,233,249,253,246,267,234],
    [232,252,236,253,237,253,239,254],[251,246,252,247,254,248,255,247]
  ],'blink');
  get('lashTips').inputs.geometry='tipMotion';
  range('lids','fade','まぶたの陰の濃度','blink',100,0);
  put('lids','mapRange','slit','閉じ際の白目と虹彩',{from:.83,to:.99,a:100,b:0},{value:'blink'});
  for(const [slot,source] of [['upper','corners'],['top','lid'],['back','whiteShade'],['lower','clippedEyes']]){
    put('eyeGroup','layerStrength',source+'Fade',get(source).title+'の濃度',{},{geometry:source,amount:['back','lower'].includes(slot)?'slit':'fade'});
    get('eyes1').inputs[slot]=source+'Fade';
  }
  // Short phrases separated by closed-mouth holds. The microphone is opt-in.
  group('speech','発話と間',null);
  keys('speech','phrase','口パクのリズム',[
    0,0,.36,0,.5,.55,.61,.14,.8,.92,.93,.48,1.05,.73,1.2,0,1.46,0,1.6,.69,1.73,.32,1.86,.83,2.04,.16,
    2.16,.45,2.36,0,2.83,0,2.95,.45,3.12,.14,3.25,.96,3.41,.29,3.57,.63,3.72,0,3.89,0,4.05,.5,4.16,.13,
    4.31,.87,4.46,.37,4.58,.57,4.85,0,5.95,0,6.04,.28,6.2,.83,6.38,.14,6.5,.46,6.62,0,6.86,0,7.06,.75,
    7.18,.21,7.35,.98,7.47,.34,7.67,.59,7.87,0,8.33,0,8.46,.58,8.61,.12,8.74,.75,8.88,.26,9.05,.51,9.24,0,
    9.92,0,10.1,.61,10.23,.17,10.43,.91,10.53,.48,10.7,.67,10.89,.22,11.03,.4,11.25,0,12,0
  ]);
  put('speech','inputLevel','voice','声の強さ',{floor:.035},{fallback:'phrase'});
  put('speech','math','volume','口の開き',{op:'mul'},{a:'voice',b:'speechAmount'});
  put('speech','clamp','talk','口の開きを制限',{low:0,high:1},{value:'volume'});
  put(null,'value','speechAmount','口パク 0〜1',{value:1});
  keys('speech','joy','微笑み',[
    0,0,.87,.38,2.6,.04,3.72,.92,4.6,.44,5.6,0,7.12,.32,8.64,1,9.65,.13,10.8,.68,11.62,0,12,0
  ]);
  change('mouthGroup','grin','口角を上げる','smile',[
    [135,270,142,276,151,279,157,280,166,282,175,282,183,279,
      186,278,183,282,181,282,175,284,165,285,156,283,
      145,280,140,276,135,273,134,272,133,270,135,270]
  ],'joy');
  change('mouthGroup','vowel','発声する口','grin',[
    [141,273,146,274,152,274,159,276,166,278,173,281,178,281,
      180,282,178,285,176,287,170,294,163,296,154,294,
      145,292,142,284,140,278,139,275,139,273,141,273]
  ],'talk');
  group('oral','口の内側','mouthGroup');
  curve('oral','teeth','上の歯',[[138,269,147,275,165,270,182,280,181,286,163,282,157,280,151,279,142,278,138,269]],{fill:'#fff9f7',form:'closed',width:0});
  curve('oral','tongue','舌の丸み',[[138,289,149,279,168,287,174,297,173,306,149,313,138,289]],{fill:'#f7888b',form:'closed',width:0});
  put('oral','join','inside','歯と舌',{},{a:'teeth',b:'tongue'});
  put('oral','clipInside','cavity','唇で切り抜く',{},{geometry:'inside',b:'vowel'});
  range('mouthGroup','lower','下唇の移動','talk',0,12*s);
  pose('mouthGroup','lipMotion','下唇の光','lipLight',158,290,{dy:'lower'});
  put('mouthGroup','join','speaking','発話の合成',{},{a:'vowel',b:'cavity'});
  get('mouth1').inputs.b='speaking';get('mouth').inputs.b='lipMotion';
  range('speech','warmth','笑顔の赤み','joy',21,46);
  get('leftCheek').inputs.opacity=get('rightCheek').inputs.opacity='warmth';

  // Anchored shears keep the parting planted. The two loose locks and crown
  // have independent cubic targets, with staggered phase and recovery.
  group('wind','毛先の遅れ','hairGroup');
  wave('wind','sway','前髪の揺れ',3,.77,28,.29);
  wave('wind','lag','後ろ髪の揺れ',3,-1.22,-25,.15);
  wave('wind','bounce','浮き毛の弾み',2,.4,10,.18,.5);
  wave('wind','curl','横髪のしなり',4,.42,36,.23,.5);
  keys('wind','follow','首振りの余韻',[
    0,0,.45,0,1.3,.55,1.72,-.18,2.37,0,3.22,-.82,3.71,.26,4.6,-.35,5.36,.43,5.91,0,
    6.41,-.16,7.46,.7,8.65,.45,9.08,-.16,10.13,-.85,10.65,.31,11.7,0,12,0
  ]);
  put('wind','math','drift','後ろ髪の揺れと余韻',{op:'add'},{a:'lag',b:'follow'});
  pose('hairGroup','swing','前髪を揺らす','hair',220,32,{shear:'sway'});
  pose('hairGroup','trail','襟足を揺らす','back',220,32,{shear:'drift'});
  change('flyGroup','arcMove','浮き毛を曲げる','arcs',[
    [122,47,136,19,160,8,186,9,205,9,216,13,221,33,220,35,219,36,218,35,
      208,17,200,11,186,12,160,11,133,24,122,47],
    [219,36,241,-4,288,25,310,38,287,28,243,5,219,36]
  ],'bounce');
  change('flyGroup','arcShimmer','浮き毛の光を追従','arcLight',[
    [141,25,150,17,171,8,187,9,199,9,211,13,216,24,
      209,20,204,17,202,18,193,8,157,14,141,25]
  ],'bounce');
  get('arcTint').inputs.geometry='arcMove';get('air').inputs.b='arcShimmer';
  curve('wind','sideLocks','左右の細い毛束',[
    [75,140,65,196,86,215,90,245,85,221,55,201,75,140],
    [296,191,322,249,245,277,233,339,235,277,312,245,296,191]
  ],{form:'closed',fill:'#46689a',ink:'#234374',width:.35*s,opacity:82,steps:20});
  change('wind','loose','横髪を曲げる','sideLocks',[
    [75,140,66,195,77,207,84,233,77,220,56,203,75,140],
    [296,191,333,264,253,272,253,338,246,294,314,248,296,191]
  ],'curl');
  put('hairGroup','join','fringe','前髪と横髪',{},{a:'swing',b:'loose'});
  const links={angle:'turn',dy:'lift'};
  for(const [slot,id,title,source] of [['back','atBack','後ろ髪','trail'],['mid','atFace','顔','expression'],
    ['upper','atHair','前髪','fringe'],['top','atTop','浮き毛','air']]){
    pose(null,id,title+'の傾き',source,181,313,links);
    get('picture').inputs[slot]=id;
  }
  get('picture').inputs.lower='chest';
  group('tiltGroup','頭の傾きと重なり',null,['atBack','atFace','atHair','atTop','picture']);
  layoutLive(items,groups);
  return groups;
}

// Keep the controls and the timing tracks reachable without flattening the rig.
function layoutLive(items,groups){
  const set=(id,x,y)=>Object.assign(items.get(id),{x,y});
  const positions={clock:[0,36],speechAmount:[0,233],look:[0,377],aqua:[0,527],sun:[0,676],blue:[0,891],screen:[0,1136],
    speech:[330,0],rhythm:[330,377],faceGroup:[671,20],hairGroup:[671,686],collarGroup:[330,942],
    tiltGroup:[1032,356],end:[1350,552]};
  for(const [id,pos] of Object.entries(positions))set(id,...pos);
  const sizes={penPaths:315,keyframes:260,layerPose:378,shadeSurface:490,litStroke:490,glow:294,
    compose:258,oscillate:300,mapRange:327,shadedFill:326,strokeProfile:315,colorWash:416};
  const descendants=id=>{
    const item=items.get(id);
    return item.members?item.members.flatMap(descendants):[id];
  };
  for(const group of groups){
    const owners=new Map();
    for(const id of group.members)for(const key of descendants(id))owners.set(key,id);
    const levels=new Map();
    function depth(id){
      if(levels.has(id))return levels.get(id);
      levels.set(id,0);
      let d=0;
      for(const key of descendants(id))for(const wire of Object.values(items.get(key).inputs)){
        const from=owners.get(wire);
        if(from&&from!==id)d=Math.max(d,depth(from)+1);
      }
      levels.set(id,d);return d;
    }
    const columns=[];
    for(const id of group.members)(columns[depth(id)]??=[]).push(id);
    columns.forEach((ids,i)=>{
      let y=0;
      for(const id of ids){
        const n=items.get(id);
        set(id,i*280,y);
        y+=n.members?(id==='eyeGroup'?450:360):sizes[n.type]??150+Object.keys(n.values).length*37;
      }
      for(const id of ids)items.get(id).y-=Math.round(y/2);
    });
  }
}
