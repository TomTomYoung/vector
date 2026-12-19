import {Playback,timelineMarkup} from './playback.js';
import {keyButton} from './keyEditor.js';
import {sampleButton} from './sampleEditor.js';
import {GroupEditor,groupLayout} from './nodeGroupView.js';
import {moveItems} from '../model/nodeGroups.js';
import {handles,layerPanel,curveRow} from './nodeHandles.js';
import {chooseImage} from './imageTrace.js';
import {portraitPanel} from './portraitPanel.js';
import {extraExamples} from '../model/nodes/examples.js';
import {categories,searchLibrary,describeLink} from './nodeLibrary.js';
import {createNode,nodeTypes,typeNames,exampleGraph,validateGraph,evaluateGraph,evaluateNode,parseGraph,linkNodes,graphLimits} from '../model/geometryNodes.js';
import {graphAttribute,applyGraph,editableLayer,paperBounds,snapshotSelection,renderContours} from '../adapters/nodeArtwork.js';
import {icon} from './studioIcons.js';

const svgNS='http://www.w3.org/2000/svg';
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const node=(tag,cls,text)=>{
  const el=document.createElement(tag);
  if(cls)el.className=cls;
  if(text!=null)el.textContent=text;
  return el;
};
function button(title,cls,text){
  const el=node('button',cls,text);
  el.type='button';el.title=title;el.setAttribute('aria-label',title);
  return el;
}
function renderSocket(kind,label,key){
  const el=button((key?'入力 ':'出力 ')+label+'（'+typeNames[kind]+'）','gn-port');
  el.dataset.kind=kind;
  if(key)el.dataset.input=key;
  else el.dataset.output=kind;
  return el;
}
// A single output may feed multiple columns. Keep long forward wires away
// from the input sockets on any intervening cards.
function wirePath(a,b,boxes){
  const k=Math.max(45,Math.abs(b.x-a.x)*.48);
  const direct='M'+a.x+' '+a.y+'C'+(a.x+k)+' '+a.y+' '+(b.x-k)+' '+b.y+' '+b.x+' '+b.y;
  if(b.x-a.x<200)return direct;
  const blocked=boxes.filter(r=>r.left>a.x+20&&r.right<b.x-20);
  if(!blocked.some(r=>r.top<Math.max(a.y,b.y)&&r.bottom>Math.min(a.y,b.y)))return direct;
  const middle=(a.y+b.y)/2;
  let above=middle,below=middle;
  for(const r of blocked.sort((x,y)=>y.top-x.top)){
    if(above>r.top&&above<r.bottom)above=r.top;
  }
  for(const r of blocked.sort((x,y)=>x.bottom-y.bottom)){
    if(below>r.top&&below<r.bottom)below=r.bottom;
  }
  const y=middle-above<below-middle?above:below;
  const dx=Math.min(42,...blocked.map(r=>Math.min(r.left-a.x,b.x-r.right)-9));
  const bend=.72*dx;
  return `M${a.x} ${a.y} C${a.x+bend} ${a.y} ${a.x+dx-bend} ${y} ${a.x+dx} ${y} H${b.x-dx} C${b.x-dx+bend} ${y} ${b.x-bend} ${b.y} ${b.x} ${b.y}`;
}
function initialSelection(graph){
  return graph.nodes.find(n=>n.type==='time')?.id??graph.nodes.find(n=>nodeTypes[n.type].output==='series')?.id??
    graph.nodes.find(n=>n.type==='circlePoints')?.id??graph.nodes[0].id;
}
const chromatic=kind=>['color','colors','palette'].includes(kind);
function colorPreview(element,kind,value,compact=false){
  const stops=kind==='palette'?value.map(s=>s.color+Math.round(s.alpha*255).toString(16).padStart(2,'0')+' '+s.at*100+'%'):kind==='color'?[value]:
    Array.from({length:Math.min(48,value.length)},(_,i)=>value[Math.round((value.length-1)*i/Math.max(1,Math.min(48,value.length)-1))]);
  const swatch=node('span',kind==='color'?'gn-swatch gn-solid':'gn-swatch');
  const ramp=stops.length===1?stops[0]:'linear-gradient(to right,'+stops.join(',')+')';
  if(kind==='palette')swatch.style.backgroundImage=ramp+',repeating-conic-gradient(#dae1ec 0 25%,#fff 0 50%)';
  else swatch.style.background=ramp;
  const summary=kind==='color'?value:kind==='palette'?value.map(s=>s.color).join(' · '):value.length+' 色';
  element.title=summary;
  if(!compact||kind==='color')element.append(document.createTextNode(kind==='palette'?value.length+' 色':summary));
  element.append(swatch);
}
function previewSeries(status,label,values){
  const n=values.length;
  const lo=values.reduce((a,b)=>Math.min(a,b)),hi=values.reduce((a,b)=>Math.max(a,b));
  const fmt=x=>Number(x.toPrecision(5));
  status.textContent=label+'　'+n+'個（'+fmt(lo)+' 〜 '+fmt(hi)+'）';
  status.title=values.slice(0,16).map(fmt).join('、')+(n>16?'…':'');
  const chart=document.createElementNS(svgNS,'svg'),line=document.createElementNS(svgNS,'polyline');
  chart.setAttribute('viewBox','0 0 240 26');
  chart.setAttribute('preserveAspectRatio','none');chart.setAttribute('aria-hidden','true');
  const samples=Math.max(2,Math.min(512,n));
  const points=Array.from({length:samples},(_,i)=>{
    const t=i/(samples-1),v=values[Math.round(t*(n-1))];
    return 240*t+','+(lo===hi?13:24-22*(v-lo)/(hi-lo));
  });
  line.setAttribute('points',points.join(' '));chart.append(line);status.append(chart);
}
const layout=`
  <header class="gn-header">
    <h2 id="gn-title">ジオメトリノード</h2>
    <button data-do="undo" aria-label="ノード操作を元に戻す" title="元に戻す (Ctrl+Z)"></button>
    <button data-do="redo" aria-label="ノード操作をやり直す" title="やり直す (Ctrl+Y)"></button>
    <div class="gn-space"></div>
    <select aria-label="作例に切り替える" id="gn-examples">
      <option value="">作例・新規</option><option value="empty">白紙から作る</option>
      <optgroup label="基本の配置">
        <option value="flower">花の輪</option><option value="mesh">三角形の網</option><option value="stars">星のリース</option>
      </optgroup>
    </select>
    <button data-do="trace" title="画像をノードに分解" aria-label="画像をノードに分解">画像<span>を分解</span></button>
    <button data-do="load" aria-label="ノードJSONを開く" title="ノードJSONを開く"></button>
    <input type="file" hidden accept=".json,application/json">
    <button data-do="save" aria-label="ノードJSONを保存" title="ノードJSONを保存"></button>
    <button data-do="cancel">取消</button>
    <button class="gn-primary" data-do="apply">図面に適用</button>
  </header>
  <div class="gn-main">
    <section class="gn-left" aria-label="ノードの編集">
      <div class="gn-tools">
        <button data-do="add" class="gn-primary" aria-expanded="false">＋ ノード追加</button>
        <button data-do="groups" aria-expanded="false" title="グループを作成・移動 (Ctrl+G)　Shift＋クリックで複数選択">グループ</button>
        <select id="gn-jump" aria-label="ノードへ移動" hidden></select>
        <button data-do="arrange" title="接続順に並べる">自動整列</button>
        <div class="gn-space"></div>
        <button data-do="out" aria-label="縮小">−</button>
        <button data-do="actual" title="100%で表示"></button>
        <button data-do="in" aria-label="拡大">＋</button>
        <button data-do="fit" aria-label="全ノードを表示" title="全ノードを表示"></button>
      </div>
      ${groupLayout}
      <div class="gn-board" tabindex="0" aria-label="接続図。見出しをドラッグして移動、端子同士を接続">
        <div class="gn-stage"><svg width="1" height="1" class="gn-links" aria-hidden="true"></svg></div>
      </div>
      <div class="gn-picker" hidden>
        <div class="gn-context" hidden><strong></strong><button data-do="unlink-context">絞り込み解除</button></div>
        <div class="gn-searchbar">
          <input type="search" aria-label="ノードを検索" placeholder="ノードを検索">
          <select aria-label="ノードの分類" class="gn-category"><option value="">全カテゴリ</option></select>
        </div>
        <div class="gn-filters">
          <button data-filter="">すべて</button>
          <button data-filter="geometry" data-kind="geometry">図形</button>
          <button data-filter="points" data-kind="points">点群</button>
          <button data-filter="number" data-kind="number">数値</button>
          <button data-filter="series" data-kind="series">数列</button>
          <button data-filter="color" data-kind="color">色</button>
          <button data-filter="palette" data-kind="palette">パレット</button>
          <button data-filter="colors" data-kind="colors">色列</button>
          <button data-filter="mask" data-kind="mask">マスク</button>
          <button data-filter="frame3" data-kind="frame3">3D座標系</button>
          <button data-filter="camera3" data-kind="camera3">カメラ</button>
          <button data-filter="view3" data-kind="view3">投影</button>
          <button data-filter="views" data-kind="views">方向別原画</button>
          <button data-filter="surface" data-kind="surface">立体</button>
          <button data-filter="light" data-kind="light">光源</button>
          <button data-filter="portrait" data-kind="portrait">人物</button>
          <span class="gn-match" role="status"></span>
        </div>
        <div class="gn-list"></div>
      </div>
      <footer class="gn-footer">
        <span data-kind="geometry">図形</span><span data-kind="points">点群</span><span data-kind="number">数値</span><span data-kind="series">数列</span><span data-kind="color">色</span><span data-kind="palette">パレット</span><span data-kind="colors">色列</span><span data-kind="mask">マスク</span><span data-kind="frame3">3D座標系</span><span data-kind="camera3">カメラ</span><span data-kind="view3">投影</span><span data-kind="views">方向別原画</span><span data-kind="surface">立体</span><span data-kind="light">光源</span><span data-kind="portrait">人物</span>
        <span class="gn-guide" role="status"></span>
      </footer>
    </section>
    <section class="gn-regions" aria-label="色面と輪郭" hidden></section>
    <section class="gn-portrait" aria-label="人物の調整" hidden></section>
    <aside class="gn-side">
      <div class="gn-bar"><strong>プレビュー</strong><span class="gn-stats"></span>
        <button data-do="pins" hidden>点を編集</button>
        <button data-do="resetView" hidden>全体</button>
        <button data-do="regions" hidden>色面を編集</button>
        <button data-do="studio" hidden>人物を調整</button>
        <button data-do="paper" aria-pressed="false" title="用紙内の位置と大きさを確認">用紙</button>
      </div>
      <output class="gn-result" hidden></output>
      <div class="gn-paper"><svg aria-label="出力する図形" preserveAspectRatio="xMidYMid meet"></svg>
        <p class="gn-error" role="alert" hidden></p>
      </div>
      ${timelineMarkup}
      <section class="gn-detail">
        <h3></h3><p></p>
      </section>
      <div class="gn-actions">
        <button data-do="route">出力につなぐ</button>
        <button data-do="copy">複製</button>
        <button data-do="delete">削除</button>
      </div>
    </aside>
  </div>`;

