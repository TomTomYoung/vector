import {renderContours} from '../adapters/nodeArtwork.js';
import {principalAngle} from '../model/nodes/drawing.js';
import {nodeTypes} from '../model/geometryNodes.js';

const ns='http://www.w3.org/2000/svg';
const round=v=>Math.round(v*1000)/1000;
function local(svg,e){
  return new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
}
function nearest(loops,p){
  let distance=Infinity,best=0;
  loops.forEach((r,i)=>{
    for(let k=0,j=r.length-2;k<r.length;j=k,k+=2){
      const x=p.x-r[j],y=p.y-r[j+1],dx=r[k]-r[j],dy=r[k+1]-r[j+1];
      const t=Math.min(1,Math.max(0,(x*dx+y*dy)/(dx*dx+dy*dy||1)));
      const d=(x-t*dx)**2+(y-t*dy)**2;
      if(d<distance){distance=d;best=i;}
    }
  });
  return best;
}
function pointsFor(n){
  if(n.type==='cubic')return ['1','2','3','4'].map(k=>['x'+k,'y'+k]);
  if(n.type==='line')return [['x1','y1'],['x2','y2']];
  if(n.type==='ellipse'||n.type==='glow')return [['x','y'],['rx',null],[null,'ry']];
  return [];
}
function coord(v,k){
  return k==='rx'?v.x+v.rx:k==='ry'?v.y+v.ry:v[k];
}
function layerMatrix(n){
  return new DOMMatrix().translate(n.values.x,n.values.y).rotate(n.values.angle).scale(n.values.scale);
}

export function layerPanel(editor){
  const panel=editor.find('.gn-regions');
  const layers=editor.graph.nodes.filter(n=>n.type==='pathLayer');
  const active=layers.find(n=>n.id===editor.selected)??layers[0];
  if(!active)return;
  editor.selected=active.id;
  const swatches=document.createElement('div');
  swatches.className='gn-swatches';
  panel.innerHTML='<h3>色面と輪郭</h3><p>図形か色を選択。図形を押すと輪郭の点を動かせます。ホイールで拡大できます。</p>';
  const choose=n=>{editor.handles.loop=null;editor.select(n.id);layerPanel(editor);editor.handles.draw();};
  const group=editor.graph.groups?.find(g=>g.members.includes(active.id));
  const visible=group?layers.filter(n=>group.members.includes(n.id)):layers;
  if(group){
    const select=document.createElement('select');
    select.className='gn-material';select.setAttribute('aria-label','素材と色面');
    const names=new Map();
    for(const g of editor.graph.groups)for(const id of g.members)names.set(id,g.title);
    for(const [i,n] of layers.entries()){
      const title=n.title??(names.get(n.id)??'色面')+' '+(i+1);
      select.add(new Option(title,n.id,false,n===active));
    }
    select.onchange=()=>choose(editor.get(select.value));panel.append(select);
    const label=document.createElement('h4');label.textContent=group.title;panel.append(label);
  }
  panel.append(swatches);
  for(const [i,n] of visible.entries()){
    const b=document.createElement('button');
    b.title=(n.title??i+1)+'　'+n.values.ink+'　'+n.loops.length+'本';
    b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',String(n===active));
    b.style.setProperty('--color',n.values.ink);
    b.dataset.layer=n.id;
    b.onclick=()=>choose(n);
    swatches.append(b);
  }
  const heading=document.createElement('h4');
  heading.textContent=(active.title??'色面 '+(layers.indexOf(active)+1))+'　'+active.loops.length+' 輪郭';
  panel.append(heading);
  const angle=document.createElement('output');
  angle.className='gn-angle';panel.append(angle);
  // Mirror the actual node controls so the layer view and the graph share
  // one parameter value and the same undo history.
  for(const n of editor.graph.nodes){
    const ramp=n.type==='slopeFill'&&n.inputs.geometry===active.id;
    const coat=n.type==='blendLayers'&&n.inputs.b===active.id;
    if(!ramp&&!coat)continue;
    for(const [key,label] of (ramp?[['angle','傾き °'],['amount','グラデーション %']]:[['mode','合成方法'],['amount','合成濃度 %']])){
      const source=editor.cards.get(n.id).querySelector('[data-field="'+key+'"] :is(input,select)');
      if(!source)continue;
      const row=document.createElement('label'),input=source.cloneNode(true);
      row.className='gn-adjust';row.textContent=label;
      input.id='gn-pass-'+n.id+'-'+key;input.value=source.value;
      const change=()=>{source.value=input.value;source.dispatchEvent(new Event('input'));};
      input.oninput=change;input.onchange=()=>{change();editor.commit();};
      row.append(input);panel.append(row);
    }
  }
  for(const [key,f] of Object.entries(nodeTypes.pathLayer.fields)){
    const source=editor.cards.get(active.id).querySelector('[data-field="'+key+'"] input');
    const row=document.createElement('label');
    row.className='gn-adjust';row.textContent=f.label;
    if(source){
      const input=source.cloneNode();input.value=source.value;input.id='gn-region-'+key;
      const change=()=>{
        source.value=input.value;source.dispatchEvent(new Event('input'));
        if(key==='ink')swatches.querySelector('[aria-pressed=true]').style.setProperty('--color',input.value);
      };
      input.oninput=change;input.onchange=()=>{change();editor.commit();};row.append(input);
    }else row.append('　接続中');
    panel.append(row);
  }
}

