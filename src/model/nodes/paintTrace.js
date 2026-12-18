import {quantize,denoise,loops,simplify} from './trace.js';
import {hex,rgb} from './colors.js';
import {inverseColor} from './paintNodes.js';

const lum=(r,g,b)=>.2126*r+.7152*g+.0722*b;
const sq=x=>x*x;
const clamp=x=>Math.min(255,Math.max(0,x));
const round=v=>Math.round(v*1000)/1000;

// Group connected shades of a similar hue before tracing the base coat.
// The material count is a ceiling. Do not force a flat input into N layers.
function materials(data,w,h,n,min){
  const {palette,labels}=quantize(data,Math.max(20,4*n));
  denoise(labels,w,h,palette.length,min);
  const size=palette.map(()=>0),touch=palette.map(()=>new Set());
  for(let i=0;i<labels.length;i++){
    const a=labels[i];if(a<0)continue;
    size[a]++;
    for(const b of [i%w?labels[i-1]:-1,i>=w?labels[i-w]:-1]){
      if(b>=0&&a!==b){touch[a].add(b);touch[b].add(a);}
    }
  }
  const bins=palette.map((color,i)=>({color,index:[i],area:size[i]})).filter(m=>m.area);
  function cost(a,b){
    const d=a.color.map((v,i)=>v-b.color[i]),l=lum(...d);
    const neighbors=a.index.some(i=>b.index.some(j=>touch[i].has(j)));
    const chroma=sq(d[0]-l)+sq(d[1]-l)+sq(d[2]-l);
    const weight=.45+.55*Math.min(1,Math.min(a.area,b.area)/(w*h*.014));
    return (chroma+.14*l*l+sq(1.65*d[3]))*(neighbors?1:1.85)*weight;
  }
  while(bins.length>1){
    let x,y,score=Infinity;
    for(let i=0;i<bins.length;i++)for(let j=i+1;j<bins.length;j++){
      const d=cost(bins[i],bins[j]);
      if(d<score){x=i;y=j;score=d;}
    }
    if(bins.length<=n&&score>sq(21))break;
    const a=bins[x],b=bins[y];
    a.color=a.color.map((v,i)=>(v*a.area+b.color[i]*b.area)/(a.area+b.area));
    a.area+=b.area;a.index.push(...b.index);bins.splice(y,1);
  }
  bins.sort((a,b)=>b.area-a.area);
  const ids=[];
  bins.forEach((m,i)=>m.index.forEach(j=>{ids[j]=i;}));
  for(let i=0;i<labels.length;i++)if(labels[i]>=0)labels[i]=ids[labels[i]];
  return {labels,bins};
}

