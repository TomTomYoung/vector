import {installSymbols} from './symbols.js';
import {icon} from './studioIcons.js';
import {setupTools} from './studioTools.js';

const byId = id => document.getElementById(id);
const one = selector => document.querySelector(selector);
const all = selector => document.querySelectorAll(selector);
const compact = matchMedia('(max-width: 930px)');
const narrow = matchMedia('(max-width: 700px)');

function openPane(name) {
  const tools = name === 'tools' && narrow.matches;
  const settings = name === 'settings' && compact.matches;
  document.body.dataset.pane = tools ? 'tools' : settings ? 'settings' : '';
  one('.open-tools').setAttribute('aria-expanded', String(tools));
  one('.open-settings').setAttribute('aria-expanded', String(settings));
  byId('left-panel').inert = narrow.matches && !tools;
  byId('right-panel').inert = compact.matches && !settings;
}

function setupChrome() {
  all('[data-icon]').forEach(el => el.prepend(icon(el.dataset.icon)));
  const controls = {
    'undo-btn': ['undo','元に戻す (Ctrl+Z)'], 'redo-btn': ['redo','やり直し (Ctrl+Y)'],
    'load-btn': ['load','SVGを開く'], 'export-png-btn': ['image','PNG出力'], 'save-btn': ['save','SVG保存'],
    'grid-btn': ['grid','グリッド'], 'ortho-btn': ['ortho','直交 (F8)'],
    'zoom-in-btn': ['plus','拡大'], 'zoom-out-btn': ['minus','縮小'], 'add-layer': ['plus','レイヤーを追加'],
  };
  for (const [id,[glyph,label]] of Object.entries(controls)) {
    const b = byId(id);
    const span = document.createElement('span');
    span.textContent = id === 'load-btn' ? 'SVGを開く' : id === 'ortho-btn' ? '直交' : id === 'add-layer' ? '追加' : b.textContent;
    b.title = label;
    b.setAttribute('aria-label', label);
    b.replaceChildren(icon(glyph), span);
  }
  one('.layer-heading').append(byId('add-layer'));
  const files = byId('file-controls-stack');
  one('#file-menu .flyout').append(byId('import-presets-btn'));
  files.append(byId('load-btn'), byId('file-menu'), byId('export-png-btn'), byId('save-btn'));
  byId('snap-settings-group').querySelector('.flyout').append(byId('snap-btn'));
  const zoom = byId('zoom-reset-btn');
  zoom.title = '100% に戻す';
  byId('zoom-button-stack').append(byId('zoom-out-btn'),zoom,byId('zoom-in-btn'),byId('fit-view'));

  function syncGrid() {
    for (const [key,on] of [['grid',window.showGrid],['snap',window.snapToGrid],['ortho',window.orthoMode]]) {
      byId(key + '-btn').setAttribute('aria-pressed', String(on));
    }
  }
  const sync = new MutationObserver(syncGrid);
  for (const id of ['grid-btn','snap-btn','ortho-btn']) sync.observe(byId(id),{attributeFilter:['style']});
  syncGrid();

  function closeMenus(except) {
    all('.menu[open]').forEach(menu => { if (menu !== except) menu.open = false; });
  }
  document.addEventListener('click', event => {
    const menu = event.target.closest('.menu');
    closeMenus(menu);
    if (menu && menu.id !== 'snap-settings-group' && event.target.closest('button')) menu.open = false;
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.isComposing || one('dialog[open]')) return;
    const menu = one('.menu[open]');
    const pane = document.body.dataset.pane;
    if (menu) {
      closeMenus();
      menu.querySelector('summary').focus();
    } else if (pane && !byId('tool-search').value) {
      openPane('');
      one('.open-' + pane).focus();
    } else return;
    event.preventDefault();
  }, true);
  for (const name of ['tools','settings']) {
    const button = one('.open-' + name);
    button.onclick = () => openPane(name);
    // Browsers can suppress the compatibility click just after a fast drag.
    button.addEventListener('touchend', event => {
      if (event.touches.length || event.changedTouches.length !== 1) return;
      const point = event.changedTouches[0];
      if (!button.contains(document.elementFromPoint(point.clientX,point.clientY))) return;
      event.preventDefault();
      openPane(name);
    }, {passive:false});
  }
  all('.close-pane, .shade').forEach(b => b.onclick = () => openPane(''));
  for (const media of [compact,narrow]) media.addEventListener('change', () => openPane(''));
  openPane('');

  const layers = byId('layer-list');
  function layerActions() {
    for (const row of layers.querySelectorAll('.layer-row')) {
      const [lock, settings] = row.querySelectorAll('button');
      for (const [button, glyph] of [[lock, lock.title === 'ロック' ? 'unlock' : 'lock'], [settings, 'settings']]) {
        button.replaceChildren(icon(glyph));
        button.setAttribute('aria-label', button.title);
      }
      row.querySelector('input').setAttribute('aria-label', row.querySelector('span').textContent + 'の表示');
    }
  }
  new MutationObserver(layerActions).observe(layers, {childList:true});
  layerActions();
}

