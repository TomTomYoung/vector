import test from 'node:test';
import assert from 'node:assert/strict';
import {createNode as N,nodeTypes,evaluateGraph,exampleGraph,parseGraph} from '../src/model/geometryNodes.js';
import {segmentsOf,rememberRings,maskOf,setMask,wrappers,ringsOf,vectorPath} from '../src/model/nodes/contours.js';
import {pt,shape,place} from '../src/model/nodes/kit.js';
import {contours} from '../src/model/nodes/isolines.js';
import {edges,inside} from '../src/model/nodes/proximity.js';

const run=(type,p={})=>nodeTypes[type].run({...N(type,'n',0,0).values,...p});
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' vs '+b);
const line=(...coords)=>[shape(coords.map(([x,y])=>pt(x,y)),false)];
const a=line([0,0],[5,0],[100,0]);
const b=line([10,-5],[10,0],[10,10],[50,-10],[90,10]);
const intervals=ss=>ss.map(s=>[s.points[0].x,s.points.at(-1).x].map(x=>+x.toFixed(8)));
function frame(){
  const outer=run('rectangle',{x:50,y:0,w:60,h:40})[0],hole=run('rectangle',{x:50,y:0,w:24,h:16})[0];
  const points=outer.points.concat(hole.points);
  rememberRings(points,{sizes:[4,4],round:0});
  return [shape(points)];
}

