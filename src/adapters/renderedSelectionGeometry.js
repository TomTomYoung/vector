import {createSelectionGeometry, withArtworkStyles} from './selectionGeometry.js';
import {expandBounds, intersectBounds, selectionPixelSize} from '../model/selectionRegion.js';

const svgNS = 'http://www.w3.org/2000/svg';
const xlink = 'http://www.w3.org/1999/xlink';
const hrefOf = el => el.getAttribute('href') ?? el.getAttributeNS(xlink, 'href') ?? '';
const effectGroup = 'g, svg, a, switch, text';
const hasEffect = style => style.clipPath !== 'none' || style.maskImage !== 'none' || style.filter !== 'none';
function supports(el) {
  if (el.matches('image,use')) return true;
  if (el.getScreenCTM && hasEffect(getComputedStyle(el))) return true;
  return el.localName === 'text' && [...el.querySelectorAll('tspan,textPath')].some(span => hasEffect(getComputedStyle(span)));
}

// A group effect composites all its children against a single bounding box / SourceGraphic.
function pickTarget(canvas, element) {
  let target = element;
  for (let node = element; node && node !== canvas; node = node.parentElement) {
    if (node.matches(effectGroup) && supports(node)) target = node;
  }
  return target;
}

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
  if (!href.startsWith('#')) throw Error('別ファイルのSVG定義への参照には対応していません。');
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

// Computed CSS serializes url() with quotes. A same-document reference must still
// point to the copied definition after the SVG moves to a new blob URL.
const urlToken = /url\((?:"([^"]*)"|'([^']*)'|([^)]*))\)/gi;
function fragmentOf(source, href) {
  if (href.startsWith('#')) return href;
  const url = new URL(href, source.baseURI);
  return url.hash && url.href.split('#')[0] === source.ownerDocument.URL.split('#')[0] ? url.hash : null;
}

function isolatedTree(canvas, element, viewport) {
  const root = canvas.cloneNode(false);
  root.removeAttribute('style');
  root.removeAttribute('transform');
  root.setAttribute('width', viewport.width);
  root.setAttribute('height', viewport.height);
  const defs = document.createElementNS(svgNS, 'defs');
  root.append(defs);
  for (const style of canvas.querySelectorAll('style')) defs.append(style.cloneNode(true));

  const references = new Set(), images = [];
  function reference(source, href) {
    const fragment = fragmentOf(source, href);
    const target = localReference(canvas, fragment ?? href);
    if (target) references.add(target);
    return fragment;
  }
  function copyNode(source, deep) {
    const copy = source.cloneNode(false);
    const style = getComputedStyle(source);
    for (const property of ['clip-path', 'mask-image', 'filter', 'fill', 'stroke', 'marker-start', 'marker-mid', 'marker-end']) {
      const value = style.getPropertyValue(property);
      if (!value.includes('url(') && !(value !== 'none' && ['clip-path', 'filter'].includes(property))) continue;
      const local = value.replace(urlToken, (_, quoted, single, bare) =>
        'url("' + reference(source, quoted ?? single ?? bare.trim()) + '")');
      copy.style.setProperty(property, local, 'important');
    }
    const href = hrefOf(source);
    if (source.localName === 'image' || (source.localName === 'feImage' && href && !fragmentOf(source, href))) {
      images.push([source, copy]);
    } else if (href && source.matches('use,feImage,pattern,linearGradient,radialGradient,filter')) {
      copy.setAttribute('href', reference(source, href));
    }
    if (deep) for (const child of source.childNodes) {
      // Definitions are copied on demand, even when nested inside the selected group.
      if (child.nodeType === Node.ELEMENT_NODE && child.matches('defs,style,metadata,symbol,clipPath,mask,filter,pattern,marker,linearGradient,radialGradient')) continue;
      copy.append(child.nodeType === Node.ELEMENT_NODE ? copyNode(child, true) : child.cloneNode());
    }
    return copy;
  }
  let branch = copyNode(element, true);
  for (let ancestor = element.parentElement; ancestor !== canvas; ancestor = ancestor.parentElement) {
    const group = copyNode(ancestor, false);
    group.append(branch);
    branch = group;
  }
  root.append(branch);
  for (const target of references) {
    if (!root.querySelector('#' + CSS.escape(target.id))) defs.append(copyNode(target, true));
  }
  return {root, images};
}

