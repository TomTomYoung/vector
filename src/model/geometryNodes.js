import {spaceNodes} from './nodes/space.js';
import {viewNodes} from './nodes/viewDrawings.js';
import {motionNodes,checkTimeline} from './nodes/motion.js';
import {inkLightNodes} from './nodes/inkLight.js';
import {paintNodes} from './nodes/paintNodes.js';
import {surfaceNodes} from './nodes/surfaces.js';
import {lightingNodes} from './nodes/lighting.js';
import {sampleNodes,sampleDefaults,checkSamples} from './nodes/sampleLists.js';
import {crossingNodes} from './nodes/crossings.js';
import {joinNodes} from './nodes/joins.js';
import {fieldNodes} from './nodes/curveFields.js';
import {textureNodes} from './nodes/strokeTexture.js';
import {layerNodes,checkLayers} from './nodes/layers.js';
import {colorNodes,gradientNodes} from './nodes/colors.js';
import {lineNodes} from './nodes/lines.js';
import {indexGroups} from './nodeGroups.js';
import {drawingExamples,drawingExample} from './nodes/drawingExamples.js';
import {ringsOf} from './nodes/contours.js';
import {drawingNodes,checkLoops,checkStrokes} from './nodes/drawing.js';
// A graph is a versioned value, never executable source. Input links are indexed
// by destination socket, so two wires cannot compete for a single input.
import {convexHull, triangulatePolygon, intersectConvexPolygons} from './polygons.js';
import {delaunayTriangles} from './mesh.js';

import {
  graphLimits,number,positive,count,color,center,angle,radius,geometry,points,pair,xy,choices,deg,
  sequence,pt,shape,ring,assert,bounds,place,copies,polygon,resample,jitter,triangles,node,source,process,scatter,numeric
} from './nodes/kit.js';
export {graphLimits,typeNames} from './nodes/kit.js';
import {generators} from './nodes/generators.js';
import {pointNodes} from './nodes/points.js';
import {modifiers} from './nodes/modifiers.js';
import {regions} from './nodes/regions.js';
import {buildExample} from './nodes/examples.js';
import {seriesNodes} from './nodes/series.js';
import {fields} from './nodes/fields.js';
import {effects} from './nodes/effects.js';
import {distributions} from './nodes/distributions.js';
import {formulas} from './nodes/formulas.js';
import {fractals} from './nodes/fractals.js';
import {constructionNodes} from './nodes/construction.js';
import {illustration,portraits,portraitExample} from './nodes/portrait/index.js';
import {validShade} from './nodes/portrait/brush.js';
import {parameters} from './nodes/parameters.js';

