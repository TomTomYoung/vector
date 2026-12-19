import test from 'node:test';
import assert from 'node:assert/strict';
import {createNode as N,nodeTypes,parseGraph,evaluateNode,evaluateGraph,exampleGraph} from '../src/model/geometryNodes.js';
import {extraExamples} from '../src/model/nodes/examples.js';
import {searchLibrary,categories} from '../src/ui/nodeLibrary.js';

function fixture(type,values={},sources={}){
  const a=N('rectangle','a',0,0,{x:400,y:300,w:160,h:115});
  const b=N('rectangle','b',0,0,{x:450,y:350,w:150,h:90});
  const ps=N('circlePoints','ps',0,0,{count:12,radius:68});
  const valuesNode=N('linspace','values',0,0,{first:.25,last:1,count:12});
  const spec=nodeTypes[type],inputs={};
  for(const [key,f] of Object.entries(spec.fields)){
    if(f.kind==='geometry')inputs[key]=['筆圧と線色','線の解析','線束と濃淡','標本と筆圧','線上の照明','光で描く線'].includes(spec.category)?'line':key==='b'?'b':'a';
    if(f.kind==='light'||f.kind==='surface')inputs[key]=f.kind;
    if(['frame3','camera3','view3','views'].includes(f.kind))inputs[key]=f.kind;
    if(f.kind==='mask')inputs[key]='mask';
    if(f.kind==='palette')inputs[key]='palette';
    if(f.kind==='colors')inputs[key]='colors';
    if(f.kind==='points')inputs[key]=key==='target'?'second':'ps';
    if(f.kind==='portrait')inputs[key]='pose';
    if(f.kind==='series')inputs[key]='values';
  }
  if(spec.category==='交差と遮蔽'){inputs.a='line';b.values.y=300;}
  if(spec.category==='線端と接線')for(const k of Object.keys(inputs))inputs[k]=k==='b'?'next':'line';
  const n=N(type,'target',0,0,values,{...inputs,...sources});
  if(type==='snapshot')n.shapes=[{points:[{x:0,y:0},{x:1,y:1}],closed:false,stroke:'#121212',width:2,fill:'none',opacity:1}];
  const nodes=[a,b,ps,n,valuesNode];
  if(Object.values(inputs).some(k=>['frame3','camera3','view3','views'].includes(k))){
    nodes.push(N('frame3D','frame3',0,0),N('orbitCamera','camera3',0,0,{},{target:'frame3'}),
      N('project3D','view3',0,0,{},{frame:'frame3',camera:'camera3'}),N('viewPair','views',0,0,{},{a:'a',b:'b'}));
  }
  if(inputs.light)nodes.push(N('sunLight','light',0,0));
  if(inputs.surface)nodes.push(N('sphereSurface','surface',0,0));
  if(type==='heightSurface'||type==='fieldFill'||type==='fieldIsolines')nodes[2]=N('grid','ps',0,0,{cols:4,rows:3});
  if(inputs.b==='next')nodes.push(N('line','next',0,0,{x1:650,x2:720,y1:330,y2:410}));
  if(inputs.geometry==='line'||inputs.a==='line')nodes.push(N('line','line',0,0));
  if(inputs.palette||inputs.colors)nodes.push(N('palette3','palette',0,0));
  if(inputs.colors)nodes.push(N('rampColors','colors',0,0,{},{palette:'palette',series:'values'}));
  if(inputs.mask)nodes.push(N('alphaMask','mask',0,0,{},{geometry:'b'}));
  if(inputs.pose)nodes.push(N('portrait','pose',0,0));
  if(inputs.target==='second')nodes.push(N('circlePoints','second',0,0,{count:12,radius:130,angle:15}));
  if(type!=='output')nodes.push(N('output','end',0,0,{},{geometry:spec.output==='geometry'?n.id:'a'}));
  return {version:1,nodes};
}
const value=(type,values)=>evaluateNode(fixture(type,values),'target');
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' ≠ '+b);

