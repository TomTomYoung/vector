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
export function renderContours(shapes){
  const group=document.createElementNS(ns,'g');
  for(const s of shapes){
    const path=document.createElementNS(ns,'path');
    path.setAttribute('d','M'+s.points.map(p=>(+p.x.toFixed(6))+','+(+p.y.toFixed(6))).join('L')+(s.closed?'Z':''));
    path.setAttribute('stroke',s.stroke);
    path.setAttribute('stroke-width',s.width);
    path.setAttribute('stroke-linejoin','round');
    path.setAttribute('fill',s.fill);
    path.setAttribute('fill-opacity',s.opacity);
    group.append(path);
  }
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
export function applyGraph(canvas,graph,target){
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
  group.setAttribute(graphAttribute,text);
  window.selectTool.selectObject(group);
  window.toolManager.host.save();
  return group;
}
