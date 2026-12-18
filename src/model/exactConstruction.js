// Coordinates never pass through Number after parsing. A JSON number denotes
// its actual binary64 value. Use strings for exact decimal or rational inputs.
import {dyadic} from './exactPredicates.js';

const abs = n => n < 0n ? -n : n;
function rational(n, d = 1n) {
  if (!d) throw RangeError('分母が0です。');
  if (!n) return [0n, 1n];
  let a = abs(n), b = abs(d);
  while (b) [a, b] = [b, a % b];
  if (d < 0n) a = -a;
  return [n / a, d / a];
}
function parse(value) {
  if (Number.isFinite(value)) {
    const {mantissa:m, exponent:e} = dyadic(value);
    return e < 0 ? rational(m, 1n << BigInt(-e)) : rational(m << BigInt(e));
  }
  if (typeof value === 'string' && value.length <= 2048) {
    if (/^[+-]?\d+\/\d+$/.test(value)) return rational(...value.split('/').map(BigInt));
    if (/^[+-]?\d+(\.\d+)?$/.test(value)) {
      const places = value.split('.')[1]?.length ?? 0;
      return rational(BigInt(value.replace('.', '')), 10n ** BigInt(places));
    }
  }
  throw TypeError('有限数、整数、小数、または分数の文字列を指定してください。');
}
const add = ([a,b],[c,d]) => rational(a*d+b*c,b*d);
const sub = ([a,b],[c,d]) => rational(a*d-b*c,b*d);
const mul = ([a,b],[c,d]) => rational(a*c,b*d);
const div = ([a,b],[c,d]) => rational(a*d,b*c);
const fmt = ([n,d]) => d === 1n ? String(n) : n+'/'+d;
const point = p => ({x:parse(p?.x),y:parse(p?.y)});
const output = p => ({x:fmt(p.x),y:fmt(p.y)});
const equal = (a,b) => a[0]===b[0] && a[1]===b[1];
const same = (a,b) => equal(a.x,b.x) && equal(a.y,b.y);
const cross = (a,b) => sub(mul(a.x,b.y),mul(a.y,b.x));
const delta = (b,a) => ({x:sub(b.x,a.x),y:sub(b.y,a.y)});
const side = (a,b,c) => cross(delta(b,a),delta(c,a));
function interpolate(a,b,t) {
  const v=delta(b,a);
  return {x:add(a.x,mul(t,v.x)),y:add(a.y,mul(t,v.y))};
}
function on(a,b,p) {
  return !side(a,b,p)[0] && ['x','y'].every(k=>sub(p[k],a[k])[0]*sub(p[k],b[k])[0]<=0n);
}

export function exactSegmentContact({first,second}) {
  if (![first,second].every(v=>Array.isArray(v)&&v.length===2)) return null;
  const [a,b]=Array.from(first,point), [c,d]=Array.from(second,point);
  const f=side(c,d,a), g=side(c,d,b), den=sub(f,g);
  const none={kind:'none'};
  if (den[0]) {
    if (f[0]*g[0]>0n || side(a,b,c)[0]*side(a,b,d)[0]>0n) return none;
    return {kind:'point',point:output(interpolate(a,b,div(f,den)))};
  }
  const common=[a,b,c,d].filter(p=>on(a,b,p)&&on(c,d,p));
  if (!common.length) return none;
  const k=equal(a.x,b.x)?'y':'x';
  const direction=sub(b[k],a[k])[0];
  common.sort((p,q)=>Math.sign(Number(sub(p[k],q[k])[0]*direction)));
  if (same(common[0],common.at(-1))) return {kind:'point',point:output(common[0])};
  return {kind:'overlap',start:output(common[0]),end:output(common.at(-1))};
}

function twiceArea(points) {
  return points.reduce((s,p,i)=>add(s,cross(p,points[(i+1)%points.length])),rational(0n));
}
function convex(input) {
  if (!Array.isArray(input)||input.length<3||input.length>64) return null;
  const ring=Array.from(input,point);
  const area=twiceArea(ring)[0];
  if (!area||new Set(ring.map(p=>fmt(p.x)+','+fmt(p.y))).size!==ring.length) return null;
  if (area<0n) ring.reverse();
  // Test all vertices against every half-plane, excluding star polygons too.
  return ring.every((a,i)=>ring.every(p=>side(a,ring[(i+1)%ring.length],p)[0]>=0n))?ring:null;
}

export function exactConvexIntersection({first,second}) {
  let polygon=convex(first);
  const clip=convex(second);
  if (!polygon||!clip) return null;
  for (const [i,a] of clip.entries()) {
    const b=clip[(i+1)%clip.length], next=[];
    for (const [j,p] of polygon.entries()) {
      const q=polygon[(j+1)%polygon.length], f=side(a,b,p), g=side(a,b,q);
      if (f[0]>=0n) next.push(p);
      if (f[0]*g[0]<0n) next.push(interpolate(p,q,div(f,sub(f,g))));
    }
    polygon=next;
  }
  const area=div(twiceArea(polygon),rational(2n));
  const kind=area[0]?'polygon':polygon.length>1?'segment':polygon.length?'point':'none';
  if (kind==='segment') {
    const k=polygon.every(p=>equal(p.x,polygon[0].x))?'y':'x';
    polygon.sort((p,q)=>Math.sign(Number(sub(p[k],q[k])[0])));
    polygon=[polygon[0],polygon.at(-1)];
  }
  return {kind,points:polygon.map(output),area:fmt(area)};
}
