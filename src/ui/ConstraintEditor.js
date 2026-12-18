import {vertices,writeVertices,graphAttribute,readGraph,resolveDimensions} from '../adapters/dimensionConstraints.js';

const names={distance:'距離',horizontal:'水平',vertical:'垂直',coincident:'一致',perpendicular:'直交',fixed:'固定'};
const encode=ps=>ps.map(p=>p.x+', '+p.y).join('\n');
const decode=s=>s.split('\n').map(row=>{const [x,y]=row.split(',').map(Number);return {x,y};});
const signature=el=>JSON.stringify([vertices(el),el.getAttribute(graphAttribute)]);
const node=(tag,text)=>{const el=document.createElement(tag);if(text)el.textContent=text;return el;};

export class ConstraintEditor {
  constructor(manager,refresh){
    this.manager=manager;this.refresh=refresh;
    this.controls=new window.SplineControlHandles(this,{namespace:'dimension',escapeInFields:true});
  }
  select(el){
    if(el===this.element)return;
    this.cancel(false);this.element=el;this.message='';
  }
  cancel(refresh=true){
    this.controls.close();this.preview?.remove();this.preview=null;
    const editing=!!this.draft;
    this.draft=null;this.message='';
    if(editing)this.manager.tools.select.refreshHandles();
    if(refresh)this.refresh();
  }
  assertTarget(){
    if(!this.element?.isConnected||window.selectedObjects?.length!==1||window.selectedObjects[0]!==this.element||
        this.manager.activeToolName!=='select'||!this.manager.tools.select.canSelect(this.element)||
        (this.draft&&this.original!==signature(this.element)))
      throw Error('選択・ロック状態または元の図形が変わりました。再選択してください。');
  }
  begin(){
    try {
      this.assertTarget();
      const graph=readGraph(this.element);
      this.original=signature(this.element);
      this.draft={graph,pointsText:encode(vertices(this.element))};
      this.controls.open();this.showPreview();
    }catch(e){this.message=e.message;}
    this.refresh();
  }
  controlPoints(){return decode(this.draft.pointsText);}
  controlPolygonClosed(){return this.element.localName==='polygon';}
  updatePointsField(){}
  updateStatus(){
    if(!this.status)return;
    this.status.textContent=this.message;
    this.status.style.color=this.valid?'#165c48':'#a13621';
    if(this.applyButton)this.applyButton.disabled=!this.valid;
  }
  solve(){
    this.assertTarget();
    const drag=this.controls.drag;
    const before=drag?decode(drag.before):this.controlPoints();
    const result=resolveDimensions(this.draft.graph,before,this.controlPoints(),drag?.index);
    if(!result)throw Error('頂点番号・距離を確認してください。拘束は64件までです。');
    if(!result.converged){
      const failed=result.residuals.filter(r=>!r.satisfied).map(r=>r.index+1);
      throw Error('条件 '+failed.join('、')+' を満たせません。固定点や長さを確認してください。最大残差 '+result.maxResidual.toExponential(2));
    }
    return result;
  }
  showPreview(){
    this.valid=false;
    this.preview?.remove();this.preview=null;
    try{
      const result=this.solve();
      this.valid=true;
      this.draft.pointsText=encode(result.points);
      this.preview=this.controls.create(this.element.localName,{'data-vector-preview':'constraints',
        fill:'none',stroke:'#007c86','stroke-width':2.5,'vector-effect':'non-scaling-stroke','pointer-events':'none'});
      writeVertices(this.preview,result.points);this.manager.canvas.append(this.preview);
      this.message='自由度 '+result.degreesOfFreedom+'　最大残差 '+result.maxResidual.toExponential(2)+'（正規化）';
    }catch(e){
      if(this.controls.drag)this.draft.pointsText=this.controls.drag.before;
      this.message=e.message;
    }
    this.controls.sync();
    this.controls.items?.forEach((g,i)=>g.firstElementChild.setAttribute('fill',this.draft.graph.fixed.includes(i)?'#ffce73':'#fff'));
    this.updateStatus();
  }
  apply(){
    try{
      const result=this.solve(), graph=this.draft.graph;
      const encoded=JSON.stringify(graph);
      if(encoded.length>32000)throw Error('拘束データが大きすぎます。');
      writeVertices(this.element,result.points);
      if(graph.fixed.length||graph.constraints.length)this.element.setAttribute(graphAttribute,encoded);
      else this.element.removeAttribute(graphAttribute);
      this.manager.host.save();this.cancel(false);this.message='頂点と拘束を適用しました。';
    }catch(e){this.message=e.message;}
    this.refresh();
  }
  render(section){
    const button=(text,action,id,parent=section)=>{
      const b=node('button',text);b.type='button';b.dataset.constraintAction=id;
      b.onclick=action;b.style.margin='3px 4px 3px 0';parent.append(b);return b;
    };
    this.status=node('p',this.message);this.status.dataset.constraintStatus='';
    if(!this.draft){
      const saved=this.element.hasAttribute(graphAttribute);
      button(saved?'寸法拘束を再編集':'寸法拘束を設定',()=>this.begin(),'begin');
      if(saved)button('拘束を解除',()=>{
        try{this.assertTarget();this.element.removeAttribute(graphAttribute);this.manager.host.save();this.message='拘束を解除しました。';}
        catch(e){this.message=e.message;}this.refresh();
      },'clear');
      section.append(this.status);return;
    }
    section.append(node('p','番号をドラッグすると他の点が追従します。長さと固定点は図形内の座標です。'));
    const g=this.draft.graph, points=this.controlPoints();
    const change=()=>{this.showPreview();this.refresh();};
    const select=(label,items,initial)=>{
      const e=node('select');e.setAttribute('aria-label',label);
      for(const [value,text] of items)e.append(new Option(text,value));
      e.value=initial;e.style.margin='2px';return e;
    };
    const type=select('拘束の種類',Object.entries(names),'distance'),row=node('div');
    const picks=['始点','終点','第2始点','第2終点'].map((label,i)=>
      select(label,points.map((_,j)=>[j,'点'+(j+1)]),Math.min(i<2?i:i-1,points.length-1)));
    const number=(label,value)=>{
      const e=node('input');e.type='number';e.min='0';e.step='any';e.style.width='88px';
      e.value=value;e.setAttribute('aria-label',label);return e;
    };
    const length=number('拘束距離',0);
    function update(){
      const [a,b]=picks.map(e=>points[e.value]);
      length.value=Math.hypot(a.x-b.x,a.y-b.y);
      picks.forEach((e,i)=>e.hidden=i>=(type.value==='perpendicular'?4:type.value==='fixed'?1:2));
      length.hidden=type.value!=='distance';
    }
    for(const el of [type,...picks])el.onchange=update;
    update();row.append(type,...picks,length);section.append(row);
    button('追加',()=>{
      const [a,b,c,d]=picks.map(e=>Number(e.value)),t=type.value;
      if(t==='fixed'){if(!g.fixed.includes(a))g.fixed.push(a);}
      else{
        if(g.constraints.length>=64||a===b||(t==='perpendicular'&&c===d)||
           (t==='distance'&&!(length.valueAsNumber>=0))){
          this.message='別々の2点と0以上の距離を指定してください。拘束は64件までです。';this.updateStatus();return;
        }
        g.constraints.push(t==='perpendicular'?{type:t,first:[a,b],second:[c,d]}:
          {type:t,a,b,...(t==='distance'?{value:length.valueAsNumber}:{})});
      }
      change();
    },'add',row);
    for(const [i,id] of g.fixed.entries()){
      const line=node('div','固定　点'+(id+1)+' ');
      button('外す',()=>{g.fixed.splice(i,1);change();},'unfix',line);section.append(line);
    }
    const pair=([a,b])=>(a+1)+'–'+(b+1);
    g.constraints.forEach((c,i)=>{
      const label=c.type==='perpendicular'?pair(c.first)+' ⊥ '+pair(c.second):pair([c.a,c.b]);
      const line=node('div',(i+1)+'. '+names[c.type]+' '+label+' ');
      if(c.type==='distance'){
        const amount=number('距離 '+(i+1),c.value);
        amount.oninput=()=>{c.value=amount.valueAsNumber;this.showPreview();};line.append(amount);
      }
      button('外す',()=>{g.constraints.splice(i,1);change();},'remove',line);section.append(line);
    });
    section.append(this.status);
    this.applyButton=button('適用',()=>this.apply(),'apply');
    button('取消',()=>this.cancel(),'cancel');this.updateStatus();
  }
}