class GeometryNodes {
  constructor(){
    this.canvas=document.getElementById('canvas');
    this.root=node('dialog');
    this.root.id='geometry-nodes';
    this.root.setAttribute('aria-labelledby','gn-title');
    this.root.innerHTML=layout;
    document.body.append(this.root);
    this.find=selector=>this.root.querySelector(selector);
    this.action=name=>this.find('[data-do="'+name+'"]');
    this.board=this.find('.gn-board');
    this.stage=this.find('.gn-stage');
    this.links=this.find('.gn-links');
    this.picker=this.find('.gn-picker');
    this.search=this.find('[type=search]');
    this.preview=this.find('.gn-paper svg');
    this.handles=handles(this);
    this.playback=new Playback(this);
    this.find('h2').prepend(icon('nodes'));
    for(const name of ['undo','redo','fit','save','load'])this.action(name).prepend(icon(name));
    this.category=this.find('.gn-category');
    for(const c of categories)this.category.add(new Option(c,c));
    const examples=this.find('#gn-examples');
    for(const [label,keys] of [
      ['3D素体と視点',['orbitTrace','orbitBoxing2','orbitBoxing','orbitArm']],
      ['時間と動き',['boxing','portrait2v3','timeDemo']],
      ['光と線・着色の逆算',['relitPortrait','relitInk','orbitalInk','inkExposure','paintStudy']],
      ['筆圧と立体照明',['litPortrait','litStudio','litCells','inkSamples']],
      ['交差と距離場',['crossWeave','curveLight','flowRibbon','tideMap','lineEclipse']],
      ['線束とレイヤー',['inkThreads','inkVeil','inkShine']],
      ['筆圧と配色',['inkWave','inkEye']],
      ['汎用ノードで描く',['blueInk','portrait2v2','portrait2','irisStudy','silkStudy']],
      ['数列と曲線',['pulse','bubbles','signal','tapes','weights']],
      ['幾何と模様',['lace','prism','butterfly','glass','wheels','wave','threads','tunnel']],
      ['フラクタルと点群',['crystal','fern','tree','labyrinth','net','seeds','daisies']],
      ['計測と数値',['gauges']],
      ['旧作例・人物専用',['portrait','headFront','headTurn','headSide']]
    ]){
      const group=document.createElement('optgroup');group.label=label;
      for(const key of keys)group.append(new Option(extraExamples[key],key));
      examples.append(group);
    }
    this.grouping=new GroupEditor(this);
    this.wireEvents();
  }

