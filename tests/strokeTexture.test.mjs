import test from 'node:test';
import assert from 'node:assert/strict';
import {createNode as N,nodeTypes,exampleGraph,evaluateGraph,linkNodes} from '../src/model/geometryNodes.js';
import {shape,pt,place} from '../src/model/nodes/kit.js';
import {bandAlphaOf,bandsOf,wrappers} from '../src/model/nodes/contours.js';
import {checkLayers,layerModes} from '../src/model/nodes/layers.js';

const run=(type,values)=>nodeTypes[type].run({...N(type,'test',0,0).values,...values});
const geometry=[shape([pt(0,0),pt(10,0),pt(100,0)],false)];
const square=run('rectangle',{x:0,y:0,w:40,h:40});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b);

test('Bundles interpolate spreads by distance and respect fixed endpoints and seeds',()=>{
  const strands=run('lineBundle',{geometry,copies:2,count:5,start:20,middle:40,end:0});
  assert.deepEqual(strands.map(s=>s.points.map(p=>+p.y.toFixed(8))),[[10,13.6,17.5,20,15,0],[-10,-13.6,-17.5,-20,-15,0]]);
  const params={geometry,count:11,amplitude:9,seed:5};
  const [a]=run('wobbleLine',params);
  assert.deepEqual(run('wobbleLine',params),[a]);
  assert.notDeepEqual(run('wobbleLine',{...params,seed:7}),[a]);
  assert.deepEqual(a.points[0],pt(0,0));assert.deepEqual(a.points.at(-1),pt(100,0));
  assert.notEqual(run('wobbleLine',{...params,ends:'free'})[0].points[0].y,0);
  assert.throws(()=>run('lineBundle',{geometry:square}),/開いた線/);
  assert.throws(()=>run('lineBundle',{geometry,count:512,copies:128}));
});
test('Dry ink seeds reproduce density and threshold cuts interpolate crossing positions',()=>{
  const density=run('dryInk',{seed:5,count:31});
  assert.deepEqual(density,run('dryInk',{seed:5,count:31}));
  assert.ok(density.every(a=>a>=0&&a<=1));
  assert.deepEqual(run('dryInk',{amount:0,count:3}),[1,1,1]);
  const runs=run('breakLine',{geometry,alpha:[1,0,1,0,1],threshold:.5});
  assert.deepEqual(runs.map(s=>[s.points[0].x,s.points.at(-1).x]),[[0,12.5],[37.5,62.5],[87.5,100]]);
  assert.throws(()=>run('breakLine',{geometry,alpha:[0,0]}),/しきい値/);
});
test('Ink color, opacity and pressure are sampled at a common set of distances',()=>{
  const params={geometry,alpha:[0,1,0],widths:[2,12],colors:['#ff0000','#0000ff'],opacity:40};
  const [s]=run('tintStroke',params);
  assert.deepEqual(bandAlphaOf(s),[0,.2,1,0]);
  assert.equal(bandsOf(s)[2],'#800080');assert.equal(s.opacity,.4);near(s.points[2].y,-3.5);
  const [copy]=place([s],pt(0,0),pt(20,-13),Math.PI/2);
  assert.deepEqual(bandAlphaOf(copy),bandAlphaOf(s));
  assert.deepEqual(bandAlphaOf(run('fadeStroke',{geometry,alpha:[-1,2],widths:[5]})[0]),[0,0,1]);
});
test('Palette insertion sorts, replaces and caps stops without mutating its input',()=>{
  const base=run('palette2',{alphaA:0,alphaB:100});
  let palette=run('insertStop',{palette:base,at:75,alpha:25,ink:'#ffffff'});
  assert.equal(base.length,2);
  assert.deepEqual(run('rampOpacity',{palette,series:[-.1,.375,.75,.875,2]}),[0,.125,.25,.625,1]);
  assert.deepEqual(run('stopOpacity',{palette,series:[1,0]}).map(s=>s.alpha),[1,.5,0]);
  for(let at=9;at;at--)palette=run('insertStop',{palette,at});
  assert.deepEqual(palette.map(s=>s.at),[0,.01,.02,.03,.04,.05,.06,.07,.08,.09,.75,1]);
  assert.equal(run('insertStop',{palette,at:75,ink:'#00ff00'})[10].color,'#00ff00');
  assert.throws(()=>run('insertStop',{palette,at:15}),/12/);
  assert.throws(()=>run('paletteFromColors',{colors:['#444444']}),/2〜12/);
});
test('New color modes preserve neutral colors and clamp out-of-gamut values',()=>{
  const blend=(mode,a,b)=>run('blendColor',{a,b,amount:100,mode});
  assert.equal(Object.keys(nodeTypes.blendColor.fields.mode.options).length,17);
  assert.equal(Object.keys(layerModes).length,16);
  assert.equal(blend('dodge','#0080ff','#ffffff'),'#00ffff');
  assert.equal(blend('burn','#ff2288','#000000'),'#ff0000');
  assert.equal(blend('color','#777777','#ffffff'),'#777777');
  assert.equal(blend('luminosity','#ff0000','#ffffff'),'#ffffff');
  assert.equal(blend('hardLight','#4080cc','#803153'),blend('overlay','#803153','#4080cc'));
  for(const mode of ['softLight','hue','saturation','color','luminosity']){
    for(const b of ['#000000','#808080','#ffffff','#ee00ff']){
      assert.match(blend(mode,'#12ff38',b),/^#[\da-f]{6}$/);
    }
  }
});
test('Mask branches are immutable, type checked, bounded and transform with their artwork',()=>{
  const alpha=run('alphaMask',{geometry:square});
  let mask=run('blurMask',{mask:alpha,sigma:4});
  assert.equal(alpha.length,1);
  const maskedLine=run('applyMask',{geometry,mask});
  const [stroke]=run('fadeStroke',{geometry:maskedLine,widths:[4],alpha:[1,0]});
  assert.equal(stroke[wrappers][0].mask,mask);
  const applied=run('applyMask',{geometry:[...square,...square],mask});
  assert.equal(square[0][wrappers],undefined);
  const moved=place(applied,pt(0,0),pt(10,20),0);
  const frame=moved[0][wrappers][0];
  assert.equal(frame,moved[1][wrappers][0]);
  assert.deepEqual(frame.mask[0].geometry[0].points,moved[0].points);
  assert.throws(()=>run('alphaMask',{geometry:applied}),/素材/);
  for(let i=1;i<12;i++)mask=run('invertMask',{mask});
  assert.throws(()=>run('invertMask',{mask}),/12/);
  const big=run('applyMask',{geometry:square,mask:run('alphaMask',{geometry:Array(1024).fill(square[0])})});
  assert.throws(()=>checkLayers(Array(20).fill([...big,...square]).flat()),/多すぎ/);
  const graph=exampleGraph('inkVeil',{x:0,y:0,width:480,height:360});
  assert.ok(evaluateGraph(graph).shapes.length);
  assert.throws(()=>linkNodes(graph,'disc','crescent','mask'));
});