for(const [type,s] of Object.entries(nodeTypes)){
  test('Node library • '+type+' evaluates and round-trips with typed inputs',()=>{
    const graph=fixture(type),saved=JSON.stringify(graph);
    const result=evaluateNode(graph,'target');
    if(s.output==='number')assert.ok(Number.isFinite(result));
    else assert.ok(result.length>0);
    if(s.output==='geometry'||!s.output)assert.deepEqual(evaluateGraph(graph).shapes,result);
    assert.deepEqual(evaluateNode(parseGraph(saved),'target'),result);
    assert.equal(JSON.stringify(graph),saved);
  });
}

test('Every example reopens with the same contours at a nonzero page origin',()=>{
  const expected={flower:18,mesh:85,stars:30,seeds:180,glass:50,wave:22,wheels:2,threads:79,tunnel:28,daisies:56,gauges:21,
    pulse:288,bubbles:374,signal:95,tapes:9,weights:10,lace:121,prism:24,butterfly:1000,crystal:243,fern:960,tree:511,labyrinth:255,net:159,
    relitPortrait:313,relitInk:1,orbitalInk:11,inkExposure:1,paintStudy:4,
    litPortrait:296,litStudio:129,litCells:10,inkSamples:1,
    crossWeave:10,curveLight:149,flowRibbon:104,tideMap:61,lineEclipse:80,
    inkThreads:9,inkVeil:65,inkShine:109,inkWave:1,inkEye:16,blueInk:263,portrait2:352,portrait2v2:545,portrait2v3:549,timeDemo:2,orbitTrace:593,orbitBoxing2:613,orbitBoxing:109,orbitArm:7,boxing:359,irisStudy:16,silkStudy:104,portrait:963,headFront:330,headTurn:343,headSide:290};
  for(const name of ['flower','mesh','stars',...Object.keys(extraExamples)]){
    const g=exampleGraph(name,{x:-220,y:100,width:800,height:600});
    const {shapes}=evaluateGraph(g);
    assert.equal(shapes.length,expected[name],name);
    assert.deepEqual(evaluateGraph(parseGraph(JSON.stringify(g))).shapes,shapes);
  }
});

test('Line length drives a clamped point count and a copy for each point',()=>{
  const g=exampleGraph('gauges');
  const line=g.nodes.find(n=>n.id==='guide');
  line.values.x2=line.values.x1+140;
  const {results,shapes}=evaluateGraph(g);
  assert.equal(results.get('measure'),140);
  assert.equal(results.get('ticks').length,7);
  assert.equal(shapes.length,8);
  line.values.x2=line.values.x1+1;
  assert.equal(evaluateGraph(g).shapes.length,3);
});

test('Boolean fill honors holes and set operations, outline has two rings',()=>{
  for(const [operation,expected] of Object.entries({union:18400,intersection:1200,difference:17200,xor:17200})){
    const g=fixture('boolean',{operation});
    Object.assign(g.nodes[1].values,{x:400,y:300,w:40,h:30});
    g.nodes.push(N('area','measure',0,0,{},{geometry:'target'}));
    close(evaluateNode(g,'measure'),expected);
    if(operation==='difference'){
      g.nodes[3].type='booleanOutline';
      const shapes=evaluateGraph(g).shapes;
      assert.equal(shapes.length,2);
      assert.ok(shapes.every(s=>s.closed&&s.fill==='none'));
    }
  }
});