// Direction keys live in local drawing coordinates. Editing a control on the
// projected composite would incorrectly write paper coordinates into the key.
// Find its original input branch, even inside several nested drawing groups.
function originalDrawing(editor,pen){
  const nodes=editor.graph.nodes,byId=new Map(nodes.map(n=>[n.id,n]));
  for(const n of nodes){
    const keys=n.type==='viewPair'?['a','b']:n.type==='viewAdd'?['geometry']:[];
    for(const key of keys){
      const root=n.inputs[key],art=editor.evaluated?.get(root);
      if(!art?.length)continue;
      const walk=new Set([root]);
      for(const id of walk){
        if(id===pen.id)return art;
        const source=byId.get(id);
        for(const [name,input] of Object.entries(source.inputs))
          if(nodeTypes[source.type].fields[name].kind==='geometry')walk.add(input);
      }
    }
  }
}
export function handles(editor){
  const svg=editor.preview;
  let drag=null;
  function clearOriginal(){
    const art=svg.querySelector(':scope > .gn-original');
    if(art){
      svg.setAttribute('viewBox',art.dataset.returnBox);
      art.remove();
    }
  }
  const api={clearOriginal,picked:new Map(),loop:null,view:null,enabled:false,reset(){
    drag=null;api.loop=null;api.view=null;api.enabled=false;api.picked.clear();
  },cancel(){
    if(!drag)return false;
    if(drag.curve!=null)drag.n.strokes[drag.curve]=drag.old;
    else if(drag.loop!=null)drag.n.loops[drag.loop]=drag.old;
    else drag.n.values=drag.old;
    drag=null;editor.rebuild(false);return true;
  },draw(){
    clearOriginal();
    svg.querySelector('.gn-handles')?.remove();
    const n=editor.get(editor.selected),keys=n?pointsFor(n):[];
    const button=editor.action('pins');
    const pen=n?.type==='penPaths';
    button.hidden=!keys.length&&!pen||editor.studio||editor.regions;
    button.setAttribute('aria-pressed',String(api.enabled));
    if(!svg.firstElementChild||svg.classList.contains('show-paper'))return;
    if(api.view)svg.setAttribute('viewBox',api.view);
    const isLayer=editor.regions&&n?.type==='pathLayer';
    if(isLayer&&api.loop==null||!isLayer&&(button.hidden||!api.enabled))return;
    if(isLayer&&['x','y','angle','scale'].some(k=>n.inputs[k]))return;
    if(pen){
      const drawing=originalDrawing(editor,n);
      if(drawing){
        const art=renderContours(drawing);art.classList.add('gn-original');
        art.dataset.returnBox=svg.getAttribute('viewBox');
        svg.append(art);
        const b=art.getBBox(),pad=Math.max(2,b.width*.08,b.height*.08);
        svg.setAttribute('viewBox',[b.x-pad,b.y-pad,b.width+2*pad,b.height+2*pad].join(' '));
      }
    }
    const overlay=document.createElementNS(ns,'g');
    overlay.classList.add('gn-handles');svg.append(overlay);
    const points=[];
    if(isLayer){
      const a=n.loops[api.loop],m=layerMatrix(n);
      if(!a)return;
      for(let i=0;i<a.length;i+=2)points.push(new DOMPoint(a[i],a[i+1]).matrixTransform(m));
    }else{
      if(pen){
        const stroke=n.strokes[api.picked.get(n.id)??0];
        for(let j=0;j<stroke.length;j+=2)points.push({x:stroke[j],y:stroke[j+1]});
      }
      const v={...n.values};
      for(const [k,id] of Object.entries(n.inputs))v[k]=editor.evaluated?.get(id)??v[k];
      for(const [x,y] of keys)points.push({x:coord(v,x??'x'),y:coord(v,y??'y')});
      if(!drag){
        const box=svg.viewBox.baseVal;
        const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
        const pad=box.width*.05,left=Math.min(box.x,Math.min(...xs)-pad),top=Math.min(box.y,Math.min(...ys)-pad);
        svg.setAttribute('viewBox',[left,top,Math.max(box.x+box.width,Math.max(...xs)+pad)-left,
          Math.max(box.y+box.height,Math.max(...ys)+pad)-top].join(' '));
      }
    }
    if(drag)svg.setAttribute('viewBox',drag.box);
    if(isLayer){
      const angle=principalAngle(points);
      editor.find('.gn-angle').textContent='輪郭 '+(api.loop+1)+'　主軸 '+(angle==null?'方向未定':angle.toFixed(1)+'°');
    }
    const m=svg.getScreenCTM(),scale=Math.hypot(m.a,m.b)||1;
    const guide=document.createElementNS(ns,isLayer?'polygon':'polyline');
    guide.setAttribute('points',points.map(p=>p.x+','+p.y).join(' '));overlay.append(guide);
    // A curve can be a guide only, e.g. a highlight across several shapes.
    // Display its true centerline in edit mode, even when no ink is output.
    if(!isLayer&&(pen||n.type==='cubic')){
      const path=document.createElementNS(ns,'path');
      path.setAttribute('d',points.map(({x,y},i)=>(i===0?'M':i%3===1?'C':' ')+x+' '+y).join(' '));
      overlay.append(path);
    }
    let last=null;
    points.forEach(({x,y},i)=>{
      if(!isLayer&&!pen&&keys[i].some(k=>k&&n.inputs[k]))return;
      if(isLayer&&last&&Math.hypot(x-last.x,y-last.y)*scale<10&&drag?.i!==i)return;
      const marker=document.createElementNS(ns,'circle');
      marker.setAttribute('cx',x);marker.setAttribute('cy',y);
      marker.setAttribute('r',(isLayer?4.5:6)/scale);
      marker.dataset.handle=i;
      marker.classList.toggle('gn-anchor',isLayer||i%3===0);
      overlay.append(marker);last={x,y};
    });
  }};
  svg.addEventListener('wheel',e=>{
    if(!editor.regions||svg.classList.contains('show-paper')||drag)return;
    e.preventDefault();
    const p=local(svg,e),b=svg.viewBox.baseVal,z=Math.exp(Math.sign(e.deltaY)*.27);
    if(b.width*z<1||b.width*z>editor.paper.width*4)return;
    api.view=[p.x+(b.x-p.x)*z,p.y+(b.y-p.y)*z,b.width*z,b.height*z].join(' ');
    api.draw();
  },{passive:false});
  svg.addEventListener('pointerdown',e=>{
    if(e.button!==0||drag||svg.classList.contains('show-paper'))return;
    const i=e.target.dataset.handle,id=e.target.dataset.source;
    if(i===undefined){
      if(editor.regions&&id){
        const n=editor.get(id);
        api.loop=nearest(n.loops,local(svg,e).matrixTransform(layerMatrix(n).inverse()));
        editor.select(id);layerPanel(editor);api.draw();
      }
      return;
    }
    e.preventDefault();
    const n=editor.get(editor.selected),loop=editor.regions?api.loop:null;
    const curve=n.type==='penPaths'?api.picked.get(n.id):null;
    drag={pointer:e.pointerId,n,i:+i,loop,curve,box:svg.getAttribute('viewBox'),
      old:curve!=null?n.strokes[curve].slice():loop==null?{...n.values}:n.loops[loop].slice()};
    if(e.isTrusted)svg.setPointerCapture(e.pointerId);
  });
  svg.addEventListener('pointermove',e=>{
    if(!drag||drag.pointer!==e.pointerId)return;
    const p=local(svg,e),{n,i,loop}=drag;
    if(drag.curve!=null){
      const list=n.strokes[drag.curve],old=drag.old;
      const closed=old[0]===old.at(-2)&&old[1]===old.at(-1);
      const move=j=>{
        list[2*j]=round(p.x);list[2*j+1]=round(p.y);
      };
      move(i);
      if(closed&&(i===0||2*i===old.length-2))move(i===0?old.length/2-1:0);
    }else if(loop!=null){
      const q=p.matrixTransform(layerMatrix(n).inverse());
      n.loops[loop][2*i]=round(q.x);n.loops[loop][2*i+1]=round(q.y);
    }else{
      const keys=pointsFor(n)[i];
      for(const [j,key] of keys.entries()){
        if(!key)continue;
        const axis=j?'y':'x';
        const f=nodeTypes[n.type].fields[key],id=n.inputs[axis];
        const center=id?editor.evaluated.get(id):n.values[axis];
        const v=key.startsWith('r')?Math.abs(p[axis]-center):p[axis];
        n.values[key]=Math.min(f.max,Math.max(f.min,round(v)));
        editor.cards.get(n.id).querySelector('[data-field='+key+'] input').value=n.values[key];
      }
    }
    editor.refresh();
  });
  svg.addEventListener('pointerup',e=>{
    if(drag?.pointer!==e.pointerId)return;
    drag=null;editor.commit();editor.refresh();
  });
  svg.addEventListener('pointercancel',()=>api.cancel());
  return api;
}

