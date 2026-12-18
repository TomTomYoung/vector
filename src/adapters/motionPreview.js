import {frameEvaluator} from '../model/geometryNodes.js';
import {wrappers} from '../model/nodes/contours.js';
import {renderContours} from './nodeArtwork.js';

const group=()=>document.createElementNS('http://www.w3.org/2000/svg','g');

// Keep the SVG paths of static branches mounted. Split only the final
// compositing tree; all geometric operations still go through the evaluator.
export function motionPreview(graph){
  const evaluate=frameEvaluator(graph),nodes=new Map(graph.nodes.map(n=>[n.id,n]));
  const root=group();
  function branch(id,parent,results){
    const n=nodes.get(id);
    // Neighbouring paths can share a blend or mask. Never split such a run.
    const split=n.type==='compose'?['back','lower','mid','upper','top']:n.type==='join'?['a','b']:null;
    if(split&&split.every(k=>results.get(n.inputs[k]).length)){
      const children=split.map(k=>n.inputs[k]);
      const shared=children.some((child,i)=>{
        const frame=results.get(child)[0]?.[wrappers]?.[0];
        return i&&frame&&frame===results.get(children[i-1]).at(-1)?.[wrappers]?.[0];
      });
      if(!shared){
        const draw=children.map(key=>branch(key,parent,results));
        return r=>draw.forEach(update=>update(r));
      }
    }
    if(n.type==='twoLink'&&['a','b','tip'].every(k=>results.get(n.inputs[k]).length)){
      const parts=['a','b','tip'].map(key=>{
        const g=group(),source=n.inputs[key];parent.append(g);
        return {g,source,update:branch(source,g,results)};
      });
      return r=>{
        let start=0;
        for(const part of parts){
          const count=r.get(part.source).length;
          if(count){
            const frame=r.get(id)[start][wrappers][0];
            part.g.setAttribute('transform','matrix('+frame.matrix.join(' ')+')');
          }
          part.update(r);start+=count;
        }
      };
    }
    if(n.type==='layerPose'||n.type==='layerStrength'){
      const g=group();parent.append(g);
      const draw=branch(n.inputs.geometry,g,results);
      if(n.type==='layerStrength'){g.style.isolation='isolate';g.style.mixBlendMode='normal';}
      return r=>{
        const frame=r.get(id)[0]?.[wrappers]?.[0];
        if(frame?.matrix)g.setAttribute('transform','matrix('+frame.matrix.join(' ')+')');
        if(frame?.blend)g.setAttribute('opacity',frame.opacity);
        draw(r);
      };
    }
    const g=group();parent.append(g);
    let previous;
    return r=>{
      const current=r.get(id);
      if(previous!==current){
        g.replaceChildren(renderContours(current));
        previous=current;
      }
    };
  }
  let update;
  const id=graph.nodes.find(n=>n.type==='output').inputs.geometry;
  function draw(clock){
    const result=evaluate(clock);
    update??=branch(id,root,result.results);
    update(result.results);
    return result;
  }
  return {root,draw};
}
