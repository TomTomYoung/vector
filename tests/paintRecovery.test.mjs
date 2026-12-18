import test from 'node:test';
import assert from 'node:assert/strict';
import {createNode,nodeTypes,exampleGraph,evaluateGraph,parseGraph} from '../src/model/geometryNodes.js';
import {bandsOf,bandAlphaOf,wrappers} from '../src/model/nodes/contours.js';
import {tracePaint} from '../src/model/nodes/paintTrace.js';
import {paintGraph} from '../src/model/nodes/paintGraph.js';
import {traceStrokes} from '../src/model/nodes/inkSkeleton.js';
import {strokeGraph} from '../src/model/nodes/strokeGraph.js';

const run=(type,p)=>nodeTypes[type].run({...createNode(type,'probe',0,0).values,...p});
const close=(a,b,epsilon=1e-6)=>assert.ok(Math.abs(a-b)<epsilon,a+' ≠ '+b);
const paper={x:-240,y:81,width:600,height:480};
const geometry=run('line',{x1:-10,y1:0,x2:10,y2:0});
const surface=run('sphereSurface',{x:0,y:0,z:10,radius:10});
const light=run('sunLight',{azimuth:0,elevation:0});
const sample={geometry,surface,light,count:3};
function image(fn,w=100,h=64){
  const data=new Uint8ClampedArray(w*h*4);
  for(let i=0;i<w*h;i++){
    const [r,g,b,a=255]=fn(i%w,Math.floor(i/w));
    data.set([r,g,b,a],i*4);
  }
  return {width:w,height:h,data};
}
test('Light and depth are sampled at arc-length positions, including the endpoints',()=>{
  assert.deepEqual(run('lightAlong',sample),[0,0,1]);
  assert.deepEqual(run('depthAlong',sample),[10,20,10]);
  assert.deepEqual(run('slopeAlong',sample),[1,0,1]);
  assert.deepEqual(run('rimAlong',sample),[0,0,1]);
  const top=run('sunLight',{elevation:90});
  close(run('glintAlong',{...sample,light:top})[1],1);
  const above=run('sunLight',{azimuth:-90,elevation:0});
  close(run('edgeAlong',{...sample,light:above})[1],1);
  close(run('edgeAlong',{...sample,light:above,side:'reverse'})[1],0);
  assert.throws(()=>run('depthAlong',{...sample,geometry:[...geometry,...geometry]}),/1本/);
});
test('A lit outline closes without a seam and preserves original multi-stroke order',()=>{
  const shape=run('surfaceOutline',{surface});
  const [a,b]=run('litStroke',{...sample,geometry:[...shape,...geometry],count:65,shadow:4,bright:1});
  assert.equal(bandsOf(a)[0],bandsOf(a).at(-1));
  const first=a.points[0],end=a.points[a.points.length/2-1];
  close(first.x,end.x);close(first.y,end.y);
  const n=b.points.length/2;
  close(Math.abs(b.points[0].y-b.points.at(-1).y),4);
  close(Math.abs(b.points[n-1].y-b.points[n].y),1);
  assert.ok(bandAlphaOf(b)[0]>bandAlphaOf(b).at(-1));
  assert.throws(()=>run('litStroke',{...sample,geometry:Array(8).fill(shape[0]),count:513}),/上限/);
});
test('Profile arithmetic preserves ends, resamples dissimilar lengths and clamps light',()=>{
  assert.deepEqual(run('lightResponse',{source:[-1,.5,3],dark:8,bright:0,gamma:2}),[8,6,0]);
  assert.deepEqual(run('pressureMod',{series:[3,2,7],weight:[1,3]}),[3,4,21]);
  assert.deepEqual(run('tintByLight',{colors:['#000000','#222222'],source:[0,.5,1],ink:'#ffffff',amount:100}),
    ['#000000','#888888','#ffffff']);
});
test('Relighting a traced line preserves widths and saved samples when neutral',()=>{
  const ink=traceStrokes(image((x,y)=>Math.abs(y-32)<4?[30,50,70]:[0,0,0,0]));
  const g=strokeGraph(ink,paper,[0],false,true);
  const n=g.nodes.find(n=>n.type==='relightStroke');
  assert.equal(n.inputs.light,'sun');
  const control=g.nodes.find(control=>control.id===n.inputs.left),samples=control.samples.slice();
  Object.assign(n.values,{shadow:1,bright:1,litAlpha:100,tint:0});
  const before=evaluateGraph(g).shapes[0];
  assert.deepEqual(before.points,evaluateGraph(strokeGraph(ink,paper)).shapes[0].points);
  n.values.shadow=2;n.values.bright=.5;
  assert.notDeepEqual(evaluateGraph(g).shapes[0].points,before.points);
  assert.deepEqual(control.samples,samples);
  const many={...ink,branches:Array(20).fill(ink.branches[0])};
  assert.throws(()=>strokeGraph(many,paper,Array.from({length:20},(_,i)=>i),false,true),/19本/);
});
test('One sun changes the face, both hair contours and the painted fill',()=>{
  const g=exampleGraph('relitPortrait'),before=evaluateGraph(g).results;
  g.nodes.find(n=>n.id==='sun').values.azimuth=-144;
  const after=evaluateGraph(g).results;
  for(const id of ['skinEdgeLine','hairEdgeLine','backEdgeLine','faceLampPaint','hairLampPaint'])
    assert.notDeepEqual(before.get(id),after.get(id),id);
  assert.deepEqual(before.get('outline'),after.get('outline'));
  assert.ok(!g.nodes.some(n=>nodeTypes[n.type].output==='portrait'));
});
test('Inverse compositing handles saturated channels, impossible values and flat alpha fits',()=>{
  const base='#6080aa';
  for(const [type,mode,target] of [['recoverMultiply','multiply','#304055'],['recoverScreen','screen','#a2e6ff']]){
    const tone=run(type,{base,target});
    assert.equal(run('blendError',{base,target,tone,mode}),0);
  }
  assert.equal(run('recoverMultiply',{base:'#000000',target:'#ffffff'}),'#ffffff');
  assert.equal(run('recoverScreen',{base:'#ffffff',target:'#000000'}),'#000000');
  close(run('recoverOpacity',{base:'#000000',target:'#808080',tone:'#ffffff',mode:'normal'}),12800/255);
  assert.equal(run('recoverOpacity',{base,target:base,tone:base,mode:'normal'}),0);
  assert.equal(run('matchTint',{base:'#123456',target:'#133356',ink:'#556677'}),'#566577');
});
test('Recovers one ramp across multiple hues and avoids flat-color stair steps',()=>{
  const t=tracePaint(image(x=>[2*x+15,x+50,220-x]));
  assert.equal(t.materials.length,1);
  assert.deepEqual(t.materials[0].gradient,{angle:0,r:200,g:100,b:-100});
  assert.equal(t.materials[0].layers.length,0);
  const g=paintGraph(t,paper);
  const [fill]=evaluateGraph(g).shapes;
  assert.equal(fill.fill.type,'linear');
  g.nodes[0].values.ink='#8090a0';
  g.nodes.find(n=>n.type==='slopeFill').values.amount=0;
  assert.ok(evaluateGraph(g).shapes[0].fill.stops.every(s=>s.color==='#8090a0'));
  const vertical=tracePaint(image((x,y)=>[30+y,50+y,70+y],1,100),{materials:1});
  close(vertical.materials[0].gradient.angle,90);
});
test('Diffuse base plus shadow and highlight yields independent rewritable layers',()=>{
  const pixels=image(x=>x<16?[45,25,35]:x>80?[250,230,225]:[185,125,145]);
  const trace=tracePaint(pixels,{materials:1});
  const [m]=trace.materials;
  assert.equal(m.ink,'#b97d91');assert.equal(m.gradient,null);
  assert.deepEqual(m.layers.map(l=>l.mode),['multiply','screen']);
  const g=paintGraph(trace,paper),saved=JSON.stringify(g);
  assert.ok(!saved.includes('data:')&&!saved.includes('bitmap'));
  const {shapes}=evaluateGraph(parseGraph(saved));
  assert.equal(shapes.length,3);
  assert.ok(shapes[1][wrappers].some(f=>f.blend==='multiply'));
  assert.ok(shapes[2][wrappers].some(f=>f.blend==='screen'));
  g.nodes[0].values.ink='#224466';
  assert.equal(evaluateGraph(g).shapes[0].fill,'#224466');
  assert.deepEqual(tracePaint(pixels,{materials:1}),trace);
});
test('Transparent holes survive and material opacity is applied once after blending',()=>{
  const t=tracePaint(image((x,y)=>x>35&&x<60&&y>25&&y<45?[0,0,0,0]:[51,86,145,128]));
  const g=paintGraph(t,paper);
  assert.equal(g.nodes.find(n=>n.type==='pathLayer').loops.length,2);
  const shape=evaluateGraph(g).shapes[0];
  close(shape[wrappers][0].opacity,128/255,.00001);
  assert.equal(shape.opacity,1);
});
test('Paint tracing rejects empty images and out-of-range budgets before graph creation',()=>{
  const empty=image(()=>[0,0,0,0]);
  assert.throws(()=>tracePaint(empty),/表示できる色/);
  for(const opts of [{materials:9},{depth:4},{minArea:-1},{tolerance:0}])assert.throws(()=>tracePaint(empty,opts),/推定条件/);
});
