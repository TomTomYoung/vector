import test from 'node:test';
import assert from 'node:assert/strict';
import {exactSegmentContact as contact,exactConvexIntersection as clip} from '../src/model/exactConstruction.js';
import {qualityMesh} from '../src/model/qualityMesh.js';
import {geometryExamples as examples} from '../src/ui/geometryExamples.js';
import {compareSplineBranch,checkSplineReferenceBudget as check} from '../src/model/splineReferenceBudget.js';
import {resolveDimensions} from '../src/adapters/dimensionConstraints.js';
import {readBezierChain,segmentCount} from '../src/adapters/gpuBezier.js';
import {simplifySplineKnots} from '../src/adapters/splineSimplification.js';
import {insertEditableSplineKnot} from '../src/adapters/splineRefinement.js';

const p=(x,y)=>({x,y});
test('exact contacts include orientation, zero length, decimal strings and inputs past binary64 precision',()=>{
  const {point}=contact(examples.exactSegmentContact.input);
  assert.deepEqual(point,p('1/3','1/3'));
  assert.deepEqual(contact({first:[point,point],second:[p(0,0),p(1,1)]}),{kind:'point',point});
  assert.deepEqual(contact({first:[p(2,0),p(0,0)],second:[p('0.10',0),p(4,0)]}),
    {kind:'overlap',start:p('2','0'),end:p('1/10','0')});
  assert.equal(contact({first:[p(.1,0),p(.1,0)],second:[p('0.1',0),p('0.1',0)]}).kind,'none');
  const x='9007199254740993';
  assert.equal(contact({first:[p(x,-1),p(x,2)],second:[p(1,0),p('9007199254740994',0)]}).point.x,x);
  assert.throws(()=>contact({first:[p('1/0',0),p(2,1)],second:[point,point]}));
});
test('exact convex clipping distinguishes a shared edge, single point, empty and positive rational area',()=>{
  const square=(x,y)=>[p(x,y),p(x+1,y),p(x+1,y+1),p(x,y+1)];
  const first=square(0,0).reverse();
  assert.equal(clip({first,second:square(1,0)}).kind,'segment');
  assert.equal(clip({first,second:square(1,1)}).kind,'point');
  assert.equal(clip({first,second:square(2,0)}).kind,'none');
  const r=clip({first,second:[p(0,0),p(1,0),p(1,'1/3')]});
  assert.equal(r.area,'1/6');
  assert.equal(clip({first:r.points,second:first}).area,'1/6');
  assert.equal(clip({first,second:[p(0,0),p(1,1),p(0,1),p(1,0)]}),null);
});
test('quality refinement preserves hole area, point IDs, constraints and reciprocal neighbors',()=>{
  const input={...examples.constrainedDelaunay.input,maxArea:.55};
  const mesh=qualityMesh(input);
  assert.ok(mesh.complete&&mesh.minAngle>=20&&mesh.maxArea<=.55);
  assert.deepEqual(mesh.points.slice(0,input.points.length),input.points);
  assert.equal(mesh.metrics.reduce((s,m)=>s+m.area,0),12);
  for(const [i,adj] of mesh.neighbors.entries())for(const j of adj)if(j>=0)assert.ok(mesh.neighbors[j].includes(i));
  for(const [a,b] of mesh.constraints)assert.ok(mesh.edges.some(e=>e.constrained&&e.vertices.includes(a)&&e.vertices.includes(b)));
  assert.ok(mesh.steiner.some(s=>s.kind==='midpoint'));
});
test('thin meshes improve their worst angle, and budget exhaustion does not claim success',()=>{
  const input={points:[p(0,0),p(150,0),p(150,32),p(0,32)],minAngle:24};
  const poor=qualityMesh({...input,maxSteiner:0}),better=qualityMesh(input);
  assert.ok(!poor.complete&&poor.reason==='limit'&&poor.unmet.length);
  assert.ok(better.complete&&better.minAngle>=24&&better.minAngle>poor.minAngle);
  assert.equal(qualityMesh({...input,minAngle:61}),null);
  assert.equal(qualityMesh({...input,edges:[[0,2],[1,3]]}),null);
  assert.equal(qualityMesh({...input,maxSteiner:129}),null);
});
test('concave exterior is preserved as constrained edges are split',()=>{
  const points=[p(0,0),p(5,0),p(5,2),p(2,2),p(2,5),p(0,5)];
  const mesh=qualityMesh({points,edges:points.map((_,i)=>[i,(i+1)%points.length]),clipExterior:true,maxArea:.6});
  assert.ok(mesh.complete);
  assert.ok(Math.abs(mesh.metrics.reduce((s,m)=>s+m.area,0)-16)<1e-10);
});
test('a fixed vertex and a distance survive dragging, conflicting dimensions cannot converge',()=>{
  const before=[p(0,0),p(3,4),p(5,4)],copy=structuredClone(before);
  const graph={count:3,fixed:[0],constraints:[{type:'distance',a:0,b:1,value:5},{type:'horizontal',a:1,b:2}]};
  const result=resolveDimensions(graph,before,[p(80,80),p(0,10),p(5,4)],1);
  assert.ok(result.converged);assert.deepEqual(result.points[0],before[0]);
  assert.ok(Math.abs(result.points[1].y-5)<1e-7&&Math.abs(result.points[2].y-5)<1e-7);
  assert.deepEqual(before,copy);
  graph.constraints.push({type:'distance',a:0,b:1,value:6});
  assert.equal(resolveDimensions(graph,before,before).converged,false);
});
test('cursor target drives coincident neighbors and perpendicular legs',()=>{
  const before=[p(0,0),p(20,0),p(20,0),p(20,20)];
  const graph={count:4,fixed:[0],constraints:[{type:'coincident',a:1,b:2},{type:'perpendicular',first:[0,1],second:[2,3]}]};
  const result=resolveDimensions(graph,before,[before[0],p(15,2),...before.slice(2)],1);
  assert.ok(result.converged);assert.deepEqual(result.points[1],p(15,2));
  assert.ok(Math.hypot(result.points[2].x-15,result.points[2].y-2)<1e-7);
});
test('branch bounds exclude unrelated poles and revalidate the frozen range and the cumulative allowance',()=>{
  const {reference,current,branchIndex}=examples.compareSplineBranch.input;
  const budget={version:2,reference,branchIndex,tolerance:.15,checkpoints:[]};
  const other=structuredClone(reference);other.points.at(-1).y+=4;
  assert.equal(check('nurbsCurve',budget,other).errorBound,0);
  assert.ok(check('nurbsCurve',budget,current).step<=.11);
  assert.throws(()=>check('nurbsCurve',{...budget,checkpoints:[current]},reference),/累積/);
  assert.throws(()=>check('nurbsCurve',{...budget,branchIndex:7},current),/枝/);
  assert.throws(()=>check('nurbsCurve',budget,{...current,weights:[1,-1,-1,-1]}),/分母/);
  assert.throws(()=>check('nurbsCurve',{...budget,version:1},current));
  assert.throws(()=>check('nurbsCurve',{version:1,reference,tolerance:1},current),/分母/);
});
test('periodic branch comparison includes both sides of a relocated seam',()=>{
  const points=Array.from({length:14},(_,i)=>p(10*i,7*(i%3)));
  const a=insertEditableSplineKnot('nurbsCurve',{degree:2,points,weights:points.map((_,i)=>i===7?-4:1),periodic:true},.5);
  const rotate=v=>[...v.slice(1),v[0]];
  const reference={...a,points:rotate(a.points),weights:rotate(a.weights),periodicKnots:[...a.periodicKnots.slice(1),14.5]};
  const current=simplifySplineKnots({...reference,branchIndex:1});
  assert.notEqual(reference.periodicKnots[0],current.periodicKnots[0]);
  const result=compareSplineBranch({reference,current,branchIndex:1});
  assert.equal(result.branch.ranges.length,2);assert.ok(result.errorBound<1e-7);
  const budget={version:2,reference,branchIndex:1,tolerance:1e-6,checkpoints:[current]};
  assert.ok(check('nurbsCurve',budget,current).cumulative<1e-6);
});
test('GPU input parser elevates quadratics, handles relative cubics and rejects unsupported syntax',()=>{
  const curves=readBezierChain('M 1 1 Q 4 7 7 1 c 0 -1 2 0 3 4');
  assert.deepEqual(curves[0],[p(1,1),p(3,5),p(5,5),p(7,1)]);
  assert.deepEqual(curves[1].at(-1),p(10,5));
  assert.equal(readBezierChain('M0 0 C1 2 3'),null);
  assert.equal(readBezierChain('M0 0 Q1 2 3 4 Z'),null);
  assert.equal(readBezierChain('Q1 2 3 4'),null);
  assert.ok(segmentCount(curves[0])>1);
  assert.equal(segmentCount([p(0,0),p(1,0),p(2,0),p(3,0)]),1);
});
