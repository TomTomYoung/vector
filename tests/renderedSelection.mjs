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
  const point = (x,y) => new w.DOMPoint(x,y).matrixTransform(canvas.getScreenCTM());
  async function pick(x,y,radius=0) {
    const geometry = tool.selectionGeometry;
    return (await geometry.pick(geometry.snapshot(tool.getSelectionCandidates(false)),point(x,y),radius))?.id ?? '';
  }
  async function clickAt(x,y,target) {
    selectionMouse('mousedown',x,y,{},target);
    selectionMouse('mouseup',x,y,{},target);
    await wait(() => !tool.isMarqueeSelecting);
    return selectionIDs();
  }
  await check('Clipped paint, including a local use inside a clipPath, replaces the uncut hit region', async () => {
    await setup('<defs><rect id="slot" x="112" y="110" width="16" height="20"/>' +
      '<clipPath id="cut"><use href="#slot"/></clipPath></defs>' +
      '<rect id="panel" x="100" y="100" width="40" height="40" clip-path="url(#cut)"/>');
    assert(await pick(104,120,0) === '', 'clipped edge is empty');
    assert(await pick(110,120,4) === 'panel' && await pick(104,120,4) === '', 'distance to visible edge');
    assert(await drag([109,107],[131,133]) === 'panel', 'contain all visible pixels only');
    doc.querySelector('#slot').setAttribute('x','101');
    assert(await pick(104,120) === 'panel' && await pick(123,120) === '', 'new gesture re-reads clip definitions');
  });
  await check('Mask holes pass native clicks to lower objects and ignore empty line crossings', async () => {
    await setup('<defs><mask id="hole"><rect x="80" y="80" width="80" height="80" fill="white"/>' +
      '<circle cx="120" cy="120" r="18" fill="black"/></mask></defs>' +
      '<rect id="under" x="116" y="116" width="8" height="8"/>' +
      '<circle id="ring" cx="120" cy="120" r="36" mask="url(#hole)"/>', {shape:'line'});
    const ring=doc.querySelector('#ring');
    assert(await clickAt(120,120,ring) === 'under', 'hole passes through even on a native SVG target');
    assert(await clickAt(144,120,ring) === 'ring', 'opaque annulus');
    tool.deselectObject();
    assert(await drag([113,110],[127,110]) === '', 'line in the hole');
    assert(await drag([113,110],[166,110]) === 'ring', 'line reaches rim');
  });
  await check('An objectBoundingBox clip applies once to both children of a transformed group', async () => {
    await setup('<defs><clipPath id="slice" clipPathUnits="objectBoundingBox">' +
      '<rect width=".5" height="1"/></clipPath></defs>' +
      '<g transform="translate(100 100) scale(2 1)" id="both" clip-path="url(#slice)">' +
      '<rect id="first" width="20" height="30"/><rect x="40" width="20" height="30"/></g>');
    assert(await pick(191,115) === '', 'right sibling clipped as a whole');
    assert(await clickAt(131,115,doc.querySelector('#first')) === 'both', 'entire clipped group is the editing unit');
    tool.deselectObject();
    assert(await drag([97,97],[143,134]) === 'both', 'combined group, no extra child coverage');
  });
  await check('An offset filter selects only the output, including pixels outside the original bounds', async () => {
    await setup('<defs><filter id="shift" x="0" y="0" width="400%" height="100%"><feOffset dx="60"/></filter></defs>' +
      '<rect id="stamp" x="100" y="100" width="30" height="30" filter="url(#shift)"/>');
    assert(await pick(111,111) === '', 'source not rendered');
    assert(await pick(170,111) === 'stamp', 'filter-only extension');
    assert(await drag([158,98],[192,132]) === 'stamp', 'contain output without source');
    tool.setSelectionOptions({shape:'circle',match:'touch'});
    assert(await drag([150,115],[166,115]) === 'stamp', 'circular contact with output');
  });
  await check('Nested effects preserve ordinary siblings and include a partially transparent blur fringe', async () => {
    await setup('<defs><filter id="soft" x="-100%" y="-100%" width="300%" height="300%">' +
      '<feGaussianBlur stdDeviation="5"/></filter></defs><g id="collection">' +
      '<g style="filter:url(#soft)"><rect id="square" x="130" y="100" width="20" height="20"/></g>' +
      '<rect x="90" y="100" width="10" height="20"/></g>');
    assert(await drag([88,98],[152,122]) === '', 'containment excludes the blurred edge');
    tool.setSelectionOptions({match:'touch'});
    assert(await drag([170,105],[154,115]) === 'collection', 'blur visible');
    assert(await drag([75,97],[93,110]) === 'collection', 'plain sibling visible');
    assert(await drag([176,105],[196,115]) === '', 'outside blur');
  });
  await check('Markers on a zero-height path extend the clickable and selectable stroke', async () => {
    await setup('<defs><marker id="dot" markerUnits="userSpaceOnUse" markerWidth="26" markerHeight="26" refX="13" refY="13">' +
      '<circle cx="13" cy="13" r="12"/></marker></defs>' +
      '<path id="route" d="M100,120 h50" stroke="black" marker-end="url(#dot)"/>');
    assert(await pick(158,120) === 'route', 'painted marker');
    assert(await drag([94,117],[152,123]) === '', 'missing marker outside region');
    assert(await drag([94,103],[165,136]) === 'route', 'including marker');
  });
  await check('Filtered output in front of a native target wins only where the two overlap', async () => {
    await setup('<defs><filter id="shift" x="0" y="0" width="400%" height="100%"><feOffset dx="60"/></filter></defs>' +
      '<rect id="under" x="150" y="100" width="60" height="30"/>' +
      '<rect id="stamp" x="100" y="100" width="30" height="30" filter="url(#shift)"/>');
    const under = doc.querySelector('#under');
    assert(await clickAt(170,111,under) === 'stamp', 'filter paints above the native target');
    tool.deselectObject();
    assert(await clickAt(200,111,under) === 'under', 'uncovered native target');
    tool.deselectObject();
    under.parentNode.append(under);
    assert(await clickAt(170,111,under) === 'under', 'native target in front');
  });
  await check('An alpha mask loads its referenced bitmap without decoding unused definitions', async () => {
    const url = w.URL.createObjectURL(await (await w.fetch(png)).blob());
    try {
      await setup('<defs><mask id="unused"><image href="data:image/png;base64,AAAA"/></mask>' +
        '<image id="frame" x="100" y="100" width="40" height="40" href="' + url + '"/>' +
        '<mask id="alpha" mask-type="alpha"><use href="#frame"/></mask></defs>' +
        '<rect id="mat" x="100" y="100" width="40" height="40" style="mask:url(#alpha)"/>');
      assert(await pick(102,102) === '', 'external transparent margin');
      assert(await pick(120,120) === 'mat', 'opaque alpha even with black fill');
      assert(await drag([108,108],[132,132]) === 'mat', 'contain visible pixels without transparent margin');
    } finally { w.URL.revokeObjectURL(url); }
  });
}