export const nodeTypes={
  ...motionNodes,...spaceNodes,...viewNodes,
  snapshot:source('選択図形',{},(_,n)=>n.shapes,'開いた時点の選択図形のコピーです。元の図形を変更しても保持されます。'),
  rectangle:source('長方形',{...center,w:positive('幅',140),h:positive('高さ',90)},({x,y,w,h})=>
    [shape([pt(x-w/2,y-h/2),pt(x+w/2,y-h/2),pt(x+w/2,y+h/2),pt(x-w/2,y+h/2)])]),
  ellipse:source('円・楕円',{...center,rx:positive('半径 X',82),ry:positive('半径 Y',82),steps:count('分割数',64,256,3)},({x,y,rx,ry,steps})=>
    [shape(sequence(steps,i=>pt(x+rx*Math.cos(2*Math.PI*i/steps),y+ry*Math.sin(2*Math.PI*i/steps))))]),
  polygon:source('正多角形',{...center,radius,count:count('辺の数',6,128,3),angle},p=>[shape(ring(p))]),
  star:source('星形',{...center,radius,inner:positive('内半径',50),count:count('頂点の数',5,64,3),angle:number('角度 °',-90)},p=>
    [shape(ring({...p,count:p.count*2}).map(({x,y},i)=>i%2?pt(p.x+(x-p.x)*p.inner/p.radius,p.y+(y-p.y)*p.inner/p.radius):pt(x,y)))]),
  line:source('線分',{x1:number('始点 X',180),y1:number('始点 Y',300),x2:number('終点 X',620),y2:number('終点 Y',300)},p=>
    [shape([pt(p.x1,p.y1),pt(p.x2,p.y2)],false)]),
  circlePoints:scatter('円周上の点',{...center,radius,count:count('個数',16),angle},ring,'各点に中心から外向きの角度を持たせます。'),
  grid:scatter('格子点',{...center,cols:count('列',6,64),rows:count('行',4,64),dx:number('列間隔',70),dy:number('行間隔',70)},
    p=>sequence(p.cols*p.rows,i=>pt(p.x+(i%p.cols-(p.cols-1)/2)*p.dx,p.y+(Math.floor(i/p.cols)-(p.rows-1)/2)*p.dy))),
  vertices:scatter('頂点を取得',{geometry},p=>p.geometry.flatMap(s=>s.points.map(v=>pt(v.x,v.y)))),
  sample:scatter('輪郭を等分',{geometry,count:count('個数',16,512,2)},p=>{
    assert(p.geometry.length*p.count<=graphLimits.vertices,'等分する点が多すぎます。');
    return p.geometry.flatMap(line=>resample(line,p.count));
  },'各輪郭に沿って等間隔で点を置き、接線の向きを求めます。開いた線には両端を含めます。'),
  jitter:scatter('点をばらす',{points,range:number('変位の幅',12,0),seed:count('シード',1,999999,0)},jitter,'同じシードでは毎回同じ点になります。'),
  instance:node('配置・合成','点に配置','geometry',{geometry,points,scale:positive('倍率',1),angle,orient:choices('向き',{follow:'点に合わせる',fixed:'角度を固定'},'follow')},
    p=>copies(p.geometry,p.points.length,(origin,i)=>place(p.geometry,origin,p.points[i],p.angle*deg+(p.orient==='follow'?p.points[i].angle??0:0),p.scale)),
    '図形の外接枠の中心を各点に合わせて複製します。角度は点の向きに加算します。'),
  array:node('配置・合成','連続複製','geometry',{geometry,count:count('個数',5),...xy,angle},
    p=>copies(p.geometry,p.count,(o,i)=>place(p.geometry,o,pt(o.x+p.dx*i,o.y+p.dy*i),p.angle*deg*i)),
    '元の図形を含め、移動量と角度を1個ずつ加算します。'),
  join:node('配置・合成','図形をまとめる','geometry',pair,p=>[...p.a,...p.b],'図形 A の上に図形 B を重ねます。各輪郭を維持します。'),
  transform:process('移動・回転・拡縮',{geometry,...xy,angle,sx:number('倍率 X',1),sy:number('倍率 Y',1)},p=>{
    const o=bounds(p.geometry);
    return place(p.geometry,o,pt(o.x+p.dx,o.y+p.dy),p.angle*deg,p.sx,p.sy);
  },'外接枠の中心で拡縮・回転し、最後に移動します。負の倍率で反転できます。'),
  paint:process('線と塗り',{geometry,stroke:color('線色','#184e94'),width:number('線幅',1.5,0,1000),fill:color('塗り色','#5683ea'),opacity:number('塗り %',30,0,100)},
    p=>p.geometry.map(s=>({...s,stroke:p.stroke,fill:s.closed?p.fill:'none',width:p.width,opacity:p.opacity/100}))),
  connect:process('点を結ぶ',{points,mode:choices('終点',{open:'開く',closed:'閉じる'},'open')},p=>[shape(p.points,p.mode==='closed')]),
  hull:process('凸包',{points},p=>[shape(convexHull({points:p.points}))]),
  delaunay:process('ドロネー分割',{points},p=>{
    assert(p.points.length<=96,'ドロネー分割は96点までです。');
    return triangles(delaunayTriangles({points:p.points})?.map(t=>t.map(i=>p.points[i])));
  }),
  triangulate:process('輪郭を三角分割',{geometry},p=>triangles(triangulatePolygon({points:polygon(p.geometry)}))),
  intersect:process('凸図形の共通部分',pair,p=>{
    const result=intersectConvexPolygons({first:polygon(p.a),second:polygon(p.b)});
    assert(result?.length>=3,'面積のある共通部分を持つ凸多角形を2つ指定してください。');
    return [shape(result)];
  }),
  value:numeric('数値',{value:number('値',12)},p=>p.value,'右の端子を複数の数値入力につなぐと、一括で変更できます。'),
  math:numeric('四則演算',{a:number('数値 A',12),op:choices('演算',{add:'＋',sub:'−',mul:'×',div:'÷'},'mul'),b:number('数値 B',2)},p=>{
    if(p.op==='div')assert(p.b!==0,'0で割ることはできません。');
    return {add:p.a+p.b,sub:p.a-p.b,mul:p.a*p.b,div:p.a/p.b}[p.op];
  }),
  length:numeric('点の数',{points},p=>p.points.length),
  ...generators,...pointNodes,...modifiers,...regions,...parameters,...constructionNodes,...fractals,...formulas,...seriesNodes,...fields,
  ...distributions,...effects,...drawingNodes,...illustration,...lineNodes,...colorNodes,...textureNodes,...gradientNodes,...layerNodes,
  ...crossingNodes,...joinNodes,...fieldNodes,...sampleNodes,...surfaceNodes,...lightingNodes,...inkLightNodes,...paintNodes,
  output:node('出力','図面へ出力',null,{geometry},p=>p.geometry,'ここにつながった図形をプレビューし、適用時にSVGとして保存します。')
};

