import {constrainedDelaunay} from './constrainedMesh.js';
import {orientation} from './predicates.js';

const finite = p => p && Number.isFinite(p.x) && Number.isFinite(p.y);
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const midpoint = (a,b) => ({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
const encroached = (a,b,p) => (a.x-p.x)*(b.x-p.x)+(a.y-p.y)*(b.y-p.y)<0;

function measure([a,b,c]) {
  const twice=orientation(a,b,c);
  const vertexAngle=(p,q,r)=>Math.atan2(twice,(q.x-p.x)*(r.x-p.x)+(q.y-p.y)*(r.y-p.y));
  return {area:twice/2,minAngle:Math.min(vertexAngle(a,b,c),vertexAngle(b,c,a),vertexAngle(c,a,b))*180/Math.PI};
}
function circumcenter([a,b,c]) {
  const x=b.x-a.x,y=b.y-a.y,u=c.x-a.x,v=c.y-a.y;
  const d=2*(x*v-y*u),l=x*x+y*y,m=u*u+v*v;
  return {x:a.x+(l*v-m*y)/d,y:a.y+(m*x-l*u)/d};
}

// Bounded constrained Delaunay refinement. Recover all split segments and
// re-flood holes after every insertion. Original indices never move.
export function qualityMesh({points:input,edges=[],holes=[],clipExterior=false,
  minAngle=20,maxArea=null,maxSteiner=64}) {
  if (!Array.isArray(input)||input.length<3||input.length>256||!Array.from(input).every(finite)||
      !Array.isArray(edges)||edges.length>512||!Array.isArray(holes)||holes.length>64||
      !Number.isFinite(minAngle)||minAngle<0||minAngle>60||
      (maxArea!==null&&(!Number.isFinite(maxArea)||maxArea<=0))||
      !Number.isInteger(maxSteiner)||maxSteiner<0||maxSteiner>128) return null;
  const points=input.map(({x,y})=>({x,y})),steiner=[];
  const key=p=>p.x+','+p.y;
  if(new Set(points.map(key)).size!==points.length)return null;
  let segments=edges,last=null;
  for (;;) {
    const mesh=constrainedDelaunay({points,edges:segments,holes,clipExterior});
    if (!mesh?.triangles.length) return last?{...last,reason:'triangulation'}:null;
    const positions=triangle=>triangle.map(i=>points[i]);
    const metrics=mesh.triangles.map(t=>measure(positions(t)));
    if(metrics.some(m=>!(m.area>0&&Number.isFinite(m.area)&&m.minAngle>0)))return null;
    const unmet=metrics.flatMap(({minAngle:a,area},i)=>
      a+1e-10<minAngle || (maxArea!==null&&area>maxArea) ? [i] : []);
    unmet.sort((i,j)=>metrics[i].minAngle-metrics[j].minAngle||metrics[j].area-metrics[i].area);
    last={...mesh,points:points.slice(),steiner:steiner.slice(),metrics,unmet,
      minAngle:Math.min(...metrics.map(m=>m.minAngle)),maxArea:Math.max(...metrics.map(m=>m.area)),
      complete:!unmet.length,reason:unmet.length?'limit':'satisfied'};
    if (!unmet.length||steiner.length>=maxSteiner) return last;

    const bad=mesh.triangles[unmet[0]], tri=positions(bad);
    let candidate=circumcenter(tri);
    const bounds=mesh.edges.filter(e=>e.constrained||e.triangles.length===1).map(e=>e.vertices);
    const inside=finite(candidate)&&mesh.triangles.some(t=>t.every((v,i)=>
      orientation(points[v],points[t[(i+1)%3]],candidate)>=0));
    // Protect internal constraints, the hull and the boundaries of voids.
    let split=bounds.find(([i,j])=>encroached(points[i],points[j],candidate));
    if (!split&&!inside) {
      const sides=bad.map((v,i)=>[v,bad[(i+1)%3]]);
      split=sides.sort((x,y)=>distance(...positions(y))-distance(...positions(x)))[0];
    }
    segments=mesh.constraints;
    if (split) {
      candidate=midpoint(...positions(split));
      const [a,b]=split;
      segments=segments.flatMap(([i,j])=>(i===a&&j===b)||(i===b&&j===a)
        ? [[i,points.length],[points.length,j]] : [[i,j]]);
    }
    if(!finite(candidate)||points.some(p=>key(p)===key(candidate)))return {...last,reason:'precision'};
    steiner.push({index:points.length,kind:split?'midpoint':'circumcenter',source:split??bad});
    points.push(candidate);
  }
}
