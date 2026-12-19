import test from 'node:test';
import assert from 'node:assert/strict';
import {exampleGraph,nodeTypes,createNode,evaluateGraph,parseGraph,frameEvaluator,linkNodes} from '../src/model/geometryNodes.js';
import {wrappers,segmentsOf} from '../src/model/nodes/contours.js';
import {beats} from '../src/model/nodes/boxingStudy.js';

const node=(type,params={})=>{
  const n=createNode(type,'sample',0,0);
  return nodeTypes[type].run({...n.values,...params},n);
};
const frame=(x=0,y=0,z=0,yaw=0)=>node('frame3D',{x,y,z,yaw});
const view=(params={},f=frame())=>node('project3D',{frame:f,camera:node('orbitCamera',{target:frame(),...params})});
const near=(a,b,e=1e-7)=>assert.ok(Math.abs(a-b)<e,a+' != '+b);
const distance=(a,b)=>Math.hypot(...a.origin.map((v,i)=>v-b.origin[i]));

test('Local rotations compose, parallel and perspective cameras see different local rays',()=>{
  const child=node('local3D',{parent:frame(2,3,4,90),z:18,yaw:45});
  near(child[0].origin[0],20);near(child[0].origin[2],4);
  const p=view({mode:'parallel',yaw:100},child)[0];near(p.yaw,-35);near(p.scale,1);
  const q=view({distance:100,zoom:2,height:100,resolution:300},frame(12,3,50))[0];
  near(q.scale,4);near(q.x,448);near(q.y,312);near(q.pixels,12);near(q.depth,50);
  assert.throws(()=>view({distance:10},frame(0,0,10)),/カメラ/);
  for(const pitch of [90,-90])near(view({pitch})[0].pitch,pitch);
});
test('3D IK clamps at both radii and resolves coincident and collinear targets',()=>{
  for(const [d,a,b] of [[0,3,3],[0,3,6],[4,3,5],[11,3,5],[9,8,1]]){
    const p={base:frame(),target:frame(0,d),first:a,second:b};
    const [joint]=node('joint3D',p),[end]=node('joint3D',{...p,part:'end'});
    near(distance(p.base[0],joint),a);near(distance(joint,end),b);
    near(distance(p.base[0],end),Math.min(a+b,Math.max(Math.abs(a-b),d)));
  }
});
test('Every pose in both examples round-trips. Viewpoint does not feed back into the bones',()=>{
  for(const name of ['orbitArm','orbitBoxing']){
    const g=exampleGraph(name),raw=JSON.stringify(g);
    const first=evaluateGraph(g);
    assert.equal(first.results.size,g.nodes.length);
    assert.deepEqual(evaluateGraph(parseGraph(raw)).shapes,first.shapes);
    assert(!g.nodes.some(n=>['portrait','snapshot','pathLayer'].includes(n.type)));
    assert.throws(()=>linkNodes(g,'lens','center','x'),/同じ色/);
    const solver=frameEvaluator(g),ids=name==='orbitArm'?['link']:['lead','rear'];
    for(const [time] of beats){
      const {results}=solver({time});
      for(const id of ids){
        const value=part=>results.get(id+part)[0];
        near(distance(value('Base'),value('Joint')),145);
        near(distance(value('Tip'),value('Joint')),127);
      }
    }
    const az=g.nodes.find(n=>n.id==='azimuth');
    az.values.value=0;
    const front=evaluateGraph(g);
    az.values.value=180;
    const back=evaluateGraph(g);
    for(const n of g.nodes)if(nodeTypes[n.type].output==='frame3')
      assert.deepEqual(front.results.get(n.id),back.results.get(n.id));
    assert.notDeepEqual(front.shapes,back.shapes);
    az.values.value=360;
    assert.deepEqual(evaluateGraph(g).shapes,front.shapes);
  }
});
test('Cyclic keys bridge the seam, keep cubic handles and increase sampling with pixel density',()=>{
  const key=x=>{
    const n=createNode('penPaths','curve',0,0);
    n.strokes[0][2]+=x;return nodeTypes.penPaths.run(n.values,n);
  };
  const first=node('viewPair',{first:-75,second:45,a:key(0),b:key(260)});
  const keys=node('viewAdd',{keys:first,geometry:key(110),angle:125});
  const at=(yaw,resolution=900)=>({keys,axis:'cycle',view:view({yaw,resolution})});
  const sample=x=>node('viewSample',x)[0].points;
  const seamA=sample(at(179.9999)),seamB=sample(at(-179.9999));
  near(segmentsOf(seamA)[0][0].x,segmentsOf(seamB)[0][0].x,.001);
  assert.deepEqual(sample(at(45)),keys[1].geometry[0].points);
  assert(node('viewDivisions',at(32,4320))>node('viewDivisions',at(32,240)));
  assert.throws(()=>node('viewAdd',{keys,angle:125,geometry:key(1)}),/角度/);
  assert.throws(()=>node('viewPair',{a:key(0),b:node('rectangle')}),/輪郭/);
  assert.throws(()=>sample({...at(0),keys:node('viewPair',{a:key(0),b:key(1),second:360})}),/一周/);
  const g=exampleGraph('orbitBoxing');
  const angle=g.nodes.find(n=>n.id==='turn');
  const f=evaluateGraph(g).results;
  angle.values.value=55;
  const r=evaluateGraph(g).results;
  assert.notDeepEqual(f.get('features'),r.get('features'));
  assert.deepEqual(f.get('leadTipView'),r.get('leadTipView'));
});
test('Depth sorting preserves entire runs, independent of number of strokes in a layer',()=>{
  const art=[...node('ellipse'),...node('rectangle')];
  const front=node('pinView',{view:view({},frame(0,0,37)),geometry:art});
  const back=node('pinView',{view:view({},frame(0,0,-14)),geometry:art});
  const sorted=node('depthOrder',{geometry:[...front,...back]});
  assert.deepEqual(sorted.map(s=>s[wrappers][0].depth),[-14,-14,37,37]);
  assert.equal(sorted[0][wrappers][0],sorted[1][wrappers][0]);
  assert.deepEqual(node('viewSwitch',{axis:'cycle',from:150,to:-150,a:front,b:back,view:view({yaw:-169})}),front);
});