function record(o){return o!==null&&typeof o==='object'&&!Array.isArray(o);}
function spec(type){
  assert(Object.hasOwn(nodeTypes,type)&&typeof type==='string','未対応のノードです。');
  return nodeTypes[type];
}
function validField(f,v){
  if(f.kind==='number')return Number.isFinite(v)&&v>=f.min&&v<=f.max&&(!f.integer||Number.isInteger(v));
  if(f.kind==='choice')return typeof v==='string'&&Object.hasOwn(f.options,v);
  return f.kind==='color'&&typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
}
function checkValue(f,value){
  assert(validField(f,value),f.label+' を確認してください。'+(f.kind==='number'?f.min+'〜'+f.max+(f.integer?' の整数':''):''));
}
function validPoint(p){
  return record(p)&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Math.abs(p.x)<=1e7&&Math.abs(p.y)<=1e7;
}
function checkShapes(shapes){
  assert(Array.isArray(shapes)&&shapes.length>0&&shapes.length<=graphLimits.shapes,'図形数は1〜1024個です。');
  let total=0,ordinary=0;
  for(const s of shapes){
    assert(record(s)&&Array.isArray(s.points)&&typeof s.closed==='boolean'&&s.points.length>=(s.closed?3:2),'輪郭を作る点が足りません。');
    total+=s.points.length;
    if(!ringsOf(s.points))ordinary+=s.points.length;
    const paint=v=>v==='none'||validField({kind:'color'},v);
    assert(total<=graphLimits.compound&&ordinary<=graphLimits.vertices&&s.points.every(validPoint),'座標範囲または頂点数の上限を超えました。');
    assert(paint(s.stroke)&&(paint(s.fill)||validShade(s.fill))&&
      (s.strokeOpacity===undefined||Number.isFinite(s.strokeOpacity)&&s.strokeOpacity>=0&&s.strokeOpacity<=1)&&Number.isFinite(s.width)&&s.width>=0&&s.width<=1000&&Number.isFinite(s.opacity)&&s.opacity>=0&&s.opacity<=1,'線・塗りの設定が不正です。');
  }
  return total;
}
export function createNode(type,id,x,y,overrides={},inputs={}){
  const values={};
  for(const [key,f] of Object.entries(spec(type).fields))if(f.value!==undefined)values[key]=f.value;
  const n={id,type,x,y,values:{...values,...overrides},inputs:{...inputs}};
  if(Object.hasOwn(sampleDefaults,type))n.samples=sampleDefaults[type].slice();
  if(type==='penPaths')n.strokes=[[200,350,260,65,470,460,590,230]];
  if(type==='pathLayer')n.loops=[[-110,-90,110,-90,110,90,-110,90],[-54,-40,54,-40,54,40,-54,40]];
  return n;
}
export function validateGraph(graph){
  assert(record(graph)&&graph.version===1&&Array.isArray(graph.nodes)&&graph.nodes.length>=1&&graph.nodes.length<=graphLimits.nodes,'版1のノードデータを指定してください（上限'+graphLimits.nodes+'個）。');
  if(graph.timeline!==undefined)checkTimeline(graph.timeline);
  const nodes=new Map();
  for(const n of graph.nodes){
    assert(record(n)&&typeof n.id==='string'&&/^[a-zA-Z][\w-]{0,39}$/.test(n.id)&&!nodes.has(n.id),'ノードIDが不正か重複しています。');
    assert([n.x,n.y].every(v=>Number.isFinite(v)&&Math.abs(v)<=1e5)&&record(n.values)&&record(n.inputs),'ノードの位置または入力が不正です。');
    const {fields}=spec(n.type);
    for(const key of Object.keys(n.values))assert(Object.hasOwn(fields,key)&&fields[key].value!==undefined,'未対応の設定です。');
    for(const [key,f] of Object.entries(fields))if(f.value!==undefined)checkValue(f,n.values[key]);
    if(n.type==='snapshot')checkShapes(n.shapes);
    assert(n.title===undefined||typeof n.title==='string'&&n.title.length<=60,'見出しが長すぎます。');
    if(n.type==='pathLayer')checkLoops(n.loops);
    if(Object.hasOwn(sampleDefaults,n.type))checkSamples(n.type,n.samples);
    if(n.type==='penPaths')checkStrokes(n.strokes);
    nodes.set(n.id,n);
  }
  if(graph.groups!==undefined)indexGroups(graph);
  const outputs=graph.nodes.filter(n=>n.type==='output');
  assert(outputs.length===1,'図面への出力ノードが1個必要です。');
  const visited=new Set(),active=new Set();
  function check(n){
    if(visited.has(n.id))return;
    assert(!active.has(n.id),'循環する接続はできません。');
    active.add(n.id);
    for(const [key,id] of Object.entries(n.inputs)){
      const fields=spec(n.type).fields,from=nodes.get(id);
      assert(Object.hasOwn(fields,key)&&from,'接続先または接続元が見つかりません。');
      assert(fields[key].kind===spec(from.type).output,'同じ色の端子を接続してください。');
      check(from);
    }
    active.delete(n.id);visited.add(n.id);
  }
  graph.nodes.forEach(check);
  return {nodes,output:outputs[0]};
}
export function parseGraph(text){
  assert(typeof text==='string'&&text.length<=graphLimits.bytes,'ノードの保存上限を超えました。');
  const graph=JSON.parse(text);validateGraph(graph);return graph;
}
export function linkNodes(graph,source,destination,key){
  const target=graph.nodes.find(n=>n.id===destination);
  assert(target&&Object.hasOwn(spec(target.type).fields,key),'入力を選択してください。');
  const inputs={...target.inputs};
  if(source===null)delete inputs[key];else inputs[key]=source;
  const next={...graph,nodes:graph.nodes.map(n=>n===target?{...n,inputs}:n)};
  validateGraph(next);
  return next;
}
function evaluateFrom(graph,id,clock={},plan=validateGraph(graph),previous){
  const {nodes,output}=plan;
  const time=clock.time??graph.timeline?.time??0,mic=clock.mic;
  assert(Number.isFinite(time)&&Math.abs(time)<=1e6&&(mic==null||Number.isFinite(mic)&&mic>=0&&mic<=1),'時刻または音量が不正です。');
  const cache=new Map();
  let work=0,budget=graphLimits.work;
  function evaluate(n){
    if(cache.has(n.id))return cache.get(n.id);
    const {fields,output,run,label}=spec(n.type);
    const args={...n.values};
    // Multiple drawings with matching topology have a larger cumulative
    // budget. The same individual contour and document bounds still apply.
    if(output==='views')budget=Math.max(budget,graphLimits.viewsWork);
    if(n.type==='pathLayer')budget=graphLimits.work*3;
    try{
      if(n.type==='sliderValue'&&!n.inputs.value&&clock.sliders?.has(n.id)){
        args.value=clock.sliders.get(n.id);
        checkValue(fields.value,args.value);
      }
      for(const [key,f] of Object.entries(fields)){
        if(Object.hasOwn(n.inputs,key)){
          args[key]=evaluate(nodes.get(n.inputs[key]));
          if(f.kind==='number'||f.kind==='color')checkValue(f,args[key]);
        }else assert(f.value!==undefined,f.label+' を接続してください。');
      }
      // Reuse results only inside a fixed, private graph snapshot. Inputs to a
      // cached branch have already incurred their costs for this frame.
      const old=previous?.get(n.id),startWork=work;
      if(old&&n.type!=='time'&&n.type!=='inputLevel'&&(n.type!=='sliderValue'||old.args.value===args.value)&&
          Object.keys(n.inputs).every(k=>args[k]===old.args[k])){
        work+=old.cost;
        assert(work<=budget,'計算量の上限を超えました。分割数や複製数を減らしてください。');
        cache.set(n.id,old.result);
        return old.result;
      }
      const result=run(args,n,{time,mic});
      if(output==='number')assert(Number.isFinite(result),'計算結果が大きすぎます。');
      else if(output==='color')checkValue({kind:'color',label},result);
      else if(output==='colors'){
        assert(Array.isArray(result)&&result.length&&result.length<=graphLimits.vertices&&
          result.every(v=>validField({kind:'color'},v)),'色列の値か個数を確認してください。');
        work+=result.length;
      }else if(output==='palette'){
        assert(validShade({type:'linear',x1:0,y1:0,x2:1,y2:0,stops:result})&&result[0].at===0&&result.at(-1).at===1,
          'パレットの色と位置を確認してください。');
        work+=result.length;
      }else if(output==='frame3'||output==='camera3'||output==='view3'){
        assert(result.length===1&&Object.values(result[0]).every(v=>Array.isArray(v)?
          v.length===3&&v.every(Number.isFinite):typeof v==='boolean'||Number.isFinite(v)),'3Dの座標と倍率を確認してください。');
        work++;
      }else if(output==='views'){
        assert(result.length>=2&&result.length<=64,'方向別原画は2〜64枚です。');
        work+=result.length;
      }else if(output==='surface'||output==='light'){
        assert(Array.isArray(result)&&result.length===1&&record(result[0])&&
          Object.values(result[0]).every(v=>typeof v!=='number'||Number.isFinite(v)),'立体または光源の値を確認してください。');
        work+=result[0].heights?.length??1;
      }else if(output==='mask'){
        assert(Array.isArray(result)&&result.length>0&&result.length<=13&&result[0].geometry?.length,'マスクの入力を確認してください。');
        work+=result.length;
      }else if(output==='portrait'){
        assert(result.length>=1&&result.length<=3&&result.every(p=>validPoint(p)&&p.scale>0),'人物の設定を確認してください。');
      }else if(output==='series'){
        assert(Array.isArray(result)&&result.length>0&&result.length<=graphLimits.vertices,'数列の個数は1〜32768個です。');
        assert(result.every(v=>Number.isFinite(v)&&Math.abs(v)<=1e12),'数列に実数の範囲外または絶対値が1兆を超える値があります。');
        work+=result.length;
      }else if(output==='points'){
        assert(result.length&&result.length<=graphLimits.vertices&&result.every(validPoint),'点群の範囲か個数を確認してください。');
        work+=result.length;
      }else{
        // A moving foreground may hide an entire branch. Its siblings must
        // still render, but the final output cannot be an empty document.
        const emptyBranch=output==='geometry'&&Array.isArray(result)&&!result.length&&
          (n.type==='occludeLine'||n.type==='cutCrossings'||Object.values(args).some(v=>Array.isArray(v)&&!v.length));
        if(!emptyBranch){
          if(!output&&Array.isArray(result)&&!result.length)throw Error('表示する線がありません。遮蔽の範囲やすき間を確認してください。');
          work+=checkShapes(result);
        }
        checkLayers(result);
      }
      assert(work<=budget,'計算量の上限を超えました。分割数や複製数を減らしてください。');
      previous?.set(n.id,{args,result,cost:work-startWork});
      cache.set(n.id,result);
      return result;
    }catch(error){
      if(error.nodeId)throw error;
      throw Object.assign(new Error(label+'　'+error.message),{nodeId:n.id});
    }
  }
  const start=id===undefined?output:nodes.get(id);
  assert(start,'ノードを選択してください。');
  return {value:evaluate(start),results:cache};
}

