import test from 'node:test';
import assert from 'node:assert/strict';
import {createNode as N,evaluateGraph,exampleGraph,graphLimits,linkNodes,nodeTypes,parseGraph,validateGraph} from '../src/model/geometryNodes.js';

const graph=(...nodes)=>({version:1,nodes:[...nodes,N('output','end',0,0,{},{geometry:nodes.at(-1).id})]});
const shapes=g=>evaluateGraph(g).shapes;
const p=(x,y)=>({x,y});
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' ≠ '+b);
const rect=N('rectangle','box',0,0,{x:0,y:0,w:40,h:20});
const line=N('line','line',0,0,{x1:0,y1:0,x2:60,y2:0});
const tool=(type,values={},inputs={geometry:'box'})=>N(type,'tool',0,0,values,inputs);
test('All examples serialize deterministically and do not mutate the source graph',()=>{
  for(const name of ['flower','mesh','stars']){
    const g=exampleGraph(name),text=JSON.stringify(g);
    assert.deepEqual(shapes(g),shapes(parseGraph(text)));
    assert.equal(JSON.stringify(g),text);
  }
  assert.equal(shapes(exampleGraph()).length,18);
  assert.equal(shapes(exampleGraph('stars')).length,30);
  assert.ok(shapes(exampleGraph('mesh')).length>=60);
});
test('Shared numeric sources propagate through fan-out, arithmetic and reconnected ports',()=>{
  let g=graph(N('value','n',0,0,{value:4}),N('math','m',0,0,{op:'mul',b:3},{a:'n'}),
    N('rectangle','r',0,0,{x:0,y:0},{w:'m',h:'n'}));
  assert.deepEqual(shapes(g)[0].points[0],p(-6,-2));
  g.nodes[0].values.value=6;
  assert.deepEqual(shapes(g)[0].points[0],p(-9,-3));
  const changed=linkNodes(g,'n','r','w');
  assert.equal(shapes(changed)[0].points[0].x,-3);
  assert.equal(shapes(linkNodes(changed,null,'r','w'))[0].points[0].x,-70);
  assert.equal(g.nodes[2].inputs.w,'m');
});
test('Cycles, incompatible sockets and dangling references fail without changing the old links',()=>{
  const g=exampleGraph(),text=JSON.stringify(g);
  assert.throws(()=>linkNodes(g,'copies','copies','geometry'),/循環/);
  assert.throws(()=>linkNodes(g,'ring','end','geometry'),/同じ色/);
  assert.throws(()=>linkNodes(g,'missing','end','geometry'),/見つかりません/);
  assert.throws(()=>linkNodes(g,'petal','copies','unknown'),/入力/);
  assert.equal(JSON.stringify(g),text);
  const a=N('math','a',0,0,{},{a:'b'}),b=N('math','b',0,0,{},{b:'a'});
  assert.throws(()=>validateGraph(graph(a,b,rect)),/循環/);
});
test('Only reachable nodes require their inputs and are evaluated',()=>{
  const g=graph(tool('instance',{},{}),rect);
  assert.equal(evaluateGraph(g).results.size,2);
  assert.throws(()=>shapes(linkNodes(g,'tool','end','geometry')),e=>e.nodeId==='tool'&&e.message.includes('接続'));
  assert.throws(()=>shapes(exampleGraph('empty')),/接続/);
});
test('Malformed and oversized graph metadata cannot inject markup or unbounded values',()=>{
  for(const key of ['__proto__','toString','unknown'])assert.throws(()=>N(key,'x',0,0));
  const g=exampleGraph();
  const bad=fn=>{const copy=structuredClone(g);fn(copy);assert.throws(()=>validateGraph(copy));};
  bad(t=>t.nodes[1].id='petal');bad(t=>t.nodes[1].x=Infinity);bad(t=>t.nodes[0].id='a"]');
  bad(t=>t.nodes[1].values.count=2.5);bad(t=>t.nodes[2].values.orient='bad');
  bad(t=>t.nodes.pop());bad(t=>t.nodes.push(N('output','end2',0,0)));
  bad(t=>t.nodes[1].inputs=JSON.parse('{"__proto__":"petal"}'));
  assert.throws(()=>parseGraph(' '.repeat(graphLimits.bytes+1)),/保存/);
  const example=exampleGraph('selection',undefined,shapes(graph(rect)));
  example.nodes[0].shapes[0].stroke='url(https://example.org)';
  assert.throws(()=>validateGraph(example),/線・塗り/);
});
test('Instance and array budgets are checked before expansion',()=>{
  const g=graph(rect,N('array','row',0,0,{count:100},{geometry:'box'}),tool('array',{count:200},{geometry:'row'}));
  assert.throws(()=>shapes(g),/複製/);
  const flower=exampleGraph();flower.nodes[1].values.count=256;flower.nodes[0].values.steps=256;
  assert.throws(()=>shapes(flower),/複製/);
});
test('Transforms pivot about bounding box centre, preserve source and carry style',()=>{
  const g=graph(rect,tool('transform',{angle:90,sx:2,sy:1,dx:40,dy:10}),
    N('paint','ink',0,0,{stroke:'#123456',opacity:65},{geometry:'tool'}));
  const [s]=shapes(g);
  close(s.points[0].x,50);close(s.points[0].y,-30);
  assert.equal(s.stroke,'#123456');assert.equal(s.opacity,.65);
  assert.deepEqual(shapes(graph(rect))[0].points[0],p(-20,-10));
});
test('Sampling open and cyclic contours respects length, endpoints and tangent orientation',()=>{
  const samples=id=>N('sample','sp',0,0,{count:4},{geometry:id});
  const connect=tool('connect',{}, {points:'sp'});
  const open=shapes(graph(line,samples('line'),connect))[0].points;
  assert.deepEqual(open.map(p=>p.x),[0,20,40,60]);
  const closed=shapes(graph(rect,samples('box'),connect))[0].points;
  assert.deepEqual(closed.map(({x,y})=>[x,y]),[[-20,-10],[10,-10],[20,10],[-10,10]]);
  close(closed[2].angle,Math.PI);
});
test('Instancing supports radial direction, independent scaling and a fixed angle',()=>{
  const g=graph(line,N('circlePoints','pts',0,0,{x:0,y:0,count:4,radius:10}),
    tool('instance',{scale:2},{geometry:'line',points:'pts'}));
  const s=shapes(g);assert.equal(s.length,4);
  close(s[1].points[0].x,0);close(s[1].points[0].y,-50);
  g.nodes[2].values.orient='fixed';
  close(shapes(g)[1].points[0].x,-60);
});
test('Geometry nodes use hull, clipping and triangulation and preserve drawing order',()=>{
  const b=N('rectangle','b',0,0,{x:10,y:0,w:40,h:20}),pair={a:'box',b:'b'};
  const clip=shapes(graph(rect,b,tool('intersect',{},pair)));
  assert.equal(Math.min(...clip[0].points.map(v=>v.x)),-10);
  assert.equal(shapes(graph(rect,tool('triangulate'))).length,2);
  const both=N('join','joined',0,0,{},pair);
  const g=graph(rect,b,both,N('vertices','ps',0,0,{},{geometry:'joined'}),tool('hull',{},{points:'ps'}));
  assert.equal(shapes(g)[0].points.length,4);
  assert.equal(shapes(graph(rect,b,both)).length,2);
});
test('Invalid arithmetic is localized, and the point count can drive a polygon',()=>{
  const g=graph(N('grid','g',0,0,{rows:2,cols:3}),N('length','size',0,0,{},{points:'g'}),
    N('polygon','poly',0,0,{},{count:'size'}));
  assert.equal(shapes(g)[0].points.length,6);
  g.nodes[1]=N('math','size',0,0,{b:0,op:'div'});
  assert.throws(()=>shapes(g),e=>e.nodeId==='size');
  g.nodes[1].values.b=7;
  assert.throws(()=>shapes(g),/整数/);
});
