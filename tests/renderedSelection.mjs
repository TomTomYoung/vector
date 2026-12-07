export async function testRenderedSelection({w, doc, canvas, fixture, selectionSetup, selectionMouse, selectionDrag,
  selectionIDs, check, assert, key, tick, activate}) {
  const tool = w.selectTool;
  const wait = async predicate => {
    const deadline = performance.now() + 4000;
    while (!predicate() && performance.now() < deadline) await tick();
    assert(predicate(), 'timed out waiting for the selection gesture: ' + tool.selectionMessage);
  };
  async function drag(a, b) {
    selectionDrag(a, b);
    await wait(() => !tool.isMarqueeSelecting);
    return selectionIDs();
  }
  const transparentFrame = doc.createElement('canvas');
  transparentFrame.width = transparentFrame.height = 40;
  transparentFrame.getContext('2d').fillRect(10, 10, 20, 20);
  const png = transparentFrame.toDataURL();
  const svg = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect x="10" y="10" width="20" height="20"/></svg>');
  const image = href => '<image id="art" x="100" y="100" width="40" height="40" href="' + href + '"/>';
  async function setup(content, options) {
    fixture(content);
    await tick();
    selectionSetup(options);
  }
  await check('SVG and PNG image selection tests the transparent margin and opaque pixels with all four regions', async () => {
    for (const href of [svg, png]) {
      await setup(image(href));
      assert(await drag([108,108],[132,132]) === 'art', 'contain visible pixels inside transparent margin: ' + tool.selectionMessage);
      assert(await drag([105,105],[119,119]) === '', 'contain rejects partial alpha coverage');
      tool.setSelectionOptions({match:'touch'});
      assert(await drag([101,101],[106,106]) === '', 'transparent only');
      assert(await drag([105,105],[119,119]) === 'art', 'partial contact');
      tool.setSelectionOptions({shape:'circle',match:'contain'});
      // A drag starting on paint moves the object. Center the selection on blank canvas.
      assert(await drag([90,120],[140,120]) === 'art', 'circle includes paint');
      tool.setSelectionOptions({shape:'line'});
      assert(await drag([80,121],[145,121]) === 'art', 'line crosses opaque pixels');
      assert(await drag([80,103],[145,103]) === '', 'line crosses only transparent pixels');
      tool.setSelectionOptions({shape:'lasso',match:'contain'});
      selectionMouse('mousedown',108,108);
      selectionMouse('mousemove',132,108);
      selectionMouse('mousemove',132,132);
      selectionMouse('mouseup',108,132);
      await wait(() => !tool.isMarqueeSelecting);
      assert(selectionIDs() === 'art', 'closed lasso at release');
    }
  });
  await check('Symbol viewBox, use instances, group transforms, zoom and referenced geometry updates retain the painted position', async () => {
    await setup('<defs><symbol id="s" viewBox="0 0 40 40"><rect id="ink" x="10" y="10" width="20" height="20"/></symbol></defs>' +
      '<g id="group" transform="translate(160 80) rotate(90)"><use href="#s" x="10" y="10" width="80" height="80"/></g>');
    const transform = canvas.style.transform;
    try {
      canvas.style.transform = 'scale(1.3)';
      assert(await drag([88,108],[132,152]) === 'group', 'symbol instance scaled and rotated: ' + tool.selectionMessage);
      doc.querySelector('#ink').setAttribute('width', '4');
      assert(await drag([88,108],[132,121]) === 'group', 'referenced definition edit invalidates alpha');
      tool.setSelectionOptions({match:'touch'});
      assert(await drag([100,140],[120,150]) === '', 'old pixels removed');
    } finally { canvas.style.transform = transform; }
  });
  await check('Image viewport letterboxing, fully transparent groups and use stroke outside the geometry bbox', async () => {
    const clear = doc.createElement('canvas').toDataURL();
    await setup('<g id="empty">' + image(clear) + '</g>');
    assert(await drag([80,80],[150,150]) === '', 'fully transparent group has no paint to contain');
    await setup('<g id="moved" transform="translate(40 20) scale(2 1)">' +
      '<image x="40" y="70" width="80" height="40" href="' + svg + '"/></g>');
    canvas.setAttribute('viewBox','20 30 320 240');
    canvas.setAttribute('preserveAspectRatio','xMaxYMin meet');
    // Square content meets an 80x40 viewport with a 20-unit margin on each side.
    assert(await drag([177,97],[223,123]) === 'moved', 'contain transformed ink');
    tool.setSelectionOptions({match:'touch'});
    assert(await drag([125,98],[149,120]) === '', 'letterbox is transparent');
    await setup('<defs><path id="wire" d="M 100 100 h 40" fill="none" stroke="black" stroke-width="12" stroke-linecap="round"/></defs>' +
      '<use xmlns:xlink="http://www.w3.org/1999/xlink" id="instance" xlink:href="#wire" x="40"/>', {match:'touch'});
    assert(await drag([129,97],[137,103]) === 'instance', 'xlink use paints beyond a zero-height bbox');
    tool.setSelectionOptions({match:'contain'});
    assert(await drag([130,97],[183,103]) === '', 'stroke extends outside containment');
  });
  await check('Transparent native image target passes clicks through and proximity measures client pixels', async () => {
    await setup('<rect id="under" x="100" y="100" width="6" height="6"/>' + image(png));
    const art = doc.querySelector('#art');
    async function click(x, y, target) {
      selectionMouse('mousedown',x,y,{},target);
      selectionMouse('mouseup',x,y,{},target);
      await wait(() => !tool.isMarqueeSelecting);
    }
    await click(103,103,art);
    assert(selectionIDs() === 'under', 'direct hit under transparent image: ' + tool.selectionMessage);
    await click(120,120,art);
    assert(selectionIDs() === 'art', 'opaque direct hit at radius zero');
    tool.deselectObject();
    const p = new w.DOMPoint(120,110).matrixTransform(canvas.getScreenCTM());
    const engine = tool.selectionGeometry, items = engine.snapshot([art]);
    assert(await engine.pick(items, {x:p.x, y:p.y-3}, 5) === art, 'near painted edge');
    assert(await engine.pick(items, {x:p.x, y:p.y-7}, 5) === null, 'outside radius');
  });
  await check('An SVG loaded through a blob URL retains its transparent margin and separate placements', async () => {
    const url = w.URL.createObjectURL(new w.Blob([decodeURIComponent(svg.split(',')[1])], {type:'image/svg+xml'}));
    try {
      await setup(image(url) + '<use id="copy" href="#art" x="80"/>');
      assert(await drag([188,108],[212,132]) === 'copy', 'external image drawn in its use instance');
      assert(await drag([108,108],[132,132]) === 'art', 'original selected independently');
      tool.setSelectionOptions({match:'touch'});
      assert(await drag([181,101],[186,106]) === '', 'external transparent pixels');
    } finally { w.URL.revokeObjectURL(url); }
  });
  await check('Broken external image cancels atomically, then changing href retries without stale alpha', async () => {
    await setup('<rect id="keep" x="20" y="20" width="10" height="10"/>' + image('missing-rendered-selection.png'));
    tool.selectObject(doc.querySelector('#keep'));
    assert(await drag([80,80],[150,150]) === 'keep', 'failed decode preserves previous selection');
    assert(tool.selectionMessage.includes('読み込めません'), 'failed resource is reported');
    doc.querySelector('#art').setAttribute('href',png);
    assert(await drag([80,80],[150,150]) === 'art', 'valid replacement retries');
    assert(!canvas.querySelector('.marquee-selection,[data-vector-selection-candidate]'), 'no stale preview');
  });
  await check('Pending image decode honors Escape, pointer cancellation, tool switches and artwork changes after mouseup', async () => {
    for (const end of ['Escape','pointercancel','tool','edit','remove','zoom','supersede']) {
      await setup('<rect id="keep" x="20" y="20" width="10" height="10"/>' + image('deferred-rendered-selection.png'));
      tool.selectObject(doc.querySelector('#keep'));
      const fetch = w.fetch, transform = canvas.style.transform;
      let resume, signal;
      w.fetch = (url, options) => {
        if (!String(url).endsWith('deferred-rendered-selection.png')) return fetch.call(w,url,options);
        signal = options.signal;
        return new Promise(resolve => {resume = async () => resolve(await fetch.call(w,png));});
      };
      try {
        selectionDrag([80,80],[150,150]);
        await wait(() => !!resume);
        assert(tool.isMarqueeSelecting && selectionIDs() === 'keep', 'commit waits for alpha');
        if (end === 'Escape') key('Escape');
        if (end === 'pointercancel') w.dispatchEvent(new w.Event('pointercancel'));
        if (end === 'tool') activate('line');
        if (end === 'edit') doc.querySelector('#art').setAttribute('x','300');
        if (end === 'remove') doc.querySelector('#art').remove();
        if (end === 'zoom') canvas.style.transform = 'scale(1.2)';
        if (end === 'supersede') selectionDrag([10,10],[35,35]);
        await resume();
        await wait(() => !tool.isMarqueeSelecting);
        assert(signal.aborted && !canvas.querySelector('.marquee-selection,[data-vector-selection-candidate]'), 'released pending resources: '+end);
        assert(!w.selectedObjects.some(el => el.id === 'art'), 'old promise never selects: '+end);
        if (end !== 'tool') assert(selectionIDs() === 'keep', 'previous or newer selection preserved: '+end);
      } finally {w.fetch = fetch; canvas.style.transform = transform;}
    }
  });
  await check('A use reference edited during its image fetch cannot commit the old instance', async () => {
    await setup('<defs><image id="source" x="100" y="100" width="40" height="40" href="pending-source.png"/></defs>' +
      '<use id="instance" href="#source"/>');
    const fetch = w.fetch;
    let resume;
    w.fetch = (url, options) => String(url).endsWith('pending-source.png')
      ? new Promise(resolve => { resume = async () => resolve(await fetch.call(w,png)); })
      : fetch.call(w,url,options);
    try {
      selectionDrag([80,80],[150,150]);
      await wait(() => !!resume);
      const source = doc.querySelector('#source');
      source.setAttribute('href',png);
      source.setAttribute('x','230');
      await resume();
      await wait(() => !tool.isMarqueeSelecting);
      assert(!selectionIDs(), 'changed definition cancels pending release');
      assert(await drag([225,95],[275,145]) === 'instance', 'new reference pixels are selectable');
    } finally { w.fetch = fetch; }
  });
  await check('Reading an external image once per gesture uses the mouseup region even if previews complete late', async () => {
    await setup(image('deferred-rendered-selection.png'), {match:'touch'});
    const fetch = w.fetch;
    let resume, requests = 0;
    w.fetch = (url, options) => {
      if (!String(url).endsWith('deferred-rendered-selection.png')) return fetch.call(w,url,options);
      requests++;
      return new Promise(resolve => {resume = async () => resolve(await fetch.call(w,png));});
    };
    try {
      selectionMouse('mousedown',80,80);
      selectionMouse('mousemove',120,120);
      await wait(() => !!resume);
      selectionMouse('mouseup',105,105);
      await resume();
      await wait(() => !tool.isMarqueeSelecting);
      assert(requests === 1 && selectionIDs() === '', 'transparent final region wins over prior opaque preview');
    } finally { w.fetch = fetch; }
  });
  async function clickPaint(x, y, target) {
    selectionMouse('mousedown',x,y,{},target);
    selectionMouse('mouseup',x,y,{},target);
    await wait(() => !tool.isMarqueeSelecting);
    return selectionIDs();
  }
  await check('Object-bounding-box clip with a nested use selects its visible pixels in all four regions', async () => {
    await setup('<defs><rect id="unit" x=".25" y=".25" width=".5" height=".5"/>' +
      '<clipPath id="crop" clipPathUnits="objectBoundingBox"><use href="#unit"/></clipPath></defs>' +
      '<rect id="art" x="100" y="100" width="40" height="40" clip-path="url(#crop)"/>');
    assert(await drag([108,108],[132,132]) === 'art', 'contain the clipped portion');
    assert(await drag([105,105],[121,121]) === '', 'partial containment');
    tool.setSelectionOptions({shape:'circle',match:'touch'});
    assert(await drag([100,120],[105,120]) === '', 'circle in clipped margin');
    assert(await drag([100,120],[115,120]) === 'art', 'circle touches clip');
    tool.setSelectionOptions({shape:'line'});
    assert(await drag([90,105],[145,105]) === '', 'line crosses only hidden pixels');
    assert(await drag([90,120],[145,120]) === 'art', 'line crosses visible pixels');
    tool.setSelectionOptions({shape:'lasso',match:'contain'});
    selectionMouse('mousedown',108,108);
    selectionMouse('mousemove',132,108);
    selectionMouse('mousemove',132,132);
    selectionMouse('mouseup',108,132);
    await wait(() => !tool.isMarqueeSelecting);
    assert(selectionIDs() === 'art', 'lasso encloses just the clipped pixels');
  });
  await check('Luminance and alpha masks preserve holes, faint ink and click radius under zoom', async () => {
    await setup('<defs><mask id="hole" maskContentUnits="objectBoundingBox">' +
      '<rect width="1" height="1" fill="white" opacity=".15"/><circle cx=".5" cy=".5" r=".25" fill="black"/></mask></defs>' +
      '<rect id="under" x="115" y="115" width="10" height="10"/><rect id="art" x="100" y="100" width="40" height="40" mask="url(#hole)"/>');
    const art = doc.querySelector('#art');
    assert(await clickPaint(120,120,art) === 'under', 'masked-out native target passes through');
    assert(await clickPaint(104,120,art) === 'art', 'faint pixels are selectable');
    const transform = canvas.style.transform;
    try {
      canvas.style.transform = 'scale(1.5)';
      const point = new w.DOMPoint(100,120).matrixTransform(art.getScreenCTM());
      const engine = tool.selectionGeometry, items = engine.snapshot([art]);
      assert(await engine.pick(items,{x:point.x-4,y:point.y},5) === art, 'radius in screen pixels');
      assert(await engine.pick(items,{x:point.x-8,y:point.y},5) === null, 'outside screen radius');
    } finally { canvas.style.transform = transform; }
    doc.querySelector('#hole').style.maskType = 'alpha';
    assert(await clickPaint(120,120,art) === 'art', 'opaque black is visible in an alpha mask');
  });
  await check('An ancestor group clip uses the combined bbox through a nested SVG viewBox and transform', async () => {
    await setup('<defs><clipPath id="left" clipPathUnits="objectBoundingBox"><rect width=".5" height="1"/></clipPath></defs>' +
      '<svg id="outer" x="60" y="80" width="240" height="60" viewBox="0 0 120 30"><g id="pair" transform="translate(5 0)" clip-path="url(#left)">' +
      '<rect id="one" x="5" y="5" width="20" height="20"/><rect x="85" y="5" width="20" height="20"/></g></svg>');
    assert(await drag([75,85],[125,135]) === 'outer', 'range contains all surviving paint of the outer object');
    tool.setSelectionOptions({match:'touch'});
    assert(await drag([225,85],[280,135]) === '', 'second child is entirely clipped using the group bbox');
    const one = doc.querySelector('#one');
    assert(await clickPaint(115,105,one) === 'pair', 'click selects the composited pair');
    const engine = tool.selectionGeometry, items = engine.snapshot([one]);
    const point = new w.DOMPoint(240,105).matrixTransform(canvas.getScreenCTM());
    assert(items[0].element.id === 'pair' && await engine.pick(items,point,0) === null, 'adapter retains ancestor clip and editing unit');
  });
  await check('A displaced filter wins over a native hit underneath, and its cropped output determines containment', async () => {
    await setup('<defs><filter id="shift" filterUnits="userSpaceOnUse" x="130" y="90" width="24" height="40">' +
      '<feOffset dx="40"/></filter></defs>' +
      '<rect id="under" x="140" y="100" width="40" height="20"/><rect id="art" x="100" y="100" width="20" height="20" filter="url(#shift)"/>');
    const under = doc.querySelector('#under'), art = doc.querySelector('#art');
    assert(await clickPaint(145,110,under) === 'art', 'shifted paint is in front of the native hit');
    assert(await clickPaint(158,110,under) === 'under', 'filter region crops offset paint');
    assert(await clickPaint(110,110,art) === '', 'vacated source geometry passes through');
    assert(await drag([138,98],[156,122]) === 'art', 'contain only the final filter output');
  });
  await check('Group SourceGraphic combines siblings before filtering and blurs outside its geometry bbox', async () => {
    await setup('<defs><filter id="overlap" x="-100%" y="-100%" width="300%" height="300%">' +
      '<feOffset dx="60"/><feComposite in2="SourceGraphic" operator="in"/><feGaussianBlur stdDeviation="3"/></filter></defs>' +
      '<g id="group" filter="url(#overlap)"><rect x="80" y="100" width="20" height="20"/>' +
      '<rect x="140" y="100" width="20" height="20"/></g>', {match:'touch'});
    assert(await drag([65,95],[99,125]) === '', 'unshifted left child contributes no output');
    assert(await drag([150,87],[152,98]) === 'group', 'blur paints above the group bbox');
    tool.setSelectionOptions({match:'contain'});
    assert(await drag([120,80],[180,140]) === 'group', 'one composited result is contained');
  });
  await check('An image reached through a mask is embedded and its pending selection cancels on definition edits', async () => {
    await setup('<defs><mask id="unused"><image href="unused-broken.png"/></mask><mask id="photo" mask-type="alpha">' +
      '<use href="#photoSource"/></mask><image id="photoSource" x="100" y="100" width="40" height="40" href="deferred-mask.png"/></defs>' +
      '<rect id="keep" x="20" y="20" width="10" height="10"/><rect id="art" x="100" y="100" width="40" height="40" mask="url(#photo)"/>');
    tool.selectObject(doc.querySelector('#keep'));
    const fetch = w.fetch;
    let release, signal, unused = 0;
    w.fetch = (url, options) => {
      if (String(url).endsWith('unused-broken.png')) unused++;
      if (!String(url).endsWith('deferred-mask.png')) return fetch.call(w,url,options);
      signal = options.signal;
      return new Promise(resolve => {release = async () => resolve(await fetch.call(w,png));});
    };
    try {
      selectionDrag([105,105],[135,135]);
      await wait(() => !!release);
      const source = doc.querySelector('#photoSource');
      source.setAttribute('href',png);
      source.setAttribute('x','110');
      await release();
      await wait(() => !tool.isMarqueeSelecting);
      assert(signal.aborted && selectionIDs() === 'keep', 'pending release canceled atomically');
      assert(await drag([118,108],[142,132]) === 'art', 'next gesture uses the changed mask');
      assert(unused === 0, 'unused mask image is never fetched');
    } finally { w.fetch = fetch; }
  });
  await check('SVG stylesheet clip, mask and filter compose on a transformed path and keep the authored filter during preview', async () => {
    await setup('<style>.cut { clip-path:url(#crop); mask:url(#stripe); filter:url(#move) }</style><defs>' +
      '<filter id="move" filterUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%"><feOffset dx="40"/></filter>' +
      '<clipPath id="crop"><rect x="52" y="10" width="14" height="20"/></clipPath>' +
      '<mask id="stripe" maskUnits="userSpaceOnUse" x="0" y="0" width="160" height="80">' +
      '<rect x="10" y="16" width="100" height="8" fill="white"/></mask></defs>' +
      '<path id="art" class="cut" transform="translate(100 80)" d="M10 10h20v20H10Z"/>');
    const art = doc.querySelector('#art');
    assert(await drag([150,94],[168,106]) === 'art', 'contains only the intersection after displacement');
    tool.deselectObject();
    tool.setSelectionOptions({match:'touch'});
    assert(await drag([142,97],[150,102]) === '', 'clip removes the left edge');
    assert(await drag([154,87],[160,93]) === '', 'mask removes the upper edge');
    const filter = w.getComputedStyle(art).filter;
    selectionMouse('mousedown',147,94);
    selectionMouse('mousemove',169,107);
    await wait(() => art.hasAttribute('data-vector-selection-candidate'));
    assert(w.getComputedStyle(art).filter === filter, 'preview preserves the displaced output');
    key('Escape');
    assert(!selectionIDs() && !art.hasAttribute('data-vector-selection-candidate'), 'cancel preserves the previous selection');
  });
  await check('An empty mask and a source-free filter select solely by painted output', async () => {
    await setup('<defs><mask id="clear"/><filter id="inkOnly" filterUnits="userSpaceOnUse" x="120" y="110" width="20" height="10">' +
      '<feFlood flood-color="blue"/></filter></defs><rect id="hidden" x="90" y="90" width="60" height="50" mask="url(#clear)"/>' +
      '<rect id="ink" x="30" y="30" width="10" height="10" fill="none" filter="url(#inkOnly)"/>');
    assert(await drag([80,80],[160,150]) === 'ink', 'transparent mask has no paint, flood is contained');
    assert(await drag([25,25],[45,45]) === '', 'unpainted source bounds do not count');
  });
  await check('Filter feImage embeds a referenced PNG and measures the alpha of its own viewport', async () => {
    const url = w.URL.createObjectURL(await (await w.fetch(png)).blob());
    try {
      await setup('<defs><filter id="picture" filterUnits="userSpaceOnUse" x="90" y="90" width="60" height="60">' +
        '<feImage href="' + url + '" x="100" y="100" width="40" height="40"/></filter></defs>' +
        '<circle id="art" cx="25" cy="25" r="5" filter="url(#picture)"/>');
      assert(await drag([108,108],[132,132]) === 'art', 'contain the PNG pixels away from the source circle');
      tool.setSelectionOptions({match:'touch'});
      assert(await drag([102,102],[106,106]) === '', 'feImage transparent margin');
    } finally { w.URL.revokeObjectURL(url); }
  });
}
