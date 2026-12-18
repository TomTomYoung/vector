import {vertices} from '../adapters/dimensionConstraints.js';

const attr='data-vector-quality-mesh';
const node=(name,text)=>{const el=document.createElement(name);el.textContent=text;return el;};
const sourceKey=el=>JSON.stringify(['points','x','y','width','height','rx','ry','transform','d',attr].map(k=>el.getAttribute(k)));
function source(el){
  if(el.localName==='path'){
    const raw=el.getAttribute(attr);
    if(!raw||raw.length>500000)throw Error('メッシュの記録を読み込めません。');
    const saved=JSON.parse(raw);
    if(saved?.version!==1||!Array.isArray(saved.input?.points))throw Error('未対応のメッシュ記録です。');
    return saved.input;
  }
  let points;
  if(el.localName==='rect'){
    const [x,y,w,h]=['x','y','width','height'].map(k=>el[k].baseVal.value);
    if(el.rx.baseVal.value||el.ry.baseVal.value)throw Error('角丸のない矩形を選択してください。');
    points=[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}];
  }else points=vertices(el);
  if(points.length<3||points.length>256)throw Error('輪郭は3〜256頂点で指定してください。');
  const twice=points.reduce((s,p,i)=>{
    const q=points[(i+1)%points.length];return s+p.x*q.y-p.y*q.x;
  },0);
  return {points,edges:points.map((_,i)=>[i,(i+1)%points.length]),clipExterior:true,
    minAngle:20,maxArea:Math.abs(twice)/32,maxSteiner:64};
}
function wireframe(mesh) {
  return mesh.edges.map(({vertices:[i,j]})=>{
    const a=mesh.points[i],b=mesh.points[j];
    return 'M'+a.x+' '+a.y+'L'+b.x+' '+b.y;
  }).join('');
}

export class MeshEditor {
  constructor(manager){this.manager=manager;}
  stop(){
    this.worker?.terminate();this.worker=null;
    this.preview?.remove();this.preview=null;this.result=null;
    if(this.applyButton)this.applyButton.disabled=true;
  }
  select(el){
    if(this.element===el)return;
    this.stop();this.element=el;this.input=null;this.message='';
    if(el)try{this.input=source(el);}catch(e){this.message=e.message;}
  }
  assertTarget(){
    if(!this.element?.isConnected||this.manager.activeToolName!=='select'||!this.manager.tools.select.canSelect(this.element)||
      window.selectedObjects?.length!==1||window.selectedObjects[0]!==this.element||sourceKey(this.element)!==this.key)
      throw Error('元の図形が変わりました。選択し直してください。');
  }
  run(){
    this.stop();
    try{
      const fresh=source(this.element);
      const input={...fresh,minAngle:this.fields.minAngle.valueAsNumber,maxArea:this.fields.maxArea.valueAsNumber,
        maxSteiner:this.fields.maxSteiner.valueAsNumber};
      this.key=sourceKey(this.element);this.assertTarget();
      this.input=input;
      const worker=new Worker(new URL('./geometryWorker.js',import.meta.url),{type:'module'});
      this.worker=worker;
      this.say('分割を計算しています…');
      worker.onmessage=({data})=>{
        if(this.worker!==worker)return;
        this.stop();
        try{
          this.assertTarget();
          if(data.error)throw Error(data.error);
          const mesh=JSON.parse(data.json);
          if(!mesh)throw Error('自己交差や重複のない輪郭、角度0〜60°、正の面積、追加点0〜128を指定してください。');
          this.result=mesh;
          const canvas=this.manager.canvas;
          const path=document.createElementNS(canvas.namespaceURI,'path');
          const matrix=canvas.getScreenCTM().inverse().multiply(this.element.getScreenCTM());
          path.setAttribute('transform',window.VectorUtils.splineControlGeometry.splineMatrixText(matrix));
          path.setAttribute('data-vector-preview','mesh');path.setAttribute('pointer-events','none');
          path.setAttribute('stroke','#007c86');path.setAttribute('vector-effect','non-scaling-stroke');
          path.setAttribute('fill','none');path.setAttribute('d',wireframe(mesh));
          canvas.append(path);this.preview=path;
          this.applyButton.disabled=!mesh.complete;
          this.say((mesh.complete?'達成':'未達 '+mesh.unmet.length+'面（'+
            ({limit:'追加点の上限',precision:'座標精度',triangulation:'再分割失敗'}[mesh.reason])+'）')+
            ' ／ '+mesh.triangles.length+'面・追加'+mesh.steiner.length+'点　最小角 '+mesh.minAngle.toFixed(2)+
            '°　最大面積 '+Number(mesh.maxArea.toPrecision(6)));
        }catch(e){this.stop();this.say(e.message);}
      };
      worker.onerror=()=>{if(worker===this.worker){this.stop();this.say('計算を開始できません。');}};
      worker.postMessage({name:'qualityMesh',input});
    }catch(e){this.stop();this.say(e.message);}
  }
  say(s){this.message=s;this.status.textContent=s;}
  apply(){
    try{
      this.assertTarget();if(!this.result?.complete||!this.preview)return;
      const el=this.element,edit=el.localName==='path';
      const path=edit?el:document.createElementNS(el.namespaceURI,'path');
      const {points,triangles,constraints,steiner}=this.result;
      path.setAttribute(attr,JSON.stringify({version:1,input:this.input,points,triangles,constraints,steiner}));
      path.setAttribute('d',this.preview.getAttribute('d'));
      if(!edit){
        for(const key of ['data-layer','transform'])if(el.hasAttribute(key))path.setAttribute(key,el.getAttribute(key));
        path.setAttribute('stroke','#14687b');path.setAttribute('fill','none');path.setAttribute('stroke-width',1);
        el.after(path);
      }
      this.stop();this.manager.host.save();this.say(edit?'再分割しました。':'元の輪郭を残し、別図形にメッシュを作成しました。');
      this.manager.tools.select.refreshHandles();
    }catch(e){this.stop();this.say(e.message);}
  }
  render(section){
    this.status=node('p',this.message);
    if(this.input){
      this.fields={};
      for(const [key,label,max] of [['minAngle','最小角度（°）',60],['maxArea','最大面積',null],['maxSteiner','追加点の上限',128]]){
        const group=node('label',label),field=node('input','');
        field.type='number';field.min=0;field.step=key==='maxSteiner'?1:'any';
        if(max!==null)field.max=max;
        field.value=this.input[key];field.style.width='90px';field.setAttribute('aria-label',label);
        field.oninput=()=>{this.stop();this.input[key]=field.valueAsNumber;this.say('条件変更後に再計算してください。');};
        this.fields[key]=field;group.append(field);section.append(group);
      }
      const run=node('button','分割を試す'),cancel=node('button','中止');
      this.applyButton=node('button',this.element.localName==='path'?'再分割を適用':'メッシュを作成');
      this.applyButton.disabled=!this.result?.complete;
      run.onclick=()=>this.run();cancel.onclick=()=>{this.stop();this.say('中止しました。');};
      this.applyButton.onclick=()=>this.apply();section.append(run,cancel,this.applyButton);
    }
    section.append(this.status);
  }
}
