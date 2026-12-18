import {checkSamples} from '../model/nodes/sampleLists.js';
import {evaluateNode} from '../model/geometryNodes.js';

export function sampleButton(editor,n,card){
  const button=document.createElement('button');
  button.className='gn-edit-samples';button.type='button';
  button.textContent='標本を編集（'+n.samples.length+'点）';
  button.onclick=()=>editSamples(editor,n);
  card.append(button);
}
function editSamples(editor,n){
  const colors=n.type==='colorList',values=n.samples.slice();
  const d=document.createElement('dialog');d.className='gn-samples';
  d.innerHTML=`<form>
    <h2></h2><p></p><canvas width="760" height="154"></canvas>
    <div class="gn-data"></div>
    <output role="status"></output>
    <footer><button type="button">逆順</button><button type="button">＋ 末尾</button>
      <button type="button">末尾を削除</button><button type="button">取消</button>
      <button type="submit">適用</button></footer></form>`;
  d.querySelector('h2').textContent=n.title??(colors?'色の標本':'数値の標本');
  d.querySelector('p').textContent=colors?'左から始点、右が終点です。色を選んで直せます。':
    '左が始点、右が終点です。グラフ上をなぞるか、下の数値を編集します。';
  const grid=d.querySelector('.gn-data'),canvas=d.querySelector('canvas'),status=d.querySelector('output');
  const [reverse,plus,minus,cancel,ok]=d.querySelectorAll('button');
  const ctx=canvas.getContext('2d');
  let min,max,prev;
  function paint(){
    const w=canvas.width,h=canvas.height;
    ctx.clearRect(0,0,w,h);
    if(colors){
      const grad=ctx.createLinearGradient(0,0,w,0);
      values.forEach((v,i)=>grad.addColorStop(i/(values.length-1),v));
      ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
    }else{
      const y=v=>h-6-(h-12)*(v-min)/(max-min);
      ctx.fillStyle='#a1b0c4';ctx.fillRect(0,y(0),w,1);
      ctx.beginPath();ctx.strokeStyle='#127a91';ctx.lineWidth=3;
      values.forEach((v,i)=>ctx.lineTo(4+(w-8)*i/(values.length-1),y(v)));
      ctx.stroke();
    }
    status.textContent=values.length+'点'+(colors?'':'　表示範囲 '+min+' 〜 '+max);
    ok.disabled=!!grid.querySelector(':invalid');
  }
  function build(){
    min=colors?0:Math.min(0,...values);max=colors?1:Math.max(1,...values);
    grid.replaceChildren();
    values.forEach((v,i)=>{
      const label=document.createElement('label'),field=document.createElement('input');
      label.textContent=i+1;field.type=colors?'color':'number';field.required=true;
      if(!colors){field.step='any';field.min=-1e6;field.max=1e6;}
      field.value=v;
      field.oninput=()=>{
        if(field.validity.valid){
          values[i]=colors?field.value:field.valueAsNumber;
          if(!colors){min=Math.min(min,values[i]);max=Math.max(max,values[i]);}
        }
        paint();
      };
      label.append(field);grid.append(label);
    });
    plus.disabled=values.length>=256;minus.disabled=values.length<=2;paint();
  }
  function mark(e){
    const box=canvas.getBoundingClientRect();
    const i=Math.max(0,Math.min(values.length-1,Math.round((e.clientX-box.left)/box.width*(values.length-1))));
    const v=max-Math.max(0,Math.min(1,((e.clientY-box.top)/box.height*154-6)/142))*(max-min);
    const from=prev??{i,v};
    for(let j=Math.min(i,from.i);j<=Math.max(i,from.i);j++){
      values[j]=+(from.i===i?v:from.v+(v-from.v)*(j-from.i)/(i-from.i)).toFixed(4);
      grid.children[j].firstElementChild.value=values[j];
    }
    prev={i,v};paint();
  }
  if(!colors){
    canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);prev=null;mark(e);};
    canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))mark(e);};
  }
  reverse.onclick=()=>{values.reverse();build();};
  plus.onclick=()=>{values.push(values.at(-1));build();grid.lastElementChild.scrollIntoView({block:'nearest'});};
  minus.onclick=()=>{values.pop();build();};
  cancel.onclick=()=>d.close();
  d.querySelector('form').onsubmit=e=>{
    e.preventDefault();
    try{
      checkSamples(n.type,values);
      const nodes=editor.graph.nodes.map(a=>a===n?{...n,samples:values}:a);
      evaluateNode({...editor.graph,nodes},n.id);
      n.samples=values;d.close();editor.rebuild();
    }catch(error){status.textContent=error.message;}
  };
  d.onclose=()=>d.remove();document.body.append(d);build();d.showModal();
}