test('Rounded boxes, arcs, cubic endpoints, and reflected axes preserve coordinates',()=>{
  const [circle]=value('roundRect',{w:120,h:120,corner:100,n:8});
  assert.equal(circle.points.length,32);
  for(const p of circle.points)close(Math.hypot(p.x-400,p.y-300),60);
  const [arc]=value('arc',{start:0,sweep:-90,radius:20,steps:24});
  assert.equal(arc.points.length,25);
  close(arc.points.at(-1).y,280);
  assert.equal(arc.closed,false);
  const [curve]=value('cubic',{x1:13,y1:10,x4:29,y4:45});
  assert.deepEqual(curve.points[0],{x:13,y:10});
  assert.deepEqual(curve.points.at(-1),{x:29,y:45});
  const [original,mirror]=value('mirror',{x:0,angle:90});
  for(const [i,p] of original.points.entries()){
    close(mirror.points[i].x,-p.x);close(mirror.points[i].y,p.y);
  }
});

test('Measurements and branching can be evaluated off the output path',()=>{
  close(value('area'),18400);close(value('pathLength'),550);
  close(value('trig',{fn:'sin',angle:30}),.5);
  close(value('mapRange',{from:20,to:0,value:5,a:0,b:100}),75);
  assert.equal(value('remainder',{value:-4,divisor:3}),2);
  const g=fixture('switchGeometry',{},{condition:'test'});
  const branch=N('compare','test',0,0,{a:4,b:3,op:'lt'});
  g.nodes.push(branch);
  assert.deepEqual(evaluateGraph(g).shapes,evaluateNode(g,'b'));
  branch.values.a=2;
  assert.deepEqual(evaluateGraph(g).shapes,evaluateNode(g,'a'));
  assert.throws(()=>evaluateNode(g,'missing'));
});

test('Seeds reproduce point sets, and sampling stays within the input',()=>{
  for(const kind of ['randomRect','randomDisk','scatterInside','shufflePoints']){
    assert.deepEqual(value(kind,{seed:0}),value(kind,{seed:0}));
    assert.notDeepEqual(value(kind,{seed:0}),value(kind,{seed:1}));
  }
  for(const p of value('scatterInside',{count:100})){
    assert.ok(Math.abs(p.x-400)<=80&&Math.abs(p.y-300)<=57.5);
  }
  for(const p of value('randomDisk',{radius:45}))assert.ok(Math.hypot(p.x-400,p.y-300)<=45);
});

test('Degenerate inputs and over-budget geometry report the failing node',()=>{
  for(const [type,settings] of [
    ['trig',{angle:90,fn:'tan'}],['mapRange',{from:2,to:2}],['pow',{value:-1,exponent:.5}],
    ['remainder',{divisor:0}],['coordinate',{i:13}],['gear',{depth:130}],
    ['gridArray',{cols:64,rows:64}],['dash',{dash:.01,gap:.01}],['chords',{step:12}]
  ])assert.throws(()=>value(type,settings),e=>e.nodeId==='target',type);
  const g=fixture('voronoi');g.nodes[2].values.count=161;
  assert.throws(()=>evaluateGraph(g),e=>e.nodeId==='target');
});

test('Library search handles kana, multiple terms, typed ports, aliases and selection',()=>{
  const ids=opts=>searchLibrary(opts).map(item=>item.type);
  assert.equal(new Set(ids({snapshot:true})).size,Object.keys(nodeTypes).length-1);
  assert.equal(ids({}).includes('snapshot'),false);
  assert.ok(ids({query:'ぼろのい'}).includes('voronoi'));
  assert.deepEqual(ids({query:'ＳＵＮＦＬＯＷＥＲ 黄金角'}),['sunflower']);
  assert.ok(ids({query:'ブーリアン 差'}).includes('boolean'));
  for(const category of categories)assert.ok(ids({category,snapshot:true}).length);
  for(const kind of ['number','geometry','points','series','portrait','color','colors','palette','mask','surface','light','frame3','camera3','view3','views']){
    assert.deepEqual(ids({socket:{key:'input',kind}}),ids({kind}));
    const targets=ids({socket:{kind}});
    assert.ok(targets.length);
    for(const id of targets)assert.ok(Object.values(nodeTypes[id].fields).some(f=>f.kind===kind));
  }
});
