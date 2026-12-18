import {vertices} from '../adapters/dimensionConstraints.js';

// Multiplying two screen matrices introduces roundoff even when the drawing
// transform is the identity. That error becomes a real fraction in BigInt.
// Compose the SVG transforms from the element up to (excluding) the paper.
function drawingMatrix(canvas, element){
  let result=new DOMMatrix();
  for(let node=element;node!==canvas;node=node.parentElement){
    const list=node.transform?.animVal;
    const style=getComputedStyle(node);
    if(!list||node.localName==='svg'||node.style.transform||style.transformOrigin!=='0px 0px'||
       (!list.numberOfItems&&style.transform!=='none')){
      // Nested viewports and CSS transforms also need their layout information.
      return canvas.getScreenCTM().inverse().multiply(element.getScreenCTM());
    }
    for(let i=list.numberOfItems-1;i>=0;i--){
      result.preMultiplySelf(list.getItem(i).matrix);
    }
  }
  return result;
}

export function renderExactPair(section,manager,first,second){
  const line=first.localName==='line';
  const button=document.createElement('button'),report=document.createElement('p');
  button.dataset.exactPair='';
  button.textContent=line?'線分の交点を求める':'共通部分と面積を求める';
  const point=p=>'('+p.x+', '+p.y+')';
  report.style.overflowWrap='anywhere';report.setAttribute('role','status');
  button.onclick=()=>{
    try{
      const selected=window.selectedObjects;
      if(selected?.length!==2||![first,second].every(el=>el.isConnected&&selected.includes(el)&&manager.tools.select.canSelect(el)))
        throw Error('選択し直してください。');
      const project=el=>{
        const frame=drawingMatrix(manager.canvas,el);
        return vertices(el).map(p=>{
          const {x,y}=new DOMPoint(p.x,p.y).matrixTransform(frame);
          return {x,y};
        });
      };
      const value=manager.host.execute(line?'exactSegmentContact':'exactConvexIntersection',
        {first:project(first),second:project(second)});
      if(!value)throw Error('重複点のない、各64頂点までの凸多角形を選択してください。');
      report.textContent=value.kind==='none'?'共通部分はありません。':
        !line?'面積 '+value.area+'　'+value.points.map(point).join(' → '):
        value.kind==='point'?'交点 '+point(value.point):'重なり '+point(value.start)+' 〜 '+point(value.end);
    }catch(e){report.textContent=e.message;}
  };
  const note=document.createElement('p');
  note.textContent='図面座標に変換した後の数値を有理数として計算します。';
  section.append(button,report,note);
}
