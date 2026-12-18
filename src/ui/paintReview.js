import {renderContours} from '../adapters/nodeArtwork.js';
import {paintGraph} from '../model/nodes/paintGraph.js';
import {evaluateGraph} from '../model/geometryNodes.js';

// Compare the rendered SVG, including its real paths, masks and blending,
// against the same resized input that went into the worker. The bitmap and
// object URL never enter the graph.
export async function proof(trace,paper,bitmap,include){
  let shadows=0,lights=0,ramps=0;
  const materials=trace.materials.map(m=>{
    const gradient=include.ramp?m.gradient:null;
    if(gradient)ramps++;
    const layers=m.layers.filter(l=>{
      if(l.mode==='multiply'){if(include.shadow)shadows++;return include.shadow;}
      if(include.light)lights++;
      return include.light;
    });
    return {...m,gradient,layers};
  });
  const graph=paintGraph({...trace,materials},paper);
  const {shapes}=evaluateGraph(graph);
  const {width:w,height:h}=trace,k=Math.min(paper.width/w,paper.height/h);
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('width',w);svg.setAttribute('height',h);
  svg.setAttribute('viewBox',[paper.x+(paper.width-w*k)/2,paper.y+(paper.height-h*k)/2,w*k,h*k].join(' '));
  svg.append(renderContours(shapes));
  const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}));
  const image=new Image();
  try{
    image.src=url;
    await image.decode();
    const view=document.createElement('canvas');view.width=w;view.height=h;
    const c=view.getContext('2d',{willReadFrequently:true});
    function pixels(img){
      c.fillStyle='#ffffff';c.fillRect(0,0,w,h);
      c.drawImage(img,0,0,w,h);
      return c.getImageData(0,0,w,h).data;
    }
    const a=pixels(bitmap),b=pixels(image);
    let sum=0;
    for(let i=0;i<a.length;i+=4){
      sum+=Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]);
    }
    const error=(sum/(3*w*h)).toFixed(2);
    return {graph,view,summary:'下塗り '+materials.length+'・グラデーション '+ramps+'・影 '+shadows+'・光 '+lights+
      '　'+graph.nodes.length+'ノード　白背景でのRGB平均絶対誤差 '+error+' / 255（'+w+' × '+h+' px）'};
  }finally{URL.revokeObjectURL(url);}
}
export function showProof(canvas,bitmap,view,ratio){
  const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  const scale=Math.min(w/view.width,h/view.height);
  const width=view.width*scale,height=view.height*scale;
  const x=(w-width)/2,y=(h-height)/2;
  c.fillStyle='#f2f5f9';c.fillRect(0,0,w,h);
  c.drawImage(view,x,y,width,height);
  if(ratio===0)return;
  c.save();c.beginPath();c.rect(x,y,width*ratio,height);c.clip();
  c.fillStyle='#fff';c.fillRect(x,y,width,height);
  c.drawImage(bitmap,x,y,width,height);c.restore();
  if(ratio<1){
    c.fillStyle='#fff';c.fillRect(x+width*ratio-3,y,6,height);
    c.fillStyle='#14736e';c.fillRect(x+width*ratio-1,y,2,height);
  }
}
