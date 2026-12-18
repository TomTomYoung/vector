import {groupItems,groupView,moveItems,renameGroup,ungroup} from '../model/nodeGroups.js';
import {nodeTypes,typeNames} from '../model/geometryNodes.js';

export const groupLayout=`
  <nav class="gn-path" aria-label="グループ階層" hidden>
    <div></div><button type="button" data-do="manage">名前・解除</button>
    <button type="button" data-do="flat">全配線</button>
  </nav>
  <form class="gn-group-panel" hidden>
    <div><strong>グループを作成</strong><button type="button" data-do="closeGroup" aria-label="グループの操作を閉じる">×</button></div>
    <label>名前<input maxlength="60" placeholder="例　顔" aria-label="グループ名" required></label>
    <div class="gn-group-list"></div>
    <output role="status"></output>
    <div><button type="button" data-do="allItems">全選択</button>
      <button type="button" data-do="ungroup">グループ解除</button>
      <button type="submit" class="gn-primary" data-do="makeGroup">まとめる</button></div>
    <div class="gn-move"><select aria-label="移動先のグループ"></select><button type="button" data-do="moveItems">選択を移動</button></div>
  </form>`;

function make(tag,cls,text){
  const el=document.createElement(tag);
  if(cls)el.className=cls;
  if(text!=null)el.textContent=text;
  return el;
}
function btn(text,click,cls){
  const b=make('button',cls,text);b.type='button';b.onclick=click;return b;
}
const label=n=>n.title||nodeTypes[n.type]?.label||n.id;
export class GroupEditor {
  constructor(editor){
    this.e=editor;
    this.panel=editor.find('.gn-group-panel');
    this.name=this.panel.querySelector('input');
    this.list=this.panel.querySelector('.gn-group-list');
    this.path=editor.find('.gn-path');
    this.chosen=new Set();
    this.reset();
    editor.action('groups').onclick=()=>this.panel.hidden?this.show():this.close();
    editor.action('closeGroup').onclick=()=>this.close();
    editor.action('manage').onclick=()=>this.show(true);
    editor.action('flat').onclick=()=>this.go(this.scope,!this.flat);
    editor.action('allItems').onclick=()=>{
      const boxes=[...this.list.querySelectorAll('input')],all=boxes.every(b=>b.checked);
      for(const box of boxes)box.checked=!all;
      this.count();
    };
    const edited=fn=>{
      try{
        const [graph,scope,arrange=true]=fn();
        editor.graph=graph;
        this.go(scope,false,arrange);
        if(!arrange)editor.commit();
      }catch(err){this.panel.querySelector('output').textContent=err.message;}
    };
    this.panel.onsubmit=event=>{
      event.preventDefault();
      edited(()=>{
        if(this.manage)return [renameGroup(editor.graph,this.scope,this.name.value),this.scope,false];
        return [groupItems(editor.graph,this.ids(),this.name.value),this.scope];
      });
    };
    editor.action('ungroup').onclick=()=>edited(()=>[ungroup(editor.graph,this.scope),this.view.parent.get(this.scope)]);
    editor.action('moveItems').onclick=()=>edited(()=>{
      const to=this.panel.querySelector('select').value;
      return [moveItems(editor.graph,this.ids(),to||null),to||null];
    });
    this.list.onchange=()=>this.count();
  }
  reset(){
    this.scope=null;this.flat=false;this.flatLayout=new Map();this.close();this.chosen.clear();
  }
  close(){
    this.panel.hidden=true;
    this.e.action('groups').setAttribute('aria-expanded','false');
  }
  ids(){return [...this.list.querySelectorAll(':checked')].map(el=>el.value);}
  count(){
    const size=this.ids().length;
    this.panel.querySelector('output').textContent=size?size+' 件を選択中':'同じ階層のノードやグループを選択';
    this.e.action('makeGroup').disabled=this.e.action('moveItems').disabled=!size;
  }
  show(manage=false){
    const e=this.e,{groups,entries,parent}=this.view;
    if(this.flat)return this.go(this.scope);
    e.togglePicker(false);e.clearLink();
    this.manage=manage;
    this.panel.hidden=false;
    e.action('groups').setAttribute('aria-expanded','true');
    this.panel.querySelector('strong').textContent=manage?'グループを編集':'グループを作成';
    this.name.value=manage?groups.get(this.scope).title:'';
    this.list.hidden=e.action('allItems').hidden=manage;
    e.action('ungroup').hidden=!manage;
    e.action('makeGroup').textContent=manage?'名前を変更':'まとめる';
    e.action('makeGroup').disabled=false;
    this.list.replaceChildren();
    this.panel.querySelector('output').textContent=manage?'解除すると中身が一つ上の階層に戻ります。':'';
    const destination=this.panel.querySelector('select');
    destination.replaceChildren();
    if(!manage){
      for(const item of entries){
        if(item.type==='output')continue;
        const row=make('label'),box=make('input');
        box.type='checkbox';box.value=item.id;
        box.checked=this.chosen.size?this.chosen.has(item.id):e.selected===item.id;
        row.append(box,make('span','',label(item)),make('small','',groups.has(item.id)?'グループ':item.id));
        this.list.append(row);
      }
      if(this.scope)destination.add(new Option('最上位',''));
      for(const g of groups.values())if(g.id!==this.scope){
        let text=g.title;
        for(let id=parent.get(g.id);id;id=parent.get(id))text=groups.get(id).title+' › '+text;
        destination.add(new Option(text,g.id));
      }
      this.count();
    }
    destination.parentElement.hidden=!destination.length;
    this.name.select();this.name.focus();
  }
  mark(id){
    if(this.flat||!this.view.entries.some(n=>n.id===id&&n.type!=='output'))return;
    if(this.chosen.has(id))this.chosen.delete(id);else this.chosen.add(id);
    this.e.cards.get(id).classList.toggle('gn-marked',this.chosen.has(id));
    this.updateButton();
  }
  updateButton(){
    this.e.action('groups').textContent=this.flat?'階層へ':this.chosen.size?'まとめる ('+this.chosen.size+')':'グループ';
  }
  go(scope,flat=false,arrange=false){
    const e=this.e;
    this.scope=scope??null;this.flat=flat;
    if(!flat)this.flatLayout.clear();
    e.selected=null;e.drag=null;e.rebuild(false);
    if(arrange||flat)e.arrange();else e.fit(false);
    e.board.focus({preventScroll:true});
  }
  prepare(){
    this.close();this.chosen.clear();
    if(!this.e.graph.groups?.length){this.flat=false;this.flatLayout.clear();}
    const view=this.view=groupView(this.e.graph,this.scope,this.flat);
    if(!this.flat)this.scope=view.scope;
    else if(!view.groups.has(this.scope))this.scope=null;
    // The expanded wiring diagram has its own temporary layout. Moving a
    // card here must not move it inside a collapsed group.
    if(this.flat)view.entries=view.entries.map(n=>{
      const pos=this.flatLayout.get(n.id);
      const item=pos?{...n,x:pos.x,y:pos.y}:{...n};
      this.flatLayout.set(n.id,item);
      view.items.set(n.id,item);
      return item;
    });
    this.updateButton();
    const trail=this.path.firstElementChild;
    trail.replaceChildren();
    this.path.hidden=!view.groups.size;
    if(this.flat)trail.append(make('strong','','全ノードと配線を表示中'));
    else{
      const chain=[];
      for(let id=this.scope;id;id=view.parent.get(id))chain.unshift(id);
      for(const id of [null,...chain]){
        if(id)trail.append(make('span','','›'));
        const b=btn(id?view.groups.get(id).title:'全体',()=>this.go(id));
        b.dataset.scope=id??'';
        if(id===this.scope)b.setAttribute('aria-current','page');
        trail.append(b);
      }
      trail.scrollLeft=trail.scrollWidth;
    }
    this.e.action('manage').hidden=this.flat||!this.scope;
    this.e.action('flat').textContent=this.flat?'階層に戻る':'全配線';
    return view;
  }
  // Real node cards remain available for handles and validation. Draw proxy
  // sockets only for edges that cross a boundary in the current view.
  render(renderSocket){
    const e=this.e,{groups,entries,edges,items}=this.view;
    this.visible=[...entries];
    const cardFor=(item,boundary=false)=>{
      const card=make('article','gn-card gn-group'+(boundary?' gn-boundary':''));
      card.dataset.id=item.id;
      const head=make('div','gn-head');
      if(boundary)head.textContent=item.title;
      else{
        const handle=btn(item.title,event=>{if(!event.detail)e.focusCard(item);},'gn-handle');
        handle.title=item.title;
        head.append(handle,make('span','',item.members.length+' 件'));
        const open=btn('開く ›',()=>this.go(item.id),'gn-open');
        open.setAttribute('aria-label',item.title+' を開く');
        head.append(open);
      }
      card.append(head);e.stage.append(card);e.cards.set(item.id,card);e.position(item);
      return card;
    };
    for(const item of entries)if(groups.has(item.id))cardFor(item);
    const sockets=new Map();
    const endpoint=(side,id,key)=>{
      const real=e.cards.get(id).querySelector(key?'[data-input="'+key+'"]':'[data-output]');
      if(side===id)return real;
      const token=id+'#'+(key||'');
      if(sockets.has(token))return sockets.get(token);
      let card=e.cards.get(side??(key?'@out':'@in'));
      if(!card){
        const n={id:key?'@out':'@in',title:key?'外部への出力':'外部からの入力',
          x:key?Math.max(...entries.map(n=>n.x))+272:Math.min(...entries.map(n=>n.x))-272,
          y:Math.min(...entries.map(n=>n.y))};
        card=cardFor(n,true);this.visible.push(n);
      }
      const n=items.get(id);
      const title=label(n)+(key?'・'+nodeTypes[n.type].fields[key].label:'');
      const row=make('div','gn-field'),port=renderSocket(real.dataset.kind,title,key);
      port.dataset.node=id;port.classList.add('connected');
      const caption=make('span','',title);caption.title=title+' ('+typeNames[real.dataset.kind]+' / '+id+')';
      row.append(port,caption);
      if(key){
        const cut=btn('×',()=>e.connect(null,id,key),'gn-cut');
        cut.setAttribute('aria-label',title+' の接続を外す');row.append(cut);
      }
      card.append(row);sockets.set(token,port);
      return port;
    };
    this.wires=edges.map(({from,to,source,target,key})=>[endpoint(from,source),endpoint(to,target,key)]);
  }
}
