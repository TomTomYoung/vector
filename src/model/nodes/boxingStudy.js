import {drawingRecipe} from './drawingRecipe.js';
import {liveStudy} from './liveStudy.js';
import {groupView} from '../nodeGroups.js';

// Time, jab, cross, slip, weight on the lead foot, lead step, rear step,
// spring and rear heel lift. The half extension at 7.32 seconds is a feint.
// Keys mark actions, not video frames. The finished graph contains only
// editable scalar tracks and cubic curves.
export const beats=[
  [0,    0,0,0,0,0,0,0,0],
  [.25,  0,0,0,-.2,0,0,-1,0],
  [.49,  0,0,0,.1,0,0,.55,0],
  [.73,  0,0,0,-.25,0,0,-.8,0],
  [.92,  0,0,0,.05,0,0,1,0],
  [1.1,  1,0,0,.56,0,0,-.13,.34],
  [1.16, .94,0,0,.6,0,0,-.36,.35],
  [1.41, 0,0,0,.08,0,0,.28,0],
  [1.68, 0,0,0,-.22,0,0,-.9,0],
  [1.89, 0,0,0,.16,0,0,.82,0],
  [2.05, 1,0,0,.53,0,0,-.05,.31],
  [2.26, .07,.15,0,.63,0,0,.52,.65],
  [2.44, 0,1,0,.95,0,0,-.4,1],
  [2.5,  0,.97,0,1,0,0,-.37,1],
  [2.77, 0,0,0,.35,0,0,.54,.22],
  [3.04, 0,0,.63,.15,0,0,.37,.08],
  [3.27, 0,0,1,-.51,0,0,1,0],
  [3.56, 0,0,.14,-.64,0,0,.18,0],
  [3.82, 0,0,0,-.25,0,0,-.8,0],
  [4.04, 0,0,0,.16,0,0,1,.21],
  [4.16, .48,0,0,.32,.56,0,.02,.38],
  [4.28, 1,0,0,.6,1,0,-.31,.67],
  [4.48, .1,0,0,.44,1,.38,.31,.72],
  [4.65, .95,0,0,.34,1,1,-.4,.23],
  [4.87, .01,.21,0,.57,1,1,.68,.49],
  [5.04, 0,1,0,1,1,1,-.27,1],
  [5.11, 0,.9,0,1,1,1,-.18,1],
  [5.42, 0,0,0,.22,1,1,.57,.12],
  [5.71, 0,0,0,-.3,1,1,-.73,0],
  [6,    0,0,0,.07,1,1,.81,0],
  [6.24, 0,0,0,-.32,1,.47,-.07,0],
  [6.42, 0,0,0,-.48,1,0,-.36,0],
  [6.67, 0,0,0,-.06,.46,0,.25,0],
  [6.88, 0,0,0,-.4,0,0,-.85,0],
  [7.16, 0,0,0,-.25,0,0,.71,0],
  [7.32, .38,0,0,.07,0,0,.02,.14],
  [7.54, 0,0,0,-.2,0,0,.35,.09],
  [7.8,  0,0,.8,.45,0,0,1,.17],
  [8.08, 0,0,.42,-.26,0,0,.32,.39],
  [8.32, 0,1,0,1,0,0,-.18,1],
  [8.39, 0,.96,0,.93,0,0,-.07,1],
  [8.65, 0,0,0,.25,0,0,.67,.17],
  [8.94, 0,0,0,-.28,0,0,-.81,0],
  [9.16, 0,0,0,-.06,0,0,.62,0],
  [9.34, 1,0,0,.44,0,0,-.2,.35],
  [9.54, 0,.12,0,.5,0,0,.52,.48],
  [9.71, 0,1,0,1,0,0,-.38,1],
  [9.92, .08,.02,0,.23,0,0,.24,.14],
  [10.08,1,0,0,.54,0,0,-.31,.29],
  [10.34,0,0,0,0,0,0,.42,0],
  [10.6, 0,0,.72,-.32,0,0,.5,0],
  [10.9, 0,0,0,-.42,0,0,-.53,0],
  [11.2, 0,0,0,.11,0,0,.87,0],
  [11.48,0,0,0,-.31,0,0,-.8,0],
  [11.76,0,0,0,.15,0,0,.66,0],
  [12,   0,0,0,0,0,0,0,0]
];
const round=v=>+v.toFixed(5);
function position([time,j,c,d,w,f,r,b,h]){
  const shift=-(f+r)*18,waistX=564+shift-31*w+13*d,waistY=474+11*b+41*d;
  const turn=-7-4*j-9*c-7*d+1.6*b,twist=1-.21*j-.38*c;
  function chest(x,y){
    const a=turn*Math.PI/180;
    return [waistX+twist*x*Math.cos(a)-y*Math.sin(a),waistY+twist*x*Math.sin(a)+y*Math.cos(a)];
  }
  const [hx,hy]=chest(-9,-287),[ax,ay]=chest(-50,-160),[bx,by]=chest(54,-165);
  const leadX=ax-9*j+24*c,leadY=ay-11*j+8*c;
  const rearX=bx-23*c+7*j,rearY=by-19*c+4*j;
  const tip=(q,guard,reach)=>guard+(reach-guard)*q;
  const rock=19*h,footLift=t=>-10*Math.sin(t*Math.PI);
  return {time,waistX,waistY,turn,twist,hipTilt:-3+6*c-2*j,
    headX:hx-9-8*j+7*c+13*d,headY:hy+3*c+6*d,tilt:-8-4*j-1*c+2*b+7*d,
    leadX,leadY,rearX,rearY,
    jabX:leadX+tip(j,-90-6*b+4*c,-242),jabY:leadY+tip(j,-16-15*c-12*d,-75+7*b),
    jabAngle:tip(j,153+4*b,106),crossX:rearX+tip(c,-64+4*b+4*j,-242),
    crossY:rearY+tip(c,22-4*j+6*d,-74-3*b),crossAngle:tip(c,153-3*j+3*b,107),
    leftX:waistX-37+6*c,leftY:waistY+53,rightX:waistX+36-12*c,rightY:waistY+49,
    frontX:368-36*f,frontY:831+footLift(f),frontAngle:-3*Math.sin(f*Math.PI),
    heelX:744-36*r-14*h,heelY:811+footLift(r)-rock,heelAngle:-6-12*h,
    leadMark:320-36*f,heelMark:695-36*r-14*h,fastJab:100*Math.max(0,(j-.63)/.37),fastCross:100*Math.max(0,(c-.63)/.37),
    breath:Math.max(j,c)*.62,recoil:3.8*j+6*c-1.4*d+2.7*b};
}


