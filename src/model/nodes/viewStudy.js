import {lerp} from './kit.js';
import {drawingRecipe} from './drawingRecipe.js';
import {beats} from './boxingStudy.js';
import {tracedHead,closeUp} from './tracedHead.js';
import {headStudy} from './viewStudyHead.js';
import {groupView} from '../nodeGroups.js';

// Recipes only create graph data. No camera, body part or preset identifier
// is special to the evaluator or to the playback controls.
const edge='#26355a',skin=['#bc706a','#ffe8d4','#f6af94'];
const metal=['#2b4463','#90b7cd','#354066'];
const red=['#ff8e77','#ed2446','#850e32'];
const cyan='#42dde8';

function layout(nodes,groups){
  for(const scope of [null,...groups.map(g=>g.id)]){
    const {entries,edges}=groupView({nodes,groups},scope);
    const depths=new Map(),columns=[];
    function rank(id){
      if(!depths.has(id)){
        depths.set(id,0);
        depths.set(id,Math.max(0,...edges.filter(e=>e.to===id).map(e=>1+rank(e.from))));
      }
      return depths.get(id);
    }
    for(const n of entries)(columns[rank(n.id)]??=[]).push(n);
    columns.forEach((col,i)=>{
      let y=0;
      for(const n of col){
        n.x=i*296;n.y=y;
        const ports=new Set(edges.filter(e=>e.from===n.id||e.to===n.id)
          .map(e=>e.from===n.id?e.source:e.target+'#'+e.key));
        y+=n.members?186+ports.size*40:Math.max(n.type==='penPaths'?334:0,
          162+40*(Object.keys(n.values).length+Object.keys(n.inputs).length));
      }
      for(const n of col)n.y-=Math.round(y/2);
    });
  }
}

