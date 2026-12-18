import {nodeTypes} from '../model/geometryNodes.js';
import {fittedHeight} from '../model/nodes/portrait/index.js';

function el(tag,cls,text){
  const e=document.createElement(tag);e.className=cls;
  if(text)e.textContent=text;
  return e;
}
// Compact controls write through to the actual node fields. A wired value
// remains owned by its upstream node and is never overwritten here.
export function portraitPanel(editor){
  const panel=editor.find('.gn-portrait'),graph=editor.graph;
  const scroll=panel.scrollTop;
  const expanded=new Map([...panel.querySelectorAll('details')].map(e=>[e.dataset.id,e.open]));
  panel.replaceChildren();
  function row(n,key,parent){
    const field=nodeTypes[n.type].fields[key];
    const source=editor.cards.get(n.id).querySelector('[data-field="'+key+'"] :is(input,select)');
    const label=el('label','gn-adjust'),name=el('span','',field.label);
    label.append(name);parent.append(label);
    if(!source){
      const input=editor.get(n.inputs[key]);
      label.append(el('span','gn-bound',input?'接続中 · '+nodeTypes[input.type].label:'未接続'));
      return;
    }
    const input=source.cloneNode(true);
    input.id='gn-adjust-'+n.id+'-'+key;input.value=source.value;
    if(field.kind==='number'&&field.max-field.min<=500){
      input.type='range';
      input.step=field.integer?'1':field.max-field.min<2?'.01':'1';
      input.value=source.value;
      const output=el('output','',source.value);
      label.append(input,output);
      input.addEventListener('input',()=>output.textContent=input.value);
    }else label.append(input);
    // Propagate once on drag and record a single undo entry on release.
    const update=()=>{
      if(input.value!==source.value){
        source.value=input.value;
        source.dispatchEvent(new Event('input',{bubbles:true}));
      }
    };
    input.addEventListener('input',update);
    input.addEventListener('change',()=>{update();editor.commit();});
  }
  function section(n,title,keys,open=true){
    const box=el('details','');box.dataset.id=n.id+'-'+title;
    box.open=expanded.get(box.dataset.id)??open;
    box.append(el('summary','',title));panel.append(box);
    for(const key of keys)row(n,key,box);
  }
  const parts=graph.nodes.filter(n=>nodeTypes[n.type].category==='人物作画');
  for(const n of parts.filter(n=>n.type==='portrait')){
    const head=el('div','gn-portrait-title','キャラクター調整');
    panel.append(head);
    const views=el('div','gn-views');
    for(const [key,label] of Object.entries(nodeTypes.portrait.fields.view.options)){
      const button=el('button','',label);
      button.dataset.view=key;
      button.setAttribute('aria-pressed',String(n.values.view===key));
      button.onclick=()=>{
        const {width,height}=editor.paper;
        const original=fittedHeight(n.values.view,width,height);
        if(!n.inputs.height&&Math.abs(n.values.height-original)<.001){
          n.values.height=fittedHeight(key,width,height);
          editor.cards.get(n.id).querySelector('[data-field=height] input').value=n.values.height;
          const other=editor.find('#gn-adjust-'+n.id+'-height');
          if(other)other.value=n.values.height;
        }
        const select=editor.cards.get(n.id).querySelector('[data-field=view] select');
        select.value=key;select.dispatchEvent(new Event('change',{bubbles:true}));
        for(const b of views.children)b.setAttribute('aria-pressed',String(b===button));
      };
      views.append(button);
    }
    panel.append(views);
    row(n,'flip',panel);row(n,'hair',panel);row(n,'skin',panel);
    section(n,'図面上の位置と寸法',['x','y','height','gap'],false);
  }
  for(const type of ['eyes','face','bangs','hairBack','costume']){
    for(const n of parts.filter(n=>n.type===type)){
      const info=nodeTypes[type];
      section(n,info.label,Object.keys(info.fields).filter(k=>k!=='pose'),type!=='hairBack');
    }
  }
  panel.scrollTop=scroll;
}
