import {icon} from './studioIcons.js';

const categories = [
  ['基本ツール', ['select','line','rectangle','circle','polygon','arc','polyline','path','text','dimension']],
  ['曲線', ['spline','bSplineCurve','quadraticBezier','cubicBezier','nthBezier','nurbsCurve']],
  ['編集', ['offset','split','trim','extend','fillet','chamfer','join','vertices']],
  ['点群・分割', ['convexHull','triangulatePolygon','delaunayTriangles','voronoiCells','fitLine','fitCircle','minimumEnclosingCircle']],
];
const aliases = {
  select: '移動 選ぶ なげなわ サイズ 回転', rectangle: '四角 矩形', circle: 'まる 丸',
  polyline: '折れ線', polygon: '三角形', text: '文字', dimension: '角度 長さ 計測',
  path: 'ペン', spline: '補間', bSplineCurve: 'Bスプライン', nurbsCurve: 'ナーブス',
  split: '切断', trim: '切り取り', join: 'つなぐ', fillet: '角丸', vertices: '頂点',
  voronoiCells: 'ボロノイ', delaunayTriangles: 'ドロネー', offset: '平行',
};

function hint(name, tool) {
  if (tool.implementationError) return tool.implementationError;
  const count = tool.points?.length ?? 0;
  if (tool.draftPaused || (name === 'line' && tool.restoredDraft)) return 'Enter で下書きを確定、Esc で取り消し';
  switch (name) {
    case 'select': return window.selectedObjects.length
      ? window.selectedObjects.length + ' 件を選択中。ドラッグで移動、ハンドルで変形'
      : 'クリックで選択、空白からドラッグで範囲選択';
    case 'line': return tool.operationMode === 'twoClick'
      ? (tool.isDrawing ? '終点をクリックして確定' : '始点、終点の順にクリック')
      : '始点から終点までドラッグ。F8 で水平・垂直に固定';
    case 'circle': return '中心から外側へドラッグして半径を指定';
    case 'rectangle': return '対角線に沿ってドラッグし、離して確定';
    case 'arc': return ['始点をクリック（1 / 3）', '円弧の通過点をクリック（2 / 3）', '終点をクリックして確定（3 / 3）'][count] ?? 'Enter で円弧を確定';
    case 'polygon': return '頂点を順にクリックし、3 点以上で Enter またはダブルクリック';
    case 'polyline': case 'spline': return '点を順にクリックし、Enter またはダブルクリックで確定';
    case 'path': return (tool.pathMode === 'bezier' ? '制御点と終点' : '頂点') + 'を順にクリックし、Enter で確定';
    case 'quadraticBezier': case 'cubicBezier': case 'nthBezier': {
      const total = tool.getRequiredPoints();
      return count < total ? '制御点をクリック（' + (count + 1) + ' / ' + total + '）。最後の点で確定' : 'Enter で曲線を確定';
    }
    case 'bSplineCurve': case 'nurbsCurve':
      return '制御点を ' + (tool.degree + 1) + ' 個以上クリックし、Enter で確定（現在 ' + count + ' 個）';
    case 'vertices': return 'クリックで頂点を追加、ハンドルをドラッグして移動';
    case 'text': return tool.draftMode ? '配置位置をクリックし、文字欄の外で Enter' : '配置位置をクリックして文字を入力';
    case 'dimension': return tool.dimensionType === 'angular' ? '端点、角の頂点、もう一方の端点の順にクリック' : '長さを測る 2 点をクリック';
    case 'offset': return '距離を設定し、平行な線や同心円を作る図形をクリック';
    case 'trim': case 'extend': return tool.mode === 'select' ? '境界線をクリックし、Enter で確定' : tool.editInstruction;
    case 'split': return '線を分割したい位置でクリック';
    case 'join': return 'つなぐ線を 2 本以上クリックし、Enter で結合';
    case 'fillet': case 'chamfer': return tool.selectedLines.length ? 'もう一方の線分をクリックして確定' : '角を作る 2 本の線分を順にクリック';
    case 'triangulatePolygon': return '輪郭に沿って頂点をクリックし、Enter で三角形に分割';
    case 'convexHull': case 'delaunayTriangles': case 'voronoiCells': case 'fitLine': case 'fitCircle': case 'minimumEnclosingCircle': {
      const min = {fitLine:2, voronoiCells:1, minimumEnclosingCircle:1}[name] ?? 3;
      return '点を ' + min + ' 個以上クリックし、Enter で確定（現在 ' + count + ' 個）';
    }
    default: return '操作方法を開いて手順を確認';
  }
}