async function isolatedImage(canvas, element, viewport, signal) {
  signal?.throwIfAborted();
  const {root, images} = withArtworkStyles(canvas, () => isolatedTree(canvas, element, viewport));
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
  return s.filter !== 'none' || s.stroke !== 'none' ||
    [s.markerStart, s.markerMid, s.markerEnd].some(marker => marker !== 'none');
}

// A single SVG filter clips its output to its filter region, including feFlood
// and displaced pixels. Other filter chains use the viewport as a conservative bound.
function filterBounds(canvas, element, value) {
  const viewport = canvas.getBoundingClientRect();
  const tokens = [...value.matchAll(urlToken)];
  if (tokens.length !== 1 || tokens[0][0] !== value) return viewport;
  const [, quoted, single, bare] = tokens[0];
  const fragment = fragmentOf(element, quoted ?? single ?? bare.trim());
  const filter = fragment && localReference(canvas, fragment);
  if (filter?.localName !== 'filter' || hrefOf(filter)) return viewport;
  const relative = filter.filterUnits.baseVal === SVGUnitTypes.SVG_UNIT_TYPE_OBJECTBOUNDINGBOX;
  const box = element.getBBox();
  function length(name, origin, span) {
    const v = filter[name].baseVal;
    if (relative && v.unitType === SVGLength.SVG_LENGTHTYPE_PERCENTAGE) return origin + span*v.valueInSpecifiedUnits/100;
    if (v.unitType === SVGLength.SVG_LENGTHTYPE_NUMBER) return relative ? origin + span*v.value : v.value;
    if (!relative && v.unitType === SVGLength.SVG_LENGTHTYPE_PX) return v.value;
    return NaN;
  }
  const x = length('x', box.x, box.width), y = length('y', box.y, box.height);
  const w = length('width', 0, box.width), h = length('height', 0, box.height);
  if (![x,y,w,h].every(Number.isFinite)) return viewport;
  const matrix = element.getScreenCTM();
  const corners = [new DOMPoint(x,y), new DOMPoint(x+w,y), new DOMPoint(x,y+h), new DOMPoint(x+w,y+h)]
    .map(p => p.matrixTransform(matrix));
  const xs = corners.map(p => p.x), ys = corners.map(p => p.y);
  const left = Math.min(...xs), top = Math.min(...ys);
  return intersectBounds(viewport, {x:left, y:top, width:Math.max(...xs)-left, height:Math.max(...ys)-top});
}

function coverageBox(canvas, element) {
  const style = getComputedStyle(element);
  if (style.filter !== 'none') return filterBounds(canvas, element, style.filter);
  if (element.matches(effectGroup) && [...element.querySelectorAll('*')].some(
    node => node.localName === 'use' || paintOverflowsBox(node))) return canvas.getBoundingClientRect();
  if (element.localName === 'use') {
    const href = hrefOf(element);
    const fragment = href && fragmentOf(element, href);
    const target = fragment && localReference(canvas, fragment);
    if (target && [target, ...target.querySelectorAll('*')].some(node => node.localName === 'use' || paintOverflowsBox(node))) {
      // getBBox omits cap/join, marker and filter extents on use instances.
      return canvas.getBoundingClientRect();
    }
  }
  if (paintOverflowsBox(element)) return canvas.getBoundingClientRect();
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
  const editingUnit = el => pickTarget(options.canvas, el);
  const geometry = createSelectionGeometry(options, {supports, pickTarget:editingUnit, describe(el, {signal} = {}) {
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
    algorithm:'Canvas Path2Dの被覆と、SVG画像・参照・クリップ・マスク・フィルターの描画アルファを0.25 CSS pxで判定。',
    requiresPaintHit:el => supports(editingUnit(el)),
    pickTarget:editingUnit,
    pick(items, point, radius, request = {}) {
      const box = expandBounds({x:point.x, y:point.y, width:0, height:0}, radius + selectionPixelSize);
      return prepared(items, box, false, request, ready => geometry.pick(ready, point, radius));
    },
    query(items, region, match, request = {}) {
      const box = expandBounds(region.bounds, selectionPixelSize);
      return prepared(items, box, match === 'contain' && region.shape !== 'line', request,
        ready => geometry.query(ready, region, match));
    },
  };
}
