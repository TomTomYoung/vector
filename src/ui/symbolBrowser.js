// A standalone adapter. Only the numeric paths evaluated by the catalog are
// shared with consumers that don't need the complete graph editor.
export function createSymbolKit(catalog){
  const byId=new Map(catalog.map(item=>[item.id,item]));
  const svg=(name,props={})=>{
    const el=document.createElementNS('http://www.w3.org/2000/svg',name);
    for(const [k,v] of Object.entries(props))el.setAttribute(k,String(v));
    return el;
  };
  function drawing(id,{size=64,mirror=false,angle=0,anchor='',ink='#193452',width=1.8,x=0,y=0}={},pins=false){
    const item=byId.get(id),[a,b]=item.pins[anchor]??[0,0],k=size/64;
    const g=svg('g',{transform:'translate('+x+' '+y+') rotate('+angle+') scale('+(mirror?-k:k)+' '+k+') translate('+(-a)+' '+(-b)+')',
      fill:'none',stroke:ink,'stroke-width':width,'stroke-linejoin':'round'});
    if(item.outline)g.append(svg('path',{d:item.outline}));
    if(item.solid)g.append(svg('path',{d:item.solid,fill:ink}));
    if(pins)for(const [label,[cx,cy]] of Object.entries(item.pins)){
      const mark=svg('circle',{cx,cy,r:label===anchor?3.6:2.35,stroke:'white','stroke-width':.9,fill:label===anchor?'#d64e18':'#069780'});
      const name=svg('title');name.textContent=label;mark.append(name);g.append(mark);
    }
    return g;
  }
  const style=document.createElement('style');
  style.textContent=`
  #symbol-library{margin:auto;padding:0;border:0;border-radius:16px;background:#f5f8fa;color:#1a3145;
    width:min(1120px,96vw);height:min(755px,92dvh);max-width:100vw;max-height:100dvh;
    box-shadow:0 24px 70px #102c4255;overflow:hidden;font:14px/1.4 system-ui,sans-serif}
  #symbol-library[open]{display:grid;grid-template-rows:auto 1fr}
  #symbol-library::backdrop{background:#0e2337a8}
  #symbol-library *{box-sizing:border-box}
  #symbol-library :is(button,select,input){height:36px;min-width:0;padding:6px 10px;margin:0;border:1px solid #d3dfe7;
    border-radius:7px;background:white;color:#203a50;font:inherit;box-shadow:none;line-height:1.3}
  #symbol-library button{cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px}
  #symbol-library button:hover{background:#edf8f6;border-color:#71b4af}
  #symbol-library button[aria-pressed=true]{border-color:#008677;background:#e4f7f3!important;color:#005f56;box-shadow:inset 0 0 0 1px #008677}
  #symbol-library :focus-visible{outline:3px solid #2b94ce;outline-offset:-2px}
  #symbol-library .sl-head{display:flex;align-items:center;gap:10px;padding:16px 20px;border-bottom:1px solid #dbe4ec;background:white}
  #symbol-library .sl-head strong{font-size:18px;margin-right:12px}
  #symbol-library .sl-head input{flex:1}
  #symbol-library .sl-head output{min-width:54px;text-align:right;font-size:13px;color:#546b80}
  #symbol-library .sl-main{display:grid;grid-template-columns:minmax(0,1fr) 268px;min-height:0}
  #symbol-library .sl-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));align-content:start;gap:9px;padding:16px;overflow:auto}
  #symbol-library .sl-list button{position:relative;flex-direction:column;height:auto;min-height:118px;padding:10px 4px;font-size:12px;white-space:normal;line-break:strict}
  #symbol-library .sl-list svg{width:66px;height:66px}
  #symbol-library .sl-list b{position:absolute;right:7px;top:5px;color:#ba6607}
  #symbol-library .sl-list p{grid-column:1/-1;padding:1em}
  #symbol-library .sl-detail{background:white;border-left:1px solid #dde6ed;padding:18px;display:flex;flex-direction:column;gap:12px;overflow:auto}
  #symbol-library .sl-title{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:40px}
  #symbol-library .sl-title button{font-size:20px;padding:4px 9px}
  #symbol-library .sl-preview{background:radial-gradient(#c9d6df 1px,transparent 1px) center / 14px 14px,#f7fafc;border-radius:10px}
  #symbol-library .sl-preview svg{display:block;width:100%;height:clamp(115px,23dvh,206px)}
  #symbol-library .sl-options{display:grid;grid-template-columns:1fr 1fr;gap:10px 8px}
  #symbol-library label{display:grid;gap:4px;font-size:12px;color:#47627a;min-width:0}
  #symbol-library label :is(input,select){width:100%;font-size:14px}
  #symbol-library .sl-ink{padding:4px}
  #symbol-library .sl-detail small{font-size:12px;color:#52677b;line-height:1.6}
  #symbol-library .sl-place{margin-top:auto;background:#06786c;color:white;min-height:42px;font-weight:bold;border:0}
  #symbol-library .sl-place:hover{background:#005e53}
  #symbol-library .sl-detail[hidden]{display:none}
  .sl-hint{position:fixed;z-index:9999;bottom:20px;left:50%;transform:translateX(-50%);border-radius:10px;
    padding:10px 16px;background:#0e354b;color:white;font:14px/1.5 system-ui;box-shadow:0 4px 16px #001b3026;width:max-content;max-width:94vw}
  .sl-hint button{cursor:pointer;border:0;background:transparent;color:#87efdd;font:inherit;margin-left:12px}
  @media(max-width:740px){
    #symbol-library{width:100vw;height:100dvh;border-radius:0}
    #symbol-library .sl-head{display:grid;grid-template-columns:auto 1fr auto;gap:6px;padding:8px 10px}
    #symbol-library .sl-head input{grid-row:2;grid-column:1/3;width:100%}
    #symbol-library .sl-head strong{font-size:15px;margin:0}
    #symbol-library .sl-head select{width:100%}
    #symbol-library .sl-head output{grid-row:2;grid-column:3;min-width:38px}
    #symbol-library .sl-main{grid-template-columns:1fr;grid-template-rows:1fr auto}
    #symbol-library .sl-list{grid-template-columns:repeat(auto-fill,minmax(92px,1fr));padding:8px;gap:6px}
    #symbol-library .sl-list button{min-height:94px;font-size:11px;padding:6px 3px}
    #symbol-library .sl-list svg{width:52px;height:52px}
    #symbol-library .sl-detail{max-height:48dvh;display:grid;grid-template-columns:86px 1fr;gap:6px;padding:10px;border-top:1px solid #dde6ed}
    #symbol-library .sl-title{grid-column:1/-1;min-height:32px}
    #symbol-library .sl-title button{height:30px}
    #symbol-library .sl-options{grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;align-items:end}
    #symbol-library .sl-options :is(input,button,select){padding:2px;font-size:12px;height:32px}
    #symbol-library .sl-detail small{grid-column:1/-1;font-size:11px}
    #symbol-library .sl-preview svg{height:100%}
    #symbol-library .sl-place{grid-column:1/-1;min-height:38px}
  }`;
  const dialog=document.createElement('dialog');
  dialog.id='symbol-library';
  dialog.setAttribute('aria-label','記号ライブラリ');
  dialog.innerHTML=`
    <div class="sl-head"><strong>記号ライブラリ</strong>
      <input type="search" placeholder="記号名・略称で検索" aria-label="記号を検索" autofocus>
      <select aria-label="記号の分類"></select><output aria-live="polite"></output>
      <button aria-label="閉じる">✕</button>
    </div>
    <div class="sl-main"><div class="sl-list"></div>
      <div class="sl-detail">
        <div class="sl-title"><strong></strong><button aria-label="お気に入り" title="お気に入り"></button></div>
        <div class="sl-preview"></div>
        <div class="sl-options">
          <label>サイズ<input type="number" min="8" max="1024" value="64" required></label>
          <label>配置の基点<select class="sl-anchor"></select></label>
          <button class="sl-angle" title="90度回転">↻ 0°</button><button class="sl-flip" aria-pressed="false">左右反転</button>
          <label>線幅（64時）<input class="sl-width" type="number" min="0.5" max="6" step="0.1" value="1.8" required></label>
          <label>色<input class="sl-ink" type="color" value="#193452"></label>
        </div>
        <small></small><button class="sl-place">配置する</button>
      </div>
    </div>`;
  document.head.append(style);
  document.body.append(dialog);
  const el=sel=>dialog.querySelector(sel),q=el('[type=search]'),filter=el('.sl-head select'),list=el('.sl-list');
  const size=el('[type=number]'),anchor=el('.sl-anchor'),angle=el('.sl-angle'),flip=el('.sl-flip'),ink=el('.sl-ink'),width=el('.sl-width');
  const fav=el('.sl-title button'),favoriteKey='vector.symbols.favorites.1';
  let favorites=new Set();
  try{favorites=new Set(JSON.parse(localStorage.getItem(favoriteKey)))}catch{}
  let selected,rotation=0,mirror=false,confirmPick,button;
  const options=()=>({angle:rotation,mirror,ink:ink.value,width:Number(width.value),size:Number(size.value),anchor:anchor.value});
  const thumb=(item,large=false)=>{
    const root=svg('svg',{viewBox:'-39 -39 78 78','aria-hidden':'true'});
    root.append(drawing(item.id,large?{...options(),width:Number(width.value)||1.8,size:64,anchor:''}:{},large));
    if(large&&anchor.value){
      const [x,y]=item.pins[anchor.value];
      root.firstChild.append(svg('circle',{cx:x,cy:y,r:3.4,stroke:'white','stroke-width':1,fill:'#e55014'}));
    }
    return root;
  };
  function preview(){
    if(!selected)return;
    el('.sl-preview').replaceChildren(thumb(selected,true));
    angle.textContent='↻ '+rotation+'°';
    flip.setAttribute('aria-pressed',mirror);
    fav.textContent=favorites.has(selected.id)?'★':'☆';
    fav.setAttribute('aria-pressed',favorites.has(selected.id));
  }
  function choose(item,btn){
    button?.setAttribute('aria-pressed','false');
    selected=item;button=btn;
    el('.sl-detail').hidden=!item;
    if(!item)return;
    button.setAttribute('aria-pressed','true');
    el('.sl-title strong').textContent=item.name;
    anchor.replaceChildren(new Option('中央',''),...Object.keys(item.pins).map(k=>new Option('端子 '+k,k)));
    preview();
  }
  const normalize=t=>t.normalize('NFKC').toLowerCase().replace(/[-・]/g,' ');
  function refresh(){
    const tokens=normalize(q.value).trim().split(/\s+/);
    const items=catalog.filter(item=>{
      if(filter.value==='*'?!favorites.has(item.id):filter.value&&filter.value!==item.family)return false;
      const label=normalize([item.family,item.name,item.id,item.keywords].join(' '));
      return tokens.every(t=>/^[a-z]{2,3}$/.test(t)?label.split(/[^a-z0-9]+/).includes(t):label.includes(t));
    });
    el('output').textContent=items.length+' 点';
    list.replaceChildren();
    if(!items.length){
      const p=document.createElement('p');
      p.textContent=filter.value==='*'?'お気に入りに該当する記号がありません。記号の ☆ で登録できます。':'該当する記号がありません。分類や検索語を変更してください。';
      list.append(p);choose(null);return;
    }
    for(const item of items){
      const btn=document.createElement('button');
      btn.dataset.symbol=item.id;
      btn.append(thumb(item),item.name);
      btn.setAttribute('aria-pressed','false');
      btn.onclick=()=>choose(item,btn);
      btn.ondblclick=()=>accept();
      if(favorites.has(item.id)){const star=document.createElement('b');star.textContent='★';btn.append(star)}
      list.append(btn);
    }
    const next=items.find(i=>i===selected)??items[0];
    choose(next,list.children[items.indexOf(next)]);
    list.scrollTop=0;
    button.scrollIntoView({block:'nearest'});
  }
  function accept(){
    if(!selected||!size.reportValidity()||!width.reportValidity())return;
    dialog.close();confirmPick(selected.id,options());
  }
  filter.add(new Option('すべての分類',''));
  filter.add(new Option('★ お気に入り','*'));
  for(const f of new Set(catalog.map(i=>i.family)))filter.add(new Option(f,f));
  filter.onchange=q.oninput=refresh;
  q.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)accept()};
  dialog.addEventListener('keydown',e=>e.stopPropagation());
  fav.onclick=()=>{
    const id=selected.id;
    if(favorites.has(id))favorites.delete(id);else favorites.add(id);
    try{localStorage.setItem(favoriteKey,JSON.stringify([...favorites]))}catch{}
    if(filter.value==='*')return refresh();
    if(!favorites.has(id))button.querySelector('b')?.remove();
    else{const star=document.createElement('b');star.textContent='★';button.append(star)}
    preview();
  };
  angle.onclick=()=>{rotation=(rotation+90)%360;preview()};
  flip.onclick=()=>{mirror=!mirror;preview()};
  anchor.onchange=ink.oninput=width.oninput=preview;
  el('.sl-head button').onclick=()=>dialog.close();
  el('.sl-place').onclick=accept;
  function open(note,callback){
    confirmPick=callback;
    el('.sl-detail small').textContent=note;
    if(!selected){q.value='';filter.value=''}
    dialog.showModal();refresh();q.focus();q.select();
  }
  // The preview is a direct child of the drawing and never enters history.
  function place({canvas,parent=canvas,id,options,toPoint,commit,onCancel}){
    const controller=new AbortController();
    const listen=(type,fn)=>window.addEventListener(type,fn,{capture:true,signal:controller.signal});
    const hint=document.createElement('div'),cancel=document.createElement('button');
    hint.className='sl-hint';cancel.textContent='中止';
    hint.append(byId.get(id).name+' ｜ クリックで配置・Shiftで連続',cancel);
    document.body.append(hint);
    const ghost=svg('g',{'data-vector-preview':'',class:'move-preview','pointer-events':'none',opacity:.7});
    ghost.append(drawing(id,options,true));
    parent.append(ghost);
    ghost.style.visibility='hidden';
    const old=canvas.style.cursor;
    canvas.style.cursor='crosshair';
    function stop(){
      controller.abort();ghost.remove();hint.remove();canvas.style.cursor=old;onCancel?.();
    }
    cancel.onclick=stop;
    listen('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();stop()}});
    listen('pointermove',e=>{
      if(!parent.isConnected)return stop();
      if(!canvas.contains(e.target)){ghost.style.visibility='hidden';return}
      e.stopImmediatePropagation();
      const p=toPoint(e,ghost);
      ghost.setAttribute('transform','translate('+p.x+' '+p.y+')');
      ghost.style.visibility='visible';
    });
    for(const type of ['pointerdown','mousedown','mouseup','pointerup','click']){
      listen(type,e=>{
        if(!canvas.contains(e.target)){
          if(type==='pointerdown'&&!hint.contains(e.target))stop();
          return;
        }
        e.stopImmediatePropagation();
        if(type!=='click'||e.button!==0)return;
        if(!parent.isConnected)return stop();
        const p=toPoint(e,ghost);
        if(!e.shiftKey)stop();
        try{
          const updated=commit({...options,x:p.x,y:p.y});
          if(e.shiftKey){parent=updated??parent;parent.append(ghost)}
        }catch(err){stop();alert(err.message)}
      });
    }
    return stop;
  }
  return {open,drawing,byId,place};
}
