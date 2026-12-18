import {layerGraph} from '../model/nodes/layerGraph.js';
import {evaluateGraph} from '../model/geometryNodes.js';

// Keep the imported bitmap local and transient. Commit the complete graph in
// one undo step only after the worker and the normal graph checks succeed.
export function chooseImage(editor){
  const dialog=document.createElement('dialog');
  dialog.className='gn-trace';
  dialog.innerHTML=`<form>
    <h2>画像をノードに分解</h2>
    <p>PNG・JPEG・WebP を端末内で色面と輪郭に分けます。元画像は図面に含めません。</p>
    <input type="file" aria-label="元画像" accept="image/png,image/jpeg,image/webp" required>
    <canvas width="360" height="150" hidden></canvas>
    <label>色数<select name="colors"><option>8</option><option>16</option><option selected>24</option><option>32</option><option>40</option></select></label>
    <label>長辺の解像度<select name="resolution"><option value="640">640 px</option><option value="1200" selected>1200 px</option><option value="2000">2000 px</option></select></label>
    <label>細部の整理<select name="minArea"><option value="1">最小</option><option value="9" selected>標準</option><option value="24">強め</option><option value="60">大まか</option></select></label>
    <label>細い線と光を別の層に抽出<input type="checkbox" name="details" checked></label>
    <output role="status">現在のノードと入れ替えます。元に戻すこともできます。</output>
    <footer><button type="button">取消</button><button type="submit" disabled>分解して開く</button></footer>
  </form>`;
  const form=dialog.querySelector('form'),file=form.querySelector('input'),canvas=form.querySelector('canvas');
  const submit=form.querySelector('[type=submit]'),status=form.querySelector('output');
  let bitmap,worker,request=0;
  document.body.append(dialog);
  form.querySelector('[type=button]').onclick=()=>dialog.close();
  dialog.onclose=()=>{
    request++;worker?.terminate();bitmap?.close();dialog.remove();
  };
  const fail=message=>{
    worker?.terminate();worker=null;
    status.textContent=message;submit.disabled=!bitmap;file.disabled=false;
  };
  file.onchange=async()=>{
    const item=file.files[0],id=++request;
    submit.disabled=true;canvas.hidden=true;bitmap?.close();bitmap=null;
    if(!item)return;
    try{
      if(!['image/png','image/jpeg','image/webp'].includes(item.type)||item.size>32*1024*1024)
        throw Error('32 MB以下のPNG・JPEG・WebPを選んでください。');
      const decoded=await createImageBitmap(item);
      if(id!==request){decoded.close();return;}
      bitmap=decoded;
      const {width,height}=bitmap;
      const k=Math.min(canvas.width/width,canvas.height/height);
      const c=canvas.getContext('2d');
      c.clearRect(0,0,canvas.width,canvas.height);
      c.drawImage(bitmap,(canvas.width-width*k)/2,(canvas.height-height*k)/2,width*k,height*k);
      canvas.hidden=false;submit.disabled=false;
      status.textContent=width+' × '+height+' px　細部は図面の上限に合わせて整理します。';
    }catch(e){if(id===request)fail('画像を読み込めません。'+e.message);}
  };
  form.onsubmit=e=>{
    e.preventDefault();
    if(!bitmap||worker)return;
    const {colors,resolution,minArea,details}=form.elements;
    const ratio=Math.min(1,+resolution.value/Math.max(bitmap.width,bitmap.height));
    const source=document.createElement('canvas');
    const w=source.width=Math.max(1,Math.round(bitmap.width*ratio)),h=source.height=Math.max(1,Math.round(bitmap.height*ratio));
    submit.disabled=file.disabled=true;
    status.textContent='色を分類し、輪郭をたどっています…';
    try{
      const c=source.getContext('2d');c.drawImage(bitmap,0,0,w,h);
      const image=c.getImageData(0,0,w,h);
      const options={colors:+colors.value,minArea:+minArea.value,details:details.checked};
      worker=new Worker(new URL('./traceWorker.js',import.meta.url),{type:'module'});
      worker.onerror=()=>fail('分解処理を開始できませんでした。');
      worker.onmessage=({data:{trace,error}})=>{
        if(!dialog.open)return;
        if(error){fail(error);return;}
        try{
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