// Reuse the editable portrait, but keep only the branches feeding the head.
// Sampling is reduced at full-figure scale. Cubic handles remain intact.
function head(build,groups,s){
  const spec=new Map();
  const groupList=liveStudy((type,id,x,y,values={},inputs={})=>{
    const n={type,id,x,y,values:{...values},inputs:{...inputs}};
    spec.set(id,n);return n;
  },0,0,191*s,191*s);
  const get=id=>spec.get(id);
  get('hair').inputs.a='crown';
  get('shine').values.resolution=34;get('shine').values.levels=24;
  get('round').values.resolution=24;get('round').values.levels=12;
  get('jaw').values.count=40;get('filaments').values.count=22;
  get('gaze').inputs={geometry:'pair',dx:'look'};
  get('gaze').values.dy=-1.4*s;
  get('look').values.value=-5.6*s;
  get('eyes1').inputs.mid='brows';
  get('blink').samples=[0,0,1.53,0,1.61,1,1.65,1,1.77,0,3.16,0,3.25,1,3.3,1,3.45,0,
    5.8,0,5.9,1,5.94,1,6.07,0,7.64,0,7.8,.33,8.04,0,10.5,0,10.59,1,10.63,1,10.77,0,12,0];
  get('mouth1').inputs.b='speaking';
  get('vowel').inputs.a='smile';get('vowel').inputs.amount='breath';
  get('lower').inputs.value='breath';
  get('leftCheek').inputs={};get('rightCheek').inputs={};
  get('trail').inputs.shear='recoil';
  get('sway').values.period=1.5;get('sway').values.amplitude=1.7;
  get('bounce').values.period=1;get('curl').values.period=1.5;
  const used=new Set();
  function copy(id){
    if(used.has(id)||!spec.has(id)||id==='clock'||id==='breath')return;
    used.add(id);
    const n=get(id);
    Object.values(n.inputs).forEach(copy);
    if(n.strokes)n.values.steps=4;
    const node=build(n.type,id,n.x,n.y,n.values,n.inputs);
    for(const key of ['title','strokes','samples'])if(n[key])node[key]=n[key];
  }
  for(const name of ['trail','expression','fringe','air'])copy(name);
  const children=new Set();
  for(const g of groupList){
    const members=g.members.filter(id=>used.has(id));
    if(!members.length)continue;
    groups.push({...g,members});used.add(g.id);
    members.forEach(id=>children.add(id));
  }
  const keys=[...used].filter(id=>!children.has(id));
  build('join','frontHair',0,0,{},{a:'fringe',b:'air'}).title='前髪と浮き毛';
  build('join','skull',0,0,{},{a:'trail',b:'expression'}).title='顔と後ろ髪';
  build('join','headArt',0,0,{},{a:'skull',b:'frontHair'}).title='頭部の合成';
  groups.push({id:'headSet',title:'髪・視線・まばたき',members:[...keys,'frontHair','skull','headArt'],x:0,y:0});
}