  open(preset){
    if(this.root.open)return;
    const selected=window.selectedObjects??[];
    this.target=selected.length===1&&selected[0].matches('g['+graphAttribute+']')?selected[0]:null;
    this.paper=paperBounds(this.canvas);
    this.revision=window.DrawingDocument.revision;
    this.snapshot=null;
    let graph,warning;
    if(this.target)graph=parseGraph(this.target.getAttribute(graphAttribute));
    else if(selected.length){
      try{
        this.snapshot=snapshotSelection(this.canvas,selected);
        graph=exampleGraph('selection',this.paper,this.snapshot);
      }catch(e){warning=e.message;this.snapshot=null;}
    }
    const start=Object.hasOwn(extraExamples,preset)||['mesh','stars','empty'].includes(preset)?preset:'flower';
    this.graph=graph??exampleGraph(warning?'empty':start,this.paper);
    this.playback.reset();
    this.stack=[JSON.stringify(this.graph)];this.cursor=0;
    this.selected=initialSelection(this.graph);
    this.action('apply').textContent=this.target?'変更を適用':'図面に適用';
    this.pending=null;this.drag=null;this.zoom=1;this.tx=0;this.ty=0;
    this.action('paper').setAttribute('aria-pressed',String(this.graph.nodes.some(n=>n.type==='orbitCamera')));
    this.studio=this.graph.nodes.some(n=>n.type==='portrait');
    this.find('.gn-portrait').replaceChildren();
    this.regions=this.graph.nodes.some(n=>n.type==='pathLayer')&&!this.studio;this.handles.reset();
    this.grouping.reset();this.root.showModal();this.rebuild();this.fit();
    if(!graph&&['boxing','orbitTrace','orbitBoxing2','orbitBoxing','orbitArm','portrait2v3'].includes(start)&&new URLSearchParams(location.search).get('stage')==='1')this.playback.stage(true);
    if(!graph)this.playback.autoplay();
    if(warning)this.notice('選択図形を読み込めません。'+warning);
    if(!this.studio&&!this.regions)this.board.focus({preventScroll:true});
  }

  displayMode(){
    const available=this.graph.nodes.some(n=>n.type==='portrait');
    this.studio=available&&this.studio;
    const layers=this.graph.nodes.some(n=>n.type==='pathLayer');
    this.regions=layers&&this.regions&&!this.studio;
    const color=this.action('regions');
    color.hidden=!layers||this.studio;
    color.textContent=this.regions?'ノード編集':'色面を編集';
    this.action('resetView').hidden=!this.regions;
    this.root.classList.toggle('gn-region-mode',this.regions);
    this.find('.gn-regions').hidden=!this.regions;
    if(this.regions)layerPanel(this);
    const toggle=this.action('studio');
    toggle.hidden=!available||this.regions;
    toggle.textContent=this.studio?'ノード編集':'人物を調整';
    toggle.setAttribute('aria-pressed',String(this.studio));
    this.root.classList.toggle('gn-drawing',this.studio);
    this.find('.gn-portrait').hidden=!this.studio;
    if(this.studio)portraitPanel(this);
  }
  get(id){return this.graph.nodes.find(n=>n.id===id);}
  id(){
    let i=1;while(this.grouping.view.items.has('n'+i))i++;
    return 'n'+i;
  }
  notice(message){
    this.find('.gn-guide').textContent=message??(this.pending?'同じ色の端子を選択、または「＋ ノード追加」で接続':
      this.board.clientWidth<600?'端子を順にタップで接続　見出しをタップで拡大':'右の端子から左の端子へ接続　空白をドラッグで移動');
  }
  commit(){
    const current=JSON.stringify(this.graph);
    if(this.stack[this.cursor]!==current){
      this.stack.splice(this.cursor+1);
      this.stack.push(current);
      if(this.stack.length>50)this.stack.shift();
      this.cursor=this.stack.length-1;
    }
    this.action('undo').disabled=!this.cursor;
    this.action('redo').disabled=this.cursor===this.stack.length-1;
  }
  history(step){
    if(!this.stack[this.cursor+step])return;
    this.cursor+=step;
    if(!this.graph.nodes.some(n=>n.type==='portrait'))this.studio=true;
    if(!this.graph.nodes.some(n=>n.type==='pathLayer'))this.regions=true;
    this.handles.loop=null;
    this.graph=JSON.parse(this.stack[this.cursor]);
    this.playback.restore();
    this.grouping.flatLayout.clear();
    this.rebuild();
    if(this.grouping.flat)this.arrange();else this.fit();
  }
  select(id,read=true){
    this.selected=id;
    this.find('#gn-jump').value=id??'';
    for(const [key,el] of this.cards)el.classList.toggle('gn-selected',key===id);
    const n=this.get(id),info=n&&nodeTypes[n.type];
    if(read){this.readout();this.handles.draw();}
    this.find('.gn-detail h3').textContent=info?.label??'ノードの操作';
    const aboutSeries=info?.output==='series'?'橙色の端子から数列を渡します。上に個数と範囲、値の変化を表示します。':
      info&&Object.values(info.fields).some(f=>f.kind==='series')?'橙色の端子に数列を接続します。入力端子を選び「＋ ノード追加」からもつなげます。':null;
    this.find('.gn-detail p').textContent=info?.help??aboutSeries??(n?
      '数値を直接変更できます。数値の端子に接続すると、その値を使います。':
      '右の出力端子と左の入力端子を順に押すか、ドラッグしてつなぎます。× で接続を外せます。');
    this.action('delete').disabled=this.action('copy').disabled=!info?.output;
    this.action('route').disabled=info?.output!=='geometry'||this.graph.nodes.some(t=>t.type==='output'&&t.inputs.geometry===id);
  }

