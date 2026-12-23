import test from 'node:test';
import assert from 'node:assert/strict';
import {symbols,symbolPreview,symbolGeometry} from '../src/model/symbols/catalog.js';
import {parseGraph,evaluateGraph} from '../src/model/geometryNodes.js';

test('Every drawing has a unique identifier, title and rendered outline',()=>{
  assert.ok(symbols.length>=284);
  assert.ok(new Set(symbols.map(i=>i.family)).size>=14);
  const ids=new Set(),titles=new Set(),paths=new Set();
  for(const item of symbols){
    const {id,name,outline,solid}=symbolPreview(item);
    assert.match(id,/^[a-z][a-z0-9-]*$/);
    assert.ok(!ids.has(id)&&!titles.has(name)&&!paths.has(outline+solid),id);
    assert.match(outline+solid,/^M[MLCZ.\d \-]+$/);
    ids.add(id);titles.add(name);paths.add(outline+solid);
  }
});

test('Symbols survive native node serialization and every curve stays in the cell',()=>{
  for(const item of symbols){
    const {graph}=symbolGeometry(item);
    const decoded=parseGraph(JSON.stringify(graph));
    assert.deepEqual(decoded,graph,item.id);
    const result=evaluateGraph(decoded);
    for(const {points} of result.shapes){
      assert.ok(points.every(p=>Math.abs(p.x)<=32.001&&Math.abs(p.y)<=32.001),item.id);
    }
    for(const [label,[x,y]] of Object.entries(item.pins)){
      assert.ok(label&&[x,y].every(n=>Number.isFinite(n)&&Math.abs(n)<=32),item.id);
    }
  }
});

test('Any named port can be placed exactly under the cursor after a mirrored quarter turn',()=>{
  for(const item of symbols){
    for(const [anchor,[ox,oy]] of Object.entries(item.pins)){
      const {graph,pins}=symbolGeometry(item,{x:140,y:240,anchor,size:128,mirror:true,angle:90,ink:'#446699',width:2});
      assert.deepEqual(pins[anchor],[140,240]);
      for(const [label,[x,y]] of Object.entries(item.pins)){
        assert.deepEqual(pins[label],[140-2*(y-oy),240-2*(x-ox)],item.id);
      }
      const shapes=evaluateGraph(parseGraph(JSON.stringify(graph))).shapes;
      const [x,y]=item.lines[0]??item.fills[0];
      assert.equal(shapes[0].points[0].x,140-2*(y-oy));
      assert.equal(shapes[0].points[0].y,240-2*(x-ox));
      assert.ok(shapes.every(s=>s.width===4&&s.stroke==='#446699'));
    }
  }
});
