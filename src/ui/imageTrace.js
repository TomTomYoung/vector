import {proof,showProof} from './paintReview.js';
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
    <label>分解方法<select name="mode"><option value="areas">色面と輪郭</option><option value="strokes">線画・中心線と筆圧</option><option value="paint">着色工程・下塗りと陰影</option></select></label>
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
      <div class="gn-proof" hidden>
        <label>元画像<input name="split" type="range" min="0" max="100" value="50" aria-label="左の元画像と右の再描画の境界">再描画</label>
        <div><label><input name="ramp" type="checkbox" checked>グラデーション</label>
          <label><input name="shadow" type="checkbox" checked>影</label>
          <label><input name="light" type="checkbox" checked>光</label></div>
      </div>
    </div>
    <label hidden>下塗りの上限<select name="materials"><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option><option>6</option><option>7</option><option selected>8</option></select></label>
    <label hidden>影・光の段階<select name="depth"><option value="1">各1段階</option><option value="2">各2段階</option><option value="3" selected>各3段階</option></select></label>
    <label hidden>色差のしきい値<input type="number" name="tolerance" min="1" max="128" value="10" required></label>
    <label hidden>グラデーションを推定<input type="checkbox" name="gradient" checked></label>
    <label hidden>選択線を共通の光源で照らす<input type="checkbox" name="relight"></label>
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
  const {relight,materials,depth,tolerance,gradient,split,ramp,shadow,light}=form.elements;
  const compare=form.querySelector('.gn-proof');
  const batchSize=()=>rest.checked?fullDetail:relight.checked?maxBranches-1:maxBranches;
  const prev=picks.querySelector('[data-prev]'),next=picks.querySelector('[data-next]');
  const selected=new Set(),lineMode=()=>mode.value==='strokes';
  let bitmap,worker,request=0,review,page=0,view;
  const settings=Array.from(form.querySelectorAll('label input,select')).filter(el=>!compare.contains(el));
  let paint,proofId=0;
  const paintMode=()=>mode.value==='paint';
  async function repaint(){
    const id=++proofId;
    paint=null;submit.disabled=true;status.textContent='SVGで再描画して元画像と比較しています…';
    try{
      const result=await proof(review,editor.paper,bitmap,{ramp:ramp.checked,shadow:shadow.checked,light:light.checked});
      if(!dialog.open||id!==proofId)return;
      paint=result;
      showProof(canvas,bitmap,paint.view,+split.value/100);
      status.textContent=paint.summary;submit.textContent='選んだ工程を開く';submit.disabled=false;
    }catch(error){
      if(dialog.open&&id===proofId)status.textContent=error.message;
    }
  }
  split.oninput=()=>{if(paint)showProof(canvas,bitmap,paint.view,+split.value/100);};
  for(const box of [ramp,shadow,light])box.onchange=repaint;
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
    if(!review?.branches)return;
    e.preventDefault();magnify(e.deltaY>0 ? .8 : 1.25,e);
  };
  canvas.onpointerdown=e=>{
    moved=false;
    if(!review?.branches||zoom<=1||e.button!==0)return;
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
    if(!review?.branches||moved)return;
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
    proofId++;paint=null;compare.hidden=true;
    review=null;picks.hidden=true;canvas.classList.remove('gn-pick-lines');
    dialog.classList.remove('gn-review');
    canvas.width=760;canvas.height=320;zoom=1;panX=panY=0;
    for(const field of settings){
      const common=field===mode||field.name==='resolution';
      const visible=lineMode()?[method,threshold,minLength,fidelity,rest,relight]:paintMode()?
        [materials,depth,tolerance,gradient,form.elements.minArea]:[form.elements.colors,form.elements.minArea,form.elements.details];
      const hidden=!common&&!visible.includes(field);
      field.closest('label').hidden=hidden;field.disabled=hidden;
    }
    submit.textContent=lineMode()?'中心線を抽出':paintMode()?'着色工程を推定':'分解して開く';submit.disabled=!bitmap;
    status.textContent=paintMode()?'下塗りと陰影の候補を抽出します。元画像と比べてから取り込めます。':lineMode()?'線幅から筆圧を推定します。抽出後に線を選んで変換できます。':'現在のノードと入れ替えます。元に戻すこともできます。';
    redraw();
  }
  settings.forEach(field=>field.onchange=()=>{
    if(field===relight&&review?.branches){
      while(selected.size>batchSize())selected.delete([...selected].at(-1));
      page=Math.min(page,Math.ceil(review.branches.length/batchSize())-1);
      showSelection();return;
    }
    if(field===rest&&review?.branches){batch(0);return;}
    if(field===method)threshold.value=method.value==='contrast'?24:128;
    reset();
  });
  reset();
  document.body.append(dialog);
  form.querySelector('footer [type=button]').onclick=()=>dialog.close();
  dialog.onclose=()=>{
    request++;proofId++;worker?.terminate();bitmap?.close();dialog.remove();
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
    if(review?.materials){
      if(!paint)return;
      editor.load(paint.graph);editor.notice(paint.summary);dialog.close();return;
    }
    if(review){
      try{
        const graph=strokeGraph(review,editor.paper,[...selected],rest.checked,relight.checked);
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
    status.textContent=paintMode()?'下塗り、色の傾き、影、光を調べています…':lineMode()?'中心線、左右の幅、色と濃度を調べています…':'色を分類し、輪郭をたどっています…';
    try{
      const c=source.getContext('2d');c.drawImage(bitmap,0,0,w,h);
      const image=c.getImageData(0,0,w,h);
      const options={mode:mode.value,method:method.value,threshold:+threshold.value,minLength:+minLength.value,error:+fidelity.value,
        materials:+materials.value,depth:+depth.value,tolerance:+tolerance.value,gradient:gradient.checked,
        colors:+colors.value,minArea:+minArea.value,details:details.checked};
      worker=new Worker(new URL('./traceWorker.js',import.meta.url),{type:'module'});
      worker.onerror=()=>fail('分解処理を開始できませんでした。');
      worker.onmessage=({data:{trace,error}})=>{
        if(!dialog.open)return;
        if(error){fail(error);return;}
        try{
          if(trace.materials){
            worker.terminate();worker=null;file.disabled=false;
            reset();review=trace;dialog.classList.add('gn-review');
            canvas.width=1400;canvas.height=920;compare.hidden=false;
            split.value=50;ramp.checked=shadow.checked=light.checked=true;
            ramp.disabled=!trace.materials.some(m=>m.gradient);
            repaint();return;
          }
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
