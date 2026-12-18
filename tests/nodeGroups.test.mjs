import test from 'node:test';
import assert from 'node:assert/strict';
import {exampleGraph,evaluateGraph,parseGraph,linkNodes} from '../src/model/geometryNodes.js';
import {groupItems,groupView,indexGroups,moveItems,renameGroup,ungroup} from '../src/model/nodeGroups.js';

const roundTrip=g=>parseGraph(JSON.stringify(g));
test('Nested groups keep ordinary node ids, values and wiring unchanged through JSON and ungroup',()=>{
  const g=exampleGraph(),before=JSON.stringify(g);
  const a=groupItems(g,['petal'],'花びら');
  const b=groupItems(a,['ring','group1'],'配置');
  const c=groupItems(b,['copies','group2'],'花');
  const d=roundTrip(renameGroup(c,'group3','花の輪'));
  assert.equal(d.groups.at(-1).title,'花の輪');
  assert.equal(JSON.stringify(g),before);
  assert.deepEqual(evaluateGraph(d).shapes,evaluateGraph(g).shapes);
  const e=ungroup(d,'group2');
  assert.equal(indexGroups(e).parent.get('group1'),'group3');
  assert.deepEqual(ungroup(ungroup(e,'group3'),'group1'),g);
});
test('Projected connections retain both directions and multiple sockets across a non-contiguous group',()=>{
  const g=groupItems(exampleGraph('stars'),['guide','copies'],'試験');
  const root=groupView(g),inner=groupView(g,'group1');
  assert.equal(root.edges.filter(e=>e.from==='group1').length,2);
  assert.equal(root.edges.filter(e=>e.to==='group1').length,2);
  assert.equal(inner.edges.filter(e=>!e.from).length,2);
  assert.equal(inner.edges.filter(e=>!e.to).length,2);
  assert.deepEqual(groupView(g,null,true).edges,groupView(exampleGraph('stars')).edges);
  assert.throws(()=>linkNodes(g,'copies','samples','geometry'),/循環/);
  assert.equal(evaluateGraph(linkNodes(g,'guide','end','geometry')).shapes.length,1);
});
test('Moving a subgroup keeps its children, cleans up empty ancestors and guards against self nesting',()=>{
  const a=groupItems(exampleGraph(),['petal'],'花びら');
  const b=groupItems(a,['group1'],'親');
  const c=groupItems(b,['ring'],'点');
  assert.throws(()=>moveItems(c,['group2'],'group1'),/子グループ/);
  assert.throws(()=>groupItems(c,['group1','ring'],'混在'),/階層/);
  const d=moveItems(c,['group1'],'group3');
  assert.deepEqual(d.groups.map(g=>g.id),['group1','group3']);
  assert.equal(indexGroups(d).parent.get('petal'),'group1');
  assert.deepEqual(moveItems(d,['petal','ring'],null),exampleGraph());
});
test('Malformed group metadata is rejected at the graph boundary',()=>{
  const g=groupItems(exampleGraph(),['petal'],'親');
  const group=g.groups[0];
  for(const patch of [{members:['end']},{members:['bad']},{members:['group1']},{members:['ring','ring']},{members:[]},
    {id:'petal'},{id:'a"b'},{title:'   '},{title:'x'.repeat(61)},{x:1e6}]){
    assert.throws(()=>roundTrip({...g,groups:[{...group,...patch}]}));
  }
  assert.throws(()=>roundTrip({...g,groups:null}));
  assert.throws(()=>roundTrip({...g,groups:[group,{...group,id:'other'}]}),/重複/);
  assert.throws(()=>roundTrip({...g,groups:[{...group,members:['other']},{...group,id:'other',members:['group1']}]}),/循環/);
  assert.throws(()=>roundTrip({...g,groups:Array(129).fill(group)}),/128/);
  assert.deepEqual(roundTrip(exampleGraph()),exampleGraph());
});
test('The generic drawing exposes face, eyes, iris, nose and mouth as independently editable groups',()=>{
  const g=roundTrip(exampleGraph('blueInk'));
  const view=groupView(g,'faceGroup');
  assert.deepEqual(view.entries.slice(0,3).map(n=>n.title),['目','鼻','口']);
  assert.equal(view.owner.get('iris'),'eyesGroup');
  assert.equal(view.owner.get('noseLine'),'noseGroup');
  assert.equal(view.owner.get('smile'),'mouthGroup');
  assert.equal(view.parent.get('irisGroup'),'eyesGroup');
  assert.equal(view.parent.get('eyesGroup'),'faceGroup');
  const shapes=evaluateGraph(g).shapes;
  assert.equal(shapes.length,263);
  delete g.groups;
  assert.deepEqual(evaluateGraph(g).shapes,shapes);
});
