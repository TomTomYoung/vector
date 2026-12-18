import test from 'node:test';
import assert from 'node:assert/strict';
import {exampleGraph,evaluateGraph,evaluateNode,createNode,parseGraph,graphLimits} from '../src/model/geometryNodes.js';
import {maskOf,vectorPath,ringsOf,wrappers} from '../src/model/nodes/contours.js';
import {principalAngle} from '../src/model/nodes/drawing.js';
import {layerGraph} from '../src/model/nodes/layerGraph.js';
import {traceImage} from '../src/model/nodes/trace.js';
const paper={x:40,y:10,width:600,height:400};
function bitmap(w,h,color){
  const data=new Uint8ClampedArray(4*w*h);
  for(let i=0;i<w*h;i++)data.set(color(i%w,Math.floor(i/w)),i*4);
  return {data,width:w,height:h};
}
const black=[0,0,0,255],red=[255,0,0,255],clear=[0,0,0,0];
const exact={colors:4,minArea:1,tolerance:0};

test('A complete drawing uses generic geometry alone, including mirrors, two clipped irises and editable curves',()=>{
  const graph=exampleGraph('blueInk');
  assert.ok(graph.nodes.length>50);
  assert.ok(!graph.nodes.some(n=>['portrait','face','eyes','hairBack','bangs','costume','singleEye','hairLock','snapshot','pathLayer'].includes(n.type)));
  const {results,shapes}=evaluateGraph(parseGraph(JSON.stringify(graph)));
  assert.equal(results.size,graph.nodes.length);
  assert.equal(new Set(shapes.map(s=>maskOf(s.points)).filter(Boolean)).size,2);
  const before=vectorPath(results.get('rim')[0].points);
  graph.nodes.find(n=>n.id==='upper').values.y2+=24;
  assert.notEqual(vectorPath(evaluateNode(graph,'rim')[0].points),before);
  assert.equal(results.get('lightLines').length,48);
  assert.ok(results.get('lightSlice').every(s=>vectorPath(s.points).includes('C')));
});
test('Evening portrait is self-contained, with a shared light, masked gaze and linked scarf colors',()=>{
  const graph=parseGraph(JSON.stringify(exampleGraph('portrait2',paper)));
  const node=id=>graph.nodes.find(n=>n.id===id);
  const group=id=>graph.groups.find(g=>g.id===id);
  assert.ok(!graph.nodes.some(n=>['portrait','face','eyes','hairBack','bangs','costume','singleEye','hairLock','snapshot','pathLayer'].includes(n.type)));
  assert.ok(group('faceGroup').members.includes('eyesGroup'));
  assert.ok(group('eyesGroup').members.includes('irisGroup'));
  const {results:before}=evaluateGraph(graph);
  assert.equal(before.size,graph.nodes.length);
  node('look').values.value=-5;
  node('amber').values.ink='#24aea7';
  node('red').values.ink='#4844aa';
  node('sun').values.azimuth=-20;
  const {results:after}=evaluateGraph(graph);
  for(const id of ['edges','jaw','crownLight','skin'])assert.notDeepEqual(before.get(id),after.get(id),id);
  for(const id of ['tailDye','fleece'])assert.equal(after.get(id)[0].fill.stops[1].color,'#4844aa');
  for(const i of [0,1]){
    const eye=after.get('gaze')[i];
    assert.equal(eye.fill.stops[1].color,'#24aea7');
    assert.ok(Math.abs(eye.points[0].x-before.get('gaze')[i].points[0].x+5)<1e-6);
  }
  assert.deepEqual(after.get('whites'),before.get('whites'));
  assert.equal(node('pupilWindow').inputs.mask,'eyeMask');
});
test('Portrait 2 v2 keeps its square tracing frame, independent shapes and editable lighting and tones',()=>{
  const make=(x,y,width,height)=>exampleGraph('portrait2v2',{x,y,width,height});
  const raw=make(0,0,366,366);
  const graph=parseGraph(JSON.stringify(raw));
  const node=id=>graph.nodes.find(n=>n.id===id);
  const allowed=new Set(['sunLight','palette3','solidColor','value','hatch','layerStrength','penPaths',
    'shadedFill','compose','join','fitSurface','shadeSurface','litStroke','glow','clipInside','strokeProfile',
    'transform','alphaMask','applyMask','paletteFill','colorWash','output']);
  assert.ok(graph.nodes.every(n=>allowed.has(n.type)));
  assert.ok(!JSON.stringify(raw).includes('data:'));
  const before=evaluateGraph(graph).results;
  assert.equal(before.size,graph.nodes.length);
  assert.deepEqual(node('cap').strokes[0].slice(0,2),[220,28]);
  assert.deepEqual(node('pupils').strokes.map(p=>p.slice(0,2)),[[130.2,202],[224.4,222]]);
  for(const frame of [make(-83,20,898,732),make(0,-63,732,898)]){
    for(const n of frame.nodes.filter(n=>n.strokes)){
      const expected=node(n.id).strokes.map(path=>path.map((v,i)=>2*v+(i%2?20:0)));
      // Both frames round controls to five decimals after scaling.
      assert.deepEqual(n.strokes.map(p=>p.length),expected.map(p=>p.length));
      n.strokes.forEach((p,j)=>p.forEach((v,i)=>assert.ok(Math.abs(v-expected[j][i])<1.51e-5,n.id)));
    }
  }
  node('screen').values.value=0;
  node('sun').values.azimuth=-150;
  node('look').values.value=4;
  const after=evaluateGraph(graph).results;
  for(const id of ['hairTone','neckTone','fabricTone']){
    assert.equal(before.get(id)[0][wrappers][0].opacity,.26,id);
    assert.equal(after.get(id)[0][wrappers][0].opacity,0,id);
  }
  for(const id of ['shine','filaments','round','jaw'])assert.notDeepEqual(after.get(id),before.get(id),id);
  for(const id of ['white','cap','face','smile'])assert.deepEqual(after.get(id),before.get(id),id);
  for(const i of [0,1])assert.equal(after.get('gaze')[i].points[0].x,before.get('gaze')[i].points[0].x+4);
});
test('Paired cubic curves remain exact and clipping does not modify the unclipped branch',()=>{
  const g=exampleGraph('irisStudy');
  const {results}=evaluateGraph(g);
  assert.equal(vectorPath(results.get('rim')[0].points).match(/C/g).length,2);
  assert.ok(results.get('window').every(s=>maskOf(s.points)===results.get('rim')[0].points));
  assert.ok(results.get('reflections').every(s=>!maskOf(s.points)));
  g.nodes.find(n=>n.id==='window').inputs.b='upper';
  assert.throws(()=>evaluateGraph(g),/閉じた/);
});
test('Rings and holes survive tracing, graph interchange and affine transforms',()=>{
  const image=bitmap(20,20,(x,y)=>x>=5&&x<15&&y>=5&&y<15?clear:red);
  const trace=traceImage(image,exact);
  assert.equal(trace.layers.length,1);assert.equal(trace.layers[0].paths.length,2);
  assert.equal(trace.layers[0].ink,'#ff0000');
  const graph=layerGraph(trace,paper);
  const data=JSON.stringify(graph);
  assert.ok(!data.includes('data:')&&!data.includes('image')&&!data.includes('pixels'));
  graph.nodes.at(-1).inputs.geometry='rotation';
  graph.nodes.push(createNode('transform','rotation',0,0,{angle:23},{geometry:'color1'}));
  const s=evaluateGraph(parseGraph(JSON.stringify(graph))).shapes[0];
  assert.deepEqual(ringsOf(s.points).sizes,[4,4]);
});
test('Diagonal pixel contact gives distinct contours and preserves alpha',()=>{
  const trace=traceImage(bitmap(2,2,(x,y)=>x===y?[12,110,164,128]:clear),exact);
  assert.equal(trace.layers[0].paths.length,2);
  assert.equal(trace.layers[0].opacity,50.2);
  assert.equal(trace.count,8);
});
test('Small random swatches yield deterministic, consistently wound boundaries without losing pixels',()=>{
  for(let k=1;k<10;k++){
    const pixels=bitmap(13,11,(x,y)=>[red,black,clear][(x*x+x*k+3*y*y+y+x*y)%3]);
    const trace=traceImage(pixels,exact);
    assert.deepEqual(trace,traceImage(pixels,exact));
    for(const layer of trace.layers){
      let twiceArea=0;
      for(const r of layer.paths)for(let i=0,j=r.length-2;i<r.length;j=i,i+=2)twiceArea+=r[j]*r[i+1]-r[j+1]*r[i];
      assert.equal(twiceArea/2,layer.area);
    }
  }
});
test('42 independent layers can be rewired and edited without image data',()=>{
  const paths=[[0,0,9,0,9,9,0,9]];
  const layers=Array.from({length:42},()=>({paths,ink:'#123456',opacity:100}));
  const g=layerGraph({width:10,height:10,layers,epsilon:0},paper);
  g.nodes[1].values.ink='#ffffff';
  const a=evaluateGraph(g);
  assert.equal(a.shapes.length,42);
  assert.equal(a.shapes[1].fill,'#ffffff');
  assert.equal(a.results.size,g.nodes.length);
});
test('Principal angle is determined by the area and independent of edge sampling and traversal',()=>{
  const poly=[[0,0],[1,0],[2,0],[8,0],[8,2],[0,2]].map(([x,y])=>({x:10+(x-y),y:10+(x+y)}));
  assert.ok(Math.abs(principalAngle(poly)-45)<1e-8);
  assert.ok(Math.abs(principalAngle(poly.reverse())-45)<1e-8);
  assert.equal(principalAngle([{x:1,y:1},{x:3,y:3},{x:5,y:5}]),null);
});
test('Tracing refuses unbounded images, empty images and untrusted paths in disconnected nodes',()=>{
  assert.throws(()=>traceImage(bitmap(3,3,()=>clear)),/表示/);
  assert.throws(()=>traceImage({width:5000,height:2000}),/サイズ/);
  const g=exampleGraph('empty');
  const path=createNode('pathLayer','extra',0,0);
  g.nodes.push(path);
  path.loops=[[1,2,3,4,5,'url(#x)']];
  assert.throws(()=>parseGraph(JSON.stringify(g)),/座標/);
  g.nodes[1]=createNode('penPaths','extra',0,0);g.nodes[1].strokes=[[0,0,1,1]];
  assert.throws(()=>parseGraph(JSON.stringify(g)),/始点/);
  assert.throws(()=>parseGraph(' '.repeat(graphLimits.bytes+1)),/保存/);
});
