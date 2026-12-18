// Exact renderer-generated path commands accompany sampled points. Arrays
// loaded from JSON have no entries here, so they can only render as polygons.
const curves=new WeakMap(),masks=new WeakMap();
export function rememberCurve(points,segments,closed){
  curves.set(points,{segments,closed});
}
export const maskOf=points=>masks.get(points);
export const setMask=(points,mask)=>masks.set(points,mask);
const pair=p=>(+p.x.toFixed(5))+' '+(+p.y.toFixed(5));
export function vectorPath(points){
  const data=curves.get(points);
  if(!data)return;
  return 'M'+pair(points[0])+data.segments.map(segment=>
    (segment.length===1?'L':'C')+segment.map(pair).join(' ')).join('')+(data.closed?'Z':'');
}

// Bezier control points commute with affine maps. For warps, use the same
// sampled approximation as the rest of the geometry pipeline.
export function mapContours(list,fn,affine=false){
  const clips=new Map();
  function mapped(points){
    const out=points.map(fn);
    const curve=affine&&curves.get(points);
    if(curve)rememberCurve(out,curve.segments.map(segment=>segment.map(fn)),curve.closed);
    return out;
  }
  return list.map(shape=>{
    const points=mapped(shape.points);
    const clip=maskOf(shape.points);
    if(clip){
      if(!clips.has(clip))clips.set(clip,mapped(clip));
      setMask(points,clips.get(clip));
    }
    return {...shape,points};
  });
}
