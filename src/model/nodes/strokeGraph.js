import {createNode,validateGraph,graphLimits} from '../geometryNodes.js';

export const maxBranches=20,fullDetail=12;
// The rest stays editable as ordinary paths. Sort in a color/weight space
// and split the widest cluster first, retaining each cubic centerline.
function bundles(branches,selected){
  const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];
  const rows=[];
  for(const [i,b] of branches.entries())if(!selected.includes(i)){
    const rgb=[1,3,5].map(j=>median(b.colors.map(c=>parseInt(c.slice(j,j+2),16))));
    const width=median(b.left.map((v,i)=>v+b.right[i]));
    rows.push({b,coords:[...rgb,Math.log2(width)*45,median([...b.alpha])*160]});
  }
  if(!rows.length)return [];
  const bins=[rows];
  while(bins.length<16){
    let score=18,axis,index;
    for(const [i,bin] of bins.entries())for(let j=0;j<5;j++){
      const values=bin.map(r=>r.coords[j]),range=Math.max(...values)-Math.min(...values);
      if(range>score){score=range;axis=j;index=i;}
    }
    if(index===undefined)break;
    const bin=bins[index].sort((a,b)=>a.coords[axis]-b.coords[axis]);
    bins.push(bin.splice(Math.floor(bin.length/2)));
  }
  const batches=[];
  for(const bin of bins){
    let batch,segments;
    for(const row of bin){
      const m=(row.b.controls.length-2)/6;
      if(!batch||batch.length===128||segments+m>768){batch=[];batches.push(batch);segments=0;}
      batch.push(row);segments+=m;
    }
  }
  return batches.map(batch=>{
    const at=i=>median(batch.map(v=>v.coords[i]));
    return {ink:'#'+[0,1,2].map(i=>at(i).toString(16).padStart(2,'0')).join(''),
      width:2**(at(3)/45),opacity:at(4)/1.6,strokes:batch.map(v=>v.b.controls)};
  });
}
export function strokeGraph(trace,paper,selection=trace.branches.slice(0,maxBranches).map((_,i)=>i),includeRest=false,relight=false){
  if(!selection.length||selection.length>maxBranches||new Set(selection).size!==selection.length||
     !selection.every(i=>Number.isInteger(i)&&trace.branches[i]))throw Error('1〜20本の線を選んでください。');
  if(relight&&selection.length>maxBranches-1)throw Error('光源と立体を追加するときは19本まで選んでください。');
  if(includeRest&&selection.length>fullDetail)throw Error('全体を取り込むときに筆圧を調整できる線は12本までです。');
  const scale=Math.min(paper.width/trace.width,paper.height/trace.height);
  const x=paper.x+(paper.width-trace.width*scale)/2,y=paper.y+(paper.height-trace.height*scale)/2;
  const nodes=[],groups=[];
  const add=(...args)=>{const n=createNode(...args);nodes.push(n);return n;};
  if(relight){
    const rx=trace.width*scale/2,ry=trace.height*scale/2;
    add('ellipsoidSurface','form',-310,-100,{x:x+rx,y:y+ry,rx,ry,rz:Math.min(rx,ry)}).title='線を載せる立体';
    add('sunLight','sun',-310,340).title='線の共通光源';
  }
  const round=n=>+n.toFixed(4);
  let row=selection.map((index,i)=>{
    const b=trace.branches[index],id='branch'+(index+1);
    const line=add('penPaths',id+'Path',0,72,{form:'open',steps:6});
    line.title='中心線';
    line.strokes=[b.controls.map((v,i)=>round(v*scale+(i%2?y:x)))];
    const inputs={geometry:line.id};
    for(const [key,title,c,r] of [['left','左の幅',0,405],['right','右の幅',270,405],
      ['colors','線の色',270,15],['alpha','濃度',270,175]]){
      const n=add(key==='colors'?'colorList':'numberList',id+key,c,r);
      n.title=title;
      n.samples=b[key].map(v=>key==='left'||key==='right'?round(v*scale):v);
      inputs[key]=n.id;
    }
    const ink=relight?add('relightStroke',id+'Ink',550,0,{count:b.left.length},{...inputs,surface:'form',light:'sun'}):
      add('sideTintStroke',id+'Ink',550,135,{},inputs);
    const top=i*(relight?196:145);
    groups.push({id,title:'線 '+(index+1)+(b.loop?'・環':''),x:0,y:top,members:[...Object.values(inputs),ink.id]});
    return {id:ink.id,y:top};
  });
  if(includeRest){
    const batches=bundles(trace.branches,selection);
    const count=batches.reduce((m,b)=>m+b.strokes.reduce((n,c)=>n+(c.length-2)/6,0),0);
    if(count>4600)throw Error('線の区間が多すぎます。近似を大まかにするか、最短の長さを上げてください。');
    const others=batches.map(({ink,width,opacity,strokes},i)=>{
      const line=add('penPaths','rest'+i,0,340*i,{form:'open',steps:4,ink,width:round(width*scale),opacity:Math.min(100,round(opacity))});
      line.title='同系の線 '+(i+1)+'・'+strokes.length+'本';
      line.strokes=strokes.map(c=>c.map((v,j)=>round(v*scale+(j%2?y:x))));
      return line;
    });
    if(others.length){
      const start=nodes.length-others.length;
      const merged=combine(others);
      groups.push({id:'rest',title:'その他の線',x:0,y:-170,members:nodes.slice(start).map(n=>n.id)});
      row.unshift({id:merged.id,y:-170});
    }
  }
  function combine(row){
    let column=0;
    while(row.length>1){
      const next=[];column+=270;
      for(let i=0;i<row.length;){
        if(i+1===row.length){next.push(row[i]);break;}
        const keys=row.length-i>=5?['back','lower','mid','upper','top']:['a','b'];
        const batch=row.slice(i,i+keys.length);i+=keys.length;
        const links=Object.fromEntries(keys.map((k,j)=>[k,batch[j].id]));
        const n=add(keys.length===5?'compose':'join','join'+nodes.length,column,(batch[0].y+batch.at(-1).y)/2,{},links);
        next.push(n);
      }
      row=next;
    }
    return {...row[0],x:column};
  }
  const result=combine(row);
  add('output','end',result.x+270,result.y,{}, {geometry:result.id});
  const graph={version:1,nodes,groups};
  validateGraph(graph);
  if(JSON.stringify(graph).length>graphLimits.bytes)throw Error('保存上限を超えました。線の本数を減らしてください。');
  return graph;
}
