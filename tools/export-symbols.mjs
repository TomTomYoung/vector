// Export editable SVGs and a self-contained, searchable catalog, without a browser.
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {symbols,symbolGeometry,symbolPreview} from '../src/model/symbols/catalog.js';
import {evaluateGraph} from '../src/model/geometryNodes.js';
import {vectorPath} from '../src/model/nodes/contours.js';

if(!process.argv[2])throw Error('Usage: node tools/export-symbols.mjs <output-directory>');
const folder=resolve(process.argv[2]);
await mkdir(join(folder,'svg'),{recursive:true});
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const json=v=>esc(JSON.stringify(v));
const data=[];
for(const item of symbols){
  const {id,graph,pins}=symbolGeometry(item,{x:36,y:36});
  const paths=evaluateGraph(graph).shapes.map(s=>
    '<path stroke="'+s.stroke+'" stroke-width="'+s.width+'" fill="'+s.fill+'" d="'+vectorPath(s.points)+'"/>');
  const svg=[
    '<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="0 0 72 72">',
    '<g data-layer="1" data-vector-symbol="'+id+'" data-vector-nodes="'+json(graph)+'" data-vector-pins="'+json(pins)+'" stroke-linejoin="round">',
    ...paths,'</g>','</svg>',''
  ].join('\n');
  const {family,name,keywords,outline,solid}=symbolPreview(item);
  data.push({family,name,id,keywords,outline,solid,svg});
  await writeFile(join(folder,'svg',id+'.svg'),svg);
}

// Build the offline index as a single file so it can be carried on its own.
function runCatalog(items){
  const byId=id=>document.getElementById(id);
  const search=byId('search'),filter=byId('family'),grid=byId('grid');
  const normalize=t=>t.normalize('NFKC').toLowerCase().replace(/[-・]/g,' ');
  for(const family of new Set(items.map(i=>i.family)))filter.add(new Option(family,family));
  for(const {family,name,id,keywords,outline,solid,svg} of items){
    const card=document.createElement('a');
    card.download=id+'.svg';
    card.href=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
    card.dataset.family=family;
    card.dataset.words=normalize([id,name,family,keywords].join(' '));
    card.title=id+'.svg を保存';
    card.innerHTML='<svg viewBox="-38 -38 76 76" fill="none" stroke="#153c57" stroke-width="1.8" stroke-linejoin="round"><path d="'+outline+'"/><path fill="#153c57" d="'+solid+'"/></svg>';
    const label=document.createElement('small');
    label.textContent=family;
    card.append(name,label);
    grid.append(card);
  }
  function refresh(){
    const terms=normalize(search.value).trim().split(/\s+/);
    let count=0;
    for(const el of grid.children){
      el.hidden=!!(filter.value&&el.dataset.family!==filter.value)||!terms.every(t=>/^[a-z]{2,3}$/.test(t)?el.dataset.words.split(/[^a-z0-9]+/).includes(t):el.dataset.words.includes(t));
      if(!el.hidden)count++;
    }
    byId('total').textContent=count+' 点';
    byId('empty').hidden=!!count;
  }
  filter.onchange=search.oninput=refresh;
  refresh();
}
const html=`<!doctype html><html lang="ja"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Vector 記号集</title><style>
*{box-sizing:border-box}body{margin:auto;background:#f3f7fa;color:#173750;font:14px/1.5 system-ui,sans-serif}
header{background:#122b42;color:white}section,main,nav{max-width:1380px;margin:auto;padding:18px 4vw}
h1{margin:0;font-size:24px}strong{color:#79e7ca;margin-right:14px}p{margin:6px 0 0}
nav{position:sticky;top:0;background:#f3f7faf5;display:flex;gap:10px;align-items:center;flex-wrap:wrap}
input,select{font:inherit;border:1px solid #c7d5df;padding:10px;border-radius:8px;background:white;color:inherit;min-width:0}
input{flex:1 1 180px}output{margin-left:auto}main{padding-top:0;display:grid;gap:10px;grid-template-columns:repeat(auto-fill,minmax(min(138px,44vw),1fr))}
a{display:flex;flex-direction:column;align-items:center;text-align:center;background:white;color:inherit;text-decoration:none;padding:14px 5px;border:1px solid #dae5ee;border-radius:12px;font-weight:600}
a:hover,a:focus-visible{border-color:#0c8b7f;background:#e5f7f2}svg{width:90px;margin-bottom:10px}small{margin-top:auto;color:#557085;font-weight:400;padding-top:6px}
[hidden]{display:none}#empty{text-align:center}
@media print{nav,header{display:none}a{break-inside:avoid}main{padding:0}}
</style><header><section><h1><strong>Vector</strong>回路図・図面記号集</h1>
<p>記号を選ぶと個別のSVGを保存できます。Vectorで開くと、線や塗りをノードで編集できます。</p>
<p>模式図用のオリジナル記号です。規格との一致や縮尺は保証していません。</p></section></header>
<nav><input type="search" id="search" aria-label="記号を検索" placeholder="記号名・略称で検索"><select id="family" aria-label="分類"><option value="">すべての分類</option></select>
<output id="total" aria-live="polite"></output></nav><main id="grid"></main><p id="empty" hidden>該当する記号がありません。分類や検索語を変えてください。</p>
<script>(${runCatalog.toString()})(${JSON.stringify(data).replaceAll('<','\\u003c')})</script></html>`;
await writeFile(join(folder,'Vector-Symbols.html'),html);
console.log('Exported '+data.length+' SVG symbols and an offline catalog.');
