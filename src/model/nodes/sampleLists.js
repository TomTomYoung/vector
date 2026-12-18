import {assert,category,geometry,port,number} from './kit.js';
import {sweep} from './lines.js';

export const sampleDefaults={
  keyframes:[0,0,1,1,2,0],
  numberList:[0,2,5,8,10,8,6,3,0],
  colorList:['#22396d','#326fc5','#65dfeb']
};
export function checkSamples(type,values){
  const valid=type==='colorList'?v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v):
    v=>Number.isFinite(v)&&Math.abs(v)<=1e6;
  assert(Array.isArray(values)&&values.length>=2&&values.length<=256&&values.every(valid),
    '標本には有効な値を2〜256個指定してください。');
  if(type==='keyframes')assert(values.length>=4&&values.length%2===0&&
    values.every((v,i)=>i%2||i===0||v>values[i-2]),'2〜128個のキーを、同じ時刻を避けて秒の昇順で指定してください。');
}
const categoryName='標本と筆圧';
export const sampleNodes={
  numberList:category(categoryName,'series')('数値の標本',{gain:number('倍率',1),offset:number('加算',0)},
    (p,n)=>n.samples.map(v=>v*p.gain+p.offset),'標本を編集して任意の数列を作ります。各値に倍率を掛けてから加算します。'),
  colorList:category(categoryName,'colors')('色の標本',{},(_,n)=>n.samples.slice(),
    '標本を編集して色列を作ります。色を並べ替えたり、長さに沿った配色を調整できます。'),
  sideTintStroke:category(categoryName)('左右の幅と色で描く',{geometry,left:port('左幅の列','series'),right:port('右幅の列','series'),
    colors:port('色列','colors'),alpha:port('濃度の列','series'),scale:number('幅倍率',1,0,1000),opacity:number('全体濃度 %',100,0,100)},sweep,
    '開いた中心線に沿って左右の幅、色、濃度を別々に補間します。幅は中心線からの距離、濃度は0〜1です。')
};
