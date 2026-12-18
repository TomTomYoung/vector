// A group is an editing scope. Edges always refer to actual nodes, even when
// leaving and re-entering the same group. No implicit joins or evaluation order.
function check(ok,message){
  if(!ok)throw Error(message);
}
export function indexGroups(graph){
  const groups=new Map(),parent=new Map();
  const items=new Map(graph.nodes.map(n=>[n.id,n]));
  if(graph.groups!==undefined){
    check(Array.isArray(graph.groups)&&graph.groups.length<=128,'グループは128個までです。');
    for(const g of graph.groups){
      check(g&&typeof g.id==='string'&&/^[a-zA-Z][\w-]{0,39}$/.test(g.id)&&!items.has(g.id),'グループIDが不正か重複しています。');
      check(typeof g.title==='string'&&g.title.trim()&&g.title.length<=60,'グループ名は1〜60文字で指定してください。');
      check([g.x,g.y].every(v=>Number.isFinite(v)&&Math.abs(v)<=1e5),'グループの位置が不正です。');
      check(Array.isArray(g.members)&&g.members.length&&g.members.length<=255,'グループの内容が不正です。');
      groups.set(g.id,g);items.set(g.id,g);
    }
    for(const g of groups.values())for(const id of g.members){
      check(items.has(id)&&items.get(id).type!=='output','存在しない項目や図面への出力はグループに入れられません。');
      check(!parent.has(id),'同じ項目を重複して登録できません。');
      parent.set(id,g.id);
    }
    for(const id of groups.keys()){
      let steps=0;
      for(let p=id;parent.has(p);p=parent.get(p))check(++steps<=groups.size,'グループを循環させることはできません。');
    }
  }
  const members=scope=>scope?groups.get(scope).members.map(id=>items.get(id)):[...items.values()].filter(n=>!parent.has(n.id));
  return {items,groups,parent,members};
}

// Build the visible connections in one scope. A boundary port identifies
// its original socket, so one output feeding several targets stays one port.
export function groupView(graph,scope=null,flat=false){
  const index=indexGroups(graph);
  const {parent,groups,members}=index;
  if(flat||!groups.has(scope))scope=null;
  const entries=flat?graph.nodes:members(scope);
  const owner=new Map();
  for(const {id} of graph.nodes){
    let item=id;
    if(!flat)while(parent.has(item)&&parent.get(item)!==scope)item=parent.get(item);
    if(!scope||parent.get(item)===scope)owner.set(id,item);
  }
  const edges=[];
  for(const n of graph.nodes)for(const [key,source] of Object.entries(n.inputs)){
    const from=owner.get(source),to=owner.get(n.id);
    if(from!==to)edges.push({from,to,source,target:n.id,key});
  }
  return {...index,scope,entries,owner,edges};
}

function updated(graph,groups){
  const next={...graph,groups};
  if(!groups.length)delete next.groups;
  indexGroups(next);
  return next;
}
export function groupItems(graph,ids,title){
  const {items,parent}=indexGroups(graph);
  const first=items.get(ids[0]);
  check(first&&ids.every(id=>items.has(id)&&parent.get(id)===parent.get(first.id)),'同じ階層の項目を選んでください。');
  let i=1;
  while(items.has('group'+i))i++;
  const group={id:'group'+i,title:title.trim(),members:[...ids],x:first.x,y:first.y};
  const groups=(graph.groups??[]).map(g=>g.id===parent.get(first.id)?
    {...g,members:[...g.members.filter(id=>!ids.includes(id)),group.id]}:g);
  return updated(graph,[...groups,group]);
}
export function ungroup(graph,id){
  const group=indexGroups(graph).groups.get(id);
  check(group,'解除するグループを選んでください。');
  return updated(graph,graph.groups.filter(g=>g.id!==id).map(g=>g.members.includes(id)?
    {...g,members:g.members.flatMap(key=>key===id?group.members:key)}:g));
}
export function renameGroup(graph,id,title){
  check(indexGroups(graph).groups.has(id),'グループを選んでください。');
  return updated(graph,graph.groups.map(g=>g.id===id?{...g,title:title.trim()}:g));
}
// Drop empty ancestors on deletion, or when the last child moves out.
export function moveItems(graph,ids,destination){
  const {items,groups,parent}=indexGroups(graph);
  check(!destination||groups.has(destination),'移動先が見つかりません。');
  check(ids.length&&ids.every(id=>items.has(id)&&items.get(id).type!=='output'),'移動する項目を選んでください。');
  for(let id=destination;id;id=parent.get(id))check(!ids.includes(id),'自分自身や子グループには移動できません。');
  const removed=new Set(ids);
  let list=[...groups.values()];
  while(removed.size){
    const next=[];
    for(const g of list){
      const members=g.members.filter(id=>!removed.has(id));
      if(g.id===destination)members.push(...ids);
      if(members.length)next.push({...g,members});
      else removed.add(g.id);
    }
    if(next.length===list.length){list=next;break;}
    list=next;
  }
  return updated(graph,list);
}
