import {defaultTimeline,advanceTime} from '../model/nodes/motion.js';
import {motionPreview} from '../adapters/motionPreview.js';

export const timelineMarkup=`
  <section class="gn-time" aria-label="時間と再生" hidden>
    <div class="gn-trackbar">
      <button type="button" data-time="play" aria-label="再生">▶ 再生</button>
      <button type="button" data-time="home" aria-label="先頭へ" title="先頭へ">↤</button>
      <input aria-label="時刻 t（秒）" type="range" min="0" max="12" step="0.001" value="0">
      <output>0.00 s</output>
    </div>
    <div class="gn-transport">
      <label>長さ <input aria-label="長さ（秒）" type="number" min="0.1" max="3600" step="any" value="12"> 秒</label>
      <label><input type="checkbox" checked> ループ</label>
      <select aria-label="再生速度"><option value=".25">¼×</option><option value=".5">½×</option>
        <option value="1" selected>1×</option><option value="1.5">1.5×</option><option value="2">2×</option></select>
      <button type="button" data-time="stage">拡大</button>
    </div>
    <div class="gn-live">
      <button type="button" data-time="mic" aria-pressed="false" title="声の大きさを端末内で測ります。録音・送信はしません">マイク OFF</button>
      <meter min="0" max="1" value="0" aria-label="マイク音量"></meter>
      <select aria-label="背景色"><option value="white">白背景</option><option value="#192337">紺背景</option><option value="#00ff00">緑背景</option></select>
      <button type="button" data-time="clean" title="画面を押すかEscで操作を戻します">操作を隠す</button>
    </div>
    <div class="gn-dials" hidden>
      <select aria-label="操作する値"></select>
      <input type="range" aria-label="操作スライダー" step="any">
      <output></output>
    </div>
    <div class="gn-time-note" role="status" hidden></div>
  </section>`;

