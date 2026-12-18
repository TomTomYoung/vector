import {solveConstraints} from '../model/constraints.js';

// A vertex ID is the zero-based slot inside one SVG entity. Topology-changing
// tools must decline constrained targets until the user clears the graph.
export const graphAttribute='data-vector-constraints';
export function vertices(el) {
  if(el.localName==='line') return [1,2].map(i=>({x:el['x'+i].baseVal.value,y:el['y'+i].baseVal.value}));
  return Array.from(el.points,({x,y})=>({x,y}));
}
export function writeVertices(el,points) {
  if(el.localName==='line')points.forEach(({x,y},i)=>{
    el.setAttribute('x'+(i+1),x);el.setAttribute('y'+(i+1),y);
  });
  else el.setAttribute('points',points.map(p=>p.x+','+p.y).join(' '));
}
export function readGraph(el) {
  const raw=el.getAttribute(graphAttribute), points=vertices(el);
  if(points.length<2||points.length>32)throw Error('寸法拘束は2〜32頂点に対応します。');
  if(raw===null)return {version:1,count:points.length,fixed:[],constraints:[]};
  if(raw.length>32000)throw Error('拘束データが大きすぎます。');
  const g=JSON.parse(raw);
  if(g?.version!==1||g.count!==points.length||!Array.isArray(g.fixed)||g.fixed.length>g.count||
    !Array.isArray(g.constraints)||g.constraints.length>64||
    !solveConstraints({points,fixed:g.fixed,constraints:g.constraints,maxIterations:0}))
    throw Error('保存された頂点番号または拘束条件が不正です。');
  return {version:1,count:g.count,fixed:g.fixed,constraints:g.constraints};
}
export function resolveDimensions(graph,before,requested,dragIndex) {
  const {fixed,constraints,count}=graph;
  if(count!==requested.length||count!==before.length||count>32||constraints.length>64) return null;
  const points=requested.map((p,i)=>fixed.includes(i)?before[i]:p);
  const settings={points,fixed,constraints,tolerance:1e-9,maxIterations:40};
  // Prefer an exact cursor target. If that would overconstrain the sketch,
  // seed the solve from the pointer and project back onto the feasible set.
  if(Number.isInteger(dragIndex)&&!fixed.includes(dragIndex)){
    const aimed=solveConstraints({...settings,fixed:[...fixed,dragIndex]});
    if(aimed?.converged)return aimed;
  }
  return solveConstraints(settings);
}
export function editConstrainedVertices(el,requested) {
  if(!el.hasAttribute(graphAttribute))return false;
  try {
    const answer=resolveDimensions(readGraph(el),vertices(el),requested);
    if(answer?.converged)writeVertices(el,answer.points);
  } catch { /* Invalid SVG metadata must not allow an unconstrained write. */ }
  return true;
}
