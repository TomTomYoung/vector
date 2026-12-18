import {nodeTypes,typeNames} from '../model/geometryNodes.js';

// Normalize full-width English and kana, while keeping the field names shown
// on the cards. Each search word must match at least one part of the entry.
function normalize(s){
  return s.normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96));
}
const aliases={
  lightAlong:'ライティング 拡散光 線幅 陰影',glintAlong:'ハイライト 反射',edgeAlong:'光源 方向 法線',
  pressureMod:'筆圧 乗算 補間',litStroke:'ライティング 輪郭線 色トレス 筆圧',relightStroke:'画像 抽出 左右幅 光源 筆圧',
  slopeFill:'着色 直線 グラデーション 下地',recoverMultiply:'陰影 下塗り 推定',recoverScreen:'光沢 下塗り 推定',
  frame3D:'座標軸 3D 空間',local3D:'子 親子 相対 座標系 ボーン 3D',joint3D:'3D IK 関節 骨格 肘 膝',
  orbitCamera:'視点 透視 平行 3D 周回',project3D:'3D 遠近法',viewData:'方位 解像度 奥行き',
  pinView:'部品 配置 ビルボード',spanView:'ボーン 接続 関節 伸縮',depthOrder:'遮蔽 Zソート 深度',
  viewPair:'基準画 視点',viewAdd:'方向別原画',viewSample:'モーフ 角度 方向別原画',viewDivisions:'解像度 誤差',viewSwitch:'可視 表示 切替',
  sliderValue:'パラメータ つまみ 操作',twoLink:'IK ボーン 骨 関節 曲げる 姿勢 腕 脚 ひじ ひざ',
  time:'秒 再生 アニメーション t',oscillate:'周期 波 振幅 sin 揺れ',keyframes:'秒 補間 キー アニメーション',
  blendPaths:'モーフ 表情 変形',layerPose:'支点 回転 変形',inputLevel:'音 声 口パク',
  recoverOpacity:'逆算 透明度 アルファ',blendError:'誤差 残差 RGB',layerStrength:'透明度 不透明度 レイヤー',
  numberList:'標本 筆圧 サンプル 配列',colorList:'色列 サンプル',sideTintStroke:'左右幅 筆圧 かすれ 中心線',
  sphereSurface:'球体 立体 3D',ellipsoidSurface:'楕円球 3D',fitSurface:'自動 外接 近似 立体',heightSurface:'曲面 高さマップ',
  sunLight:'平行光 太陽 方位 仰角',pointLight:'ライト 減衰',diffuseLight:'拡散 陰影 ランバート',
  specularLight:'ハイライト 反射',rimLight:'リムライト',shadeSurface:'光源 ライティング セル塗り 陰影',
  cellTone:'トゥーン セル塗り',castShadow:'落ち影 投影 影',surfaceOutline:'シルエット 投影',

  crossingCount:'交差 回数',lineCrossings:'交差 交点 座標',crossPositions:'交差 比率',cutCrossings:'編み込み 交互 切断 ギャップ',
  occludeLine:'遮蔽 前後 重なり 隠線 消去 切り抜き',lineClearance:'最短 距離',snapEnds:'スナップ 端点 投影',
  smoothJoin:'接線 連続 C1 ベジェ',bridgeEnds:'接続 G1 補間',roundTurns:'フィレット 角丸',
  fieldGrid:'格子 サンプリング',curveDistance:'距離場 法線',signedDistance:'距離場 SDF 内外 輪郭',
  curveProgress:'弧長 位置',curveRatio:'相対距離 幅方向',projectCurve:'投影 射影',
  fieldFill:'分布 グラデーション 距離場',fieldIsolines:'等高線 等距離 等値線',curveShade:'光の帯 影 距離場 グラデーション',
  alongShade:'長さ方向 流れ グラデーション',betweenShade:'幅方向 グラデーション',edgeShade:'距離場 輪郭 リムライト',
  lineBundle:'毛束 平行線 二重線 収束 拡散',wobbleLine:'ノイズ ランダム ぶれ',dryInk:'掠れ かすれ インク',
  fadeStroke:'線内 透明度 不透明度 アルファ',tintStroke:'筆圧 線内 グラデーション アルファ',breakLine:'途切れ 分割 欠落',
  blendLayers:'レイヤー ブレンド',alphaMask:'アルファマスク',lumaMask:'輝度マスク',rangeMask:'色域マスク',
  morphMask:'膨張 収縮 拡張',insertStop:'多点グラデーション 停止点',rampOpacity:'アルファ 透明度',

  solidColor:'色定数 基準色 共有 パレット',palette3:'パレット 配色',rampColor:'色 補間',rampColors:'色列 数列 カラーランプ',
  blendColor:'混色 ブレンド 合成',adjustColor:'HSV 補色 色相回転',colorChannel:'RGB HSV 分解',colorDistance:'色差',
  pressure:'筆圧 入り 抜き 太さ 線幅',variableStroke:'筆圧 太さ 線幅 可変幅',sideStroke:'筆圧 非対称 線幅',
  colorStroke:'筆圧 線幅 線内グラデーション',shiftLine:'線 変位 うねり',lineAngle:'接線 法線 方向',

  portrait:'人物 キャラ 顔 正面 横顔 三面図 3方向',face:'顔 表情 口 鼻 顎',eyes:'眼 瞳 虹彩 アニメ',hairLock:'前髪 ヘア 毛流れ',
  bangs:'ヘア 毛束 ハイライト',costume:'衣装 服',glow:'光彩 グロー',shadedFill:'色 陰影 放射 線形 グラデーション',
  nurbs:'ナーブス 有理Bスプライン 重み',bSpline:'Bスプライン',controlBezier:'ベジエ 制御点',catmullRom:'スプライン カトマルロム',
  distanceField:'距離 フィールド',proximity:'近接 フィールド',noiseField:'乱数 フィールド ノイズ',waveSeries:'波 サイン 正弦 関数',
  scaleBy:'大きさ サイズ 倍率',translateBy:'位置 ずらす',colorBy:'色 グラデーション',opacityBy:'透明度 不透明度',
  threshold:'マスク 条件 判定',maskShapes:'マスク 条件 フィルタ',maskPoints:'マスク 条件 フィルタ',
  pointData:'座標 インデックス 番号',shapeData:'属性 インデックス',seriesStats:'統計 平均 標準偏差',
  separated:'最小距離 ランダム',halton:'準乱数',stipple:'点描 ドット 網点',hatch:'斜線 ハッチング',shadow:'ドロップシャドウ',
  kaleidoscope:'対称 模様',arcWarp:'アーチ',shortestTree:'樹形図 MST',superformula:'ギーリス スーパーフォーミュラ',
  koch:'雪の結晶',fern:'植物 バーンズリー',tree:'樹木',lemniscate:'無限大 レムニスケート',involute:'インボリュート',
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
    if(['series','palette','colors','mask','surface','light','frame3','camera3','view3','views'].includes(field.kind))terms.push(typeNames[field.kind]);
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
