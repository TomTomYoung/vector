import test from 'node:test';
import assert from 'node:assert/strict';
import {createNode,nodeTypes,exampleGraph,evaluateGraph,parseGraph} from '../src/model/geometryNodes.js';
import {traceStrokes} from '../src/model/nodes/inkSkeleton.js';
import {strokeGraph} from '../src/model/nodes/strokeGraph.js';
import {sampleSurface,projectShadow} from '../src/model/nodes/surfaces.js';

const run=(type,p)=>nodeTypes[type].run({...createNode(type,'test',0,0).values,...p});
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' ≠ '+b);
const paper={width:200,height:160,x:8,y:-12};
function bitmap(ink,color=[4,6,8,210],bg=[0,0,0,0]){
  const width=100,height=80,data=new Uint8ClampedArray(4*width*height);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++)data.set(ink(x,y)?color:bg,(y*width+x)*4);
  return {data,width,height};
}
test('Thinning recovers both ends and measures widths, RGBA and varying pressure',()=>{
  const image=bitmap((x,y)=>x>=5&&x<95&&Math.abs(y-40)<4);
  const {branches:[line],count}=traceStrokes(image,{method:'alpha'});
  assert.equal(count,1);assert.deepEqual(line.controls,[5,40.5,35,40.5,65,40.5,95,40.5]);
  assert.ok(line.left.every(v=>v===3.5)&&line.right.every(v=>v===3.5));
  assert.ok(line.colors.every(c=>c==='#040608')&&line.alpha.every(v=>v===.824));
  const taper=traceStrokes(bitmap((x,y)=>x>=5&&x<95&&Math.abs(y-40)<1+x/12));
  assert.ok(taper.branches[0].left.at(-1)>4*taper.branches[0].left[0]);
  const g=strokeGraph(taper,paper);
  assert.equal(g.nodes[0].strokes[0][0],18);
  assert.equal(g.nodes[1].samples[0],2*taper.branches[0].left[0]);
  assert.ok(!JSON.stringify(g).includes('data:'));
  assert.deepEqual(evaluateGraph(parseGraph(JSON.stringify(g))).shapes,evaluateGraph(g).shapes);
});
test('Splits crossings at one common junction and closes loops without a pressure seam',()=>{
  const cross=traceStrokes(bitmap((x,y)=>Math.abs(y-40)<3||Math.abs(x-50)<3));
  assert.equal(cross.junctions,1);assert.equal(cross.branches.length,4);
  for(const {controls:c,left} of cross.branches){
    assert.ok([c.slice(0,2),c.slice(-2)].some(([x,y])=>x===50.5&&y===40.5));
    assert.ok(Math.max(...left)<4);
  }
  const ring=traceStrokes(bitmap((x,y)=>Math.abs(Math.hypot(x-50,y-40)-30)<3));
  assert.equal(ring.count,1);assert.ok(ring.branches[0].loop);
  const ps=evaluateGraph(strokeGraph(ring,paper)).shapes[0].points;
  for(const j of [0,ps.length/2]){
    const a=ps[j],b=ps[j+ps.length/2-1];close(a.x,b.x);close(a.y,b.y);
  }
});
test('Contrast, light ink and blank images respect their respective thresholds',()=>{
  const strip=(_,y)=>y>=38&&y<=42;
  const dark=bitmap(strip,[146,146,146,255],[210,210,210,255]);
  assert.throws(()=>traceStrokes(dark),/十分な長さ/);
  assert.equal(traceStrokes(dark,{method:'contrast',threshold:20}).count,1);
  assert.equal(traceStrokes(bitmap(strip,[255,240,222,255]),{method:'light'}).count,1);
  assert.throws(()=>traceStrokes(bitmap(()=>false)),/十分な長さ/);
  assert.throws(()=>traceStrokes(dark,{threshold:0}),/抽出条件/);
  assert.throws(()=>traceStrokes({...dark,width:2001}),/サイズ/);
});
test('Branch subsets stay editable and compact paths retain the rest under the node limit',()=>{
  const trace=traceStrokes(bitmap((x,y)=>y===40));
  trace.branches=Array.from({length:40},()=>trace.branches[0]);
  assert.equal(evaluateGraph(strokeGraph(trace,paper)).shapes.length,20);
  const selection=[30,2,4,11,9,19,29,1,7,3,5,8];
  const g=strokeGraph(trace,paper,selection,true);
  assert.equal(g.groups[0].id,'branch31');
  assert.equal(g.groups.at(-1).id,'rest');
  assert.equal(evaluateGraph(g).shapes.length,40);
  assert.throws(()=>strokeGraph(trace,paper,[...selection,6],true),/12本/);
  assert.throws(()=>strokeGraph(trace,paper,[3,3]),/選んで/);
  g.nodes.find(n=>n.type==='numberList').samples=[-1,3];
  assert.throws(()=>evaluateGraph(g),/幅/);
  g.nodes.find(n=>n.type==='colorList').samples=['#000000','url(x)'];
  assert.throws(()=>parseGraph(JSON.stringify(g)),/標本/);
});
const center={x:0,y:0};
const sphere=run('sphereSurface',{...center,z:10,radius:10});
const top=run('sunLight',{elevation:90});
test('Front surface depth, normals and silhouettes use orthographic screen axes',()=>{
  const points=[center,{x:6,y:0},{x:12,y:0}],p={points,surface:sphere};
  assert.deepEqual(run('surfaceInside',p),[1,1,0]);
  assert.deepEqual(run('surfaceDepth',p),[20,18,10]);
  close(run('surfaceNormal',{...p,component:'x'})[1],.6);
  close(run('surfaceNormal',p)[1],.8);
  const [cone]=run('coneSurface',{...center,z:10,rx:12,ry:10,rz:8,angle:0});
  close(sampleSurface(cone,center).z,14);
  assert.ok(!sampleSurface(cone,{x:7,y:0}).inside);
  const [cylinder]=run('cylinderSurface',{...center,z:10,rx:12,ry:10,rz:8,angle:90});
  close(sampleSurface(cylinder,{x:4,y:0}).z,18);
  close(sampleSurface(cylinder,{x:0,y:12}).normal.y,1);
  const [fit]=run('fitSurface',{geometry:run('surfaceOutline',{surface:sphere}),depth:50});
  close(fit.rx,10);close(fit.ry,10);close(fit.rz,5);
});
test('Height grids interpolate nonuniform samples and use derivatives for lighting',()=>{
  const points=[center,{x:2,y:0},{x:5,y:0},{x:0,y:4},{x:2,y:4},{x:5,y:4}];
  const series=points.map(p=>p.x*2+p.y);
  const [s]=run('heightSurface',{points,series});
  const {normal,z}=sampleSurface(s,{x:3.5,y:2});
  close(z,9);close(normal.x,-2/Math.sqrt(6));close(normal.y,-1/Math.sqrt(6));
  assert.throws(()=>run('heightSurface',{points,series:[1,2]}),/個数/);
  assert.throws(()=>projectShadow(s,top[0],0),/格子/);
});
test('Directional and point lighting, specular, rim and cell thresholds',()=>{
  const p={points:[center,{x:8,y:0}],surface:sphere,light:top,ambient:0};
  const [a,b]=run('diffuseLight',p);
  close(a,1);close(b,.6);
  close(run('rimLight',p)[1],.16*.6);
  close(run('specularLight',{...p,gloss:2})[1],.36);
  close(run('diffuseLight',{...p,light:run('pointLight',{...center,z:30,range:10})})[0],.5);
  close(run('diffuseLight',{...p,light:run('sunLight',{elevation:-90})})[0],0);
  assert.deepEqual(run('cellTone',{series:[-.1,.15,.6,.82,1],steps:3,bias:.1}),[0,.5,.5,1,1]);
});
test('Moving a source moves the shadow in the opposite direction on the floor',()=>{
  for(const side of [1,-1]){
    const [light]=run('sunLight',{azimuth:side>0?0:180,elevation:45});
    const xs=projectShadow(sphere[0],light,0).map(p=>p.x);
    close((Math.max(...xs)+Math.min(...xs))/2,-side*10);
    const [spot]=run('pointLight',{x:side*25,y:0,z:35});
    const projection=projectShadow(sphere[0],spot,0);
    assert.ok(projection.some(p=>p.x*side<-20));
  }
  assert.throws(()=>projectShadow(sphere[0],top[0],2),/受け面/);
  assert.throws(()=>projectShadow(sphere[0],run('pointLight',{z:20})[0],0),/点光源/);
  assert.throws(()=>projectShadow(sphere[0],run('sunLight',{elevation:0})[0],0),/仰角/);
});
test('A single editable light controls both facial and hair shading on ordinary curves',()=>{
  const g=exampleGraph('litPortrait');
  const before=evaluateGraph(g).results;
  g.nodes.find(n=>n.id==='sun').values.azimuth=-130;
  const after=evaluateGraph(g).results;
  for(const id of ['faceLampPaint','hairLampPaint'])assert.notDeepEqual(before.get(id),after.get(id));
  assert.deepEqual(before.get('outline'),after.get('outline'));
  assert.ok(!g.nodes.some(n=>nodeTypes[n.type].output==='portrait'));
});