// Fit the luminance plane by least squares, then regress each RGB channel
// along its direction. Coordinates are relative to each SVG object box.
function fit(data,w,h,labels,bins,gradient){
  const stats=bins.map(()=>({x0:w,y0:h,x1:0,y1:0,n:0,x:0,y:0,xx:0,xy:0,yy:0,
    sum:[0,0,0],cx:[0,0,0],cy:[0,0,0],ss:0,hist:new Int32Array(32),modes:new Float64Array(96)}));
  for(let i=0;i<labels.length;i++)if(labels[i]>=0){
    const x=i%w,y=Math.floor(i/w),s=stats[labels[i]],k=i*4;
    s.x0=Math.min(s.x0,x);s.y0=Math.min(s.y0,y);s.x1=Math.max(s.x1,x+1);s.y1=Math.max(s.y1,y+1);
    s.n++;s.x+=x;s.y+=y;s.xx+=x*x;s.xy+=x*y;s.yy+=y*y;
    const band=lum(data[k],data[k+1],data[k+2])>>3;
    s.hist[band]++;
    for(let j=0;j<3;j++){
      const v=data[k+j];s.sum[j]+=v;s.cx[j]+=x*v;s.cy[j]+=y*v;s.ss+=v*v;s.modes[band*3+j]+=v;
    }
  }
  return stats.map(s=>{
    const {n,x,y,sum,x0,y0}=s,w=s.x1-x0,h=s.y1-y0;
    const dominant=s.hist.indexOf(Math.max(...s.hist));
    const flat=sum.map((_,j)=>s.modes[3*dominant+j]/s.hist[dominant]);
    const xx=s.xx-x*x/n,xy=s.xy-x*y/n,yy=s.yy-y*y/n;
    const cx=s.cx.map((v,j)=>v-x*sum[j]/n),cy=s.cy.map((v,j)=>v-y*sum[j]/n);
    let u=lum(...cx),v=lum(...cy);
    const det=xx*yy-xy*xy;
    if(s.hist[dominant]>=.42*n){
      // For near-isoluminant ramps the strongest channel is more reliable.
      const axis=cx.map((c,j)=>Math.hypot(c,cy[j]));
      const j=axis.indexOf(Math.max(...axis));u=cx[j];v=cy[j];
    }
    let dx=(yy*u-xy*v)*w,dy=(xx*v-xy*u)*h;
    if(det<1e-6){dx=xx?u*w/xx:0;dy=yy?v*h/yy:0;}
    const span=Math.abs(dx)+Math.abs(dy)||1;
    dx/=span;dy/=span;
    const a=dx/w,b=dy/h;
    const variance=a*a*xx+2*a*b*xy+b*b*yy;
    const delta=cx.map((c,j)=>variance>1e-8?(a*c+b*cy[j])/variance:0);
    const total=s.ss-sum.reduce((n,c)=>n+c*c,0)/n;
    const gain=total>0?variance*delta.reduce((n,c)=>n+c*c,0)/total:0;
    const tilt=gradient&&(s.hist[dominant]<.42*n?gain>=.28:gain>.98)&&Math.max(...delta.map(Math.abs))>=12;
    const center=(x/n+.5-x0-w/2)*a+(y/n+.5-y0-h/2)*b;
    const base=tilt?sum.map((c,j)=>clamp(c/n-delta[j]*center)):flat;
    const slope=tilt?delta.map((d,j)=>Math.sign(d)*Math.min(255,Math.abs(d),2*Math.min(base[j],255-base[j]))):[0,0,0];
    const ink=hex(base),mid=rgb(ink);
    const start=mid.map((c,j)=>Math.round(clamp(c-.5*slope[j])));
    const diff=mid.map((c,j)=>Math.round(clamp(c+.5*slope[j]))-start[j]);
    return {ink,gain,gradient:tilt?{r:round(slope[0]),g:round(slope[1]),b:round(slope[2]),
      angle:round(Math.atan2(dy,dx)*180/Math.PI)}:null,
      a,b,origin:.5+(.5-x0-w/2)*a+(.5-y0-h/2)*b,start,diff};
  });
}

