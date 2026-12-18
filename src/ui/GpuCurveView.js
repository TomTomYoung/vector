import {readBezierChain,createBezierRenderer} from '../adapters/gpuBezier.js';

export class GpuCurveView {
  constructor(manager,tool=null){this.manager=manager;this.tool=tool;}
  preview(el){
    if(!el||!readBezierChain(el.getAttribute('d'))){this.stop();return;}
    this.element=el;
    if(!this.overlay)this.start();
    else {cancelAnimationFrame(this.frame);this.sync();}
    // The SVG draft is retained as an immediate fallback on context loss.
    if(this.overlay)el.style.visibility='hidden';
  }
  select(el){
    if(this.element===el)return;
    this.stop();this.element=el;this.message='';
  }
  stop(message=''){
    cancelAnimationFrame(this.frame);
    if(this.tool&&this.element)this.element.style.removeProperty('visibility');
    this.overlay?.remove();this.overlay=null;
    this.message=message;this.update();
  }
  update(){
    if(this.status)this.status.textContent=this.message;
    if(this.toggle)this.toggle.textContent=this.overlay?'重ね表示を終了':'GPUで重ねて描画';
  }
  start(){
    try{
      const svg=this.manager.canvas;
      if(!this.surface){
        this.surface=document.createElement('canvas');
        this.surface.style.cssText='width:100%;height:100%;display:block;pointer-events:none';
        this.surface.addEventListener('webglcontextlost',e=>{
          e.preventDefault();this.draw=null;this.stop('WebGL接続を失いました。SVG表示を維持します。');
        });
      }
      this.draw??=createBezierRenderer(this.surface);
      this.overlay=document.createElementNS(svg.namespaceURI,'foreignObject');
      this.overlay.setAttribute('data-vector-preview','gpu-bezier');
      this.overlay.setAttribute('pointer-events','none');
      this.overlay.append(this.surface);svg.append(this.overlay);this.previous=null;this.sync();
    }catch(e){this.stop(e.message);}
  }
  sync(){
    try{
      const svg=this.manager.canvas,el=this.element;
      if(!this.overlay?.isConnected||!el?.isConnected)return this.stop();
      if(this.tool){
        if(!this.tool.isActive||this.tool.previewElement!==el)return this.stop();
      }else if(!this.manager.tools.select.canSelect(el)||this.manager.activeToolName!=='select'||
          window.selectedObjects?.length!==1||window.selectedObjects[0]!==el)return this.stop();
      const view=svg.getBoundingClientRect(),clip=(svg.closest('.canvas-container')??svg.parentElement).getBoundingClientRect();
      const left=Math.max(view.left,clip.left),top=Math.max(view.top,clip.top);
      const w=Math.max(1,Math.min(view.right,clip.right)-left),h=Math.max(1,Math.min(view.bottom,clip.bottom)-top);
      const scale=Math.min(2,window.devicePixelRatio||1,4096/w,4096/h);
      const m=el.getScreenCTM(),inv=svg.getScreenCTM().inverse().translate(left,top),data=el.getAttribute('d');
      const matrix=window.VectorUtils.splineControlGeometry.splineMatrixText(inv);
      const key=[left,top,w,h,scale,m.a,m.b,m.c,m.d,m.e,m.f,matrix,data].join(' ');
      if(key!==this.previous){
        const curves=readBezierChain(data);
        if(!curves)throw Error('2次・3次ベジェのパスを選んでください。');
        this.overlay.setAttribute('width',w);this.overlay.setAttribute('height',h);
        this.overlay.setAttribute('transform',matrix);
        const width=Math.ceil(w*scale),height=Math.ceil(h*scale);
        if(this.surface.width!==width)this.surface.width=width;
        if(this.surface.height!==height)this.surface.height=height;
        const count=this.draw(curves.map(curve=>curve.map(({x,y})=>({
          x:(m.a*x+m.c*y+m.e-left)*width/w,y:(m.b*x+m.d*y+m.f-top)*height/h
        }))));
        this.message='WebGL 2　'+curves.length+'曲線・'+count+'分割。青線は中心線のプレビューです。';
        this.previous=key;this.update();
      }
      this.frame=requestAnimationFrame(()=>this.sync());
    }catch(e){this.stop(e.message);}
  }
  render(section){
    this.toggle=document.createElement('button');
    this.toggle.onclick=()=>this.overlay?this.stop():this.start();
    this.status=document.createElement('p');
    section.append(this.toggle,this.status);this.update();
  }
}
