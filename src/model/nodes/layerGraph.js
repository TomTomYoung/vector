import {createNode as node,validateGraph,graphLimits} from '../geometryNodes.js';

export function regionNode(trace,paper,{ink,opacity,paths,detail},id,y){
  const scale=Math.min(paper.width/trace.width,paper.height/trace.height);
  const cx=paper.x+paper.width/2,cy=paper.y+paper.height/2;
  let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
  for(const ring of paths)for(let k=0;k<ring.length;k+=2){
    l=Math.min(l,ring[k]);r=Math.max(r,ring[k]);
    t=Math.min(t,ring[k+1]);b=Math.max(b,ring[k+1]);
  }
  const u=(l+r)/2,v=(t+b)/2;
  const n=node('pathLayer',id,0,y,{
    x:cx+(u-trace.width/2)*scale,y:cy+(v-trace.height/2)*scale,scale,ink,opacity,
    round:trace.epsilon?55:0,bleed:trace.epsilon?Math.min(100,scale*(detail ? .42:trace.epsilon*.92)):0
  });
  n.loops=paths.map(r=>r.map((a,i)=>a-(i%2?v:u)));
  return n;
}
export function layerGraph(trace,paper){
  const nodes=trace.layers.map((l,i)=>regionNode(trace,paper,l,'color'+(i+1),355*i));
  let group=nodes.slice();
  // Use the ordinary layer and join nodes so every branch can be rewired.
  let x=0;
  while(group.length>1){
    const next=[];
    x+=268;
    for(let i=0;i<group.length;){
      const left=group.length-i;
      if(left===1){next.push(group[i++]);break;}
      const keys=left>=5?['back','lower','mid','upper','top']:['a','b'];
      const batch=group.slice(i,i+keys.length);
      i+=keys.length;
      const inputs=Object.fromEntries(batch.map((n,j)=>[keys[j],n.id]));
      const y=Math.round((batch[0].y+batch.at(-1).y)/2);
      const n=node(keys.length===5?'compose':'join','merge'+nodes.length,x,y,{},inputs);
      nodes.push(n);next.push(n);
    }
    group=next;
  }
  nodes.push(node('output','end',x+268,group[0].y,{}, {geometry:group[0].id}));
  const graph={version:1,nodes};
  validateGraph(graph);
  if(JSON.stringify(graph).length>graphLimits.bytes)throw Error('保存上限を超えました。色数か解像度を下げてください。');
  return graph;
}