  field(n,key,field,card){
    const row=node('div','gn-field'),source=this.get(n.inputs[key]);
    const label=node('label','',field.label);
    row.dataset.field=key;
    row.append(label);
    if(Object.hasOwn(typeNames,field.kind)){
      const port=renderSocket(field.kind,field.label,key);
      if(source)port.classList.add('connected');
      row.prepend(port);
    }
    if(source){
      const del=button(field.label+' の接続を外す','gn-cut','×');
      del.onclick=()=>this.connect(null,n.id,key);
      row.append(node('span','gn-source',nodeTypes[source.type].label),del);
    }else if(field.value!==undefined){
      const input=node(field.kind==='choice'?'select':'input');
      input.id='gn-val-'+n.id+'-'+key;label.htmlFor=input.id;
      input.setAttribute('aria-label',nodeTypes[n.type].label+' '+field.label);
      if(field.kind==='choice'){
        for(const [v,text] of Object.entries(field.options))input.add(new Option(text,v));
      }else{
        input.type=field.kind;
        if(field.kind==='number'){
          Object.assign(input,{min:field.min,max:field.max,step:field.integer?'1':'any',required:true});
        }
      }
      input.value=n.values[key];
      const update=()=>{
        if(input.validity.valid)n.values[key]=field.kind==='number'?input.valueAsNumber:input.value;
        this.refresh();
      };
      input.oninput=update;
      input.onchange=()=>{update();this.commit();};
      input.onfocus=()=>this.select(n.id);
      row.append(input);
    }else row.append(node('span','gn-missing','未接続'));
    card.append(row);
  }

  rebuild(save=true){
    this.pending=null;
    this.cards=new Map();
    this.stage.replaceChildren(this.links);
    const view=this.grouping.prepare();
    const jump=this.find('#gn-jump');
    jump.hidden=this.graph.nodes.length<9&&!view.groups.size;
    jump.replaceChildren(new Option('ノードへ移動',''));
    if(view.groups.size){
      const group=node('optgroup');group.label='グループを開く';
      for(const g of view.groups.values()){
        let title=g.title;
        for(let id=view.parent.get(g.id);id;id=view.parent.get(id))title=view.groups.get(id).title+' › '+title;
        group.append(new Option(title,g.id));
      }
      jump.append(group);
    }
    for(const [i,n] of this.graph.nodes.entries()){
      const info=nodeTypes[n.type];
      jump.add(new Option((i+1)+'　'+(n.title??info.label)+(n.type==='pathLayer'?' '+n.values.ink:''),n.id));
      const card=node('article','gn-card');
      card.hidden=view.owner.get(n.id)!==n.id;
      card.dataset.id=n.id;card.dataset.type=n.type;card.dataset.kind=info.output??'end';
      const title=node('div','gn-head');
      const handle=button(info.label+' を拡大','gn-handle',info.label);
      if(n.title)handle.textContent=n.title;
      handle.onclick=e=>{if(e.detail===0)this.focusCard(n);};
      title.append(handle);
      if(info.output)title.append(node('span','',typeNames[info.output]),renderSocket(info.output,info.label));
      else title.append(icon('sheet'));
      card.append(title);
      for(const [key,f] of Object.entries(info.fields))this.field(n,key,f,card);
      if(n.type==='keyframes')keyButton(this,n,card);
      if(n.type==='numberList'||n.type==='colorList')sampleButton(this,n,card);
      if(n.type==='penPaths')curveRow(this,n,card);
      if(n.type==='snapshot')card.append(node('div','gn-field',n.shapes.length+' 図形のコピー'));
      this.stage.append(card);this.cards.set(n.id,card);
      this.position(view.items.get(n.id));
    }
    this.playback.update();
    this.grouping.render(renderSocket);
    this.displayMode();
    this.select(this.studio||this.regions||view.entries.some(n=>n.id===this.selected)?this.selected:null,false);
    this.notice();this.refresh();this.edges();
    if(save)this.commit();
  }

