import {layerTargets} from './nodeCompositing.js';
import {vectorPath,maskOf,ringsOf,bandsOf,bandAlphaOf} from '../model/nodes/contours.js';
import {evaluateGraph, graphLimits, parseGraph} from '../model/geometryNodes.js';

const ns='http://www.w3.org/2000/svg';
export const graphAttribute='data-vector-nodes';

export function paperBounds(svg){
  const box=svg.viewBox.baseVal;
  return box.width&&box.height?{x:box.x,y:box.y,width:box.width,height:box.height}:
    {x:0,y:0,width:svg.width.baseVal.value||800,height:svg.height.baseVal.value||600};
}

// Import only numeric contours and flat colours, never DOM subtrees or URLs.
function paint(text){
  if(text==='none')return 'none';
  const match=/^rgba?\((\d+), (\d+), (\d+)/.exec(text);
  if(!match)throw Error('グラデーションやパターンは単色に変更してください。');
  return '#'+match.slice(1).map(v=>Number(v).toString(16).padStart(2,'0')).join('');
}
function contour(el){
  const xy=(x,y)=>({x,y});
  const read=name=>el[name].baseVal.value;
  if(el.localName==='line')return [xy(read('x1'),read('y1')),xy(read('x2'),read('y2'))];
  if(el.localName==='polygon'||el.localName==='polyline')return Array.from(el.points,p=>xy(p.x,p.y));
  if(el.localName==='rect'&&!read('rx')&&!read('ry')){
    const x=read('x'),y=read('y'),w=read('width'),h=read('height');
    return [xy(x,y),xy(x+w,y),xy(x+w,y+h),xy(x,y+h)];
  }
  if(!['circle','ellipse','rect','path'].includes(el.localName))throw Error('線分、矩形、円、多角形、折れ線、単一のパスを選択してください。');
  if(el.localName==='path'&&(el.getAttribute('d')?.match(/m/gi)?.length!==1||/z\s*\S/i.test(el.getAttribute('d'))))
    throw Error('複数の輪郭に分かれたパスは入力できません。');
  const length=el.getTotalLength();
  if(!length)throw Error('長さのある図形を選択してください。');
  const steps=Math.max(32,Math.min(256,Math.ceil(length/3)));
  return Array.from({length:steps+Number(!closed(el))},(_,i)=>el.getPointAtLength(i*length/steps));
}
function closed(el){
  return el.localName==='path'?/z\s*$/i.test(el.getAttribute('d')):!['line','polyline'].includes(el.localName);
}
export function snapshotSelection(canvas,selection){
  if(!selection.length||selection.length>64)throw Error('図形を1〜64個選択してください。');
  const inv=canvas.getScreenCTM().inverse();
  return selection.map(el=>{
    if(!window.selectTool.canSelect(el))throw Error('非表示またはロック中の図形は入力できません。');
    const style=getComputedStyle(el),matrix=inv.multiply(el.getScreenCTM());
    const points=contour(el).map(p=>{
      const {x,y}=new DOMPoint(p.x,p.y).matrixTransform(matrix);
      return {x:+x.toFixed(6),y:+y.toFixed(6)};
    });
    return {points,closed:closed(el),stroke:paint(style.stroke),fill:paint(style.fill),
      width:parseFloat(style.strokeWidth)*Math.hypot(matrix.a,matrix.b),opacity:Number(style.fillOpacity)};
  });
}
let serial=0;
function paintServer(defs,shade,absolute=false){
  const radial=shade.type==='radial';
  const g=document.createElementNS(ns,radial?'radialGradient':'linearGradient');
  do{g.id='vector-shade-'+(++serial);}while(document.getElementById(g.id));
  if(absolute)g.setAttribute('gradientUnits','userSpaceOnUse');
  for(const key of radial?['cx','cy','r']:['x1','x2','y1','y2'])g.setAttribute(key,shade[key]);
  for(const s of shade.stops){
    const el=document.createElementNS(ns,'stop');
    el.setAttribute('offset',s.at);el.setAttribute('stop-color',s.color);el.setAttribute('stop-opacity',s.alpha);
    g.append(el);
  }
  defs.append(g);
  return 'url(#'+g.id+')';
}
function compound(points,{sizes,round}){
  let start=0,d='';
  const pair=(a,b,t)=>(+(a.x+(b.x-a.x)*t).toFixed(3))+' '+(+(a.y+(b.y-a.y)*t).toFixed(3));
  for(const n of sizes){
    const at=i=>points[start+(i+n)%n];
    if(!round){
      d+='M'+points.slice(start,start+n).map(p=>(+p.x.toFixed(5))+' '+(+p.y.toFixed(5))).join('L')+'Z';
      start+=n;
      continue;
    }
    for(let i=0;i<n;i++){
      const v=at(i),a=at(i-1),b=at(i+1);
      const left=Math.hypot(a.x-v.x,a.y-v.y),right=Math.hypot(b.x-v.x,b.y-v.y);
      const radius=round*Math.min(left,right,9);
      d+=(i?'L':'M')+pair(v,a,radius?radius/left:0);
      if(radius)d+='Q'+pair(v,v,0)+' '+pair(v,b,radius/right);
    }
    d+='Z';start+=n;
  }
  return d;
}
function pathData(points,closed){
  const rings=ringsOf(points);
  if(rings)return compound(points,rings);
  return vectorPath(points)??'M'+points.map(p=>(+p.x.toFixed(6))+','+(+p.y.toFixed(6))).join('L')+(closed?'Z':'');
}
// Adjacent antialiased polygons leave hairline cracks. Paint past each
// interior joint and clip the entire opaque run once, including at the tips.
// Apply opacity to the assembled stroke so overlaps cannot darken the ink.
function paintBands(defs,outline,points,colors,opacity,alpha){
  const clip=document.createElementNS(ns,'clipPath'),boundary=document.createElementNS(ns,'path');
  do{clip.id='vector-band-'+(++serial);}while(document.getElementById(clip.id));
  boundary.setAttribute('d',outline.getAttribute('d'));clip.append(boundary);defs.append(clip);
  const run=document.createElementNS(ns,'g');
  run.setAttribute('clip-path','url(#'+clip.id+')');
  run.setAttribute('opacity',opacity);
  if(alpha){
    // Interpolate a grayscale coverage mask separately from the opaque ink.
    // Overlapping strips can never accumulate alpha at their shared joints.
    const mask=document.createElementNS(ns,'mask');
    do{mask.id='vector-fade-'+(++serial);}while(document.getElementById(mask.id));
    mask.setAttribute('mask-type','luminance');
    mask.setAttribute('color-interpolation','sRGB');
    const gray=alpha.map(t=>'#'+Math.round(t*255).toString(16).padStart(2,'0').repeat(3));
    const ramp=document.createElementNS(ns,'g');
    paintStrips(defs,ramp,points,gray);
    mask.append(ramp);defs.append(mask);
    run.setAttribute('mask','url(#'+mask.id+')');
  }
  paintStrips(defs,run,points,colors);
  return run;
}
function paintStrips(defs,run,points,colors){
  const center=i=>({x:(points[i].x+points.at(-i-1).x)/2,y:(points[i].y+points.at(-i-1).y)/2});
  for(let i=0;i<colors.length-1;i++){
    const a=center(i),b=center(i+1),end=Math.min(i+2,colors.length-1);
    const strip=document.createElementNS(ns,'path');
    strip.setAttribute('d',pathData(points.slice(i,end+1).concat(points.slice(points.length-end-1,points.length-i)),true));
    let ink=colors[i];
    if(ink!==colors[i+1]&&(a.x!==b.x||a.y!==b.y)){
      ink=paintServer(defs,{type:'linear',x1:a.x,y1:a.y,x2:b.x,y2:b.y,
        stops:[{at:0,color:ink,alpha:1},{at:1,color:colors[i+1],alpha:1}]},true);
    }
    strip.setAttribute('fill',ink);strip.setAttribute('stroke','none');
    run.append(strip);
  }
}
export function renderContours(shapes,onPath){
  const group=document.createElementNS(ns,'g'),defs=document.createElementNS(ns,'defs'),paints=new Map(),clips=new Map();
  const parent=layerTargets(shapes,group,defs,renderContours);
  for(const s of shapes){
    const target=parent(s);
    const path=document.createElementNS(ns,'path');
    onPath?.(s,path);
    if(ringsOf(s.points))path.setAttribute('fill-rule','evenodd');
    path.setAttribute('d',pathData(s.points,s.closed));
    const mask=maskOf(s.points);
    if(mask){
      if(!clips.has(mask)){
        const clip=document.createElementNS(ns,'clipPath'),boundary=document.createElementNS(ns,'path');
        do{clip.id='vector-cut-'+(++serial);}while(document.getElementById(clip.id));
        if(ringsOf(mask))boundary.setAttribute('clip-rule','evenodd');
        boundary.setAttribute('d',pathData(mask,true));clip.append(boundary);defs.append(clip);
        clips.set(mask,clip.id);
      }
      path.setAttribute('clip-path','url(#'+clips.get(mask)+')');
    }
    path.setAttribute('stroke',s.stroke);
    path.setAttribute('stroke-width',s.width);
    path.setAttribute('stroke-linejoin','round');
    if(s.strokeOpacity!==undefined)path.setAttribute('stroke-opacity',s.strokeOpacity);
    const colors=bandsOf(s);
    if(colors){
      const run=paintBands(defs,path,s.points,colors,s.opacity,bandAlphaOf(s));
      if(mask){
        const wrapper=document.createElementNS(ns,'g');
        wrapper.setAttribute('clip-path',path.getAttribute('clip-path'));
        wrapper.append(run);target.append(wrapper);
      }else target.append(run);
      if(!s.width||s.stroke==='none')continue;
      path.setAttribute('fill','none');
    }else if(typeof s.fill==='object'){
      const key=JSON.stringify(s.fill);
      if(!paints.has(key))paints.set(key,paintServer(defs,s.fill));
      path.setAttribute('fill',paints.get(key));
    }else path.setAttribute('fill',s.fill);
    path.setAttribute('fill-opacity',s.opacity);
    target.append(path);
  }
  if(defs.childElementCount)group.prepend(defs);
  return group;
}
export function editableLayer(target){
  if(target){
    if(!target.isConnected||!window.selectTool.canSelect(target))throw Error('元の図形を編集できません。選択し直してください。');
    return;
  }
  const layer=window.layers.find(l=>l.id===window.currentLayerId);
  if(!layer||layer.locked||!layer.visible)throw Error('表示中でロックされていないレイヤーを選択してください。');
}
export function applyGraph(canvas,graph,target,symbol){
  editableLayer(target);
  const text=JSON.stringify(graph);
  if(text.length>graphLimits.bytes)throw Error('保存上限を超えました。入力図形やノードを減らしてください。');
  const {shapes}=evaluateGraph(parseGraph(text));
  const generated=renderContours(shapes);
  // Validate and build every path offscreen before changing selection/history.
  window.toolManager.activateTool('select');
  window.selectTool.deselectObject('internal');
  const group=target??generated;
  if(target)target.replaceChildren(...Array.from(generated.children));
  else{
    group.setAttribute('data-layer',window.currentLayerId);
    canvas.append(group);
  }
  // Free node edits can move any endpoint. Never retain stale snap targets.
  if(symbol){
    group.setAttribute('data-vector-symbol',symbol.id);
    group.setAttribute('data-vector-pins',JSON.stringify(symbol.pins));
  }else if(target && target.getAttribute(graphAttribute)!==text){
    group.removeAttribute('data-vector-symbol');
    group.removeAttribute('data-vector-pins');
  }
  group.setAttribute(graphAttribute,text);
  window.selectTool.selectObject(group);
  window.toolManager.host.save();
  return group;
}
