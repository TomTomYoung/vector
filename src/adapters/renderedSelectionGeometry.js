import {createSelectionGeometry} from './selectionGeometry.js';
import {expandBounds, intersectBounds, selectionPixelSize} from '../model/selectionRegion.js';

const svgNS = 'http://www.w3.org/2000/svg';
const xlink = 'http://www.w3.org/1999/xlink';
const hrefOf = el => el.getAttribute('href') ?? el.getAttributeNS(xlink, 'href') ?? '';
const shapes = 'path,line,rect,circle,ellipse,polygon,polyline,text,image,use';
const composited = style => style.clipPath !== 'none' || (style.maskImage && style.maskImage !== 'none') ||
  style.filter !== 'none';
const marked = style => [style.markerStart, style.markerMid, style.markerEnd].some(value => value && value !== 'none');
function supports(el) {
  const style = getComputedStyle(el);
  return el.matches('image,use') || composited(style) || (el.matches('line,path,polyline,polygon') && marked(style));
}

// Resolve objectBoundingBox and group filters on the complete source graphic.
// Isolating each child changes the filter input and the clip/mask coordinate system.
function paintTarget(canvas, el) {
  let target = el;
  for (let parent = el.parentElement; parent && parent !== canvas; parent = parent.parentElement) {
    if (parent.matches('g,svg') && composited(getComputedStyle(parent))) target = parent;
  }
  return target;
}
function paintParts(element) {
  const parts = [];
  function visit(node) {
    if (node.matches('defs,metadata,symbol,clipPath,mask,pattern,marker,filter,style')) return;
    if (node.matches(shapes) || (node.matches('g,svg') && supports(node))) parts.push(node);
    else for (const child of node.children) visit(child);
  }
  visit(element);
  return parts;
}

const urlPattern = /url\(\s*["']?(#[^"')\s]+)["']?\s*\)/gi;
const resourceProperties = ['clipPath','maskImage','filter','markerStart','markerMid','markerEnd','fill','stroke'];

// A viewport-sized, transparent SVG image retains percentage lengths and symbol viewBoxes.
// Its pixel coordinates are mapped back to client coordinates independently of CSS zoom/pan.
function viewportOf(canvas) {
  const style = getComputedStyle(canvas);
  const width = parseFloat(style.width), height = parseFloat(style.height);
  const view = canvas.viewBox.baseVal, aspect = canvas.preserveAspectRatio.baseVal;
  let userToViewport = new DOMMatrix();
  if (view.width && view.height) {
    let sx = width/view.width, sy = height/view.height;
    let dx = 0, dy = 0;
    if (aspect.align !== 1) {
      sx = sy = aspect.meetOrSlice === 2 ? Math.max(sx, sy) : Math.min(sx, sy);
      const alignment = aspect.align - 2;
      dx = (width - view.width*sx)*(alignment % 3)/2;
      dy = (height - view.height*sy)*Math.floor(alignment/3)/2;
    }
    userToViewport = userToViewport.translate(dx, dy).scale(sx, sy).translate(-view.x, -view.y);
  }
  const {a,b,c,d,e,f} = canvas.getScreenCTM();
  const matrix = new DOMMatrix([a,b,c,d,e,f]).multiply(userToViewport.inverse());
  return {width, height, matrix};
}

function localReference(canvas, href) {
  if (!href.startsWith('#')) throw Error('別ファイルの use 参照には対応していません。');
  const id = decodeURIComponent(href.slice(1));
  return id ? canvas.querySelector('#' + CSS.escape(id)) : null;
}

