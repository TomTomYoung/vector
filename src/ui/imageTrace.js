import {strokeGraph,maxBranches,fullDetail} from '../model/nodes/strokeGraph.js';
import {layerGraph} from '../model/nodes/layerGraph.js';
import {evaluateGraph} from '../model/geometryNodes.js';

// Keep the imported bitmap local and transient. Commit the complete graph in
// one undo step only after the worker and the normal graph checks succeed.
export function chooseImage(editor){
  const dialog=document.createElement('dialog');
  dialog.className='gn-trace';
  dialog.innerHTML=`<form>
    <h2>画像をノードに分解</h2>
    <p>PNG・JPEG・WebPを端末内で処理します。元画像は図面に含めません。</p>
    <input type="file" aria-label="元画像" accept="image/png,image/jpeg,image/webp" required>
    <label>分解方法<select name="mode"><option value="areas">色面と輪郭</option><option value="strokes">線画・中心線と筆圧</option></select></label>
    <div class="gn-trace-view" hidden>
      <canvas width="760" height="320"></canvas>
    <div class="gn-branches" hidden>
      <button type="button" data-clear>選択を解除</button>
      <button type="button" data-prev>前の20本</button>
      <button type="button" data-next>次の20本</button>
      <span></span>
      <button type="button" data-out aria-label="縮小">−</button>
      <button type="button" data-in aria-label="拡大">＋</button>
      <button type="button" data-home>全体</button>
    </div>
    </div>
    <label hidden>選択外も色・太さ別にまとめて残す<input type="checkbox" name="rest" checked></label>
    <label hidden>線の抽出<select name="method"><option value="dark">暗い線</option><option value="contrast">周囲より暗い線</option><option value="light">明るい線</option><option value="alpha">不透明な部分</option></select></label>
    <label hidden>しきい値（1〜254）<input type="number" min="1" max="254" name="threshold" required value="128"></label>
    <label hidden>最短の長さ（px）<input type="number" min="1" max="2000" name="minLength" value="8" required></label>
    <label hidden>曲線の近似<select name="fidelity"><option value="0.65">細かく</option><option value="1.3" selected>標準</option><option value="3">大まかに</option></select></label>
    <label>色数<select name="colors"><option>8</option><option>16</option><option selected>24</option><option>32</option><option>40</option></select></label>
    <label>長辺の解像度<select name="resolution"><option value="640">640 px</option><option value="1200" selected>1200 px</option><option value="2000">2000 px</option></select></label>
    <label>細部の整理<select name="minArea"><option value="1">最小</option><option value="9" selected>標準</option><option value="24">強め</option><option value="60">大まか</option></select></label>
    <label>細い線と光を別の層に抽出<input type="checkbox" name="details" checked></label>
    <output role="status">現在のノードと入れ替えます。元に戻すこともできます。</output>
    <footer><button type="button">取消</button><button type="submit" disabled>分解して開く</button></footer>
  </form>`;
  const form=dialog.querySelector('form'),file=form.querySelector('input'),canvas=form.querySelector('canvas');
  const submit=form.querySelector('[type=submit]'),status=form.querySelector('output');
  const {mode,method,threshold,minLength,fidelity,rest}=form.elements;
  const picks=form.querySelector('.gn-branches'),pageText=picks.querySelector('span');
  const batchSize=()=>rest.checked?fullDetail:maxBranches;
  const prev=picks.querySelector('[data-prev]'),next=picks.querySelector('[data-next]');
  const selected=new Set(),lineMode=()=>mode.value==='strokes';
  let bitmap,worker,request=0,review,page=0,view;
  const settings=Array.from(form.querySelectorAll('label input,select'));
  const preview=canvas.parentElement;
  let zoom=1,panX=0,panY=0,drag,moved;
  function redraw(){
    const ctx=canvas.getContext('2d');
    ctx.clearRect(0,0,canvas.width,canvas.height);
    if(!bitmap)return;
    const {width,height}=review??bitmap;
    const k=zoom*Math.min(canvas.width/width,canvas.height/height);
    const limit=(v,dim)=>Math.max(-dim,Math.min(dim,v));
    panX=limit(panX,Math.max(0,width*k-canvas.width)/2);
    panY=limit(panY,Math.max(0,height*k-canvas.height)/2);
    const left=(canvas.width-width*k)/2+panX,top=(canvas.height-height*k)/2+panY;
    view={left,top,k};
    ctx.save();ctx.translate(left,top);ctx.scale(k,k);
    ctx.globalAlpha=review ? .42 : 1;
    ctx.drawImage(bitmap,0,0,width,height);
    if(review){
      ctx.globalAlpha=1;
      for(const active of [false,true])review.branches.forEach((b,i)=>{
        if(selected.has(i)!==active)return;
        ctx.beginPath();ctx.moveTo(b.controls[0],b.controls[1]);
        for(let j=2;j<b.controls.length;j+=6)ctx.bezierCurveTo(...b.controls.slice(j,j+6));
        ctx.strokeStyle=active?'#e3440b':'#2766a2';ctx.lineWidth=(active?4:1.7)/k;ctx.stroke();
      });
    }
    ctx.restore();
  }
  function showSelection(){
    const n=review.branches.length,first=page*batchSize();
    pageText.textContent=(first+1)+'〜'+Math.min(first+batchSize(),n)+' / '+n+'本';
    prev.disabled=page===0;next.disabled=first+batchSize()>=n;
    prev.textContent='前の'+batchSize()+'本';next.textContent='次の'+batchSize()+'本';
    status.textContent='候補 '+review.count+'本・分岐 '+review.junctions+'か所。'+(n<review.count?'長い順に'+n+'本を表示。':'')+
      '赤は筆圧を個別編集（最大'+batchSize()+'本）。青は'+(rest.checked?'色・太さ別にまとめます。':'取り込みません。');
    submit.textContent=(rest.checked?n:selected.size)+'本を変換（筆圧 '+selected.size+'本）';submit.disabled=!selected.size;redraw();
  }
  function batch(i){
    page=i;selected.clear();
    review.branches.slice(i*batchSize(),(i+1)*batchSize()).forEach((_,j)=>selected.add(j+i*batchSize()));
    showSelection();
  }
  prev.onclick=()=>batch(page-1);next.onclick=()=>batch(page+1);
  picks.querySelector('[data-clear]').onclick=()=>{selected.clear();showSelection();};
  function magnify(ratio,e){
    const rect=canvas.getBoundingClientRect();
    const next=Math.min(12,Math.max(1,zoom*ratio));
    const x=e?((e.clientX-rect.left)/rect.width-.5)*canvas.width:0;
    const y=e?((e.clientY-rect.top)/rect.height-.5)*canvas.height:0;
    panX=x+(panX-x)*next/zoom;panY=y+(panY-y)*next/zoom;
    zoom=next;redraw();
  }
  picks.querySelector('[data-out]').onclick=()=>magnify(.5);
  picks.querySelector('[data-in]').onclick=()=>magnify(2);
  picks.querySelector('[data-home]').onclick=()=>magnify(0);
  canvas.onwheel=e=>{
    if(!review)return;
    e.preventDefault();magnify(e.deltaY>0 ? .8 : 1.25,e);
  };
  canvas.onpointerdown=e=>{
    moved=false;
    if(!review||zoom<=1||e.button!==0)return;
    canvas.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY,panX,panY};
  };
  canvas.onpointermove=e=>{
    if(!drag||!canvas.hasPointerCapture(e.pointerId))return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!moved&&Math.hypot(dx,dy)<3)return;
    const rect=canvas.getBoundingClientRect();
    moved=true;panX=drag.panX+dx*canvas.width/rect.width;panY=drag.panY+dy*canvas.height/rect.height;
    redraw();
  };
  canvas.onlostpointercapture=()=>{drag=null;};
  canvas.onclick=e=>{
    if(!review||moved)return;
    const box=canvas.getBoundingClientRect(),{k,left,top}=view;
    const x=((e.clientX-box.left)*canvas.width/box.width-left)/k,y=((e.clientY-box.top)*canvas.height/box.height-top)/k;
    let best=20/k,index=-1;
    review.branches.forEach(({controls:c},i)=>{
      let a=c[0],b=c[1];
      for(let j=2;j<c.length;j+=6)for(let h=1;h<=12;h++){
        const t=h/12,u=1-t;
        const val=r=>u*u*u*c[r-2]+3*u*u*t*c[r]+3*u*t*t*c[r+2]+t*t*t*c[r+4];
        const X=val(j),Y=val(j+1),dx=X-a,dy=Y-b;
        const s=Math.min(1,Math.max(0,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)));
        const dist=Math.hypot(x-a-s*dx,y-b-s*dy);
        if(dist<best){best=dist;index=i;}
        a=X;b=Y;
      }
    });
    if(index<0)return;
    if(selected.has(index))selected.delete(index);
    else if(selected.size>=batchSize()){status.textContent=batchSize()+'本選択中です。赤い線を押して解除してから追加してください。';return;}
    else selected.add(index);
    showSelection();
  };
  function reset(){
    review=null;picks.hidden=true;canvas.classList.remove('gn-pick-lines');
    dialog.classList.remove('gn-review');
    canvas.width=760;canvas.height=320;zoom=1;panX=panY=0;
    for(const field of settings){
      const hidden=field!==mode&&field.name!=='resolution'&&lineMode()!==[method,threshold,minLength,fidelity,rest].includes(field);
      field.closest('label').hidden=hidden;field.disabled=hidden;
    }
    submit.textContent=lineMode()?'中心線を抽出':'分解して開く';submit.disabled=!bitmap;
    status.textContent=lineMode()?'線幅から筆圧を推定します。抽出後に線を選んで変換できます。':'現在のノードと入れ替えます。元に戻すこともできます。';
    redraw();
  }
  settings.forEach(field=>field.onchange=()=>{
    if(field===rest&&review){batch(0);return;}
    if(field===method)threshold.value=method.value==='contrast'?24:128;
    reset();
  });
  reset();
  document.body.append(dialog);
  form.querySelector('footer [type=button]').onclick=()=>dialog.close();
  dialog.onclose=()=>{
    request++;worker?.terminate();bitmap?.close();dialog.remove();
  };
  const fail=message=>{
    worker?.terminate();worker=null;
    reset();status.textContent=message;file.disabled=false;
  };
  file.onchange=async()=>{
    const item=file.files[0],id=++request;
    submit.disabled=true;preview.hidden=true;bitmap?.close();bitmap=null;reset();
    if(!item)return;
    try{
      if(!['image/png','image/jpeg','image/webp'].includes(item.type)||item.size>32*1024*1024)
        throw Error('32 MB以下のPNG・JPEG・WebPを選んでください。');
      const decoded=await createImageBitmap(item);
      if(id!==request){decoded.close();return;}
      bitmap=decoded;
      const {width,height}=bitmap;
      redraw();
      preview.hidden=false;submit.disabled=false;
      status.textContent=width+' × '+height+' px　細部は図面の上限に合わせて整理します。';
    }catch(e){if(id===request)fail('画像を読み込めません。'+e.message);}
  };
  form.onsubmit=e=>{
    e.preventDefault();
    if(!bitmap||worker)return;
    if(review){
      try{
        const graph=strokeGraph(review,editor.paper,[...selected],rest.checked);
        evaluateGraph(graph);editor.load(graph);
        editor.notice((rest.checked?review.branches.length:selected.size)+'本の中心線を作成。線のグループを開いて幅・色・濃度を編集できます。');
        dialog.close();
      }catch(error){status.textContent=error.message;}
      return;
    }
    const {colors,resolution,minArea,details}=form.elements;
    const ratio=Math.min(1,+resolution.value/Math.max(bitmap.width,bitmap.height));
    const source=document.createElement('canvas');
    const w=source.width=Math.max(1,Math.round(bitmap.width*ratio)),h=source.height=Math.max(1,Math.round(bitmap.height*ratio));
    submit.disabled=file.disabled=true;
    settings.forEach(field=>field.disabled=true);
    status.textContent=lineMode()?'中心線、左右の幅、色と濃度を調べています…':'色を分類し、輪郭をたどっています…';
    try{
      const c=source.getContext('2d');c.drawImage(bitmap,0,0,w,h);
      const image=c.getImageData(0,0,w,h);
      const options={mode:mode.value,method:method.value,threshold:+threshold.value,minLength:+minLength.value,error:+fidelity.value,
        colors:+colors.value,minArea:+minArea.value,details:details.checked};
      worker=new Worker(new URL('./traceWorker.js',import.meta.url),{type:'module'});
      worker.onerror=()=>fail('分解処理を開始できませんでした。');
      worker.onmessage=({data:{trace,error}})=>{
        if(!dialog.open)return;
        if(error){fail(error);return;}
        try{
          if(trace.branches){
            worker.terminate();worker=null;file.disabled=false;
            reset();review=trace;picks.hidden=false;
            dialog.classList.add('gn-review');canvas.width=1400;canvas.height=920;
            canvas.classList.add('gn-pick-lines');batch(0);return;
          }
          const graph=layerGraph(trace,editor.paper);
          evaluateGraph(graph);
          editor.load(graph);
          editor.notice(trace.layers.length+'色面・'+trace.count+'頂点　「色面を編集」で色と輪郭を変更');
          dialog.close();
        }catch(e){fail(e.message);}
      };
      worker.postMessage({image,options},[image.data.buffer]);
    }catch(e){fail(e.message);}
  };
  dialog.showModal();
}
