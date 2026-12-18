import test from 'node:test';
import assert from 'node:assert/strict';
import {createNode,exampleGraph,parseGraph,evaluateGraph,frameEvaluator} from '../src/model/geometryNodes.js';
import {wrappers} from '../src/model/nodes/contours.js';
import {groupView} from '../src/model/nodeGroups.js';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6, a+' ≠ '+b);
const matrices=shapes=>[...new Set(shapes.map(s=>s[wrappers][0].matrix))];
function continuous([a,b,c],l1,l2){
  close(a[4]+l1*a[2],b[4]);close(a[5]+l1*a[3],b[5]);
  close(b[4]+l2*b[2],c[4]);close(b[5]+l2*b[3],c[5]);
  for(const m of [a,b,c])assert.ok(m.every(Number.isFinite));
}
test('Two-link joints stay connected, clamp reach and project bends out of plane',()=>{
  const shapes=createNode('rectangle','tile',0,0);
  const link=createNode('twoLink','link',0,0,{x:0,y:0,tx:0,ty:8,first:5,second:5},{a:'tile',b:'tile',tip:'tile'});
  const g={version:1,nodes:[shapes,link,createNode('output','end',0,0,{},{geometry:'link'})]};
  function solve(values={}){
    Object.assign(link.values,values);
    const m=matrices(evaluateGraph(g).shapes);
    continuous(m,link.values.first,link.values.second);
    return m;
  }
  close(solve()[1][4],-3);close(solve({side:'right'})[1][4],3);
  close(solve({roll:60})[1][4],1.5);close(solve({roll:90})[1][4],0);
  close(solve({ty:0})[2][5],0);close(solve({ty:0,second:3})[2][5],2);
  close(solve({tx:42,angle:90})[2][4],8);
  close(solve({})[2][1],1);
  assert.throws(()=>solve({first:0}));
});
test('Boxing reaches both targets, shifts weight and returns to the same guard',()=>{
  const g=exampleGraph('boxing',{x:0,y:0,width:960,height:960});
  const render=frameEvaluator(parseGraph(JSON.stringify(g)));
  const at=time=>render({time}).results;
  const initial=at(0),jab=at(1.1),cross=at(2.44),duck=at(3.27),end=at(12);
  assert.equal(g.nodes.length,initial.size);
  assert.equal(g.nodes.filter(n=>n.type==='twoLink').length,4);
  assert.ok(!g.nodes.some(n=>['portrait','snapshot','inputLevel'].includes(n.type)));
  assert.ok(jab.get('jabX')<initial.get('jabX')-170);
  assert.ok(cross.get('crossX')<initial.get('crossX')-225);
  assert.ok(cross.get('heelY')<initial.get('heelY')-15);
  assert.ok(duck.get('headY')>initial.get('headY')+40);
  assert.equal(jab.get('fastCross'),0);
  assert.equal(cross.get('fastJab'),0);
  for(const n of g.nodes.filter(n=>n.type==='keyframes'))close(initial.get(n.id),end.get(n.id));
  const chains=g.nodes.filter(n=>n.type==='twoLink');
  for(let i=0;i<=120;i++){
    const r=at(i/10);
    for(const n of chains){
      const m=matrices(r.get(n.id));
      continuous(m,n.values.first,n.values.second);
      close(m[2][4],r.get(n.inputs.tx));close(m[2][5],r.get(n.inputs.ty));
    }
  }
  for(const scope of [null,...g.groups.map(g=>g.id)]){
    const items=groupView(g,scope).entries;
    assert.equal(items.length,new Set(items.map(n=>n.x+','+n.y)).size);
  }
});