// No captured audio is stored in a graph. A single smoothed level is sampled
// for each frame and released together with the audio stream on stop.
export class Playback {
  constructor(editor){
    this.editor=editor;
    this.bar=editor.find('.gn-time');
    const find=s=>this.bar.querySelector(s),btn=name=>find('[data-time='+name+']');
    this.play=btn('play');this.mic=btn('mic');this.expand=btn('stage');
    this.meter=find('meter');this.note=find('.gn-time-note');
    this.range=find('[type=range]');this.reading=find('output');
    this.length=find('[type=number]');this.loop=find('[type=checkbox]');
    [this.speed,this.background]=this.bar.querySelectorAll('select');
    this.dials=find('.gn-dials');
    this.choice=this.dials.querySelector('select');
    this.slider=this.dials.querySelector('input');
    this.choice.onchange=()=>this.syncSlider();
    this.slider.oninput=()=>{
      const n=editor.get(this.choice.value);
      if(!n||n.type!=='sliderValue'||n.inputs.value)return;
      n.values.value=this.slider.valueAsNumber;
      const box=editor.find('#gn-val-'+n.id+'-value');
      if(box)box.value=n.values.value;
      this.syncSlider();
      // Feed only the changed scalar into the compiled graph. Static
      // drawing branches stay cached while dragging the camera.
      this.draw();
    };
    this.slider.onchange=()=>editor.commit();
    this.generation=0;
    this.duration=defaultTimeline.duration;this.time=0;
    this.play.onclick=()=>this.toggle();
    this.range.oninput=()=>this.seek(this.range.valueAsNumber);
    btn('home').onclick=()=>this.seek(0);
    this.expand.onclick=()=>this.stage(!this.enlarged);
    btn('clean').onclick=()=>this.hideControls(true);
    editor.find('.gn-paper').addEventListener('click',()=>{if(this.clean)this.hideControls(false);});
    this.mic.onclick=()=>this.stream||this.pending?this.release():this.listen();
    this.background.onchange=()=>this.setBackground();
    const set=()=>{
      if(!this.length.validity.valid||!this.length.value){this.sync();return;}
      const duration=this.length.valueAsNumber;
      this.pause();
      this.duration=duration;
      this.time=Math.min(this.time,this.duration);
      editor.graph.timeline=this.settings();
      this.sync();editor.refresh();editor.commit();
    };
    this.length.onchange=this.loop.onchange=set;
    document.addEventListener('visibilitychange',()=>{if(document.hidden)this.pause();});
    window.addEventListener('pagehide',()=>this.pause());
    editor.root.addEventListener('close',()=>{if(!editor.root.open)this.reset();});
  }
  settings(){return {duration:this.duration,time:this.time,loop:this.loop.checked};}
  snapshot(){
    const graph=this.editor.graph;
    return this.bar.hidden?graph:{...graph,timeline:this.settings()};
  }
  reset(){
    this.invalidate();this.stage(false);this.clearNote();
    this.speed.value='1';this.background.value='white';this.setBackground();
    this.restore();this.view=null;
  }
  restore(){
    const s=this.editor.graph.timeline??defaultTimeline;
    this.duration=s.duration;this.time=s.time;this.loop.checked=s.loop;
    this.sync();
  }
  syncSlider(){
    const n=this.editor.get(this.choice.value);
    if(!n||n.type!=='sliderValue')return;
    const {low,high,value}=n.values;
    this.slider.min=low;this.slider.max=high;this.slider.value=value;
    this.slider.disabled=low>=high;
    this.dials.querySelector('output').textContent=String(+this.slider.valueAsNumber.toFixed(3));
  }
  update(){
    const nodes=this.editor.graph.nodes,hasMic=nodes.some(n=>n.type==='inputLevel');
    const dials=nodes.filter(n=>n.type==='sliderValue'&&!Object.keys(n.inputs).length);
    const selected=this.choice.value;
    this.choice.replaceChildren(...dials.map(n=>new Option(n.title||n.id,n.id)));
    if(dials.some(n=>n.id===selected))this.choice.value=selected;
    this.dials.hidden=!dials.length;
    this.syncSlider();
    const timed=hasMic||nodes.some(n=>n.type==='time');
    const enabled=timed||dials.length;
    this.bar.querySelector('.gn-trackbar').hidden=!timed;
    this.bar.hidden=!enabled;
    this.mic.hidden=this.meter.hidden=!hasMic;
    if(!enabled){this.stage(false);this.release();this.view=null;}
    else if(!hasMic)this.release();
    this.editor.root.classList.toggle('gn-has-time',enabled);
    this.sync();
  }
  sync(){
    this.range.max=this.length.value=this.duration;
    this.range.value=this.time;this.reading.textContent=this.time.toFixed(2)+' s';
    this.play.textContent=this.running?'Ⅱ 停止':'▶ 再生';
    this.play.setAttribute('aria-label',this.running?'一時停止':'再生');
    this.play.setAttribute('aria-pressed',String(!!this.running));
  }
  setBackground(){
    this.editor.find('.gn-paper').style.background=this.background.value==='white'?'':this.background.value;
  }
  hideControls(hidden){
    this.clean=hidden;
    this.editor.root.classList.toggle('gn-clean',hidden);
    if(hidden)this.editor.root.focus({preventScroll:true});
  }
  stage(on){
    this.hideControls(false);
    this.enlarged=on;
    this.editor.root.classList.toggle('gn-on-stage',on);
    this.expand.textContent=on?'編集に戻る':'拡大';
    this.expand.setAttribute('aria-pressed',String(on));
  }
  clearNote(message=''){this.note.hidden=!message;this.note.textContent=message;}
  autoplay(){
    if(!this.bar.hidden&&!this.range.parentElement.hidden&&!this.editor.action('apply').disabled&&!matchMedia('(prefers-reduced-motion: reduce)').matches)this.start();
  }
  toggle(){if(this.running)this.pause();else this.start();}
  seek(t){
    this.pause();this.time=Math.min(this.duration,Math.max(0,t));this.sync();
    this.draw();
  }
  start(){
    if(this.bar.hidden||this.running||!this.editor.root.open||this.editor.action('apply').disabled)return;
    if(this.time>=this.duration)this.time=0;
    this.clearNote();this.running=true;this.sync();
    this.last=performance.now();
    this.frame=requestAnimationFrame(this.tick);
  }
  tick=now=>{
    if(!this.running||!this.editor.root.open)return this.pause();
    const dt=Math.max(0,(now-this.last)/1000);this.last=now;
    this.time=advanceTime(this.settings(),dt*Number(this.speed.value));
    this.range.value=this.time;this.reading.textContent=this.time.toFixed(2)+' s';
    this.draw(dt);
    if(this.time>=this.duration)return this.pause();
    if(this.running)this.frame=requestAnimationFrame(this.tick);
  };
  // Editing invalidates the compiled graph, including its cached SVG leaves.
  invalidate(){
    this.view=null;
    this.pause();
  }
  pause(){
    if(this.frame)cancelAnimationFrame(this.frame);
    this.frame=0;this.running=false;this.sync();
    const live=this.stream;
    this.release();
    if(this.view&&this.editor.root.open){
      if(live)this.draw();
      else this.editor.handles.draw();
    }
  }
  draw(dt=0){
    const e=this.editor;
    try{
      if(e.action('apply').disabled)return e.refresh();
      if(!this.view){
        e.handles.enabled=false;e.handles.clearOriginal();
        this.view=motionPreview(e.graph);
        this.controls=e.graph.nodes.filter(n=>n.type==='sliderValue'&&!n.inputs.value);
        const paper=e.action('paper').getAttribute('aria-pressed')==='true';
        const art=e.preview.querySelector(':scope > g');
        if(art?.hasAttribute('transform'))this.view.root.setAttribute('transform',art.getAttribute('transform'));
        const sheet=paper&&e.preview.querySelector(':scope > rect');
        e.preview.replaceChildren(...(sheet?[sheet]:[]),this.view.root);
      }
      const sliders=new Map(this.controls.map(n=>[n.id,n.values.value]));
      const {results,shapes}=this.view.draw({time:this.time,mic:this.volume(dt),sliders});
      e.evaluated=results;
      e.find('.gn-error').hidden=true;
      e.find('.gn-stats').textContent=shapes.length+' 図形';
      if(!this.enlarged&&results.has(e.selected))e.readout(results);
      for(const {source,el} of this.outputs??[]){
        const value=results.get(source);
        if(typeof value==='number')el.textContent=+value.toPrecision(6);
      }
      if(!this.running)e.handles.draw();
      if(!this.running&&!shapes.some(s=>(s.width>0&&s.stroke!=='none')||(s.opacity>0&&s.fill!=='none')))e.refresh();
    }catch(err){
      this.hideControls(false);this.invalidate();e.action('apply').disabled=true;e.showError(err.message);
    }
  }
  async listen(){
    if(this.editor.action('apply').disabled)return;
    const id=++this.generation;
    this.clearNote();this.pending=true;this.mic.textContent='接続中…';
    try{
      if(!navigator.mediaDevices?.getUserMedia||!window.AudioContext)throw Error();
      const audio=this.audio=new AudioContext();
      await audio.resume();
      if(this.generation!==id)return;
      const stream=await navigator.mediaDevices.getUserMedia({audio:true});
      if(this.generation!==id){stream.getTracks().forEach(t=>t.stop());return;}
      this.stream=stream;
      const analyser=this.analyser=audio.createAnalyser();
      analyser.fftSize=1024;
      this.buffer=new Float32Array(analyser.fftSize);
      audio.createMediaStreamSource(stream).connect(analyser);
      for(const track of stream.getTracks())track.onended=()=>{if(id===this.generation)this.release();};
      this.level=0;this.pending=false;this.mic.textContent='マイク ON';this.mic.setAttribute('aria-pressed','true');this.start();
    }catch{
      if(id===this.generation){
        this.release();this.clearNote('マイクを利用できません。自動入力を使います。');
      }
    }
  }
  volume(dt){
    if(!this.stream)return;
    this.analyser.getFloatTimeDomainData(this.buffer);
    let sum=0;for(const v of this.buffer)sum+=v*v;
    const target=Math.min(1,Math.sqrt(sum/this.buffer.length)*8);
    this.level+=(target-this.level)*(1-Math.exp(-dt/(target>this.level ? .032 : .105)));
    return this.meter.value=this.level;
  }
  release(){
    this.generation++;
    this.stream?.getTracks().forEach(t=>t.stop());
    this.audio?.close().catch(()=>{});
    this.stream=this.audio=this.analyser=this.buffer=null;
    this.pending=false;this.meter.value=0;
    this.mic.textContent='マイク OFF';this.mic.setAttribute('aria-pressed','false');
  }
}