// Quick colors use the existing color input so previews, settings and exports agree.
function addPalette(field) {
  const colors = ['#000000','#64748b','#eb5227','#f4ac25','#12a679','#2876dc','#8050ce','#d04480'];
  const row = document.createElement('div');
  row.className = 'appearance-palette';
  row.setAttribute('role','group');
  row.setAttribute('aria-label','線色の候補');
  const input = field.querySelector('input[type=color]');
  function sync() {
    for (const swatch of row.children) swatch.setAttribute('aria-pressed', String(swatch.value === input.value));
  }
  for (const color of colors) {
    const button = document.createElement('button');
    button.style.setProperty('--swatch',color);
    button.value = color;
    button.title = '線色 ' + color;
    button.setAttribute('aria-label',button.title);
    button.onclick = () => {
      input.value = color;
      input.dispatchEvent(new Event('change',{bubbles:true}));
    };
    row.append(button);
  }
  field.after(row);
  field.addEventListener('change',sync);
  sync();
}

function setupInspector(showHint) {
  const panel = byId('tool-properties-panel');
  const links = all('[data-jump]');
  function mark() {
    const y = panel.getBoundingClientRect().top + 12;
    const active = ['methods','instructions'].find(id => panel.querySelector('#' + id)?.getBoundingClientRect().top <= y) ?? 'settings';
    for (const link of links) link.setAttribute('aria-current', String(link.dataset.jump === active));
  }
  function jump(id) {
    openPane('settings');
    const target = panel.querySelector('#' + id);
    panel.scrollTop = target ? panel.scrollTop + target.getBoundingClientRect().top - panel.getBoundingClientRect().top : 0;
    mark();
  }
  for (const link of links) link.onclick = () => jump(link.dataset.jump);
  byId('help').onclick = () => jump('instructions');
  panel.addEventListener('scroll', mark);
  let selection, frame;
  function refresh() {
    const title = panel.querySelector('h3');
    if (!title) return;
    const key = window.toolManager.activeToolName;
    title.prepend(icon(key));
    if (key === 'vertices' && title.textContent === 'Vertices') title.replaceChildren(icon(key), '頂点編集');
    if (selection !== window.selectedObject) {
      selection = window.selectedObject;
      panel.scrollTop = 0;
    }
    for (const field of panel.querySelectorAll('.appearance .property-field, .selection-style > div > div')) {
      const label = field.querySelector('label')?.textContent;
      for (const input of field.querySelectorAll('input,select')) {
        if (input.type !== 'checkbox' && label) input.setAttribute('aria-label', label + (input.type === 'text' ? '（カラーコード）' : ''));
      }
    }
    const stroke = panel.querySelector('.appearance input[aria-label="線色"]');
    if (stroke) addPalette(stroke.closest('.property-field'));
    showHint();
    // Reading layout synchronously on each draft update can delay drawing.
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(mark);
  }
  new MutationObserver(refresh).observe(panel, {childList:true});
  document.addEventListener('toolChanged', () => { panel.scrollTop = 0; });
  refresh();
}