// Arrange the actual editable graph from its ports so no joint card obscures
// the next. Keep set-level animation controls outside the drawing groups.
function layout(nodes,groups){
  const graph={nodes,groups};
  const positions={clock:[0,465],armArt:[0,790],legArt:[0,1040],
    weight:[315,10],defense:[315,447],speedLines:[315,915],
    vestGroup:[665,0],trunks:[665,270],headSet:[665,515],floor:[665,954],
    leadArmGroup:[1010,0],rearArmGroup:[1010,403],leadLegGroup:[1350,403],rearLegGroup:[1350,810],
    layers:[1710,398],end:[2020,570]};
  for(const n of groupView(graph,null).entries)[n.x,n.y]=positions[n.id];
  for(const {id:scope} of groups){
    const {entries,edges}=groupView(graph,scope),levels=new Map(),columns=[];
    function depth(id){
      if(!levels.has(id)){
        levels.set(id,0);
        const inputs=edges.filter(edge=>edge.to===id);
        levels.set(id,Math.max(0,...inputs.map(edge=>depth(edge.from)+1)));
      }
      return levels.get(id);
    }
    for(const n of entries)(columns[depth(n.id)]??=[]).push(n);
    columns.forEach((col,i)=>{
      let y=0;
      for(const n of col){
        n.x=i*298;n.y=y;
        const ports=new Set(edges.filter(e=>e.from===n.id||e.to===n.id).map(e=>e.source));
        y+=n.members?193+ports.size*37:({twoLink:582,penPaths:323,keyframes:276,litStroke:505,
          compose:266,shadeSurface:508,join:163}[n.type]??163+Object.keys(n.values).length*37);
      }
      for(const n of col)n.y-=Math.round(y/2);
    });
  }
}