// Bucket the residual, not the absolute color. Thus a smooth ramp needs no
// staircase of patches, while a local cast shadow gets its own contour.
function passes(data,w,h,labels,bases,depth,tolerance,min){
  const stride=2*depth+1,ids=new Int16Array(w*h).fill(-1);
  const row=()=>({n:0,base:[0,0,0],paint:[0,0,0]});
  const stats=Array.from({length:bases.length*stride},row);
  const predicted=[0,0,0];
  function predict(i,s){
    const t=s.origin+s.a*(i%w)+s.b*Math.floor(i/w);
    for(let j=0;j<3;j++)predicted[j]=s.start[j]+s.diff[j]*t;
  }
  for(let i=0;i<ids.length;i++){
    const m=labels[i];if(m<0)continue;
    predict(i,bases[m]);
    const r=data[4*i]-predicted[0],g=data[4*i+1]-predicted[1],b=data[4*i+2]-predicted[2];
    const light=lum(r,g,b);
    const d=Math.max(Math.abs(light),Math.hypot(r,g,b)/2);
    const level=d<tolerance?0:depth===1?1:depth===2?(d<3*tolerance?1:2):d<2*tolerance?1:d<5*tolerance?2:3;
    ids[i]=m*stride+(level&&light>0?depth:0)+level;
  }
  denoise(ids,w,h,stats.length,min);
  for(let i=0;i<ids.length;i++){
    const m=labels[i],id=ids[i];
    if(id<0||Math.floor(id/stride)!==m||id%stride===0){ids[i]=-1;continue;}
    predict(i,bases[m]);
    const s=stats[id];s.n++;
    for(let j=0;j<3;j++){s.base[j]+=predicted[j];s.paint[j]+=data[4*i+j];}
  }
  const coats=stats.map(({n,base,paint},i)=>{
    if(!n)return null;
    const a=base.map(v=>v/n),b=paint.map(v=>v/n);
    const shadow=i%stride<=depth;
    const mode=shadow?'multiply':'screen';
    const level=shadow?i%stride:i%stride-depth;
    return {ink:inverseColor(a,b,mode),mode,level};
  });
  return {ids,coats,stride};
}

export function tracePaint({data,width:w,height:h},{materials:maximum=8,minArea=9,depth=3,tolerance=10,gradient=true}={}){
  if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w>2000||h>2000||data?.length!==w*h*4||
    !Number.isInteger(maximum)||maximum<1||maximum>8||!Number.isInteger(minArea)||minArea<1||minArea>512||
    !Number.isInteger(depth)||depth<1||depth>3||!Number.isFinite(tolerance)||tolerance<1||tolerance>128)
    throw Error('画像サイズか着色の推定条件を確認してください。');
  let {labels,bins}=materials(data,w,h,maximum,minArea);
  let fits;
  if(gradient&&bins.length>1){
    // A single RGB ramp can cross many hues. Test the unsplit image first
    // and keep that fit only when it accounts for nearly all variance.
    const alpha=bins.map(b=>b.color[3]);
    if(Math.max(...alpha)-Math.min(...alpha)<4){
      const whole=labels.map(i=>i<0?-1:0);
      const [candidate]=fit(data,w,h,whole,[{}],true);
      if(candidate.gradient&&candidate.gain>.995){
        const area=bins.reduce((a,b)=>a+b.area,0);
        const opacity=bins.reduce((a,b)=>a+b.area*b.color[3],0)/area;
        bins=[{area,color:[0,0,0,opacity]}];labels=whole;fits=[candidate];
      }
    }
  }
  fits??=fit(data,w,h,labels,bins,gradient);
  const ground=loops(labels,w,h,bins);
  const {ids,coats,stride}=passes(data,w,h,labels,fits,depth,tolerance,minArea);
  const accents=loops(ids,w,h,coats);
  const total=ground.concat(accents).reduce((n,l)=>n+l.rings.length,0);
  if(total>11400)throw Error('細かい輪郭が多すぎます。細部の整理を強めるか長辺の解像度を下げてください。');
  for(const epsilon of [.68,.9,1.15,1.5,2,2.8,4,6]){
    let count=0;
    const paths=layer=>layer.rings.map(r=>{
      const p=simplify(r,epsilon);count+=p.length/2;return p;
    });
    const materials=bins.map(({area,color},i)=>{
      const {ink,gradient}=fits[i],base=paths(ground[i]),layers=[];
      for(let j=i*stride;j<(i+1)*stride;j++){
        if(coats[j])layers.push({...coats[j],paths:paths(accents[j])});
      }
      return {ink,area,opacity:round(100*color[3]/255),base,gradient,layers};
    });
    if(count<=40000&&materials.every(m=>m.base.length<=8192&&m.base.reduce((n,r)=>n+r.length,0)<=65536)){
      return {width:w,height:h,materials,epsilon,count};
    }
  }
  throw Error('輪郭の上限を超えました。細部の整理を強めるか長辺の解像度を下げてください。');
}
