// Coordinates are local to the illustration. Keep the original Bezier commands
// for direct SVG output, and also provide samples to ordinary geometry nodes.
// A transform producing a new array cannot accidentally reuse an old path.
import {pt,lerp,colorMix as blend} from '../kit.js';

import {rememberCurve,setMask} from '../contours.js';

export const light=(c,t)=>blend(c,'#ffffff',t);
export const dark=(c,t)=>blend(c,'#09122c',t);
export const stop=(at,color,alpha=1)=>({at,color,alpha});
const stops=colors=>colors.map((c,i)=>typeof c==='string'?stop(i/(colors.length-1),c):c);
export const linear=(colors,x1=0,y1=0,x2=0,y2=1)=>({type:'linear',x1,y1,x2,y2,stops:stops(colors)});
export const radial=(colors,cx=.5,cy=.5,r=.5)=>({type:'radial',cx,cy,r,stops:stops(colors)});
export const soft=c=>radial([c,stop(1,c,0)]);
export function validShade(v){
  if(!v||typeof v!=='object'||!Array.isArray(v.stops)||v.stops.length<2||v.stops.length>12)return false;
  const keys=v.type==='linear'?['x1','x2','y1','y2']:v.type==='radial'&&v.r>0?['cx','cy','r']:null;
  return !!keys&&keys.every(k=>Number.isFinite(v[k])&&Math.abs(v[k])<=10)&&v.stops.every((s,i)=>
    s&&typeof s.color==='string'&&/^#[0-9a-f]{6}$/i.test(s.color)&&Number.isFinite(s.at)&&s.at>=0&&s.at<=1&&
    (!i||s.at>=v.stops[i-1].at)&&Number.isFinite(s.alpha)&&s.alpha>=0&&s.alpha<=1);
}
export function cubic(a,b,c,d,t){
  const u=1-t;
  return u*u*u*a+3*u*u*t*b+3*u*t*t*c+t*t*t*d;
}
export function curveAt(c,t){
  return [cubic(c[0],c[2],c[4],c[6],t),cubic(c[1],c[3],c[5],c[7],t)];
}
export function between(a,b,t){return a.map((v,i)=>lerp(v,b[i],t));}
export const back=c=>[c[4],c[5],c[2],c[3],c[0],c[1]];
export function joinCurves(a,b){return [a[0],a[1],a.slice(2),back(b)];}
export const ellipse=(x,y,w,h=w)=>{
  const a=.55228475*w,b=.55228475*h;
  return [x+w,y,[x+w,y+b,x+a,y+h,x,y+h],[x-a,y+h,x-w,y+b,x-w,y],[x-w,y-b,x-a,y-h,x,y-h],[x+a,y-h,x+w,y-b,x+w,y]];
};

export function brush(p,project=(x,y)=>[x,y],items=[]){
  const map=(x,y)=>{
    const [u,v]=project(x,y);
    return pt(p.x+p.scale*(u-290)*(p.flip?-1:1),p.y+p.scale*(v-440));
  };
  function path(commands,fill,stroke='none',width=0,opacity=1,closed=true){
    const [x,y,...segments]=commands,first=map(x,y),points=[first];
    const controls=[];
    for(const args of segments){
      const a=points.at(-1),b=map(args[0],args[1]);
      if(args.length===2){
        controls.push([b]);points.push(b);
      }else{
        const c=map(args[2],args[3]),e=map(args[4],args[5]);
        controls.push([b,c,e]);
        const n=Math.max(3,Math.min(12,Math.ceil((Math.hypot(b.x-a.x,b.y-a.y)+Math.hypot(e.x-c.x,e.y-c.y)+Math.hypot(c.x-b.x,c.y-b.y))/23/p.scale)));
        for(let i=1;i<n;i++)points.push(pt(cubic(a.x,b.x,c.x,e.x,i/n),cubic(a.y,b.y,c.y,e.y,i/n)));
        points.push(e);
      }
    }
    if(closed){
      const end=points.at(-1);
      if(points.length>3&&first.x===end.x&&first.y===end.y)points.pop();
    }
    rememberCurve(points,controls,closed);
    if(typeof fill==='object'&&p.flip)fill=fill.type==='linear'?{...fill,x1:1-fill.x1,x2:1-fill.x2}:{...fill,cx:1-fill.cx};
    const item={points,closed,stroke,width:p.scale*width,fill,opacity};
    items.push(item);return item;
  }
  function line(commands,c,w=1,a=1){
    const item=path(commands,'none',c,w,1,false);
    item.strokeOpacity=a;return item;
  }
  function dot(x,y,w,h,c,opacity=1,stroke='none',sw=0){
    return path(ellipse(x,y,w,h),c,stroke,sw,opacity);
  }
  function blade(curve,width,c,alpha=1){
    const [x,y,a,b,e,f,u,v]=curve;
    const len=Math.hypot(u-x,v-y)||1;
    const h=width*.66/len,dx=(v-y)*h,dy=(x-u)*h;
    return path([x,y,[a+dx,b+dy,e+dx,f+dy,u,v],[e-dx,f-dy,a-dx,b-dy,x,y]],c,'none',0,alpha);
  }
  return {path,line,dot,blade,items,local:f=>brush(p,(x,y)=>project(...f(x,y)),items)};
}

// Clip only renderer-owned paths. No user-provided SVG strings or external
// references enter the generated drawing.
export function inside(b,outline,draw){
  const start=b.items.length;
  draw();
  for(const item of b.items.slice(start))setMask(item.points,outline.points);
}
