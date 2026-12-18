import test from 'node:test';
import assert from 'node:assert/strict';
import {createNode,exampleGraph,evaluateGraph,evaluateNode,parseGraph,graphLimits} from '../src/model/geometryNodes.js';
import {vectorPath,maskOf} from '../src/model/nodes/contours.js';

const node=(g,id)=>g.nodes.find(n=>n.id===id);
const masks=shapes=>new Set(shapes.map(s=>maskOf(s.points)).filter(Boolean));
const pathList=shapes=>shapes.map(s=>vectorPath(s.points));

test('Portrait layers use the same three poses and rebuild the original cubics and eyelids from the graph',()=>{
  const g=exampleGraph('portrait');
  const {results,shapes}=evaluateGraph(g);
  assert.deepEqual(results.get('pose').map(p=>p.view),[0,1,2]);
  assert.deepEqual(shapes,['back','shirt','face','eyes','hair'].flatMap(k=>results.get(k)));
  assert.equal(masks(shapes).size,5);
  assert.ok(pathList(shapes).filter(d=>d?.includes('C')).length>500);
  const saved=JSON.stringify(g);
  assert.ok(saved.length<4096&&!saved.includes('points'));
  assert.deepEqual(pathList(evaluateGraph(parseGraph(saved)).shapes),pathList(shapes));
  node(g,'pose').values.hair='#ad6133';
  const tinted=evaluateGraph(g).results;
  for(const part of ['back','hair'])assert.notDeepEqual(tinted.get(part)[0].fill,results.get(part)[0].fill);
  assert.deepEqual(tinted.get('face'),results.get('face'));
});

test('Changing gaze moves the iris under a fixed eyelid and closing both eyes removes all irises',()=>{
  const g=exampleGraph('headFront'),v=node(g,'eyes').values;
  const eyes=()=>evaluateNode(g,'eyes');
  const irises=()=>eyes().filter(s=>maskOf(s.points));
  const initial=irises();
  v.gaze=11;v.lookY=5;
  const changed=irises();
  assert.deepEqual([...masks(initial)],[...masks(changed)]);
  assert.notDeepEqual(pathList(initial),pathList(changed));
  v.opening=0;
  assert.equal(irises().length,0);
  assert.ok(eyes().length>0);
});

test('Profile mirroring reflects the vertices and gradients about the pose center',()=>{
  const g=exampleGraph('headSide');
  const before=evaluateGraph(g).shapes;
  const pose=node(g,'pose').values;
  pose.flip='right';
  const after=evaluateGraph(g).shapes;
  assert.equal(masks(after).size,1);
  assert.equal(after[0].fill.cx,1-before[0].fill.cx);
  for(let i=0;i<before.length;i++){
    const p=before[i].points[0],q=after[i].points[0];
    assert.ok(Math.abs(p.x+q.x-2*pose.x)<1e-6&&p.y===q.y);
  }
});

test('Maximum detail, blush and open mouth stay within the geometry limits in all three views together',()=>{
  const g=exampleGraph('portrait');
  Object.assign(node(g,'hair').values,{fibers:4,sweep:23,gloss:100,bangs:30,tips:32});
  Object.assign(node(g,'face').values,{open:28,smile:15,chin:16,blush:100});
  const {shapes}=evaluateGraph(g);
  assert.ok(shapes.length<=graphLimits.shapes);
  assert.ok(shapes.reduce((n,s)=>n+s.points.length,0)<=graphLimits.vertices);
});

test('A downstream transform moves Bezier controls and the iris clips together',()=>{
  const g=exampleGraph('headTurn');
  const before=evaluateGraph(g).shapes;
  g.nodes.push(createNode('transform','shift',0,0,{dx:21,dy:-24},{geometry:'layers'}));
  node(g,'end').inputs.geometry='shift';
  const after=evaluateGraph(g).shapes;
  const [a,b]=[before,after].map(list=>[...masks(list)][0]);
  assert.equal(masks(after).size,2);
  assert.match(vectorPath(b),/C/);
  assert.notEqual(vectorPath(a),vectorPath(b));
  assert.ok(Math.abs(b[0].x-a[0].x-21)<1e-6&&Math.abs(b[0].y-a[0].y+24)<1e-6);
  assert.match(vectorPath(after[0].points),/C/);
});

test('Snapshot colors reject arbitrary SVG paint servers and malformed gradient coordinates',()=>{
  const s=evaluateGraph(exampleGraph('headFront')).shapes[0];
  const g=exampleGraph('selection',undefined,[s]);
  assert.doesNotThrow(()=>parseGraph(JSON.stringify(g)));
  for(const fill of [{...s.fill,r:-1},{...s.fill,cx:100},{...s.fill,stops:[...s.fill.stops].reverse()},
    {...s.fill,stops:s.fill.stops.map(t=>({...t,color:'url(#test)'}))}]){
    node(g,'source').shapes[0].fill=fill;
    assert.throws(()=>parseGraph(JSON.stringify(g)),/線・塗り/);
  }
});