export function viewStudy(add,cx,cy,width,height,machine,version=''){
  const nodes=[];
  const recipe=drawingRecipe((...args)=>{const n=add(...args);nodes.push(n);return n;},1,v=>v,v=>v);
  const {group,put,pen,dot,shade,stack,groups}=recipe;
  if(version==='orbitTrace'){
    closeUp(recipe,cx,cy,width,height);layout(nodes,groups);return groups;
  }
  const pieces=[],bones=[];
  function paint(id,title,paths,fill,ink=edge,w=0,opacity=100){
    const gradient=Array.isArray(fill)&&opacity===100;
    pen(id+(gradient?'Base':''),title,Array.isArray(paths[0])?paths:[paths],
      Array.isArray(fill)?fill[1]:fill,ink,w,opacity,4);
    if(gradient)shade(id,title+'の濃淡',id+'Base',...fill,49,fill===skin||fill===metal?18:90);
  }
  function track(id,title,fn){
    const n=put('keyframes',id,title,{},{t:'clock'});
    n.samples=beats.flatMap(b=>[b[0],+fn(...b.slice(1)).toFixed(5)]);
    return id;
  }
  function project(frame){put('project3D',frame+'View','投影・'+nodes.find(n=>n.id===frame).title,{},{frame,camera:'lens'});}
  function pin(id,title,geometry,which,values={},list=pieces){
    put('pinView',id,title,values,{geometry,view:which+'View'});list.push(id);
  }
  function span(id,title,geometry,a,b,length,values={},list=pieces){
    put('spanView',id,title,{length,...values},{geometry,a:a+'View',b:b+'View'});list.push(id);
  }
  function dial(id,title,value,low,high){put('sliderValue',id,title,{value,low,high});}
  put('time','clock','動作の時刻');
  group('optics','カメラと解像度',()=>{
    dial('azimuth','カメラ方位 °',machine?31:42,0,360);
    dial('elevation','仰角 °',machine?18:4,-60,60);
    dial('pixels','出力高 px',720,240,4320);
    if(!machine)dial('turn','首の向き °',0,-80,80);
    dial('showRig','素体を表示 0／1',0,0,1);
    put('frame3D','center','注視点',{y:machine?0:116,z:machine?0:157});
    put('orbitCamera','lens','透視カメラ',{distance:machine?1250:1650,x:cx,y:cy,height,zoom:Math.min(width,height)/(machine?590:910)},
      {target:'center',yaw:'azimuth',pitch:'elevation',resolution:'pixels'});
  });

  group('parts',machine?'塗装・軸受とリンク':'腕・グローブの原画',()=>{
    const r=machine?22:31;
    paint('arm','上側の部材',[-r,0,-r,-42,r,-42,r,0,r,47,25,83,23,145,23,174,-23,174,-23,145,
      -22,105,-r,51,-r,0],machine?metal:skin,edge,1.25);
    paint('forearm','先の部材',[-23,0,-23,-31,23,-31,23,0,27,41,17,102,17,127,13,147,-14,147,-17,127,-16,95,-26,31,-23,0],machine?metal:skin,edge,1.25);
    paint('ball','接合面',dot(0,0,23),machine?metal:skin,edge,.6);
    if(machine)paint('bearing','軸の中心',dot(0,0,12),cyan,edge,2);
    if(machine)stack('pivot','軸受','ball','bearing');
    if(machine){
      paint('tip','先端の爪',[-9,-36,-67,-21,-28,46,-12,48,-13,34,-30,-4,-6,-7,10,-18,29,16,27,42,53,30,66,-36,-9,-36],
        ['#fff7b0','#ec952e','#b75c17'],edge,2);
    }else{
      paint('strap','手首の固定帯',[-31,0,-18,-4,18,-4,31,0,31,8,33,32,34,45,17,48,-17,48,-34,45,-33,31,-31,14,-31,0],red,'#76132e',1.4);
      paint('cuff','手首の白い帯',[-24,6,-10,4,10,4,24,6,24,13,26,26,26,32,10,34,-10,34,-26,32,-26,22,-24,12,-24,6],'#f6f6ff',edge,1.1);
      stack('tape','手首の合成','strap','cuff');
      paint('glove','グローブ',[-49,8,-56,-39,-36,-56,-6,-57,30,-59,48,-40,49,-9,53,25,37,46,12,48,-23,52,-47,40,-49,8],red,'#791331',2);
      paint('thumb','親指',[19,28,28,16,39,3,50,5,69,22,42,55,22,48,15,45,11,37,19,28],red,'#7a1635',1.4);
      paint('gleam','革の反射',[[-42,-21,-36,-48,8,-63,30,-39,9,-51,-29,-41,-42,-21],
        [20,28,24,22,30,14,41,10,33,15,26,23,20,28]],'#ffb196');
      stack('tip','拳の合成','glove','thumb','gleam');
    }
  });
  group('guides','素体用の線と点',()=>{
    paint('lineBone','骨の原画',[0,0,0,33,0,67,0,100],null,'#328b9d',11);
    paint('joint','関節の原画',dot(0,0,14),'#fefdf5','#183861',4);
    paint('marker','先端の原画',dot(0,0,36),'#f49b44',edge,1.8,82);
  });
  if(!machine){
    group('spine','体幹・肩と頭の3D座標',()=>{
      const x=track('side','左右にかわす',(j,c,d)=>21*d-8);
      const y=track('bounce','上下にかわす',(j,c,d,w,f,r,b)=>139+46*d+8*b-5*j);
      const z=track('step','踏み込み',(j,c,d,w,f,r)=>18+w*33+12*f+8*r);
      const yaw=track('twist','肩の回転',(j,c,d)=>-23-18*j+57*c-6*d);
      put('frame3D','spineRoot','胸の中心',{},{x,y,z});
      put('local3D','chest','肩の向き',{},{parent:'spineRoot',yaw});
      put('local3D','head','頭の基準',{y:-151,z:33},{parent:'spineRoot',yaw:'turn'});
      put('local3D','waist','腰の基準',{y:204,z:-32},{parent:'spineRoot'});
      for(const v of ['chest','head','waist'])project(v);
    });
    if(version==='orbitBoxing2')tracedHead(recipe);
    else headStudy({...recipe,paint});
    pieces.push('headInk');
    group('shirt','ユニフォームと立体の目印',()=>{
      paint('vest','ユニフォーム',[-40,-43,-83,-33,-121,-29,-116,17,-113,75,-83,140,-87,225,
        -47,238,47,238,87,225,83,140,113,75,116,17,121,-29,83,-33,40,-43,28,-38,-28,-38,-40,-43],
        ['#a4b6db','#ffffff','#96aac5'],edge,2);
      paint('sideBand','両脇のライン',[-1,1].map(s=>[s*99,-19,s*106,57,s*70,119,s*60,225,s*70,225,s*82,225,s*87,223,
        s*84,140,s*114,86,s*116,13,s*116,2,s*114,-15,s*99,-19]),'#20365d',cyan,2.1);
      paint('mark','前面のマーク',[-20,33,-14,37,-7,46,0,54,9,44,16,39,21,33,4,42,-5,42,-20,33],'#057e9a');
      paint('seam','背面の縫い目',[0,-40,1,79,-1,96,0,201],null,'#96aac4',1.5);
      put('viewSwitch','emblem','前と後ろの切替',{from:0,to:87},{a:'mark',b:'seam',view:'chestView'});
      paint('collar','襟とベルト',[[-45,-72,-30,-60,30,-60,45,-72,46,-51,49,-46,55,-37,26,-21,-26,-21,-55,-37,-49,-46,-46,-51,-45,-72],
        [-86,202,-43,209,43,209,86,202,86,209,87,218,87,226,45,237,-45,237,-87,226,-87,218,-86,209,-86,202]],['#3b516e','#152346','#375376'],edge,1.7);
      paint('neck','首の原画',[-36,-22,-36,-37,-33,-90,-34,-110,-7,-122,7,-122,34,-110,33,-90,36,-37,36,-22,19,-19,-19,-19,-36,-22],skin);
      pin('throat','首の配置','neck','chest',{bias:-245});
      stack('uniform','上体の合成','vest','sideBand','emblem','collar');
      put('viewData','chestAngle','胴の向き',{key:'absolute'},{view:'chestView'});
      put('mapRange','width1','横を向く',{from:0,to:90,a:1,b:.59},{value:'chestAngle'});
      put('mapRange','width2','背を向ける',{from:90,to:180,a:0,b:.41},{value:'chestAngle'});
      put('math','width','見かけの幅',{op:'add'},{a:'width1',b:'width2'});
      put('layerPose','suit','胴の幅を調整',{},{geometry:'uniform',sx:'width'});
      pin('body','胴を配置','suit','chest');
      paint('oval','頭の補助輪郭',dot(0,0,91,110),'#daedf7',edge,2,83);
      put('local3D','nose','前方の目印',{z:103,y:24},{parent:'head'});project('nose');
      pin('faceGuide','頭の輪郭','oval','head',{},bones);
      pin('noseGuide','鼻先','joint','nose',{size:.53},bones);
      span('backbone','背骨','lineBone','head','waist',100,{},bones);
      span('shoulders','肩の線','lineBone','leadBase','rearBase',100,{},bones);
      pin('belt','骨盤','joint','waist',{},bones);
    });
  }

  for(const s of machine?[1]:[1,-1]){
    const id=machine?'link':s>0?'lead':'rear',title=machine?'機械アーム':s>0?'前手のジャブ':'後ろ手のストレート';
    group(id+'Rig',title+'・3Dの関節',()=>{
      const base=id+'Base',elbow=id+'Joint',target=id+'Target',end=id+'Tip',tip=id+'Grip';
      let pole=0;
      if(machine){
        put('frame3D',base,'固定軸',{x:-95,y:107});
        put('oscillate','drift','水平移動',{period:4,amplitude:67,offset:95},{t:'clock'});
        put('oscillate','vertical','持ち上げる',{period:4,amplitude:41,offset:-49,phase:90},{t:'clock'});
        put('frame3D',target,'目標座標',{z:52},{x:'drift',y:'vertical'});
        pole=-1;
      }else{
        const from=(u,v,j,c)=>lerp(u,v,s>0?j:c);
        const lift=track(id+'Lift','肩の高さ',(j,c)=>from(-10,-21,j,c));
        const reach=track(id+'Reach','肩を突き出す',(j,c)=>from(9,32,j,c));
        put('local3D',base,'肩の位置',{x:s*98},{parent:'chest',y:lift,z:reach});
        const x=track(id+'X','手首 X',(j,c)=>from(s*93,s*39,j,c));
        const y=track(id+'Y','手首 Y',(j,c,d,w,f,r,b)=>from(-36+s*6-b*6,-130,j,c));
        const z=track(id+'Z','手首 Z',(j,c)=>from(162+s*13,444,j,c));
        const pitch=track(id+'Angle','拳を返す',(j,c)=>from(67,17,j,c));
        put('local3D',target,'手首の目標',{yaw:-s*7},{parent:'spineRoot',x,y,z,pitch});
        put('local3D',tip,'拳の中心',{z:50},{parent:end});
        project(tip);
      }
      const lengths={first:145,second:127,px:s*.26,py:pole||1,pz:-.26};
      put('joint3D',elbow,'中間の関節',lengths,{base,target});
      put('joint3D',end,'到達する先端',{...lengths,part:'end'},{base,target});
      for(const v of [base,elbow,end])project(v);
      span(id+'Upper','上側を配置','arm',base,elbow,145);
      span(id+'Lower','先側を配置','forearm',elbow,end,127);
      pin(id+'Elbow','関節を配置',machine?'pivot':'ball',elbow,{bias:machine?170:1});
      if(machine){
        pin(id+'Axle','固定軸の中心','pivot',base,{size:1.45,bias:20});
        pin(id+'Claw','先端の爪','tip',end);
      }else{
        span(id+'Wrist','手首の帯','tape',end,tip,50,{bias:2});
        pin(id+'Glove','拳を配置','tip',tip,{bias:22});
      }
      span(id+'Bone1','骨 A','lineBone',base,elbow,100,{},bones);
      span(id+'Bone2','骨 B','lineBone',elbow,end,100,{},bones);
      pin(id+'Start','根元','joint',base,{},bones);
      pin(id+'Axis','中継','joint',elbow,{},bones);
      pin(id+'End','先端','marker',machine?end:tip,{},bones);
    });
  }
  group('render','奥行き・素体と作画',()=>{
    stack('partsArt','部品を集める',...pieces);
    stack('wire','素体を集める',...bones);
    put('depthOrder','sorted','部品の前後',{},{geometry:'partsArt'});
    put('depthOrder','rig','素体の前後',{},{geometry:'wire'});
    put('compare','show','素体を選択',{b:.5,op:'ge'},{a:'showRig'});
    put('switchGeometry','result','素体と作画の切替',{},{condition:'show',a:'rig',b:'sorted'});
  });
  put('output','end','図面へ出力',{},{geometry:'result'});
  layout(nodes,groups);
  return groups;
}
