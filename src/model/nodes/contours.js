// Exact renderer-generated path commands accompany sampled points. Arrays
// loaded from JSON have no entries here, so they can only render as polygons.
// A variable-width stroke is one outline. An ink sample belongs to the pair
// of opposite points at each station. Never attach renderer data to saved JSON.
// These ordered wrappers are created only by the evaluator. A Symbol keeps
// arbitrary JSON properties from influencing SVG attributes or filter values.
export const wrappers=Symbol('node drawing layers');
const bands=new WeakMap();
export function rememberBands(points,fill,colors,alpha){bands.set(points,{fill,colors,alpha});}
export function bandAlphaOf(s){return bandsOf(s)?bands.get(s.points).alpha:null;}
export function bandsOf(s){
  const data=bands.get(s.points);
  return data&&data.fill===s.fill?data.colors:null;
}
const curves=new WeakMap(),masks=new WeakMap(),rings=new WeakMap();
export const ringsOf=points=>rings.get(points);
export const rememberRings=(points,data)=>rings.set(points,data);
export function rememberCurve(points,segments,closed){
  curves.set(points,{segments,closed});
}
export const segmentsOf=points=>curves.get(points)?.segments;
export function withMask(points,clip){
  // The same geometry can feed masked and unmasked branches.
  const out=points.slice();
  if(bands.has(points))bands.set(out,bands.get(points));
  if(curves.has(points))curves.set(out,curves.get(points));
  if(rings.has(points))rings.set(out,rings.get(points));
  setMask(out,clip);
  return out;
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
  const clips=new Map(),frames=new Map();
  function mapped(points){
    const out=points.map(fn);
    if(rings.has(points))rings.set(out,rings.get(points));
    if(bands.has(points))bands.set(out,bands.get(points));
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
    const result={...shape,points};
    if(shape[wrappers])result[wrappers]=shape[wrappers].map(frame=>{
      if(!frame.mask)return frame;
      if(!frames.has(frame)){
        const [source,...steps]=frame.mask;
        const mask=[{...source,geometry:mapContours(source.geometry,fn,affine)},...steps];
        frames.set(frame,{...frame,mask});
      }
      return frames.get(frame);
    });
    return result;
  });
}