export function evaluateNode(graph,id,clock){
  return evaluateFrom(graph,id,clock).value;
}

export function evaluateGraph(graph,clock){
  const {value,results}=evaluateFrom(graph,undefined,clock);
  return {shapes:value,results};
}

// The editor creates a new evaluator after any graph edit. Consumers treat the
// returned shapes and results as immutable while the animation is running.
export function frameEvaluator(source){
  const graph=parseGraph(JSON.stringify(source)),plan=validateGraph(graph),previous=new Map();
  return clock=>{
    const {value,results}=evaluateFrom(graph,undefined,clock,plan,previous);
    return {shapes:value,results};
  };
}

export function exampleGraph(name='flower',paper={x:0,y:0,width:800,height:600},shapes){
  const x=paper.x+paper.width/2,y=paper.y+paper.height/2;
  const r=Math.max(1,Math.min(5000,paper.width,paper.height)/3);
  const nodes=[];
  const add=(...args)=>{const n=createNode(...args);nodes.push(n);return n;};
  let groups;
  if(Object.hasOwn(drawingExamples,name))groups=drawingExample(name,add,x,y,paper.width,paper.height);
  else if(Object.hasOwn(portraits,name))portraitExample(name,add,x,y,paper.width,paper.height);
  else if(name==='flower'){
    add('ellipse','petal',0,0,{x,y,rx:r*.48,ry:r*.135});
    add('circlePoints','ring',0,242,{x,y,radius:r*.54,count:18});
    add('instance','copies',275,124,{angle:18},{geometry:'petal',points:'ring'});
    add('output','end',551,161,{},{geometry:'copies'});
  }else if(name==='mesh'){
    add('grid','grid',0,0,{x,y,cols:8,rows:6,dx:r*.32,dy:r*.32});
    add('jitter','random',264,40,{range:r*.12,seed:28},{points:'grid'});
    add('delaunay','cells',524,65,{},{points:'random'});
    add('output','end',785,65,{},{geometry:'cells'});
  }else if(name==='stars'){
    add('star','star',0,0,{x,y,radius:r*.076,inner:r*.038});
    add('polygon','guide',0,255,{x,y,radius:r,count:6});
    add('value','number',0,488,{value:30});
    add('sample','samples',260,290,{},{geometry:'guide',count:'number'});
    add('instance','copies',520,110,{},{geometry:'star',points:'samples'});
    add('output','end',780,140,{},{geometry:'copies'});
  }else if(name==='selection'){
    add('snapshot','source',0,75);
    nodes[0].shapes=shapes;
    add('transform','move',262,0,{dx:0},{geometry:'source'});
    add('output','end',524,75,{},{geometry:'move'});
  }else if(name==='empty')add('output','end',540,120);
  else buildExample(name,add,x,y,r);
  const graph={version:1,nodes};
  if(groups)graph.groups=groups;
  if(name==='orbitBoxing'||name==='orbitBoxing2')graph.timeline={duration:12,time:1.1,loop:true};
  validateGraph(graph);
  return graph;
}