export function setupTools(manager, openPane) {
  const list = document.getElementById('tool-buttons-scroll');
  const search = document.getElementById('tool-search');
  const buttons = new Map([...list.querySelectorAll('button')].map(b => [b.id.slice(0,-5), b]));
  const names = categories.flatMap(([, keys]) => keys);
  const extra = [...buttons.keys()].filter(key => !names.includes(key));
  const normalize = value => value.normalize('NFKC').toLowerCase().replace(/[\s-]/g, '');
  const groups = [];
  for (const [label, keys] of [...categories, ['その他', extra]]) {
    const group = document.createElement('section');
    if (keys.includes('triangulatePolygon')) group.className = 'long-names';
    const heading = document.createElement('h2');
    heading.textContent = label;
    group.append(heading);
    for (const key of keys) {
      const button = buttons.get(key);
      if (!button) continue;
      const original = button.textContent;
      if (key === 'vertices' && original === 'Vertices') button.textContent = '頂点編集';
      button.prepend(icon(key));
      button.dataset.search = normalize([label, key, original, aliases[key] ?? '', button.textContent].join(' '));
      button.title = original + '　' + hint(key, manager.tools[key]);
      group.append(button);
    }
    if (group.childElementCount < 2) continue;
    list.append(group);
    groups.push(group);
  }
  const empty = document.createElement('p');
  empty.setAttribute('role', 'status');
  list.append(empty);

  function filter() {
    const query = normalize(search.value);
    for (const button of buttons.values()) button.hidden = !button.dataset.search.includes(query);
    for (const group of groups) group.hidden = !group.querySelector('button:not([hidden])');
    empty.textContent = groups.every(g => g.hidden) ? '該当するツールはありません' : '';
    list.scrollTop = 0;
  }
  search.addEventListener('input', filter);
  search.addEventListener('keydown', event => {
    if (event.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      search.value = '';
      filter();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      list.querySelector('button:not([hidden])')?.click();
    }
  });
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || event.metaKey || event.altKey || event.ctrlKey ||
        event.key !== '/' || window.ToolManager.isEditingField(event.target) || document.querySelector('dialog[open]')) return;
    event.preventDefault();
    openPane('tools');
    search.focus();
    search.select();
  });
  list.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (search.value) {
      search.value = '';
      filter();
      button.focus({preventScroll:true});
    }
    button.scrollIntoView({block:'nearest'});
    openPane('');
  });
  for (const action of document.querySelectorAll('[data-start]')) {
    action.addEventListener('click', () => buttons.get(action.dataset.start)?.click());
  }
  const current = document.getElementById('current-tool');
  const message = document.getElementById('tool-hint');
  const commit = document.getElementById('commit-draft');
  const cancel = document.getElementById('cancel-draft');
  function sendKey(key) {
    document.dispatchEvent(new KeyboardEvent('keydown', {key, bubbles:true, cancelable:true}));
  }
  commit.onclick = () => sendKey('Enter');
  cancel.onclick = () => sendKey('Escape');
  function showHint() {
    const {activeToolName:name, activeTool:tool} = manager;
    const points = tool.points ?? tool.polygonPoints ?? tool.pathPoints;
    const pending = points?.length || tool.draftMode || tool.restoredDraft || tool.selectedElements?.length ||
      tool.selectedLines?.length || tool.boundaryEdges?.length;
    const text = hint(name,tool);
    cancel.hidden = !pending;
    const min = {polygon:3, polyline:2, spline:2, path:2, arc:3, dimension:tool.requiredPoints,
      bSplineCurve:tool.degree+1, nurbsCurve:tool.degree+1, convexHull:3, triangulatePolygon:3,
      delaunayTriangles:3, voronoiCells:1, fitLine:2, fitCircle:3, minimumEnclosingCircle:1}[name];
    const ready = tool.restoredDraft || tool.draftPaused || points?.length >= min ||
      (name === 'text' && tool.draftPoint) || tool.selectedElements?.length >= 2 ||
      (tool.mode === 'select' && tool.boundaryEdges?.length);
    commit.hidden = !pending || !ready;
    if (message.textContent !== text) message.textContent = message.title = text;
    message.classList.toggle('warning', Boolean(manager.activeTool.implementationError));
  }
  function highlight() {
    const name = manager.activeToolName;
    for (const [key, b] of buttons) b.setAttribute('aria-pressed', String(name === key));
    current.replaceChildren(icon(name), buttons.get(name)?.textContent ?? manager.activeTool.getTitle());
    showHint();
  }
  highlight();
  document.addEventListener('toolChanged', highlight);
  for (const type of ['mousedown','mouseup','keydown','change','input']) document.addEventListener(type, showHint);
  return showHint;
}
