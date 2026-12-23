import {createNode,evaluateGraph} from '../geometryNodes.js';
import {vectorPath} from '../nodes/contours.js';
import {electrical} from './electrical.js';
import {control} from './control.js';
import {plant} from './plant.js';
import {plan} from './plan.js';

const aliases={
  '抵抗・容量・コイル':'受動部品',
  '配管・弁':'バルブ 配管記号',
  '開閉・継電・保護':'リレー シーケンス',
  '論理・増幅・変換':'論理ゲート ロジック',
  '建築・建具':'平面図 建築記号',
  '半導体・光素子':'半導体',
  '機器・計装':'計装 P&ID',
  '空調・換気':'HVAC',
  '照明・電気設備':'電気図',
  '衛生・家具':'給排水 平面図'
};
export const symbols=[];
const group=family=>(id,name,pins,...strokes)=>{
  const paths=strokes.flat(Infinity);
  symbols.push({id,family,name,pins,lines:paths.filter(p=>!p.solid).map(p=>p.points),
    fills:paths.filter(p=>p.solid).map(p=>p.points)});
};
for(const build of [electrical,control,plant,plan])build(group);

export function symbolGeometry(item,{x=0,y=0,size=64,angle=0,mirror=false,ink='#193452',width=1.8,anchor}={}){
  const [ox,oy]=item.pins[anchor]??[0,0];
  const scale=size/64,cos=scale*Math.cos(angle*Math.PI/180),sin=scale*Math.sin(angle*Math.PI/180);
  const round=v=>Number(v.toFixed(5))+0;
  const point=(a,b)=>{
    const dx=(a-ox)*(mirror?-1:1),dy=b-oy;
    return [round(x+dx*cos-dy*sin),round(y+dx*sin+dy*cos)];
  };
  const nodes=[];
  for(const [id,paths] of [['lines',item.lines],['fills',item.fills]]){
    if(!paths.length)continue;
    const fill=id==='fills';
    const node=createNode('penPaths',id,30,fill?320:20,{ink,width:width*scale,fill:ink,opacity:100,steps:8,form:fill?'closed':'open'});
    node.title=item.name+(fill?'・塗り':'・線');
    node.strokes=paths.map(path=>{
      const data=[];
      for(let i=0;i<path.length;i+=2)data.push(...point(path[i],path[i+1]));
      return data;
    });
    nodes.push(node);
  }
  if(nodes.length===2)nodes.push(createNode('join','both',350,20,{},{a:'lines',b:'fills'}));
  nodes.push(createNode('output','result',650,20,{},{geometry:nodes.at(-1).id}));
  const pins=Object.fromEntries(Object.entries(item.pins).map(([k,p])=>[k,point(...p)]));
  return {graph:{version:1,nodes},pins,id:item.id};
}

// Evaluate the same graph for thumbnails, SVG and portable catalog consumers.
export function symbolPreview(item){
  const {id,family,name,pins}=item;
  const keywords=[aliases[family],/FET/.test(name)?'FET トランジスタ':'',/^(and|or|xor|not|nor|nand|xnor)$/.test(id)?'ゲート':'',
    id==='led'?'発光':'',id==='opamp'||id==='opamp-powered'?'OP AMP':''].join(' ');
  const data={id,family,name,pins,keywords,outline:'',solid:''};
  const {graph}=symbolGeometry(item);
  for(const s of evaluateGraph(graph).shapes){
    const path=vectorPath(s.points);
    data[s.closed?'solid':'outline']+=path;
  }
  return data;
}