test('Ordered crossings deduplicate vertices and measure arc length rather than vertex index',()=>{
  assert.equal(run('crossingCount',{a,b}),3);
  assert.deepEqual(run('lineCrossings',{a,b}),[pt(10,0),pt(30,0),pt(70,0)]);
  assert.deepEqual(run('crossPositions',{a,b}),[.1,.3,.7]);
  assert.equal(run('crossingCount',{a,b:a}),0);
  const reverse=line([100,0],[20,0],[0,0]);
  assert.deepEqual(run('crossPositions',{a:reverse,b}),[.3,.7,.9]);
  assert.throws(()=>run('lineCrossings',{a,b:a}),/交点/);
});
test('Alternating gaps merge overlap and preserve the original line and its clip',()=>{
  const path=line([0,0],[100,0]),clip=frame()[0].points;
  setMask(path[0].points,clip);
  const cut=which=>run('cutCrossings',{a:path,b,which,gap:10});
  assert.deepEqual(intervals(cut('odd')),[[0,5],[15,65],[75,100]]);
  assert.deepEqual(intervals(cut('even')),[[0,25],[35,100]]);
  assert.equal(maskOf(cut('even')[0].points),clip);
  assert.deepEqual(intervals(run('cutCrossings',{a,b,gap:30})),[[45,55],[85,100]]);
  assert.deepEqual(intervals(path),[[0,100]]);
});
test('Coverage uses finite capsules at shallow angles, parallel overlap and round ends',()=>{
  const front=line([20,3],[70,3]);front[0].width=10;
  assert.deepEqual(intervals(run('occludeLine',{a,b:front})),[[0,16],[74,100]]);
  assert.deepEqual(intervals(run('occludeLine',{a,b:front,keep:'inside'})),[[16,74]]);
  const diag=line([0,-10],[100,10]);diag[0].width=4;
  const out=run('occludeLine',{a,b:diag});
  close(out[0].points.at(-1).x,50-2*Math.sqrt(26));
  close(out[1].points[0].x,50+2*Math.sqrt(26));
  assert.equal(run('occludeLine',{a,b:line([0,10],[100,10])})[0],a[0]);
});
test('Occlusion distinguishes compound holes and unions independent front shapes',()=>{
  assert.deepEqual(intervals(run('occludeLine',{a,b:frame()})),[[0,20],[38,62],[80,100]]);
  assert.deepEqual(intervals(run('occludeLine',{a,b:frame(),margin:3})),[[0,17],[41,59],[83,100]]);
  const block=run('rectangle',{x:50,y:0,w:28,h:20});
  assert.deepEqual(intervals(run('occludeLine',{a,b:[...frame(),...block]})),[[0,20],[80,100]]);
  const inner=line([24,0],[30,0]);
  assert.deepEqual(run('occludeLine',{a:inner,b:frame()}),[]);
});
test('Moving a foreground across a fully hidden branch redraws without mutating the input graph',()=>{
  const g=exampleGraph('lineEclipse');
  const sun=g.nodes.find(n=>n.id==='sun'),original=JSON.stringify(g);
  const visible=evaluateGraph(g).results.get('behind').length;
  const before={...sun.values};sun.values.rx=520;sun.values.ry=420;
  assert.equal(evaluateGraph(g).results.get('ink').length,0);
  sun.values=before;assert.equal(evaluateGraph(g).results.get('behind').length,visible);
  assert.equal(JSON.stringify(g),original);
});
test('A cubic join has exactly equal derivatives and a bridge keeps original controls',()=>{
  const a=run('cubic',{x1:0,y1:0,x2:5,y2:8,x3:20,y3:12,x4:30,y4:12});
  const b=run('cubic',{x1:50,y1:20,x2:50,y2:24,x3:65,y3:34,x4:80,y4:30});
  const saved=vectorPath(a[0].points);
  const [s]=run('smoothJoin',{a,b,at:25});
  const [u,v]=segmentsOf(s.points);
  assert.deepEqual(u[2],pt(35,14));
  for(const key of ['x','y'])close(u[2][key]-u[1][key],v[0][key]-u[2][key]);
  const [bridge]=run('bridgeEnds',{a,b});
  const [l,m,r]=segmentsOf(bridge.points);
  assert.deepEqual([l,r],[segmentsOf(a[0].points)[0],segmentsOf(b[0].points)[0]]);
  close(m[0].y,12);close(m[1].x,50);
  assert.equal(vectorPath(a[0].points),saved);
  assert.equal(segmentsOf(place([s],pt(0,0),pt(0,0),.2)[0].points).length,2);
});
test('Snapping translates the adjacent control only and rounding preserves endpoints',()=>{
  const input=run('cubic',{x1:0,y1:0,x2:10,y2:0,x3:25,y3:16,x4:35,y4:16});
  const [s]=run('snapEnds',{a:input,b:line([40,0],[40,22]),range:8});
  assert.deepEqual(segmentsOf(s.points)[0],[pt(10,0),pt(30,16),pt(40,16)]);
  const [r]=run('roundTurns',{geometry:line([1,3],[10,3],[10,23]),trim:3});
  assert.deepEqual(r.points[0],pt(1,3));assert.deepEqual(r.points.at(-1),pt(10,23));
  const commands=segmentsOf(r.points);
  assert.equal(commands.length,3);
  assert.deepEqual(commands[1],[pt(9,3),pt(10,4),pt(10,6)]);
});
test('Nearest points, oriented distance and progress use finite projected segments',()=>{
  const points=[pt(43,-5),pt(15,3),pt(104,3)];
  assert.deepEqual(run('projectCurve',{points,guide:a}),[pt(43,0),pt(15,0),pt(100,0)]);
  assert.deepEqual(run('curveDistance',{points,guide:a,mode:'side'}),[5,-3,-5]);
  assert.deepEqual(run('curveProgress',{points,guide:a}),[.43,.15,1]);
  assert.deepEqual(run('curveRatio',{points:[pt(5,0),pt(5,2),pt(5,8)],a,b:line([0,8],[20,8])}),[0,.25,1]);
  assert.deepEqual(run('curveRatio',{points:[pt(5,0)],a,b:a}),[.5]);
  assert.deepEqual(run('lineClearance',{a,b:line([20,3],[80,3]),count:3}),[Math.hypot(20,3),3,Math.hypot(20,3)]);
});
test('Signed fields mark holes positive, interior negative and boundaries zero',()=>{
  const guide=frame(),points=[pt(0,0),pt(20,0),pt(30,0),pt(50,0),pt(50,8),pt(50,11)];
  assert.deepEqual(run('signedDistance',{guide,points}),[20,0,-8,8,0,-3]);
  assert.throws(()=>run('signedDistance',{guide:a,points}),/閉じた輪郭/);
  assert.throws(()=>run('curveProgress',{guide:frame(),points}),/基準線/);
});
test('Contour tracing resolves both saddle directions, boundaries and holes',()=>{
  const points=[pt(0,0),pt(1,0),pt(0,1),pt(1,1)];
  assert.equal(contours(points,[2,-1,-1,2],2,0,true).length,1);
  assert.equal(contours(points,[1,-2,-2,1],2,0,true).length,2);
  const [iso]=run('fieldIsolines',{points,series:[-3,1,-3,1],start:0});
  assert.deepEqual(iso.points,[pt(.75,0),pt(.75,1)]);assert.equal(iso.closed,false);
  const grid=run('fieldGrid',{geometry:frame(),resolution:36,pad:10});
  const field=run('signedDistance',{guide:frame(),points:grid});
  const shapes=run('fieldFill',{points:grid,series:field,levels:2,palette:run('palette3'),from:1,to:-1});
  assert.equal(ringsOf(shapes[1].points).sizes.length,2);
  const outline=edges([shapes[1]]);
  assert.equal(inside(pt(30,0),outline),true);
  assert.equal(inside(pt(50,0),outline),false);
});
test('Field color and alpha remain separate and malformed grids fail explicitly',()=>{
  const points=run('grid',{cols:3,rows:2});
  const p={points,series:[0,.5,1,0,.5,1],palette:run('palette2'),levels:3};
  const colors=run('fieldFill',p);
  assert.equal(colors.length,3);
  assert.deepEqual(colors[0][wrappers][0].mask[0].geometry.map(s=>s.fill),['#ffffff','#808080','#000000']);
  assert.throws(()=>run('fieldFill',{...p,series:[1,2]}),/個数/);
  assert.throws(()=>run('fieldFill',{...p,to:0}),/開始値/);
  assert.throws(()=>run('fieldFill',{...p,points:[...points].reverse()}),/格子/);
});
test('All five recipes recompute shared fields and retain their wiring at different paper sizes',()=>{
  for(const name of ['crossWeave','curveLight','flowRibbon','tideMap','lineEclipse']){
    const g=exampleGraph(name,{x:34,y:-102,width:360,height:740});
    const copy=parseGraph(JSON.stringify(g));
    const result=evaluateGraph(copy);
    assert.equal(result.results.size,g.nodes.length);
    assert.ok(result.shapes.length);
    assert.ok(!g.nodes.some(n=>n.type==='portrait'||n.type==='hairLock'||n.type==='snapshot'));
  }
});
