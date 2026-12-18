// Utilities shared by the two portrait examples. They only build ordinary,
// editable nodes. No recipe code is needed when a saved drawing is opened.
export function drawingRecipe(add,s,X,Y){
  const groups=[],items=new Map(),root=[];
  let members=root;
  function put(type,id,title,values={},inputs={}){
    const n=add(type,id,0,0,values,inputs);
    if(title)n.title=title;
    items.set(id,n);members.push(id);return n;
  }
  function group(id,title,build){
    const parent=members;
    members=[];build();
    const g={id,title,members,x:0,y:0};
    items.set(id,g);groups.push(g);
    members=parent;members.push(id);
  }
  // The only path data stored by this example are editable cubic controls.
  function pen(id,title,paths,fill,ink='#1c2343',width=0,opacity=100,steps=9){
    const n=put('penPaths',id,title,{form:fill?'closed':'open',fill:fill||'#808080',ink,
      width:s*width,opacity,steps});
    n.strokes=paths.map(c=>c.map((v,i)=>+(i%2?Y(v):X(v)).toFixed(5)));
    return n;
  }
  function dot(x,y,rx,ry=rx){
    const a=.552285*rx,b=.552285*ry;
    return [x-rx,y,x-rx,y-b,x-a,y-ry,x,y-ry,x+a,y-ry,x+rx,y-b,x+rx,y,
      x+rx,y+b,x+a,y+ry,x,y+ry,x-a,y+ry,x-rx,y+b,x-rx,y];
  }
  const glow=(id,title,x,y,w,h,color,opacity)=>put('glow',id,title,{x:X(x),y:Y(y),rx:s*w,ry:s*h,color,opacity});
  const shade=(id,title,geometry,start,middle,end,offset=50,angle=90)=>
    put('shadedFill',id,title,{start,middle,end,offset,angle},{geometry});
  function taper(id,title,paths,ink,middle,opacity=100){
    pen(id+'Path',title+'の線',paths,null,ink,1,100,16);
    put('strokeProfile',id,title,{middle:middle*s,ink,opacity},{geometry:id+'Path'});
  }
  // Merge in painter's order with balanced subtrees for long layer stacks.
  function stack(id,title,...layers){
    let k=0;
    while(layers.length>1){
      const next=[];
      for(let j=0;j<layers.length;){
        const n=layers.length-j;
        if(n===1){next.push(layers[j++]);break;}
        const keys=n>=5?['back','lower','mid','upper','top']:['a','b'];
        const inputs=Object.fromEntries(keys.map(key=>[key,layers[j++]]));
        const partial=j<layers.length||next.length>0;
        next.push(put(keys.length===5?'compose':'join',partial?id+(++k):id,partial?title+'・'+k:title,{},inputs).id);
      }
      layers=next;
    }
  }

  // Lay out each editing scope by its own connections, including group ports.
  function layout(ids){
    const owner=new Map(),columns=[],levels=new Map();
    function index(id,parent){
      const n=items.get(id);
      if(n.members)n.members.forEach(child=>index(child,parent));
      else owner.set(id,parent);
    }
    for(const id of ids){
      const n=items.get(id);
      if(n.members)layout(n.members);
      index(id,id);
    }
    function depth(id){
      if(!levels.has(id)){
        levels.set(id,0);
        let x=0;
        for(const [leaf,group] of owner)if(group===id)for(const source of Object.values(items.get(leaf).inputs)){
          const other=owner.get(source);
          if(other&&other!==id)x=Math.max(x,1+depth(other));
        }
        levels.set(id,x);
      }
      return levels.get(id);
    }
    for(const id of ids)(columns[depth(id)]??=[]).push(items.get(id));
    columns.forEach((col,i)=>{
      let y=0;
      for(const n of col){
        n.x=i*278;n.y=y;
        y+=n.members?282:n.type==='litStroke'||n.type==='shadeSurface'?495:
          n.type==='penPaths'?316:155+Object.keys(n.values).length*36;
      }
      for(const n of col)n.y-=Math.round(y/2);
    });
  }
  function finish(positions){
    for(const id of root){
      const n=items.get(id);
      if(n.members)layout(n.members);
      [n.x,n.y]=positions[id];
    }
    return groups;
  }
  return {put,group,pen,dot,glow,shade,taper,stack,finish,groups};
}