export function boxingStudy(add,cx,cy,width,height){
  const s=Math.min(width/960,height/960),X=v=>cx+(v-460)*s,Y=v=>cy+(v-480)*s;
  const nodes=[],groups=[],poses=beats.map(position);
  function build(...args){
    const n=add(...args);nodes.push(n);return n;
  }
  head(build,groups,s);
  const {put,group,pen,dot,shade,stack,groups:bodyGroups}=drawingRecipe(build,s,v=>v*s,v=>v*s);
  function track(id,title,convert=v=>v,delay=0){
    const n=put('keyframes',id,title,{},{t:'clock'});
    n.samples=poses.flatMap((p,i)=>[i&&i<poses.length-1?round(p.time+delay):p.time,round(convert(p[id]))]);
  }
  function paint(id,title,paths,fill,ink='#24325c',width=0,opacity=100){
    const colors=Array.isArray(fill);
    pen(id+(colors?'Base':''),title,Array.isArray(paths[0])?paths:[paths],colors?fill[1]:fill,ink,width,opacity,4);
    if(colors)shade(id,title+'の濃淡',id+'Base',fill[0],fill[1],fill[2],fill[3]??48,fill[4]??0);
  }
  const edge='#293152',snow='#fafaff',cool='#c2d2eb',mint='#43d9dd',navy='#19284a';
  const skin=['#bf726b','#ffd4bc','#ffe8d6',49,164];
  const gains=['#162445','#3b4b70','#162141',61,17];
  const ice=['#a1b4d9','#fbfdff','#9eafd2',37,12];
  put('time','clock','時間 t・フォーム全体');
  group('weight','ステップと重心',()=>{
    track('waistX','腰の左右',X);track('waistY','腰の上下',Y);
    track('turn','上体の傾き');track('twist','肩幅の見え方');
    track('hipTilt','腰の回転');
  });
  group('defense','視線と呼気の動き',()=>{
    track('headX','頭の左右',X);track('headY','頭の上下',Y);
    track('tilt','顎の引き');track('breath','息を吐く');
    track('recoil','後ろ髪の慣性',v=>v,.08);
  });


  group('vestGroup','上体とハイネック',()=>{
    paint('neckline','首の陰影',[-29,-232,-20,-220,-40,-180,-56,-170,40,-132,33,-194,18,-206,13,-220,17,-239,15,-246],
      ['#a45257','#ef987f','#ffd5bc',45,43],edge,1.7);
    paint('vest','トレーニングウェア',[-60,-178,-42,-186,-32,-182,-29,-205,
      -21,-200,3,-198,23,-205,24,-186,44,-186,64,-179,75,-144,63,-115,54,-88,
      47,-57,60,-28,55,10,40,30,-50,31,-58,3,-55,-34,-49,-54,-61,-85,
      -73,-108,-82,-125,-68,-148,-62,-159,-62,-167,-60,-178],ice,edge,2.4);
    paint('sideVest','脇の切り替え',[
      [40,-180,26,-148,30,-123,16,-94,6,-65,16,-47,18,-10,27,1,37,7,55,3,54,-44,45,-58,58,-105,73,-140,65,-156,65,-177],
      [-53,-180,-55,-159,-57,-145,-72,-134,-75,-97,-51,-102,-55,4,-51,8,-45,11,-39,11,-38,-14,-32,-22,-38,-43,-51,-78,-47,-91,-53,-103,-65,-125,-41,-138,-45,-181]
    ],gains);
    paint('crease','布のしわ',[
      [-63,-110,-39,-93,-21,-100,14,-111,-30,-78,-39,-77,-63,-110],
      [-43,-53,-39,-66,-19,-62,15,-85,-6,-61,-40,-67,-43,-53],
      [-40,-51,-29,-38,12,-48,13,-53,10,-41,-28,-30,-40,-51],
      [21,-42,18,-27,-35,-14,-40,-17,-8,-16,9,-26,21,-42],
      [-25,-182,-16,-166,-6,-169,30,-184,-9,-159,-24,-166,-25,-182]
    ],'#626f9e',edge,0,53);
    paint('vestEdge','青緑の縁取り',[
      [40,-180,19,-130,26,-109,13,-87,5,-66,12,-45,14,-18,18,-14,18,-16,20,-20,16,-58,11,-61,20,-95,34,-129,23,-143,43,-178],
      [-43,-180,-48,-153,-43,-151,-64,-125,-36,-148,-46,-165,-39,-181]
    ],mint);
    paint('jerseyShine','肩と襟の反射',[
      [-29,-201,-17,-198,6,-197,22,-201,14,-194,-13,-192,-29,-201],
      [-37,-180,-29,-172,-39,-158,-55,-134,-45,-161,-51,-168,-37,-180],
      [-53,-89,-42,-77,-25,-79,-1,-90,-12,-76,-33,-71,-53,-89],
      [-29,-191,-11,-189,3,-188,12,-192,6,-185,-11,-183,-29,-191]
    ],snow);
    paint('emblem','胸のマーク',[
      [-14,-147,-11,-147,-9,-147,-6,-147,-3,-145,0,-143,2,-141,6,-144,9,-147,11,-150,6,-141,2,-136,0,-135],
      [-1,-149,1,-149,4,-149,6,-149,4,-147,3,-146,2,-144]
    ],'#217f98');
    stack('uniform','上体の合成','neckline','vest','sideVest','crease','vestEdge','jerseyShine','emblem');
    put('layerPose','chassis','体重を前後に移す',{},{geometry:'uniform',angle:'turn',dx:'waistX',dy:'waistY',sx:'twist'});
  });
  group('trunks','パンツとベルト',()=>{
    paint('shorts','パンツ',[-57,-25,-37,-17,27,-18,56,-27,76,22,72,45,90,87,
      66,101,30,110,-3,104,-8,91,-12,84,-15,70,-16,81,-18,91,-21,95,
      -44,93,-90,83,-103,59,-86,21,-71,15,-57,-25],gains,edge,2.6);
    paint('cuts','プリーツ',[
      [-55,1,-74,25,-81,35,-101,59,-84,82,-36,95,-21,94,-21,77,-16,69,-7,43,-20,65,-34,65,-43,66,-31,56,-20,32,-10,18,-52,65,-41,38,-39,19,-52,31,-67,45,-79,46],
      [-6,25,4,46,18,50,43,60,30,58,16,55,7,50,15,74,16,81,32,83,52,84,67,81,83,70,87,76,87,83,89,88,67,101,33,110,-3,103,-11,79,-14,65,-19,53],
      [-34,6,-19,12,18,19,39,7,31,8,5,4,-34,6]
    ],'#121b39');
    paint('outerStripe','サイドライン',[
      [42,-3,56,26,45,55,63,98,74,96,83,93,90,88,71,44,80,21,57,-17],
      [-59,-15,-75,11,-90,35,-103,59,-101,64,-96,68,-91,71,-78,38,-71,24,-53,0]
    ],'#277f9d');
    paint('hem','裾の縁',[
      [-100,56,-90,75,-44,86,-20,89,-19,93,-20,95,-21,97,-54,93,-89,82,-103,62],
      [-5,95,21,98,61,95,86,80,88,84,89,86,90,89,74,99,33,111,-3,104],
      [44,0,57,26,52,66,68,94,63,96,61,96,59,96,48,69,47,29,42,0]
    ],mint);
    paint('belt','白いウエストバンド',[-58,-28,-29,-21,27,-23,56,-30,59,-27,61,-6,59,0,
      30,10,-41,10,-63,0,-65,-4,-59,-22,-58,-28],ice,edge,2);
    paint('waistDetail','ベルトの縫い目',[
      [-59,-20,-44,-15,29,-14,56,-22],[-61,-8,-19,-1,28,-3,59,-8],
      [-68,42,-61,30,-58,25,-44,14],[13,26,19,35,28,43,46,50],
      [-3,90,-13,68,-14,55,-9,46]
    ],null,'#6b82aa',1.5);
    paint('tab','留め具',[-34,-23,-22,-22,-13,-22,-3,-22,-4,-15,-4,-4,-4,3,-14,3,-25,3,-35,1],navy);
    stack('shortArt','パンツの合成','shorts','cuts','outerStripe','hem','belt','waistDetail','tab');
    put('layerPose','hips','腰をひねる',{},{geometry:'shortArt',dx:'waistX',dy:'waistY',angle:'hipTilt'});
  });


  // Each asset is drawn in its own joint frame, at the same scale as the rig.
  group('legArt','脚とシューズ',()=>{
    group('legs','腿と膝下',()=>{
      paint('quad','太腿',[-42,-6,-25,-26,28,-34,39,-11,50,39,25,112,24,156,
        26,191,14,202,-10,201,-31,198,-21,171,-29,143,-41,100,-48,21,-42,-6],skin,edge,2.2);
      paint('tight','タイツ',[-44,-10,-38,-31,25,-38,40,-11,46,4,40,49,34,78,22,86,-29,95,-42,77,-47,48,-48,13,-44,-10],navy);
      paint('quadShade','膝の陰影',[
        [21,82,27,122,6,170,2,183,17,176,22,173,25,152,28,125,32,95,33,78],
        [-24,149,-24,156,-12,159,-1,160,-14,160,-19,164,-24,149],
        [-41,75,-29,90,15,88,34,78,19,93,-20,97,-41,83]
      ],'#bc686a',edge,0,53);
      paint('quadShine','膝の反射',[
        [-28,94,-22,111,-26,133,-17,144,-16,126,-22,101,-28,94],
        [-20,166,-15,162,-10,165,-9,174,-13,179,-20,178,-20,166]
      ],'#fff0dd');
      stack('thigh','膝までの合成','quad','tight','quadShade','quadShine');
      paint('shin','ふくらはぎ',[-22,1,-19,-23,16,-24,22,-3,23,16,34,38,31,67,
        29,93,14,114,13,180,6,192,-7,193,-14,182,-12,132,-28,53,-22,1],skin);
      paint('shinOutline','膝下の輪郭',[
        [-22,-4,-28,53,-12,132,-14,182],
        [22,-3,23,16,34,38,31,67,29,93,14,114,13,180]
      ],null,edge,2.1);
      paint('calfShade','ふくらはぎの陰影',[19,-3,19,17,31,38,31,59,29,94,12,131,12,177,
        5,180,2,178,0,175,-3,126,24,87,18,48,15,26,8,24,19,-3],'#c17372',edge,0,46);
      paint('sock','ソックス',[-21,98,-11,104,14,102,22,96,16,136,17,153,17,181,
        7,189,-12,185,-16,181,-15,156,-21,126,-21,98],ice,edge,1.8);
      paint('ankleBands','ソックスのライン',[
        [-20,108,-8,113,12,112,20,106,20,109,20,111,19,113,8,118,-14,117,-20,113],
        [-20,118,-9,122,12,122,19,116,19,118,19,120,18,122,8,127,-14,126,-20,122]
      ],'#227499');
      stack('calf','足首までの合成','shin','shinOutline','calfShade','sock','ankleBands');
    });
    group('boots','ボクシングシューズ',()=>{
      paint('shoe','ハイカット',[-28,-36,-25,-30,15,-28,23,-36,24,-17,30,8,29,24,27,33,28,43,22,49,
        3,56,-17,47,-35,47,-57,48,-100,58,-104,39,-109,21,-81,21,-55,7,-37,-4,-33,-24,-28,-36],gains,edge,2.2);
      paint('shoeTop','靴の甲',[
        [-102,37,-104,26,-88,23,-76,18,-59,20,-51,18,-46,30,-66,37,-99,42,-102,37],
        [-16,-21,-1,-20,13,-22,21,-25,13,-22,4,-16,-17,-18],
        [-39,-3,-28,-15,-29,-23,-26,-30,-21,-22,-21,-14,-29,-4]
      ],'#4b6996');
      paint('sole','靴底',[-104,36,-65,46,-36,27,28,34,30,39,26,48,23,51,11,54,-5,50,-25,50,
        -57,49,-91,62,-104,46,-106,41,-106,37,-104,36],ice,edge,1.7);
      paint('laces','靴ひもとステッチ',[
        [-71,14,-62,14,-58,17,-54,19],[-58,9,-52,9,-46,12,-43,13],[-49,4,-43,3,-39,6,-35,7],
        [-41,-4,-36,-4,-31,-2,-28,0],[-36,-12,-30,-12,-24,-9,-22,-8],[-33,-20,-29,-20,-24,-18,-21,-17],
        [-90,45,-73,49,-54,41,-31,42],[7,43,12,44,15,44,24,43]
      ],null,snow,2.7);
      paint('soleStripe','反射テープ',[
        [-42,27,-29,18,-5,-1,15,-6,10,-1,3,5,-4,13,4,14,15,9,20,5,17,13,6,22,-11,21,
          -16,22,-19,27,-25,28,-20,24,-18,18,-16,15,-22,18,-36,25,-42,27],
        [-27,-30,-12,-26,14,-28,22,-33,22,-31,22,-29,22,-27,7,-21,-13,-21,-28,-25]
      ],mint);
      stack('boot','シューズの合成','shoe','shoeTop','sole','laces','soleStripe');
    });
  });

  group('armArt','腕とグローブ',()=>{
    group('arms','肩から手首まで',()=>{
      paint('deltoid','肩と上腕',[-27,-11,-17,-39,23,-34,29,-4,36,28,21,55,20,82,
        18,111,24,134,10,144,-3,154,-21,145,-20,128,-17,94,-32,86,-27,49,-25,27,-34,15,-27,-11],skin,edge,2.2);
      paint('armShade','肩の落ち影',[
        [12,-26,34,-15,33,11,28,31,21,56,21,62,20,79,18,106,24,134,11,142,
          17,123,8,92,9,82,9,71,18,57,10,47,20,39,28,-1,12,-26],
        [-24,48,-21,52,-20,54,-17,54,-22,54,-26,54,-24,48]
      ],'#b86765',edge,0,47);
      paint('armLight','肩の縁光',[
        [-23,20,-34,-18,-7,-30,5,-24,-18,-18,-20,0,-23,20],
        [-23,59,-20,99,-19,82,-16,98,-14,80,-18,68,-23,59]
      ],'#fff0d8');
      stack('upperArm','上腕の合成','deltoid','armShade','armLight');
      paint('fore','前腕',[-18,-2,-14,-19,11,-24,18,-3,24,15,24,42,19,57,15,75,13,88,14,124,
        7,130,-9,130,-16,122,-12,78,-30,45,-18,-2],skin);
      paint('foreOutline','前腕の輪郭',[
        [-18,-5,-29,43,-12,78,-16,122],
        [18,-6,24,15,24,42,19,57,15,75,13,88,14,124]
      ],null,edge,2.1);
      paint('elbow','肘と腕の陰影',[
        [16,-4,25,12,23,42,18,57,15,75,12,84,13,112,0,81,11,68,8,53,10,26,19,38,16,-4],
        [-18,-1,-12,-11,-7,-12,5,-11,-6,-6,-8,0,-18,-1]
      ],'#bd6d69',edge,0,50);
      paint('tape','バンデージ',[-20,80,-4,86,6,86,19,79,20,93,18,109,18,128,
        6,134,-13,130,-18,126,-16,103,-18,87,-20,80],ice,edge,1.8);
      paint('binding','巻き目',[[-18,88,-7,92,9,91,17,86],[-17,96,-7,99,8,97,15,94]],null,'#758db0',1.4);
      stack('forearm','前腕の合成','fore','foreOutline','elbow','tape','binding');
    });


    group('mitt','グローブ',()=>{
      paint('bag','拳の丸み',[-32,12,-45,24,-53,55,-44,79,-39,95,-16,100,6,97,
        34,94,45,83,45,62,44,42,36,35,32,18,19,3,-18,3,-32,12],
        ['#961633','#ed3349','#ff725b',60,204],'#54152c',2.6);
      paint('gloveShade','革の陰影',[
        [-43,79,-37,92,-9,98,11,87,27,81,30,57,18,39,21,22,2,17,-25,20,
          -8,7,21,3,32,18,37,42,44,41,44,63,45,82,34,95,6,97,-23,100,-39,94,-43,79],
        [-34,24,-23,32,-24,38,-21,50,-17,41,-23,27,-34,24]
      ],'#96142d');
      paint('thumb','親指',[12,29,13,21,22,12,31,15,47,18,53,41,41,61,
        36,69,30,72,24,69,17,63,24,49,19,44,14,42,11,35,12,29],['#9d1436','#df2946','#fa5b50',62,193],'#791330',1.8);
      paint('cuff','手首の固定帯',[-33,-19,-23,-25,19,-27,31,-22,35,-10,34,4,31,20,
        19,15,-19,16,-33,22,-38,18,-36,-11,-33,-19],['#741230','#ef2946','#922044',35,5],'#601832',2.5);
      paint('welt','縫い目',[
        [-30,-14,-11,-20,19,-20,29,-16],[-32,14,-5,8,19,11,28,13],
        [-35,28,-41,40,-48,66,-37,76],[16,34,18,39,26,40,30,43]
      ],null,'#780f30',1.5);
      paint('gloveShine','革の照り返し',[
        [-38,78,-45,61,-40,51,-38,46,-30,61,-32,78,-5,91,-18,91,-32,88,-38,78],
        [-30,73,-34,57,-24,50,-24,56,-22,65,-14,74,-23,78],
        [28,67,32,59,39,53,42,41,41,57,36,65,28,67],
        [-30,5,-28,-3,-32,-14,-22,-17,-24,-12,-20,0,-24,7]
      ],'#ffab91',edge,0,86);
      paint('badge','白いラベル',[
        [-18,-15,-11,-17,6,-18,18,-16,17,-11,19,3,16,8,7,6,-9,7,-17,9],
        [-36,77,-23,91,-8,92,3,92,-18,96,-32,86,-36,77]
      ],snow);
      paint('badgeInk','ラベルの模様',[
        [-12,3,-10,1,-4,-6,0,-12,3,-6,6,0,13,2,8,3,5,2,0,-4,-4,0,-7,3,-12,3]
      ],navy);
      stack('glove','グローブの合成','bag','gloveShade','thumb','cuff','welt','gloveShine','badge','badgeInk');
    });
    put('layerPose','mittArt','グローブの大きさ',{sx:.84,sy:.84},{geometry:'glove'});
  });
  group('speedLines','拳の軌跡',()=>{
    paint('rush','風切り線',[
      [-46,45,-46,3,-59,-82,-89,-144,-64,-101,-46,-43,-46,45],
      [-48,15,-52,-14,-57,-63,-93,-168,-62,-98,-51,-31,-48,15],
      [43,44,46,-3,46,-39,32,-105,48,-57,50,-8,43,44],
      [49,3,49,-5,50,-26,40,-67,52,-36,51,-14,49,3]
    ],'#72bfe2',edge,0,87);
    paint('airbrush','軌跡の縁',[
      [-52,6,-62,-42,-66,-64,-100,-134,-67,-71,-60,-61,-52,6],
      [47,79,54,43,59,-12,50,-46,63,-2,57,48,47,79]
    ],'#c0dff6');
    stack('sweep','風の合成','rush','airbrush');
    track('fastJab','ジャブの濃さ');track('fastCross','ストレートの濃さ');
    for(const [key,id,name] of [['fastJab','lead','前手'],['fastCross','rear','後ろ手']]){
      put('layerStrength',id+'Streak',name+'の残像',{},{geometry:'sweep',amount:key});
      stack(id+'Fist',name+'と風切り線',id+'Streak','mittArt');
    }
  });
  function chain(id,title,base,target,arm,roll){
    group(id+'Group',title,()=>{
      const x=base+'X',y=base+'Y',tx=target+'X',ty=target+'Y',angle=target+'Angle';
      track(x,arm?'肩 X':'股関節 X',X);track(y,arm?'肩 Y':'股関節 Y',Y);
      track(tx,arm?'手首 X':'足首 X',X);track(ty,arm?'手首 Y':'足首 Y',Y);
      track(angle,arm?'拳の向き':'足の角度');
      put('twoLink',id,title+'の関節',{first:(arm?132:186)*s,second:(arm?122:186)*s,side:arm?'right':'left',roll},
        {a:arm?'upperArm':'thigh',b:arm?'forearm':'calf',tip:arm?(id==='leadArm'?'leadFist':'rearFist'):'boot',x,y,tx,ty,angle});
    });
  }
  chain('leadArm','前手・ジャブ','lead','jab',true,18);
  chain('rearArm','後ろ手・ストレート','rear','cross',true,21);
  chain('leadLeg','前足・踏み込み','left','front',false,22);
  chain('rearLeg','後ろ足・蹴り出し','right','heel',false,44);
  group('floor','足元の影',()=>{
    for(const [id,name,x,y,rx,ry,col] of [
      ['shadow','床の反射',458,858,388,44,'#edf3fa'],
      ['weightMark','身体の影',539,859,276,20,'#dce6f4']]){
      paint(id,name,dot(x-460,y-480,rx,ry),col);
    }
    for(const [id,key,title,dy] of [['contactFront','leadMark','前足',881],['contactBack','heelMark','後ろ足',872]]){
      paint(id+'Shape',title+'の接地',dot(0,0,79,8),'#bccde5');
      track(key,title+'の左右',v=>(v-460)*s);
      put('layerPose',id,title+'の影',{dy:(dy-480)*s},{geometry:id+'Shape',dx:key});
    }
    stack('castShadow','影の合成','shadow','weightMark','contactFront','contactBack');
    put('layerPose','ground','床の位置',{dx:cx,dy:cy},{geometry:'castShadow'});
  });
  group('layers','重なりと出力',()=>{
    put('layerPose','guard','頭を振る',{sx:.96},{geometry:'headArt',dx:'headX',dy:'headY',angle:'tilt'});
    stack('stance','足から体幹まで','ground','rearLeg','leadLeg','leadArm','chassis','hips');
    stack('figure','全身の合成','stance','guard','rearArm');
  });
  put('output','end','シャドーボクシング',{},{geometry:'figure'});
  groups.push(...bodyGroups);
  layout(nodes,groups);
  return groups;
}
