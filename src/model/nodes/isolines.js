import {assert,limit,mix,graphLimits} from './kit.js';

// A regular, row-major grid is also an ordinary points socket. The scalar
// series can pass through arbitrary numeric nodes before contour extraction.
export function gridSize(points,values){
  const cols=points.findIndex(p=>p.y!==points[0].y);
  const rows=points.length/cols;
  assert(cols>=2&&Number.isInteger(rows)&&rows>=2&&points.every((p,i)=>
    p.x===points[i%cols].x&&p.y===points[i-i%cols].y&&
    (!(i%cols)||p.x>points[i-1].x)&&(i<cols||p.y>points[i-cols].y)),
    '左上から行ごとに並んだ格子点を接続してください。');
  assert(values.length===points.length,'格子点と数列の個数をそろえてください。');
  return {cols,rows};
}

// Marching squares. Share by edge index, never rounded pixel position.
// The bilinear saddle determinant chooses between the two ambiguous cases.
// For a filled level set walk the high portions of the domain boundary too.
export function contours(points,values,cols,level,fill){
  const neighbors=new Map(),locations=new Map(),n=points.length;
  const put=(id,point)=>{
    if(!locations.has(id)){
      limit(locations.size+1,graphLimits.compound);
      locations.set(id,point);
      neighbors.set(id,[]);
    }
    return id;
  };
  const join=(u,v)=>{
    neighbors.get(u).push(v);neighbors.get(v).push(u);
  };
  const high=i=>values[i]>=level;
  function intersect(i,j){
    const id=2*i+Number(j-i===cols);
    if(!locations.has(id))put(id,mix(points[i],points[j],(level-values[i])/(values[j]-values[i])));
    return id;
  }
  function boundary(i,j){
    if(!high(i)&&!high(j))return;
    const corner=k=>put(-k-1,points[k]);
    join(high(i)?corner(i):intersect(i,j),high(j)?corner(j):intersect(i,j));
  }
  for(let a=0;a<n-cols;a++){
    if((a+1)%cols===0)continue;
    const b=a+1,d=a+cols,c=d+1;
    const A=high(a),B=high(b),C=high(c),D=high(d);
    if(A===B&&A===C&&A===D)continue;
    const keys=[];
    if(A!==B)keys.push(intersect(a,b));
    if(B!==C)keys.push(intersect(b,c));
    if(C!==D)keys.push(intersect(d,c));
    if(D!==A)keys.push(intersect(a,d));
    if(keys.length===2)join(...keys);
    else if((values[a]-level)*(values[c]-level)>=(values[b]-level)*(values[d]-level)){
      join(keys[0],keys[1]);join(keys[2],keys[3]);
    }else{
      join(keys[0],keys[3]);join(keys[1],keys[2]);
    }
  }
  if(fill){
    for(let i=0;i<cols-1;i++){boundary(i,i+1);boundary(n-cols+i,n-cols+i+1);}
    for(let i=0;i<n-cols;i+=cols){boundary(i,i+cols);boundary(i+cols-1,i+cols*2-1);}
  }
  const result=[],seen=new Set();
  function trace(start){
    const path=[];
    let prev,key=start;
    while(key!==undefined&&!seen.has(key)){
      seen.add(key);
      const p=locations.get(key),b=path.at(-1),a=path.at(-2);
      if(!b||p.x!==b.x||p.y!==b.y){
        if(a&&((a.x===b.x&&b.x===p.x)||(a.y===b.y&&b.y===p.y)))path.pop();
        path.push(p);
      }
      const next=neighbors.get(key).find(k=>k!==prev);
      prev=key;key=next;
    }
    const closed=key===start;
    if(closed&&path.length>1&&path[0].x===path.at(-1).x&&path[0].y===path.at(-1).y)path.pop();
    if(path.length>=(closed?3:2))result.push({points:path,closed});
  }
  for(const [k,v] of neighbors)if(v.length===1&&!seen.has(k))trace(k);
  for(const k of neighbors.keys())if(!seen.has(k))trace(k);
  return result;
}
