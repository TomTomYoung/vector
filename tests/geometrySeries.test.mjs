import test from 'node:test';
import assert from 'node:assert/strict';
import {createNode,evaluateGraph,evaluateNode,linkNodes,exampleGraph,parseGraph} from '../src/model/geometryNodes.js';
import {searchLibrary} from '../src/ui/nodeLibrary.js';
import {polylineLength} from '../src/model/measurements.js';

const n=(type,id,values={},inputs={})=>createNode(type,id,0,0,values,inputs);
const graph=(...nodes)=>({version:1,nodes:[...nodes,n('output','end')]});
const last=(...nodes)=>evaluateNode(graph(...nodes),nodes.at(-1).id);
const from=(type,fields={})=>n(type,'last',fields,{series:'a'});
const seq=(a,b,c,d)=>n('sequence4','a',{a,b,c,d});
const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,'expected '+y+', got '+x);
const pt=(x,y)=>({x,y});
const line=(points,id='base',closed=false)=>({...n('snapshot',id),shapes:[
  {points,closed,stroke:'#112233',width:1,fill:'none',opacity:1}
]});
const controls=(...xy)=>[line(xy),n('vertices','ps',{},{geometry:'base'})];

test('Sequences handle singleton endpoints, negative steps, integer coefficients and reproducible noise',()=>{
  assert.deepEqual(last(n('linspace','a',{first:4,last:2,count:1})),[4]);
  assert.deepEqual(last(n('progression','a',{start:3,step:-2,count:4})),[3,1,-1,-3]);
  assert.deepEqual(last(n('binomial','a',{n:5})),[1,5,10,10,5,1]);
  assert.deepEqual(last(n('fibonacci','a',{count:6})),[1,1,2,3,5,8]);
  for(const type of ['noiseSeries','randomSeries']){
    const read=seed=>last(n(type,'a',{count:10,seed}));
    assert.deepEqual(read(8),read(8));assert.notDeepEqual(read(8),read(9));
    assert.ok(read(7).every(x=>x>=0&&x<1));
  }
  const beats=last(n('rhythm','a',{count:19,hits:7,offset:4}));
  assert.equal(beats.filter(Boolean).length,7);
});
test('Combining series repeats the short operand, respects order and leaves shared inputs intact',()=>{
  const a=seq(1,2,3,4),b=n('progression','b',{start:10,step:10,count:2});
  const pair={a:'a',b:'b'};
  assert.deepEqual(last(a,b,n('seriesMath','c',{},pair)),[10,40,30,80]);
  assert.deepEqual(last(a,b,n('weaveSeries','c',{},pair)),[1,10,2,20,3,4]);
  assert.deepEqual(last(a,from('shiftSeries',{shift:-1})),[2,3,4,1]);
  assert.deepEqual(last(a,from('resampleSeries',{count:3})),[1,2.5,4]);
  assert.deepEqual(last(a,from('averageSeries',{radius:1})),[1.5,2,3,3.5]);
  assert.deepEqual(last(a,from('accumulate',{initial:2})),[3,5,8,12]);
  assert.deepEqual(last(a,from('differences')),[0,1,1,1]);
  assert.deepEqual(last(seq(3,3,3,3),from('normalizeSeries',{low:5,high:1})),[3,3,3,3]);
  assert.equal(last(seq(3,8,2,1),from('seriesStats',{mode:'median'})),2.5);
  close(last(a,from('seriesStats',{mode:'sigma'})),Math.sqrt(1.25));
  assert.throws(()=>last(a,b,n('dotSeries','c',{},pair)),/個数/);
});
test('Series are typed, limited and excluded from JSON caches',()=>{
  const g=exampleGraph('pulse');
  assert.throws(()=>linkNodes(g,'wave','bars','gain'),/同じ色/);
  g.nodes.push(n('value','scalar'));
  assert.throws(()=>linkNodes(g,'scalar','bars','series'),/同じ色/);
  const before=JSON.stringify(g);
  const result=evaluateGraph(g);
  assert.equal(result.shapes.length,288);
  assert.equal(result.shapes[0].stroke,'#ed522b');
  assert.equal(JSON.stringify(g),before);
  assert.deepEqual(evaluateGraph(parseGraph(before)).shapes,result.shapes);
  assert.throws(()=>last(n('geometric','bad',{count:100,ratio:10})),e=>e.nodeId==='bad');
  assert.throws(()=>last(n('linspace','a',{count:1024}),from('repeatSeries',{times:40})),/上限/);
  assert.throws(()=>last(seq(1,0,-1,3),from('seriesFunction',{fn:'sqrt'})),/実数/);
  assert.throws(()=>last(n('progression','a',{count:2048}),from('barChart')),/上限/);
  assert.throws(()=>last(n('linspace','a'),from('sliceSeries',{index:80})),/残りません/);
});

test('Shape colors, lengths, translation and masks use per-element values and repeat',()=>{
  const a=seq(0,1,.5,0),g=n('line','line',{x1:0,y1:0,x2:5,y2:0});
  const copies=n('array','copies',{count:6,dx:10},{geometry:'line'});
  const both={geometry:'copies',series:'a'};
  const colors=last(a,g,copies,n('colorBy','b',{start:'#000000',end:'#ffffff'},both));
  assert.deepEqual(colors.map(s=>s.stroke),['#000000','#ffffff','#808080','#000000','#000000','#ffffff']);
  assert.ok(colors.every(s=>s.fill==='none'));
  const moved=last(a,g,copies,n('translateBy','b',{dx:0,dy:10},both));
  assert.deepEqual(moved.map(s=>s.points[0].y),[0,10,5,0,0,10]);
  assert.equal(last(a,g,copies,n('maskShapes','b',{},both)).length,3);
  assert.deepEqual(last(a,g,copies,n('shapeData','b',{mode:'width'},{geometry:'copies'})),Array(6).fill(5));
});

