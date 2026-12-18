import {interpolateKeys} from '../model/nodes/motion.js';
import {checkSamples} from '../model/nodes/sampleLists.js';

export function keyButton(editor,n,card){
  const button=document.createElement('button');
  button.className='gn-edit-samples gn-key-edit';
  button.textContent='キーを編集（'+n.samples.length/2+'点）';
  button.onclick=()=>editKeys(editor,n);
  card.append(button);
}
function editKeys(editor,n){
  editor.playback.pause();
  const keys=n.samples.slice(),d=document.createElement('dialog');
  d.className='gn-samples gn-keys';
  d.innerHTML=`<form><h2></h2><p>時刻は秒の昇順です。点を選ぶと、その時刻をプレビューします。</p>
    <canvas width="760" height="154"></canvas>
    <div class="gn-track"></div><output role="status"></output>
    <footer><button type="button">現在時刻に追加</button><button type="button">取消</button>
    <button type="submit">適用</button></footer></form>`;
  d.querySelector('h2').textContent=n.title??'キーフレーム';
  const grid=d.querySelector('.gn-track'),canvas=d.querySelector('canvas'),ctx=canvas.getContext('2d');
  const [add,cancel,ok]=d.querySelectorAll('button'),status=d.querySelector('output');
  function paint(){
    try{
      if(grid.querySelector(':invalid'))throw Error('秒と値を入力してください。');
      checkSamples('keyframes',keys);
      const ys=keys.filter((_,i)=>i%2);
      const low=Math.min(...ys,0),range=Math.max(...ys,1)-low;
      const start=keys[0],end=keys.at(-2),x=t=>6+(t-start)/(end-start)*748,y=v=>147-140*(v-low)/range;
      ctx.clearRect(0,0,760,154);
      ctx.fillStyle='#aabdd0';ctx.fillRect(0,y(0),760,1);
      if(editor.playback.time>=start&&editor.playback.time<=end)ctx.fillRect(x(editor.playback.time),0,2,154);
      ctx.beginPath();ctx.lineWidth=2.5;ctx.strokeStyle='#127b86';
      for(let i=0;i<=748;i++){
        const t=start+(end-start)*i/748;
        ctx.lineTo(x(t),y(interpolateKeys(keys,t,n.values.mode)));
      }
      ctx.stroke();ctx.fillStyle='#134777';
      for(let i=0;i<keys.length;i+=2){ctx.beginPath();ctx.arc(x(keys[i]),y(keys[i+1]),3.6,0,2*Math.PI);ctx.fill();}
      status.textContent=keys.length/2+' 点　'+start+' 〜 '+end+' 秒';
      add.disabled=keys.length>=256;ok.disabled=false;
    }catch(e){ok.disabled=add.disabled=true;status.textContent=e.message;}
  }
  function build(){
    grid.replaceChildren();
    for(let i=0;i<keys.length;i+=2){
      const row=document.createElement('div');
      row.innerHTML='<button type="button"></button><label>秒<input type="number"></label><label>値<input type="number"></label><button type="button" aria-label="キーを削除">×</button>';
      const [go,del]=row.querySelectorAll('button');
      go.textContent='◆ '+(i/2+1);
      go.onclick=()=>{editor.playback.seek(keys[i]);paint();};
      del.disabled=keys.length===4;
      del.onclick=()=>{keys.splice(i,2);build();};
      row.querySelectorAll('input').forEach((field,j)=>{
        Object.assign(field,{step:'any',required:true,min:-1e6,max:1e6,value:keys[i+j]});
        field.oninput=()=>{if(field.validity.valid)keys[i+j]=field.valueAsNumber;paint();};
      });
      grid.append(row);
    }
    paint();
  }
  add.onclick=()=>{
    const t=+editor.playback.time.toFixed(3);
    let i=0;while(i<keys.length&&keys[i]<t)i+=2;
    if(keys[i]!==t)keys.splice(i,0,t,+interpolateKeys(keys,t,n.values.mode).toFixed(6));
    build();grid.children[i/2].querySelectorAll('input')[1].select();
  };
  canvas.onclick=e=>{
    const box=canvas.getBoundingClientRect();
    const t=keys[0]+Math.min(1,Math.max(0,((e.clientX-box.left)*760/box.width-6)/748))*(keys.at(-2)-keys[0]);
    editor.playback.seek(+t.toFixed(3));paint();
  };
  d.querySelector('form').onsubmit=e=>{
    e.preventDefault();if(ok.disabled)return;
    n.samples=keys;editor.rebuild();d.close();
  };
  cancel.onclick=()=>d.close();
  d.onclose=()=>d.remove();
  document.body.append(d);build();d.showModal();
}