  readout(results){
    const status=this.find('.gn-result'),selected=this.get(this.selected);
    status.hidden=true;status.title='';
    const kind=selected&&nodeTypes[selected.type].output;
    if(kind!=='number'&&kind!=='series'&&!['mask','surface','light','frame3','camera3','view3','views'].includes(kind)&&!chromatic(kind))return;
    status.dataset.kind=kind;
    const label=nodeTypes[selected.type].label;
    try{
      if(!results&&this.find('.gn-card :invalid'))return;
      const v=results?.get(selected.id)??evaluateNode(this.graph,selected.id,{time:this.playback.time});
      if(kind==='frame3'||kind==='camera3')status.textContent=label+'　('+ (v[0].origin??v[0].eye).map(n=>+n.toFixed(2)).join(', ')+')';
      else if(kind==='view3')status.textContent=label+'　方位 '+v[0].yaw.toFixed(1)+'°　仰角 '+v[0].pitch.toFixed(1)+'°　奥行き '+v[0].depth.toFixed(1);
      else if(kind==='views')status.textContent=label+'　'+v.map(k=>k.angle+'°').join('、');
      else if(kind==='surface')status.textContent=label+'　中心 ('+[v[0].x,v[0].y,v[0].z].map(a=>+a.toFixed(2)).join(', ')+')';
      else if(kind==='light')status.textContent=label+'　'+(v[0].kind==='sun'?'方向':'位置')+' ('+[v[0].x,v[0].y,v[0].z].map(a=>+a.toFixed(2)).join(', ')+')';
      else if(kind==='mask')status.textContent=label+'　素材 '+v[0].geometry.length+' 図形・加工 '+(v.length-1)+' 回';
      else if(chromatic(kind)){
        status.textContent=label+'　';colorPreview(status,kind,v);
      }else if(kind==='series')previewSeries(status,label,v);
      else status.textContent=label+' ＝ '+Number(v.toPrecision(10));
    }catch(e){status.textContent=e.message;}
    status.hidden=false;
  }
  refresh(){
    this.handles.clearOriginal();this.playback.invalidate();this.playback.syncSlider();this.playback.outputs=[];
    const error=this.find('.gn-error'),stats=this.find('.gn-stats');
    this.action('apply').disabled=true;
    for(const card of this.cards.values())card.classList.remove('gn-invalid');
    try{
      if(this.find('.gn-card :invalid'))throw Error('赤い入力欄の数値を確認してください。');
      const {shapes,results}=evaluateGraph(this.graph,{time:this.playback.time});
      this.readout(results);
      if(!shapes.some(s=>(s.width>0&&s.stroke!=='none')||(s.opacity>0&&s.fill!=='none')))
        throw Error('線と塗りが両方とも非表示です。');
      this.evaluated=results;
      const owners=new Map();
      if(this.regions)for(const n of this.graph.nodes){
        if(n.type==='pathLayer'&&results.has(n.id))owners.set(results.get(n.id)[0].points,n.id);
      }
      const group=renderContours(shapes,this.regions?(shape,path)=>{
        if(owners.has(shape.points))path.dataset.source=owners.get(shape.points);
      }:undefined);
      this.preview.replaceChildren(group);
      const paper=this.action('paper').getAttribute('aria-pressed')==='true';
      const box=paper?this.paper:this.preview.getBBox();
      const pad=paper?0:Math.max(1,Math.max(box.width,box.height)*(this.studio ? .025 : .09),...shapes.map(s=>s.width));
      this.preview.setAttribute('viewBox',[box.x-pad,box.y-pad,box.width+2*pad,box.height+2*pad].join(' '));
      this.preview.classList.toggle('show-paper',paper);
      if(paper){
        if(this.target){
          const m=this.canvas.getScreenCTM().inverse().multiply(this.target.getScreenCTM());
          this.preview.firstElementChild.setAttribute('transform','matrix('+[m.a,m.b,m.c,m.d,m.e,m.f].join(' ')+')');
        }
        const sheet=document.createElementNS(svgNS,'rect');
        for(const [key,value] of Object.entries(this.paper))sheet.setAttribute(key,value);
        sheet.setAttribute('fill','white');
        this.preview.prepend(sheet);
      }
      this.handles.draw();
      stats.textContent=shapes.length+' 図形';
      for(const n of this.graph.nodes){
        const card=this.cards.get(n.id);
        card.classList.toggle('gn-unused',!results.has(n.id));
        for(const [key,source] of Object.entries(n.inputs)){
          const value=results.get(source),info=nodeTypes[this.get(source).type];
          if(chromatic(info.output)){
            const el=card.querySelector('[data-field="'+key+'"] .gn-source');
            el.textContent=value===undefined?info.label:'';
            if(value!==undefined)colorPreview(el,info.output,value,true);
          }else if(info.output==='series'||info.output==='number'){
            const el=card.querySelector('[data-field="'+key+'"] .gn-source');
            if(info.output==='number'&&!card.hidden)this.playback.outputs.push({el,source});
            el.title=info.label;
            el.textContent=value===undefined?info.label:info.output==='series'?value.length+' 個':+value.toPrecision(7);
          }
        }
      }
      error.hidden=true;
      editableLayer(this.target);
      if(JSON.stringify(this.graph).length>graphLimits.bytes)throw Error('ノードの保存上限を超えました。');
      this.action('apply').disabled=false;
    }catch(e){
      if(e.nodeId)this.cards.get(this.grouping.view.owner.get(e.nodeId))?.classList.add('gn-invalid');
      this.preview.replaceChildren();
      this.showError(e.message);stats.textContent='';this.readout();
    }
  }
  showError(message){
    const error=this.find('.gn-error');
    error.textContent=message;error.hidden=false;
  }
  position(n){
    const card=this.cards.get(n.id);
    card.style.left=n.x+'px';card.style.top=n.y+'px';
  }
  camera(){
    this.stage.classList.toggle('gn-overview',this.zoom<.85);
    this.stage.style.transform='translate('+this.tx+'px,'+this.ty+'px) scale('+this.zoom+')';
    this.board.style.backgroundPosition=this.tx+'px '+this.ty+'px';
    this.board.style.backgroundSize=(22*this.zoom)+'px '+(22*this.zoom)+'px';
    this.action('actual').textContent=Math.round(this.zoom*100)+'%';
  }
  fit(auto=true){
    if(this.studio||this.regions)return;
    if(auto&&!this.grouping.flat&&this.grouping.visible.length>=20&&this.get(this.selected))return this.focusCard(this.get(this.selected));
    let x=Infinity,y=Infinity,r=-Infinity,b=-Infinity;
    for(const n of this.grouping.visible){
      const c=this.cards.get(n.id);
      x=Math.min(x,n.x);y=Math.min(y,n.y);
      r=Math.max(r,n.x+c.offsetWidth);b=Math.max(b,n.y+c.offsetHeight);
    }
    const {clientWidth:w,clientHeight:h}=this.board;
    this.zoom=clamp(Math.min((w-56)/(r-x),(h-48)/(b-y)),.05,1.3);
    this.tx=(w-(x+r)*this.zoom)/2;this.ty=(h-(y+b)*this.zoom)/2;
    this.camera();this.edges();
  }
  zoomAt(scale,x=this.board.clientWidth/2,y=this.board.clientHeight/2){
    const z=clamp(scale,.05,2);
    this.tx=x-(x-this.tx)*z/this.zoom;this.ty=y-(y-this.ty)*z/this.zoom;
    this.zoom=z;this.camera();
  }
  local(clientX,clientY){
    const box=this.board.getBoundingClientRect();
    return {x:(clientX-box.left-this.tx)/this.zoom,y:(clientY-box.top-this.ty)/this.zoom};
  }
  socket(el){
    return {id:el.dataset.node??el.closest('.gn-card').dataset.id,key:el.dataset.input,kind:el.dataset.kind,el};
  }
  anchor(el){
    const rect=el.getBoundingClientRect();
    return this.local(rect.x+rect.width/2,rect.y+rect.height/2);
  }
  edges(cursor){
    this.links.replaceChildren();
    const boxes=this.grouping.visible.map(n=>{
      const card=this.cards.get(n.id);
      return {left:n.x,right:n.x+card.offsetWidth,top:n.y-16,bottom:n.y+card.offsetHeight+16};
    });
    const wire=(a,b,kind,ghost)=>{
      const path=document.createElementNS(svgNS,'path');
      path.dataset.kind=kind;
      if(ghost)path.setAttribute('stroke-dasharray','6 5');
      path.setAttribute('d',wirePath(a,b,ghost?[]:boxes));
      this.links.append(path);
    };
    for(const [out,input] of this.grouping.wires){
      wire(this.anchor(out),this.anchor(input),out.dataset.kind);
    }
    if(cursor&&this.pending){
      const a=this.anchor(this.pending.el);
      if(this.pending.key)wire(cursor,a,this.pending.kind,true);
      else wire(a,cursor,this.pending.kind,true);
    }
  }
  clearLink(){
    this.pending?.el.classList.remove('gn-active');
    this.pending=null;this.notice();this.edges();
  }
  connect(source,destination,key){
    this.clearLink();
    try{
      this.graph=linkNodes(this.graph,source,destination,key);
      this.selected=destination;this.rebuild();
    }catch(e){this.notice(e.message);}
  }
  choosePort(el){
    const next=this.socket(el),prev=this.pending;
    if(el===prev?.el){this.clearLink();return;}
    if(prev&&Boolean(prev.key)!==Boolean(next.key)){
      const [input,out]=prev.key?[prev,next]:[next,prev];
      this.connect(out.id,input.id,input.key);
    }else{
      this.clearLink();this.pending=next;
      el.classList.add('gn-active');this.notice();
    }
  }
  startDrag(e){
    if(e.button!==0||this.drag)return;
    this.togglePicker(false);
    const card=e.target.closest('.gn-card');
    const port=e.target.closest('.gn-port');
    const id=card?.dataset.id;
    if((e.shiftKey||e.ctrlKey||e.metaKey)&&card&&!port&&!e.target.closest('input,select')){
      this.grouping.mark(id);e.preventDefault();return;
    }
    this.select(id);
    if(!port&&e.target.closest('input,select,button:not(.gn-handle),label'))return;
    const n=this.grouping.view.items.get(id);
    if(port){
      if(this.pending){this.choosePort(port);return;}
      this.choosePort(port);
    }else this.clearLink();
    e.preventDefault();
    this.board.focus({preventScroll:true});
    if(e.isTrusted)this.board.setPointerCapture(e.pointerId);
    this.drag={id:e.pointerId,sx:e.clientX,sy:e.clientY,n,port,x:n?.x??this.tx,y:n?.y??this.ty};
  }
  move(e){
    const d=this.drag;
    if(d&&e.pointerId!==d.id)return;
    if(this.pending){
      this.edges(this.local(e.clientX,e.clientY));
      return;
    }
    if(!d||d.port)return;
    const dx=e.clientX-d.sx,dy=e.clientY-d.sy;
    if(d.n){
      d.n.x=clamp(Math.round(d.x+dx/this.zoom),-1e5,1e5);
      d.n.y=clamp(Math.round(d.y+dy/this.zoom),-1e5,1e5);
      this.position(d.n);this.edges();
    }else{
      this.tx=d.x+dx;this.ty=d.y+dy;this.camera();
    }
  }
  finish(e,cancel=false){
    const d=this.drag;
    if(!d||d.id!==e.pointerId)return;
    this.drag=null;
    if(this.board.hasPointerCapture(d.id))this.board.releasePointerCapture(d.id);
    if(d.port){
      const end=document.elementFromPoint(e.clientX,e.clientY)?.closest('.gn-port');
      if(!cancel&&end&&end!==d.port)this.choosePort(end);
      else if(cancel||Math.hypot(e.clientX-d.sx,e.clientY-d.sy)>6)this.clearLink();
    }else if(d.n){
      if(cancel){d.n.x=d.x;d.n.y=d.y;this.position(d.n);this.edges();}
      else if(this.zoom<.85&&Math.hypot(e.clientX-d.sx,e.clientY-d.sy)<5){
        d.n.x=d.x;d.n.y=d.y;this.position(d.n);
        this.focusCard(d.n);
      }else this.commit();
    }
  }
  focusCard(n){
    if(this.cards.get(n.id)?.hidden)this.grouping.go(this.grouping.view.parent.get(n.id));
    n=this.grouping.view.items.get(n.id);
    this.select(n.id);
    const card=this.cards.get(n.id);
    this.zoom=Math.min(1.22,(this.board.clientWidth-42)/card.offsetWidth,(this.board.clientHeight-36)/card.offsetHeight);
    this.tx=this.board.clientWidth/2-(n.x+card.offsetWidth/2)*this.zoom;
    this.ty=this.board.clientHeight/2-(n.y+card.offsetHeight/2)*this.zoom;
    this.camera();this.edges();
  }
  arrange(){
    // Contracting a valid DAG can create visual cycles across group boundaries.
    const {entries,edges}=this.grouping.view;
    const columns=new Map(),parents=new Map(entries.map(n=>[n.id,new Set()]));
    for(const {from,to} of edges)if(from&&to)parents.get(to).add(from);
    const depth=id=>{
      if(!columns.has(id)){
        columns.set(id,-1);
        columns.set(id,Math.max(0,...[...parents.get(id)].map(p=>depth(p)+1)));
      }
      return columns.get(id);
    };
    const rows=[];
    for(const n of entries)(rows[depth(n.id)]??=[]).push(n);
    for(const [i,col] of rows.entries()){
      let y=0;
      for(const n of col.sort((a,b)=>a.y-b.y)){
        n.x=270*i;n.y=y;
        y+=this.cards.get(n.id).offsetHeight+36;
      }
      for(const n of col){n.y-=Math.round(y/2);this.position(n);}
    }
    if(this.grouping.view.scope)this.rebuild(false);
    this.fit();this.commit();
  }
  add(type,copy){
    if(this.graph.nodes.length>=graphLimits.nodes){this.notice('ノードは'+graphLimits.nodes+'個までです。');return;}
    const id=this.id();
    const x=Math.round((this.board.clientWidth/2-this.tx)/this.zoom)-95;
    const y=Math.round((this.board.clientHeight/2-this.ty)/this.zoom)-70;
    const n=copy?{...structuredClone(copy),id,x:copy.x+32,y:copy.y+52}:createNode(type,id,x,y);
    if(type==='snapshot'&&!copy)n.shapes=this.snapshot;
    if(!copy&&'x' in n.values&&'y' in n.values){
      n.values.x=this.paper.x+this.paper.width/2;n.values.y=this.paper.y+this.paper.height/2;
    }
    const output=this.graph.nodes.find(t=>t.type==='output');
    const socket=!copy&&this.pending;
    const first=this.graph.nodes.length===1;
    if(first){n.x=output.x-270;n.y=output.y;}
    else{
      const height=57+32*Object.keys(nodeTypes[type].fields).length;
      const overlaps=(a,b)=>Math.abs(a.x-b.x)<217&&a.y+height+18>b.y&&a.y<b.y+this.cards.get(b.id).offsetHeight+18;
      // Prefer free space beside the current selection, then below the graph.
      if(!copy&&this.get(this.selected)){
        const prev=this.grouping.view.items.get(this.selected);n.x=prev.x+(socket?.key?-267:267);n.y=prev.y;
      }
      while(this.grouping.visible.some(b=>overlaps(n,b)))n.y+=70;
    }
    n.x=clamp(n.x,-1e5,1e5);n.y=clamp(n.y,-1e5,1e5);
    let graph={...this.graph,nodes:[...this.graph.nodes,n]};
    try{
      const scope=this.grouping.view.scope;
      if(scope)graph=moveItems(graph,[id],scope);
      validateGraph(graph);
      if(socket?.key){
        graph=linkNodes(graph,id,socket.id,socket.key);
      }else if(socket){
        const entry=Object.entries(nodeTypes[type].fields).find(([,field])=>field.kind===socket.kind);
        if(!entry)throw Error('接続できる端子がありません。');
        graph=linkNodes(graph,socket.id,id,entry[0]);
      }
      // Insert a geometry modifier into the final wire only when the user
      // explicitly opened the picker from the current output's source.
      if(nodeTypes[type].output==='geometry'&&(!output.inputs.geometry||socket&&!socket.key&&output.inputs.geometry===socket.id)){
        graph=linkNodes(graph,id,output.id,'geometry');
      }
      this.graph=graph;
    }catch(e){this.notice(e.message);return;}
    this.selected=id;this.rebuild(!socket);
    if(socket||this.grouping.flat)this.arrange();else this.fit();
  }
  remove(){
    if(!this.get(this.selected)||this.get(this.selected).type==='output')return;
    if(this.graph.groups)this.graph=moveItems(this.graph,[this.selected],null);
    this.graph.nodes=this.graph.nodes.filter(n=>n.id!==this.selected);
    for(const n of this.graph.nodes)for(const key of Object.keys(n.inputs))if(n.inputs[key]===this.selected)delete n.inputs[key];
    this.rebuild();
  }
  togglePicker(show){
    if(show)this.grouping.close();
    this.picker.hidden=!show;
    this.action('add').setAttribute('aria-expanded',String(show));
    if(!show)return;
    this.category.value='';this.filter='';
    this.search.value='';this.palette();this.search.focus();
  }
  palette(){
    const list=this.find('.gn-list'),groups=new Map();
    list.replaceChildren();
    const context=this.find('.gn-context');
    context.hidden=!this.pending;
    if(this.pending)context.querySelector('strong').textContent=describeLink(this.graph,this.pending);
    for(const b of this.root.querySelectorAll('[data-filter]'))b.setAttribute('aria-pressed',String(b.dataset.filter===this.filter));
    const matches=searchLibrary({query:this.search.value,category:this.category.value,kind:this.filter,
      snapshot:this.snapshot,socket:this.pending});
    this.find('.gn-match').textContent=matches.length+' 件';
    list.scrollTop=0;
    for(const {type,spec:s} of matches){
      if(!groups.has(s.category)){
        const group=node('section','');group.append(node('h4','',s.category));
        groups.set(s.category,group);list.append(group);
      }
      const item=button(s.label,'gn-item',s.label);
      item.dataset.add=type;item.dataset.kind=s.output;
      item.title=s.help??s.label+'（'+typeNames[s.output]+'）';
      item.onclick=()=>{this.togglePicker(false);this.add(type);this.board.focus();};
      groups.get(s.category).append(item);
    }
    if(!groups.size)list.append(node('p','','一致するノードはありません。'));
  }
  load(graph){
    this.grouping.reset();this.graph=graph;this.selected=initialSelection(graph);
    this.playback.reset();
    this.action('paper').setAttribute('aria-pressed',String(graph.nodes.some(n=>n.type==='orbitCamera')));
    this.studio=graph.nodes.some(n=>n.type==='portrait');
    this.find('.gn-portrait').replaceChildren();
    this.regions=this.graph.nodes.some(n=>n.type==='pathLayer')&&!this.studio;this.handles.reset();
    this.rebuild();this.fit();
  }
  async import(file){
    if(!file)return;
    try{
      if(file.size>graphLimits.bytes)throw Error('ファイルが大きすぎます。');
      const stack=this.stack;
      const graph=parseGraph(await file.text());
      if(this.root.open&&stack===this.stack)this.load(graph);
    }catch(e){this.notice('読込失敗　'+e.message);}
  }
  save(){
    const data=new Blob([JSON.stringify(this.playback.snapshot())],{type:'application/json'});
    if(data.size>graphLimits.bytes){this.notice('ノードの保存上限を超えました。');return;}
    const link=node('a');link.href=URL.createObjectURL(data);
    link.download='vector-nodes.json';link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),2000);
  }
  apply(){
    if(this.action('apply').disabled)return;
    try{
      if(this.revision!==window.DrawingDocument.revision)throw Error('図面が切り替わりました。開き直してください。');
      this.playback.pause();
      applyGraph(this.canvas,this.playback.snapshot(),this.target);
      this.root.close();
    }catch(e){this.showError(e.message);}
  }
  key(e){
    e.stopPropagation();
    const key=e.key.toLowerCase();
    if(key==='escape'){
      e.preventDefault();
      if(this.playback.clean)return this.playback.hideControls(false);
      if(this.playback.enlarged)return this.playback.stage(false);
      if(!this.grouping.panel.hidden)return this.grouping.close();
      if(this.handles.cancel())return;
      if(!this.picker.hidden)this.togglePicker(false);
      else if(this.drag)this.finish({pointerId:this.drag.id,clientX:0,clientY:0},true);
      else if(this.pending)this.clearLink();
      else this.root.close();
      return;
    }
    if(e.isComposing)return;
    if(!this.playback.bar.hidden&&key===' '&&!e.target.closest('input,select,button,textarea')){e.preventDefault();if(!e.repeat)this.playback.toggle();return;}
    if(e.target===this.search&&key==='enter'){this.find('.gn-item')?.click();return;}
    if(e.target.matches('input,select'))return;
    if((e.ctrlKey||e.metaKey)&&['z','y'].includes(key)){
      e.preventDefault();this.history(key==='y'||e.shiftKey?1:-1);
    }else if(this.studio||this.regions)return;
    else if((e.ctrlKey||e.metaKey)&&key==='g'){
      e.preventDefault();this.grouping.show();
    }else if(key==='backspace'||key==='delete'){
      e.preventDefault();this.remove();
    }else if(e.shiftKey&&key==='a'){e.preventDefault();this.togglePicker(true);}
  }
  wireEvents(){
    const file=this.find('[type=file]');
    const actions={
      trace:()=>chooseImage(this),
      pins:()=>{this.handles.enabled=!this.handles.enabled;this.action('paper').setAttribute('aria-pressed','false');this.refresh();},
      resetView:()=>{this.handles.reset();layerPanel(this);this.refresh();},
      regions:()=>{
        this.handles.reset();this.regions=!this.regions;this.clearLink();
        this.action('paper').setAttribute('aria-pressed','false');
        this.displayMode();this.select(this.selected,false);this.refresh();this.fit();
        if(!this.regions&&this.get(this.selected)?.type==='pathLayer')this.focusCard(this.get(this.selected));
      },
      studio:()=>{this.studio=!this.studio;this.clearLink();this.displayMode();this.refresh();this.fit();},
      undo:()=>this.history(-1),redo:()=>this.history(1),cancel:()=>this.root.close(),apply:()=>this.apply(),
      load:()=>file.click(),save:()=>this.save(),add:()=>this.togglePicker(this.picker.hidden),
      fit:()=>this.fit(false),in:()=>this.zoomAt(this.zoom*1.2),out:()=>this.zoomAt(this.zoom/1.2),actual:()=>this.zoomAt(1),
      arrange:()=>this.arrange(),delete:()=>this.remove(),copy:()=>{const n=this.get(this.selected);if(n)this.add(n.type,n);},
      route:()=>this.connect(this.selected,this.graph.nodes.find(n=>n.type==='output').id,'geometry'),
      paper:()=>{const b=this.action('paper');b.setAttribute('aria-pressed',String(b.getAttribute('aria-pressed')!=='true'));this.refresh();}
    };
    for(const [name,action] of Object.entries(actions))this.action(name).onclick=action;
    this.find('#gn-jump').onchange=e=>{
      if(this.grouping.view.groups.has(e.target.value))return this.grouping.go(e.target.value);
      const n=this.get(e.target.value);
      if(n)this.focusCard(n);
    };
    this.find('#gn-examples').onchange=e=>{
      const name=e.target.value;e.target.value='';
      if(name){this.load(exampleGraph(name,this.paper));this.playback.autoplay();}
    };
    file.onchange=()=>{this.import(file.files[0]);file.value='';};
    this.search.oninput=this.category.onchange=()=>this.palette();
    this.action('unlink-context').onclick=()=>{this.clearLink();this.palette();};
    for(const b of this.root.querySelectorAll('[data-filter]'))b.onclick=()=>{this.filter=b.dataset.filter;this.palette();};
    this.root.addEventListener('keydown',e=>this.key(e));
    this.root.addEventListener('keyup',e=>e.stopPropagation());
    this.root.addEventListener('pointerdown',e=>{
      if(!e.target.closest('.gn-group-panel,[data-do=groups],[data-do=manage]'))this.grouping.close();
      if(!e.target.closest('.gn-picker,[data-do=add]'))this.togglePicker(false);
    });
    this.root.addEventListener('close',()=>{this.togglePicker(false);this.drag=null;this.preview.replaceChildren();});
    this.board.addEventListener('pointerdown',e=>this.startDrag(e));
    this.board.addEventListener('pointermove',e=>this.move(e));
    this.board.addEventListener('pointerup',e=>this.finish(e));
    this.board.addEventListener('pointercancel',e=>this.finish(e,true));
    this.board.addEventListener('click',e=>{
      if(e.detail===0&&e.target.matches('.gn-port'))this.choosePort(e.target);
    });
    this.board.addEventListener('wheel',e=>{
      e.preventDefault();
      if(e.target.matches('input,select'))return;
      const rect=this.board.getBoundingClientRect();
      this.zoomAt(this.zoom*Math.exp(-.0016*e.deltaY),e.clientX-rect.x,e.clientY-rect.y);
    },{passive:false});
    new ResizeObserver(()=>{
      if(!this.root.open||this.find('input:focus'))return;
      this.fit();
    }).observe(this.board);
  }
}

let editor;
function openEditor(preset){
  try{editor??=new GeometryNodes();editor.open(preset);}
  catch(error){window.alert('ノードを開けません。'+error.message);}
}
document.getElementById('nodes-btn').onclick=()=>openEditor();
if(new URLSearchParams(location.search).get('example')==='nodes'){
  document.addEventListener('DOMContentLoaded',()=>openEditor(new URLSearchParams(location.search).get('preset')));
}
