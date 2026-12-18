import test from 'node:test';
import assert from 'node:assert/strict';
import {createNode as N,exampleGraph,evaluateGraph,evaluateNode,nodeTypes,linkNodes,parseGraph} from '../src/model/geometryNodes.js';
import {bandsOf,maskOf,withMask} from '../src/model/nodes/contours.js';
import {shape,pt,place} from '../src/model/nodes/kit.js';

const run=(type,values={})=>nodeTypes[type].run({...N(type,'t',0,0).values,...values});
const path=(...ps)=>[shape(ps.map(([x,y])=>pt(x,y)),false)];
const geometry=path([0,0],[100,0]);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b);

test('Color conversion handles hue wrap, gray, clamping and RGB components',()=>{
  for(const ink of ['#1035ad','#8e8e8e','#000000','#ff7f00','#228833','#008aff','#ff00fa']){
    const component=channel=>run('colorChannel',{channel,ink});
    assert.equal(run('rgbColor',{r:component('r'),g:component('g'),b:component('b')}),ink);
    assert.equal(run('hsvColor',{h:component('h'),s:component('s'),v:component('v')}),ink);
  }
  assert.equal(run('hsvColor',{h:-120,s:100,v:100}),'#0000ff');
  assert.equal(run('adjustColor',{ink:'#ff0000',h:180,s:0,v:0}),'#00ffff');
  assert.equal(run('adjustColor',{ink:'#111111',v:-100}),'#000000');
  near(run('colorDistance',{a:'#000000',b:'#030400'}),5);
});
test('Color blend modes preserve the bottom color at zero intensity',()=>{
  const a='#aa0099',b='#00ff33';
  for(const mode of Object.keys(nodeTypes.blendColor.fields.mode.options)){
    assert.equal(run('blendColor',{a,b,amount:0,mode}),a);
  }
  assert.equal(run('blendColor',{a,b,amount:100,mode:'add'}),'#aaffcc');
  assert.equal(run('blendColor',{a,b:'#ffffff',amount:100,mode:'multiply'}),a);
  assert.equal(run('blendColor',{a,b:'#ffffff',amount:100,mode:'screen'}),'#ffffff');
});
test('A palette has a movable stop, a bounded domain and ordered color samples',()=>{
  const palette=run('palette3',{start:'#000000',middle:'#ff0000',end:'#ffffff',at:20});
  const colors=run('rampColors',{palette,series:[-1,.1,.2,.8,2]});
  assert.deepEqual(colors,['#000000','#800000','#ff0000','#ffbfbf','#ffffff']);
  assert.equal(run('rampColor',{palette,t:.2}),'#ff0000');
  assert.equal(run('colorAt',{colors,index:2}),'#800000');
  assert.throws(()=>run('colorAt',{colors,index:6}),/番号/);
  const repeated=run('applyColors',{geometry:Array(6).fill(geometry[0]),colors,target:'stroke'});
  assert.equal(repeated[5].stroke,colors[0]);
  assert.equal(geometry[0].stroke,'#126a80');
});
test('Line stations use traveled length, clockwise angles, signed curvature and reject degenerate paths',()=>{
  const bend=path([0,0],[1,0],[1,3]);
  assert.deepEqual(run('linePosition',{geometry:bend,mode:'vertices'}),[0,.25,1]);
  assert.deepEqual(run('linePosition',{geometry:bend,count:3,mode:'length'}),[0,2,4]);
  assert.deepEqual(run('lineAngle',{geometry,count:3,mode:'left'}),[-90,-90,-90]);
  assert.deepEqual(run('lineCurvature',{geometry,count:3}),[0,0,0]);
  near(run('lineCurvature',{geometry:bend,count:5})[1],Math.SQRT2);
  near(run('lineCurvature',{geometry:path([0,0],[1,0],[1,-1]),count:3})[1],-Math.SQRT2);
  assert.throws(()=>run('linePosition',{geometry:path([0,0],[0,0])}),/長さ/);
  assert.throws(()=>run('lineAngle',{geometry:geometry.concat(geometry)}),/1本/);
});
test('Multiple peaks on a two-point line, unilateral pressure, and a fixed baseline',()=>{
  const widths=[0,20,10,30,0];
  const points=run('variableStroke',{geometry,widths})[0].points;
  assert.deepEqual(points.slice(0,5).map(v=>v.y),[0,-10,-5,-15,0]);
  const side=run('sideStroke',{geometry,left:widths,right:[0]})[0].points;
  assert.deepEqual(side.slice(5).map(p=>p.y),[0,0,0,0,0]);
  const shifted=run('shiftLine',{geometry,offsets:[0,5,0]})[0].points;
  assert.deepEqual(shifted,[pt(0,0),pt(50,-5),pt(100,0)]);
  assert.deepEqual(run('pressure',{count:5,middle:20,peak:50,rise:2,fall:1}),[0,5,20,10,0]);
  assert.throws(()=>run('variableStroke',{geometry,widths:[0,-1]}),/幅/);
  assert.throws(()=>run('variableStroke',{geometry:[{...geometry[0],closed:true}],widths}),/開いた/);
  assert.throws(()=>run('colorStroke',{geometry,widths,colors:Array(2100).fill('#ffffff')}),/上限/);
});
test('The color ribbon keeps one silhouette, its mask and station colors after transforms',()=>{
  const clip=[pt(0,0),pt(100,0),pt(0,100)];
  const source=[{...geometry[0],points:withMask(geometry[0].points,clip)}];
  const colors=['#ff0000','#00ff00','#0000ff'];
  const [out]=run('colorStroke',{geometry:source,widths:[1,3],colors,opacity:42});
  assert.equal(out.opacity,.42);
  assert.equal(maskOf(out.points),clip);
  assert.deepEqual(bandsOf(out),colors);
  assert.deepEqual(bandsOf(place([out],pt(0,0),pt(1,1),Math.PI)[0]),colors);
  assert.equal(bandsOf({...out,fill:'#112233'}),null);
});
test('Color fields accept shared inputs, reject mistyped links and retain local fallback',()=>{
  const g=exampleGraph('inkEye');
  const linked=linkNodes(g,'base','brow','ink');
  const base=linked.nodes.find(n=>n.id==='base');
  base.values.ink='#8653de';
  const {results}=evaluateGraph(parseGraph(JSON.stringify(linked)));
  assert.equal(results.get('brow')[0].fill,base.values.ink);
  assert.equal(results.get('ramp')[1].color,base.values.ink);
  assert.equal(evaluateNode(linkNodes(linked,null,'brow','ink'),'brow')[0].fill,'#20375e');
  assert.throws(()=>linkNodes(g,'ramp','brow','ink'),/同じ色/);
  assert.throws(()=>linkNodes(g,'shade','base','ink'),/循環/);
  base.values.ink='url(#id)';
  assert.throws(()=>parseGraph(JSON.stringify(linked)),/確認/);
});