test('Distance field, point selection and nearest projection respect drawing coordinates',()=>{
  const raw=controls(pt(0,0),pt(3,4),pt(0,2));
  const field=n('distanceField','a',{x:0,y:0},{points:'ps'});
  assert.deepEqual(last(...raw,field),[0,5,2]);
  const mask=from('threshold',{cut:3});
  assert.deepEqual(last(...raw,field,mask,n('maskPoints','b',{},{series:'last',points:'ps'})),[pt(3,4)]);
  const guide=line([pt(-5,1),pt(5,1)],'guide');
  const projected=last(...raw,guide,n('projectPoints','b',{},{geometry:'guide',points:'ps'}));
  assert.deepEqual(projected,[pt(0,1),pt(3,1),pt(0,1)]);
});

test('Rational quadratic reproduces a quarter circle and all equal weights give a B-spline',()=>{
  const a=controls(pt(1,0),pt(1,1),pt(0,1));
  const weights=seq(1,Math.SQRT1_2,1,1);
  const rational=n('nurbs','curve',{degree:2,steps:32},{points:'ps',weights:'a'});
  const path=last(...a,weights,rational)[0];
  for(const p of path.points)close(Math.hypot(p.x,p.y),1);
  assert.deepEqual(last(...a,seq(1,1,1,1),rational),last(...a,n('bSpline','s',{degree:2,steps:32},{points:'ps'})));
  assert.throws(()=>last(...a,seq(1,0,1,1),rational),/正の値/);
  assert.throws(()=>last(...a,n('bSpline','s',{degree:3},{points:'ps'})),/4点/);
});
test('Three-point arcs follow the given middle point and triangle centers agree with a right triangle',()=>{
  const ps=controls(pt(1,0),pt(0,-1),pt(-1,0));
  const {points}=last(...ps,n('arc3','c',{steps:30},{points:'ps'}))[0];
  close(points[15].y,-1);close(points[15].x,0);
  const tri=controls(pt(0,0),pt(3,0),pt(0,4));
  const get=mode=>last(...tri,n('centerOfTriangle','c',{mode},{points:'ps'}))[0];
  assert.deepEqual(get('circum'),pt(1.5,2));assert.deepEqual(get('ortho'),pt(0,0));
  assert.deepEqual(get('in'),pt(1,1));
  assert.throws(()=>last(...controls(pt(1,2),pt(2,3),pt(3,4)),n('arc3','c',{},{points:'ps'})),/円弧/);
});
test('Catmull-Rom hits every control point, clothoid preserves length, and the spanning tree is minimal on a square',()=>{
  const a=[pt(0,0),pt(1,0),pt(1,1),pt(0,1)];
  const curve=last(...controls(...a),n('catmullRom','c',{parts:8},{points:'ps'}))[0];
  assert.deepEqual(curve.points.filter((_,i)=>i%8===0),a);
  close(polylineLength(last(n('clothoid','c',{length:45}))[0]),45);
  const tree=last(...controls(...a),n('shortestTree','c',{},{points:'ps'}));
  assert.equal(tree.length,3);assert.equal(tree.reduce((t,s)=>t+polylineLength(s),0),3);
});
test('Hatching honors holes, half-open edges, and safe scan budgets',()=>{
  const outer=n('rectangle','outer',{x:0,y:0,w:100,h:100});
  const hole=n('rectangle','hole',{x:0,y:0,w:40,h:40});
  const rings=n('join','both',{},{a:'outer',b:'hole'});
  const hatch=n('hatch','lines',{angle:0,spacing:10},{geometry:'both'});
  const lines=last(outer,hole,rings,hatch);
  assert.equal(lines.length,14);assert.equal(lines.reduce((s,l)=>s+polylineLength(l),0),840);
  const ps=last(outer,hole,rings,n('stipple','dots',{angle:0,spacing:8},{geometry:'both'}));
  assert.ok(ps.every(v=>Math.abs(v.x)>=20||Math.abs(v.y)>=20));
  hatch.values.spacing=.001;
  assert.throws(()=>last(outer,hole,rings,hatch),/上限/);
});
test('Fractals have correct counts and Hilbert visits every grid cell with unit steps',()=>{
  const draw=(type,values)=>last(n(type,'g',values));
  assert.equal(draw('tree',{depth:9}).length,1023);
  assert.equal(draw('gasket',{depth:5}).length,243);
  assert.equal(draw('koch',{depth:4})[0].points.length,3*4**4);
  const a=draw('hilbert',{order:4,w:15})[0].points;
  assert.equal(new Set(a.map(v=>v.x+','+v.y)).size,256);
  for(let i=1;i<a.length;i++)close(Math.hypot(a[i].x-a[i-1].x,a[i].y-a[i-1].y),1);
});
test('Seeded spacing never violates the minimum, aliases work with full width input',()=>{
  const g=n('separated','points',{spacing:35,count:200,seed:29});
  const points=last(g);
  assert.deepEqual(points,last(g));
  assert.ok(points.length>10&&points.length<=200);
  for(let i=1;i<points.length;i++)for(let j=0;j<i;j++)
    assert.ok(Math.hypot(points[i].x-points[j].x,points[i].y-points[j].y)>=35);
  for(const [query,type] of [['ハッチング','hatch'],['ＮＵＲＢＳ','nurbs'],['なーぶす','nurbs'],['インボリュート','involute']]){
    assert.ok(searchLibrary({query}).some(v=>v.type===type));
  }
});
