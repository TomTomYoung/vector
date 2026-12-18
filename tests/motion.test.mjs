import test from 'node:test';
import assert from 'node:assert/strict';
import {createNode,evaluateNode,evaluateGraph,exampleGraph,frameEvaluator,parseGraph} from '../src/model/geometryNodes.js';
import {advanceTime,interpolateKeys} from '../src/model/nodes/motion.js';
import {segmentsOf,wrappers,vectorPath} from '../src/model/nodes/contours.js';

const find=(graph,id)=>graph.nodes.find(n=>n.id===id);
const path=(results,id)=>vectorPath(results.get(id)[0].points);
const matrix=(results,id)=>results.get(id)[0][wrappers][0].matrix;
test('Time is deterministic and the pendulum pivots around the attachment',()=>{
  const g=exampleGraph('timeDemo');
  g.timeline={duration:3,time:.75,loop:true};
  const before=JSON.stringify(g),render=frameEvaluator(g);
  const a=render(),b=render({time:0}),m=matrix(b.results,'pendulum');
  assert.ok(Math.abs(a.results.get('swing'))<1e-9);
  assert.equal(b.results.get('swing'),36);
  assert.equal(a.results.get('weight'),b.results.get('weight'));
  assert.notEqual(a.shapes,b.shapes);
  const {cx,cy}=find(g,'pendulum').values;
  assert.ok(Math.abs(m[0]*cx+m[2]*cy+m[4]-cx)<1e-8);
  assert.ok(Math.abs(m[1]*cx+m[3]*cy+m[5]-cy)<1e-8);
  assert.equal(JSON.stringify(g),before);
  Object.assign(find(g,'clock').values,{speed:-2,offset:1});
  assert.equal(evaluateNode(g,'clock',{time:3}),-5);
  assert.equal(render({time:3}).results.get('clock'),3);
  assert.equal(advanceTime(g.timeline,6.5),1.25);
  assert.equal(advanceTime({...g.timeline,loop:false},6.5),3);
  for(const bad of [{time:-1},{time:4},{time:'2'},{duration:3601},{duration:0},{loop:1}]){
    assert.throws(()=>parseGraph(JSON.stringify({...g,timeline:{...g.timeline,...bad}})),/長さ/);
  }
  for(const bad of [{time:NaN},{time:Infinity},{mic:1.1},{mic:-1}])assert.throws(()=>render(bad),/時刻/);
});
test('Keyframe seconds, holds, smooth interpolation and input validation',()=>{
  const g=exampleGraph('timeDemo');
  const n=createNode('keyframes','keys',0,0,{gain:2,offset:5},{t:'clock'});
  n.samples=[0,0,1,8,2,-2];g.nodes.push(n);
  const at=time=>evaluateNode(g,n.id,{time});
  assert.equal(at(-1),5);assert.equal(at(.25),7.5);assert.equal(at(4),1);
  n.values.mode='linear';assert.equal(at(.25),9);
  n.values.mode='hold';assert.equal(at(.99),5);assert.equal(at(1),21);
  assert.equal(interpolateKeys(n.samples,2,'hold'),-2);
  for(const samples of [[0,1],[0,1,1,1,1],[0,0,0,2],[1,1,.1,2],[0,1,Infinity,1]]){
    n.samples=samples;assert.throws(()=>at(1),/キー|標本/);
  }
});
test('Live drawing reuses static branches, retains cubic curves and closes its loop',()=>{
  const g=exampleGraph('portrait2v3');
  const render=frameEvaluator(g);
  const a=render({time:0}).results,b=render({time:.8}).results;
  assert.equal(a.size,g.nodes.length);assert.equal(g.groups.length,21);
  assert.equal(a.get('shine'),b.get('shine'));
  assert.equal(b.get('talk'),.92);assert.equal(a.get('talk'),0);
  for(const id of ['vowel','loose','arcMove']){
    assert.ok(segmentsOf(a.get(id)[0].points));assert.notEqual(path(a,id),path(b,id));
  }
  for(const id of ['chest','swing','trail','atFace'])assert.notDeepEqual(matrix(a,id),matrix(b,id));
  for(const time of [1.41,5.07,9.94]){
    const r=render({time}).results;
    assert.equal(r.get('blink'),1);assert.equal(r.get('slit'),0);
    assert.notEqual(path(a,'upperLids'),path(r,'upperLids'));
    assert.notEqual(path(a,'opening'),path(r,'opening'));
  }
  assert.equal(render({time:1.37}).results.get('slit'),100);
  const end=render({time:12}).results;
  for(const id of ['vowel','upperLids','opening','loose','arcMove'])assert.equal(path(a,id),path(end,id));
  for(const id of ['chest','swing','trail','atFace'])matrix(a,id).forEach((v,i)=>assert.ok(Math.abs(v-matrix(end,id)[i])<1e-8));
  const fresh=evaluateGraph(g,{time:.8}).results;
  assert.equal(path(b,'vowel'),path(fresh,'vowel'));
  assert.deepEqual(matrix(b,'trail'),matrix(fresh,'trail'));
  find(g,'openingTarget').values.steps++;
  assert.throws(()=>evaluateGraph(g),/頂点数/);
});
test('Live input overrides automatic speech, including silence, without being serialized',()=>{
  const g=exampleGraph('portrait2v3'),before=JSON.stringify(g),render=frameEvaluator(g);
  const talk=mic=>render({time:.8,mic}).results.get('talk');
  assert.equal(talk(),.92);assert.equal(talk(0),0);assert.equal(talk(.02),0);
  assert.ok(Math.abs(talk(.535)-.5)<1e-8);
  assert.equal(talk(),.92);
  assert.equal(JSON.stringify(g),before);
  find(g,'speechAmount').values.value=0;
  assert.equal(evaluateNode(g,'talk',{time:.8,mic:1}),0);
});
test('Moving contours stay compatible on shifted and square paper under high light',()=>{
  for(const [x,y,width,height] of [[0,0,800,600],[-220,100,800,600],[0,0,1098,1098],[7.1,3.9,366,366]]){
    const g=exampleGraph('portrait2v3',{x,y,width,height});
    find(g,'sun').values.elevation=90;
    const render=frameEvaluator(g);
    for(const time of [0,.8,1.4,5.1,11.98])assert.equal(render({time}).shapes.length,549);
  }
});
