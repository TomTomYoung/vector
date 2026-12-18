import {wrappers} from '../model/nodes/contours.js';

const ns='http://www.w3.org/2000/svg';
let serial=0;
function append(parent,tag,attrs={}){
  const element=document.createElementNS(ns,tag);
  for(const [key,value] of Object.entries(attrs))element.setAttribute(key,value);
  parent.append(element);
  return element;
}
function identifier(){
  let id;
  do{id='vector-fx-'+(++serial);}while(document.getElementById(id));
  return id;
}
function extent(shapes){
  let x=Infinity,y=Infinity,r=-Infinity,b=-Infinity,pad=1;
  for(const s of shapes){
    pad=Math.max(pad,s.width+1);
    for(const p of s.points){
      x=Math.min(x,p.x);r=Math.max(r,p.x);y=Math.min(y,p.y);b=Math.max(b,p.y);
    }
  }
  return {x:x-pad,y:y-pad,width:r-x+2*pad,height:b-y+2*pad};
}
function maskFilter(filter,source,steps){
  const matrix=values=>append(filter,'feColorMatrix',{type:'matrix',values});
  if(source.channel==='range'){
    const transfer=append(filter,'feComponentTransfer');
    for(const [i,ch] of ['R','G','B'].entries()){
      const ref=parseInt(source.ink.slice(i*2+1,i*2+3),16);
      const values=Array.from({length:256},(_,j)=>Math.abs(j-ref)<=source.tolerance?1:0);
      append(transfer,'feFunc'+ch,{type:'discrete',tableValues:values.join(' ')});
    }
    // Only a three-channel match has a positive alpha after clamping.
    matrix('0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 1 1 0 -2');
  }else if(source.channel==='luma')append(filter,'feColorMatrix',{type:'luminanceToAlpha'});
  if(source.channel!=='alpha')append(filter,'feComposite',{in2:'SourceAlpha',operator:'in'});
  for(const step of steps){
    if(step.op==='invert')matrix('0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1 1');
    else if(step.op==='blur')append(filter,'feGaussianBlur',{stdDeviation:step.sigma});
    else if(step.radius>0)append(filter,'feMorphology',{operator:step.op,radius:step.radius});
  }
}
function attachMask(group,defs,region,[source,...steps],render){
  const mask=append(defs,'mask',{id:identifier(),maskUnits:'userSpaceOnUse','mask-type':'alpha',...region});
  const art=render(source.geometry);
  if(steps.length||source.channel!=='alpha'){
    const pad=steps.reduce((sum,v)=>sum+(v.radius??0)+4*(v.sigma??0),2);
    const filter=append(defs,'filter',{id:identifier(),filterUnits:'userSpaceOnUse','color-interpolation-filters':'sRGB',
      x:region.x-pad,y:region.y-pad,width:region.width+2*pad,height:region.height+2*pad});
    maskFilter(filter,source,steps);
    if(filter.childElementCount)art.setAttribute('filter','url(#'+filter.id+')');
    else filter.remove();
  }
  mask.append(art);group.setAttribute('mask','url(#'+mask.id+')');
}

// Wrap a whole consecutive layer once, even if it contains many paths.
// A nested blend operates only on the backdrop in its own isolated group.
export function layerTargets(shapes,root,defs,render){
  const stack=[];
  let region;
  return shape=>{
    const frames=shape[wrappers]??[];
    let i=0;
    while(i<frames.length&&stack[i]?.frame===frames[i])i++;
    stack.length=i;
    let parent=stack.at(-1)?.group??root;
    for(;i<frames.length;i++){
      const frame=frames[i],group=append(parent,'g');
      if(frame.matrix)group.setAttribute('transform','matrix('+frame.matrix.join(' ')+')');
      if(frame.mask)attachMask(group,defs,region??=extent(shapes),frame.mask,render);
      if(frame.isolate)group.style.isolation='isolate';
      if(frame.blend){
        group.style.mixBlendMode=frame.blend;
        group.setAttribute('opacity',frame.opacity);
      }
      stack.push({frame,group});
      parent=group;
    }
    return parent;
  };
}
