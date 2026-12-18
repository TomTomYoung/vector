import {createNode,validateGraph,graphLimits} from '../geometryNodes.js';
import {regionNode} from './layerGraph.js';

// Reconstruct each material independently. A multiply/screen operation uses
// that material's own underpainting even where neighboring contours overlap.
export function paintGraph(trace,paper){
  const nodes=[],groups=[];
  const push=(node,title)=>{
    if(title)node.title=title;
    nodes.push(node);
    return node;
  };
  const add=(...args)=>push(createNode(...args));
  let row=trace.materials.map((m,i)=>{
    const id='paint'+(i+1),title='素材 '+(i+1),start=nodes.length;
    const layer=(key,name,ink,paths,y,detail)=>push(regionNode(trace,paper,
      {ink,paths,opacity:100,detail},id+key,y),title+'・'+name);
    const flat=layer('Base','下塗り',m.ink,m.base,0,false);
    // Keep transparent edges exact for simple icon art.
    if(m.base.every(p=>p.length<=8)||m.opacity<99){flat.values.round=0;flat.values.bleed=0;}
    let result=flat;
    if(m.gradient){
      result=add('slopeFill',id+'Ramp',275,0,m.gradient,{geometry:flat.id});
      result.title='下塗りのグラデーション';
    }
    for(const [j,l] of m.layers.entries()){
      const key='Coat'+(j+1),y=400*(j+1);
      const role=l.mode==='multiply'?'影':l.level>=2?'光沢':'明部';
      const top=layer(key,role+' '+l.level,l.ink,l.paths,y,true);
      if(l.paths.every(p=>p.length<=8)){top.values.round=0;top.values.bleed=0;}
      result=add('blendLayers',id+'Blend'+(j+1),550,y-160,{mode:l.mode},{a:result.id,b:top.id});
      result.title=role+'を重ねる';
    }
    if(m.opacity<100)result=add('layerStrength',id+'Opacity',825,result.y,{amount:m.opacity},{geometry:result.id});
    const y=i*175;
    groups.push({id,title,x:0,y,members:nodes.slice(start).map(n=>n.id)});
    return {id:result.id,y};
  });
  let x=275;
  while(row.length>1){
    const next=[];
    for(let i=0;i<row.length;){
      if(i===row.length-1){next.push(row[i]);break;}
      const keys=row.length-i>=5?['back','lower','mid','upper','top']:['a','b'];
      const batch=row.slice(i,i+keys.length);i+=keys.length;
      const y=(batch[0].y+batch.at(-1).y)/2;
      const inputs=Object.fromEntries(batch.map((n,j)=>[keys[j],n.id]));
      next.push(add(keys.length===5?'compose':'join','merge'+nodes.length,x,y,{},inputs));
    }
    row=next;x+=275;
  }
  add('output','end',x,row[0].y,{},{geometry:row[0].id});
  const graph={version:1,nodes,groups};
  validateGraph(graph);
  if(JSON.stringify(graph).length>graphLimits.bytes)throw Error('保存上限を超えました。解像度を下げてください。');
  return graph;
}