function setupView() {
  const canvas = byId('canvas');
  const container = one('.canvas-container');
  const sheet = one('.sheet');
  const start = one('.start');
  const manager = window.zoomPanManager;
  const zoom = byId('zoom-reset-btn');
  const coordinates = byId('coordinates');
  // Legacy drawing controllers listen to mouse events. Pointer-based control
  // handles intercept their gestures in the capture phase before this bridge.
  let touchId;
  function mouse(type, event, target = canvas) {
    target.dispatchEvent(new MouseEvent(type, {
      clientX:event.clientX, clientY:event.clientY, button:0,
      buttons:type === 'mouseup' ? 0 : 1, bubbles:true, cancelable:true,
    }));
  }
  canvas.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch' || !event.isPrimary || event.defaultPrevented) return;
    event.preventDefault();
    touchId = event.pointerId;
    canvas.setPointerCapture(touchId);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    mouse('mousedown', event, event.target);
  });
  canvas.addEventListener('pointermove', event => {
    if (touchId === event.pointerId) mouse('mousemove',event);
  });
  canvas.addEventListener('pointerup', event => {
    if (touchId !== event.pointerId) return;
    touchId = undefined;
    mouse('mouseup',event);
  });
  canvas.addEventListener('pointercancel', event => {
    if (touchId !== event.pointerId) return;
    touchId = undefined;
    document.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape', bubbles:true, cancelable:true}));
  });

  function syncSize() {
    const {zoom:factor} = manager;
    const width = canvas.width.baseVal.value;
    const height = canvas.height.baseVal.value;
    sheet.style.width = Math.round(width * factor) + 'px';
    sheet.style.height = Math.round(height * factor) + 'px';
    zoom.textContent = Math.round(100 * factor) + '%';
    byId('sheet-size').replaceChildren(icon('sheet'), Math.round(width) + ' × ' + Math.round(height) + ' px');
  }
  let fitted = true;
  function fit() {
    const margin = narrow.matches ? 24 : 64;
    const scale = Math.min(1, (container.clientWidth - margin) / canvas.width.baseVal.value,
      (container.clientHeight - margin) / canvas.height.baseVal.value);
    // Start at a familiar zoom level without rounding past the edges of the sheet.
    const factor = scale >= 0.5 ? Math.floor(scale * 20) / 20 : scale;
    manager.setTransform(Math.max(0.01,factor),0,0);
    container.scrollTo(0,0);
    syncSize();
    fitted = true;
  }
  byId('fit-view').onclick = fit;
  zoom.addEventListener('click', () => container.scrollTo(0,0));
  for (const type of ['wheel','mousedown']) {
    canvas.addEventListener(type, event => {
      if (type === 'wheel' ? event.ctrlKey || event.metaKey : manager.spacePressed) fitted = false;
    });
  }
  for (const id of ['zoom-reset-btn','zoom-in-btn','zoom-out-btn']) byId(id).addEventListener('click', () => { fitted = false; });
  let lastZoom = 1;
  new MutationObserver(records => {
    const resized = records.some(r => r.attributeName !== 'style' && r.oldValue !== canvas.getAttribute(r.attributeName));
    if (resized && fitted) fit();
    if (resized || manager.zoom !== lastZoom) {
      lastZoom = manager.zoom;
      syncSize();
    }
    if (window.toolManager.activeToolName === 'select') updateStart();
  }).observe(canvas,{attributeOldValue:true,attributeFilter:['width','height','style']});
  function updateStart() {
    start.hidden = Boolean(manager.panX || manager.panY) || window.toolManager.activeToolName !== 'select' ||
      Boolean(canvas.querySelector(':scope > :not(defs, title, desc, metadata, ' + window.DrawingDocument.helpers + ')'));
  }
  document.addEventListener('toolChanged', updateStart);
  new MutationObserver(updateStart).observe(canvas, {childList:true});
  updateStart();
  canvas.addEventListener('mousemove', event => {
    const p = window.CoordinatesUtils.screenToSVG(canvas,event.clientX,event.clientY);
    coordinates.textContent = 'X ' + Math.round(p.x) + '    Y ' + Math.round(p.y);
  });
  canvas.addEventListener('mouseleave', () => { coordinates.textContent = ''; });
  fit();
  // Observe the outer pane, whose size is independent of zoom and scrollbars.
  const pane = one('.canvas-wrapper');
  let width = pane.offsetWidth, height = pane.offsetHeight;
  new ResizeObserver(() => {
    if (pane.offsetWidth === width && pane.offsetHeight === height) return;
    width = pane.offsetWidth;
    height = pane.offsetHeight;
    if (fitted) fit();
  }).observe(pane);
}

document.addEventListener('DOMContentLoaded', () => {
  setupChrome();
  const showHint = setupTools(window.toolManager, openPane);
  setupInspector(showHint);
  setupView();
  installSymbols();
});