test('Standard portrait registers the pencilled chin, both eyes and flyaway tips on a 366 unit crop',()=>{
  const g=exampleGraph('orbitTrace',{x:0,y:0,width:366,height:366});
  const {results}=evaluateGraph(g),sheet=results.get('sheet20');
  assert.equal(results.get('headView')[0].yaw,20);
  assert.deepEqual(results.get('features'),sheet);
  // Independent reference locations in the source crop, in pixels. Follow
  // the actual SVG parent matrices so an incorrect center or roll also fails.
  const landmarks=[
    ['d20p4',0,152,325],['d20p4',8,248,286],
    ['d20p18',0,145,218],['d20p18',4,98,195],
    ['d20p29',0,199,231],['d20p29',4,258,230],
    ['d20p70',0,219,31],['d20p70',4,123,41]
  ];
  const transforms=results.get('headInk')[0][wrappers].map(w=>w.matrix).reverse();
  for(const [id,i,x,y] of landmarks){
    const source=results.get(id)[0],path=results.get('headInk').find(s=>s.points===source.points);
    assert(path,id+' should reach the final drawing');
    const p=transforms.reduce(({x,y},[a,b,c,d,e,f])=>({x:a*x+c*y+e,y:b*x+d*y+f}),path.points[i]);
    assert(Math.hypot(x-p.x,y-p.y)<.02,id+' anchor '+i+' at '+p.x+','+p.y);
  }
});
test('A slider reuses all fourteen source drawings, changes the nape beyond 116° and closes the turn',()=>{
  for(const name of ['orbitTrace','orbitBoxing2']){
    const g=exampleGraph(name);
    assert(!g.nodes.some(n=>['portrait','snapshot','pathLayer','bangs'].includes(n.type)));
    assert(Buffer.byteLength(JSON.stringify(g))<1024000);
    const frame=frameEvaluator(g),at=a=>frame({sliders:new Map([['azimuth',a]])}).results;
    const reference=frame().results,front=at(0),side=at(90),rear=at(125),back=at(180);
    assert.deepEqual(front.get('faces13').map(k=>k.angle),[0,20,38,66,90,114,145,180,215,246,270,294,322,340]);
    assert.equal(front.get('faces13'),side.get('faces13'));
    assert.notDeepEqual(front.get('features'),side.get('features'));
    assert.notDeepEqual(back.get('features'),rear.get('features'));
    assert.deepEqual(front.get('headInk'),at(360).get('headInk'));
    assert.deepEqual(reference.get('headInk'),frame().results.get('headInk'));
    assert.throws(()=>at(NaN));
    assert.deepEqual(frame().results.get('headInk'),reference.get('headInk'));
    for(const n of g.nodes.filter(n=>nodeTypes[n.type].output==='frame3'))
      assert.deepEqual(side.get(n.id),rear.get(n.id));
  }
});

test('The projected contours and handles stay continuous across both front and back',()=>{
  // The exact 0/360 comparison alone misses a reflection at the boundary.
  const projected=s=>{
    const transforms=s[wrappers].map(w=>w.matrix).reverse();
    return [...s.points,...segmentsOf(s.points).flat()].map(p=>transforms.reduce(
      ({x,y},[a,b,c,d,e,f])=>({x:a*x+c*y+e,y:b*x+d*y+f}),p));
  };
  for(const name of ['orbitTrace','orbitBoxing2']){
    const frame=frameEvaluator(exampleGraph(name));
    for(const azimuth of [0,180]){
      const at=turn=>frame({sliders:new Map([['azimuth',azimuth],['turn',turn]])}).results;
      // A perspective camera sees a slight offset from the head's center.
      const turn=at(0).get('headView')[0].yaw-azimuth;
      const left=at(turn-.001),right=at(turn+.001);
      assert(left.get('headView')[0].yaw*right.get('headView')[0].yaw<0);
      const a=left.get('headInk'),b=right.get('headInk');
      assert.equal(a.length,b.length);
      let delta=0;
      for(const [i,s] of a.entries()){
        const p=projected(s),q=projected(b[i]);
        near(s.opacity,b[i].opacity,.001);
        assert.equal(p.length,q.length);
        for(let j=0;j<p.length;j++)delta=Math.max(delta,Math.hypot(p[j].x-q[j].x,p[j].y-q[j].y));
      }
      assert(delta<.1,name+' at '+azimuth+'° moved '+delta+' px');
    }
  }
});