function dataURL(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function embedImage(source, copy, signal) {
  const href = hrefOf(source);
  if (!href) return;
  const url = new URL(href, source.baseURI);
  let embedded = url.href;
  if (url.protocol !== 'data:') {
    const fragment = url.hash;
    url.hash = '';
    const credentials = source.getAttribute('crossorigin') === 'use-credentials' ? 'include' : 'same-origin';
    const response = await fetch(url, {signal, mode:'cors', credentials});
    if (!response.ok) throw Error('HTTP ' + response.status);
    embedded = await dataURL(await response.blob()) + fragment;
  }
  signal?.throwIfAborted();
  // An outer SVG can decode successfully even when one of its images is broken.
  const check = new Image();
  check.src = embedded;
  await check.decode();
  copy.removeAttributeNS(xlink, 'href');
  copy.setAttribute('href', embedded);
}

async function isolatedImage(canvas, element, viewport, signal) {
  signal?.throwIfAborted();
  const root = canvas.cloneNode(false);
  root.removeAttribute('style');
  root.removeAttribute('transform');
  root.setAttribute('width', viewport.width);
  root.setAttribute('height', viewport.height);
  const defs = document.createElementNS(svgNS, 'defs');
  root.append(defs);
  const styles = canvas.querySelectorAll('style');
  for (const style of styles) defs.append(style.cloneNode(true));
  const references = new Set(), images = [];
  function reference(href) {
    const target = localReference(canvas, href);
    if (target) references.add(target);
  }
  function copyNode(source, deep) {
    const copy = source.cloneNode(false);
    for (const attr of ['data-vector-selected','data-vector-highlight','data-vector-selection-candidate']) copy.removeAttribute(attr);
    const href = hrefOf(source);
    if (source.localName === 'image' || (source.localName === 'feImage' && !href.startsWith('#'))) {
      images.push([source, copy]);
    } else if (href && (source.localName === 'use' || href.startsWith('#'))) {
      reference(href);
    }
    // A clip, mask or marker can reference another definition via a style
    // rule, a presentation attribute or a nested use. Resolve only reachable
    // resources, so a broken image in an unused mask cannot cancel this hit.
    const style = getComputedStyle(source);
    for (const key of resourceProperties) {
      for (const match of (style[key] || '').matchAll(urlPattern)) reference(match[1]);
    }
    if (deep) for (const child of source.childNodes) {
      if (child.nodeType !== Node.ELEMENT_NODE) copy.append(child.cloneNode());
      else if (!child.matches('defs,style,metadata')) copy.append(copyNode(child, true));
    }
    return copy;
  }
  // Preserve authored group transforms, opacity, inherited paint and nested SVG viewports.
  let branch = copyNode(element, true);
  for (let ancestor = element.parentElement; ancestor !== canvas; ancestor = ancestor.parentElement) {
    const group = copyNode(ancestor, false);
    group.append(branch);
    branch = group;
  }
  root.append(branch);
  // Set iteration visits newly discovered dependencies and terminates on cycles.
  for (const target of references) {
    if (!root.querySelector('#' + CSS.escape(target.id))) defs.append(copyNode(target, true));
  }
  for (const [source, copy] of images) await embedImage(source, copy, signal);
  signal?.throwIfAborted();
  const xml = new XMLSerializer().serializeToString(root);
  const url = URL.createObjectURL(new Blob([xml], {type:'image/svg+xml'}));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    signal?.throwIfAborted();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function paintOverflowsBox(el) {
  const s = getComputedStyle(el);
  return s.filter !== 'none' || s.stroke !== 'none' || marked(s);
}

// SVG filter output is clipped to its filter region. A known object-relative
// region can be much smaller than a zoomed viewport. Never trim it to the
// source bbox: feOffset and feFlood can paint far outside that box.
function filterBounds(canvas, element, filter) {
  const match = [...filter.matchAll(urlPattern)];
  if (match.length !== 1 || match[0][0] !== filter) return null;
  const def = localReference(canvas, match[0][1]);
  if (def?.localName !== 'filter' || hrefOf(def) || def.filterUnits.baseVal !== 2) return null;
  const values = ['x','y','width','height'].map(key => {
    const length = def[key].baseVal;
    if (length.unitType === 1) return length.value;
    if (length.unitType === 2) return length.valueInSpecifiedUnits / 100;
    return NaN;
  });
  if (!values.every(Number.isFinite)) return null;
  const [x,y,w,h] = values, box = element.getBBox(), matrix = element.getScreenCTM();
  if (!(box.width > 0 && box.height > 0 && w > 0 && h > 0 && matrix)) return null;
  const corners = [x, x+w].flatMap(u => [y, y+h].map(v =>
    new DOMPoint(box.x + u*box.width, box.y + v*box.height).matrixTransform(matrix)));
  const xs = corners.map(p => p.x), ys = corners.map(p => p.y);
  return intersectBounds(canvas.getBoundingClientRect(), expandBounds({
    x:Math.min(...xs), y:Math.min(...ys), width:Math.max(...xs)-Math.min(...xs), height:Math.max(...ys)-Math.min(...ys),
  }, 1));
}

function coverageBox(canvas, element) {
  const style = getComputedStyle(element);
  if (style.filter !== 'none') return filterBounds(canvas, element, style.filter) ?? canvas.getBoundingClientRect();
  if (element.localName === 'use') {
    const href = hrefOf(element);
    const target = href.startsWith('#') && localReference(canvas, href);
    if (target && (paintOverflowsBox(element) ||
        [target, ...target.querySelectorAll('*')].some(node => node.localName === 'use' || paintOverflowsBox(node)))) {
      return canvas.getBoundingClientRect();
    }
  } else if (paintOverflowsBox(element) ||
      [...element.querySelectorAll(shapes + ',g,svg')].some(node => node.localName === 'use' || paintOverflowsBox(node))) {
    // Stroke joins, markers and filters on descendants can extend beyond getBBox().
    return canvas.getBoundingClientRect();
  }
  return element.getBoundingClientRect();
}

function describe(canvas, element) {
  const viewport = viewportOf(canvas);
  const box = coverageBox(canvas, element);
  const bounds = expandBounds({x:box.x, y:box.y, width:box.width, height:box.height}, selectionPixelSize);
  let image, loading;
  return {
    bounds, tiles:new Map(),
    prepare(signal) {
      if (image) return;
      loading ??= isolatedImage(canvas, element, viewport, signal).then(result => { image = result; }).catch(error => {
        if (signal?.aborted) throw error;
        throw Error('SVGの選択画像を読み込めませんでした。' + error.message);
      });
      return loading;
    },
    drawTile(ctx, tx, ty, pixel) {
      const m = viewport.matrix;
      ctx.setTransform(m.a/pixel, m.b/pixel, m.c/pixel, m.d/pixel, m.e/pixel-tx, m.f/pixel-ty);
      ctx.drawImage(image, 0, 0, viewport.width, viewport.height);
    },
  };
}

export function createRenderedSelectionGeometry(options) {
  const gestures = new WeakMap();
  const geometry = createSelectionGeometry(options, {supports, parts:paintParts, describe(el, {signal} = {}) {
    if (!signal) return describe(options.canvas, el);
    if (!gestures.has(signal)) gestures.set(signal, new WeakMap());
    const parts = gestures.get(signal);
    if (!parts.has(el)) parts.set(el, describe(options.canvas, el));
    return parts.get(el);
  }});
  // Ordinary drawings stay synchronous. Decode only raster parts relevant to the current query.
  function prepared(items, box, contain, request, evaluate) {
    const overlaps = part => {
      const b = intersectBounds(part.bounds, box);
      return b.width > 0 && b.height > 0;
    };
    const candidates = items.filter(item => item.parts.some(overlaps));
    const pending = [];
    for (const item of candidates) for (const part of item.parts) {
      if (part.prepare && (contain || overlaps(part))) {
        const job = part.prepare(request.signal);
        if (job) pending.push(job);
      }
    }
    const ready = candidates.map(item => ({...item, parts:contain ? item.parts : item.parts.filter(overlaps)}));
    if (!pending.length) return evaluate(ready);
    return Promise.all(pending).then(() => {
      request.signal?.throwIfAborted();
      if (request.current && !request.current()) return;
      return evaluate(ready);
    });
  }
  return {
    ...geometry,
    id:'svg-rendered-coverage',
    algorithm:'Canvas Path2Dの被覆と、画像・参照・クリップ・マスク・フィルター・マーカーの描画アルファを0.25 CSS pxで判定。',
    paintTarget:el => paintTarget(options.canvas, el),
    requiresPaintHit:el => supports(el) || paintTarget(options.canvas, el) !== el ||
      !!options.canvas.querySelector('filter,marker,style,[style*="filter" i]'),
    pick(items, point, radius, request = {}) {
      const pixel = {x:point.x, y:point.y, width:0, height:0};
      // SVG pointer events ignore filter output and markers. Preserve an
      // ordinary native hit unless a rendered part paints on top of it.
      const native = request.nativeTarget;
      if (native && !supports(native)) {
        const index = items.findIndex(item => item.element === native);
        if (index >= 0) {
          const above = items.slice(index+1).filter(item => item.parts.some(part => part.drawTile));
          return prepared(above, expandBounds(pixel, selectionPixelSize), false, request,
            ready => geometry.pick(ready, point, 0) ?? native);
        }
      }
      const box = expandBounds(pixel, radius + selectionPixelSize);
      return prepared(items, box, false, request, ready => geometry.pick(ready, point, radius));
    },
    query(items, region, match, request = {}) {
      const box = expandBounds(region.bounds, selectionPixelSize);
      return prepared(items, box, match === 'contain' && region.shape !== 'line', request,
        ready => geometry.query(ready, region, match));
    },
  };
}