// Each source may contain several independent curves. Selecting a curve is
// a view change; creating or extending it is a graph edit.
export function curveRow(editor,n,card){
  const row=document.createElement('div'),select=document.createElement('select');
  row.className='gn-field gn-curves';select.setAttribute('aria-label','曲線を選択');
  for(let i=0;i<n.strokes.length;i++)select.add(new Option('曲線 '+(i+1),i));
  const api=editor.handles;
  const active=Math.min(api.picked.get(n.id)??0,n.strokes.length-1);
  api.picked.set(n.id,active);select.value=active;
  select.onchange=()=>{
    api.picked.set(n.id,+select.value);api.enabled=true;editor.select(n.id);editor.refresh();
  };
  row.append(select);
  const current=n.strokes[active];
  const buttons=[['＋','曲線を追加',()=>{
    const next=current.map((v,i)=>i%2?v+20:v);
    api.picked.set(n.id,n.strokes.length);n.strokes.push(next);
  }],['伸ばす','区間を追加',()=>{
    const [x,y]=current.slice(-2);
    current.push(x+22,y,x+50,y-44,x+80,y-45);
  }],['−','最後の区間か選んだ曲線を削除',()=>{
    if(current.length>8)current.splice(-6);
    else if(n.strokes.length>1)n.strokes.splice(active,1);
  }]];
  for(const [text,title,action] of buttons){
    const b=document.createElement('button');b.type='button';b.textContent=text;b.title=title;b.setAttribute('aria-label',title);
    b.disabled=text==='−'&&n.strokes.length===1&&current.length===8||text==='＋'&&n.strokes.length===128;
    b.onclick=()=>{
      const old=n.strokes.map(a=>a.slice());
      action();
      if(n.strokes.reduce((t,s)=>t+(s.length-2)/6,0)>768){
        n.strokes=old;api.picked.set(n.id,active);editor.notice('区間は768個までです。');return;
      }
      editor.selected=n.id;api.enabled=true;editor.rebuild();
    };
    row.append(b);
  }
  card.append(row);
}
