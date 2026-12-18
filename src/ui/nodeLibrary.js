import {nodeTypes,typeNames} from '../model/geometryNodes.js';

// Normalize full-width English and kana, while keeping the field names shown
// on the cards. Each search word must match at least one part of the entry.
function normalize(s){
  return s.normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96));
}
const aliases={
  snapshot:'コピー 取り込み',ellipse:'丸 円形 circle',rectangle:'矩形 四角',polygon:'三角形 六角形',
  cubic:'ベジエ bezier',hypotrochoid:'スピログラフ',spiral:'渦巻 スパイラル',sunflower:'黄金角 フィボナッチ',
  hexPoints:'蜂の巣 ハニカム',scatterInside:'ランダム',randomDisk:'ランダム',randomRect:'ランダム',
  uniquePoints:'重複 統合',inShape:'内外 判定 フィルタ',instance:'インスタンス 複製',polarArray:'放射状 円形 配列',
  transform:'変換 サイズ 反転',nested:'入れ子 フラクタル',mirror:'ミラー 反転 対称',shear:'傾斜 スキュー',
  boolean:'ブーリアン 合成 くり抜き 切り抜き',booleanOutline:'ブーリアン 輪郭 境界 穴',
  gradient:'グラデーション 色',trig:'サイン コサイン タンジェント',pow:'平方根 ルート',pi:'π',
  shapeCount:'個数',pathLength:'長さ 周長',coordinate:'位置',mapRange:'マッピング 正規化',
  switchGeometry:'条件 分岐',switchNumber:'条件 分岐',round:'整数 切り捨て',math:'足し算 引き算 掛け算 割り算'
};
const catalogue=Object.entries(nodeTypes).filter(([,s])=>s.output).map(([type,spec])=>{
  const terms=[type,spec.label,spec.category,aliases[type]??''];
  for(const field of Object.values(spec.fields)){
    if(field.options)terms.push(...Object.values(field.options));
  }
  return {type,spec,index:normalize(terms.join(' '))};
});
export const categories=[...new Set(catalogue.map(v=>v.spec.category))];
export function searchLibrary({query='',category='',kind='',snapshot=false,socket=null}={}){
  const words=normalize(query).trim().split(/\s+/);
  return catalogue.filter(({type,spec,index})=>{
    if(type==='snapshot'&&!snapshot||category&&spec.category!==category||kind&&spec.output!==kind)return false;
    if(socket){
      if(socket.key&&spec.output!==socket.kind)return false;
      if(!socket.key&&!Object.values(spec.fields).some(f=>f.kind===socket.kind))return false;
    }
    return words.every(w=>index.includes(w));
  }).map(({type,spec})=>({type,spec}));
}
export function describeLink(graph,socket){
  const n=graph.nodes.find(n=>n.id===socket.id);
  const info=nodeTypes[n.type];
  return socket.key?info.label+' の「'+info.fields[socket.key].label+'」へ接続':
    info.label+' の出力を接続（'+typeNames[socket.kind]+'）';
}
