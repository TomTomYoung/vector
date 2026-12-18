export async function checkGeometryNodes({check,assert,w,doc,canvas,fixture,tick,paint}){
  const q=s=>doc.querySelector(s);
  const click=s=>q(s).click();
  const action=name=>click('[data-do="'+name+'"]');
  const output=()=>canvas.querySelector('g[data-vector-nodes]');
  const graph=()=>JSON.parse(output().getAttribute('data-vector-nodes'));
  const paths=()=>doc.querySelectorAll('.gn-paper path').length;
  const edit=(id,value)=>{
    const el=q('#gn-val-'+id);el.value=value;
    for(const name of ['input','change'])el.dispatchEvent(new w.Event(name,{bubbles:true}));
  };
  const start=async(content='')=>{
    if(q('#geometry-nodes')?.open)q('#geometry-nodes').close();
    fixture(content);await tick();await paint();
  };
  await check('Node preview stays outside drawing and Cancel discards all edits',async()=>{
    await start();
    const before=w.DrawingDocument.serialize();
    click('#nodes-btn');await paint();
    assert(q('#geometry-nodes').open&&paths()===18,'preview');
    edit('ring-count',11);assert(paths()===11,'live edit');
    action('undo');assert(paths()===18,'graph undo');
    action('redo');assert(paths()===11,'graph redo');
    action('cancel');
    assert(w.DrawingDocument.serialize()===before,'cancel');
  });
  await check('Node connections reject mismatched types and cycles, and honor disconnects',async()=>{
    await start();click('#nodes-btn');
    click('[data-id=ring] [data-output]');click('[data-id=end] [data-input=geometry]');
    assert(q('.gn-guide').textContent.includes('同じ色')&&paths()===18,'typed ports');
    click('[data-id=copies] [data-output]');click('[data-id=copies] [data-input=geometry]');
    assert(q('.gn-guide').textContent.includes('循環')&&paths()===18,'cycle');
    click('[data-id=end] .gn-cut');
    assert(q('[data-do=apply]').disabled&&paths()===0,'missing');
    click('[data-id=end] [data-input=geometry]');click('[data-id=petal] [data-output]');
    assert(!q('[data-do=apply]').disabled&&paths()===1,'input-first link');
    action('cancel');
  });
  await check('Graph application is one undo step and SVG reopening restores links and transforms',async()=>{
    await start();click('#nodes-btn');edit('ring-count',7);action('apply');await tick();
    assert(output()?.children.length===7&&w.selectedObject===output(),'first output selected');
    w.undo();assert(!output(),'undo');w.redo();assert(output()?.children.length===7,'redo');
    output().setAttribute('transform','translate(10 20)');
    const text=w.DrawingDocument.serialize();
    w.DrawingDocument.open(text);
    w.selectTool.selectObject(output().firstElementChild);w.toolPropertiesPanel.updatePanel();
    assert(w.selectedObject===output(),'child hit selects graph');
    click('[data-edit-nodes]');
    assert(paths()===7&&q('#gn-val-ring-count').value==='7','saved graph');
    edit('ring-count',9);action('apply');await tick();
    assert(output().getAttribute('transform')==='translate(10 20)'&&output().children.length===9,'in-place');
    assert(canvas.querySelectorAll('[data-vector-nodes]').length===1&&graph().nodes[2].inputs.points==='ring','single graph and wiring');
    w.undo();assert(output().children.length===7,'re-edit undo');
  });
  await check('Selected contours are copied in drawing units and never remove the original',async()=>{
    await start('<rect id="input-art" x="1" y="2" width="50" height="30" fill="#456789" transform="translate(20 10)"/>');
    w.selectTool.selectObject(q('#input-art'));click('#nodes-btn');
    assert(q('[data-type=snapshot]')&&paths()===1,'reference');
    edit('move-dx',10);action('apply');await tick();
    assert(canvas.querySelector('#input-art')&&output().children.length===1,'source remains');
    const firstPoint=output().firstElementChild.getPointAtLength(0);
    assert(Math.abs(firstPoint.x-31)<.001&&Math.abs(firstPoint.y-12)<.001,'drawing coordinates');
  });
  await check('Graph palette, duplicate, delete, arrangement, and number bindings survive a JSON round trip',async()=>{
    await start();click('#nodes-btn');action('add');click('[data-add=value]');
    const id=q('[data-type=value]').dataset.id;
    edit(id+'-value',8);
    click('[data-type=value] [data-output]');click('[data-id=ring] [data-input=count]');
    assert(paths()===8,'numeric');
    action('arrange');action('copy');assert(doc.querySelectorAll('.gn-card').length===6,'copy');
    action('delete');assert(doc.querySelectorAll('.gn-card').length===5,'delete');
    let blob;const create=w.URL.createObjectURL,download=w.HTMLAnchorElement.prototype.click;
    try{
      w.URL.createObjectURL=b=>{blob=b;return 'blob:graph';};
      w.HTMLAnchorElement.prototype.click=()=>{};
      action('save');
    }finally{w.URL.createObjectURL=create;w.HTMLAnchorElement.prototype.click=download;}
    const data=JSON.parse(await blob.text());assert(data.nodes[1].inputs.count===id,'saved source id');
    const file=q('#geometry-nodes input[type=file]');
    const transfer=new w.DataTransfer();
    transfer.items.add(new w.File([blob],'nodes.json',{type:'application/json'}));
    action('undo');edit(id+'-value',5);
    file.files=transfer.files;file.dispatchEvent(new w.Event('change'));
    for(let i=0;i<40&&paths()!==8;i++)await tick();
    assert(paths()===8&&q('#gn-val-'+id+'-value').value==='8','JSON import');
    action('cancel');
  });
  await check('Locked layers and invalid values cannot receive node output',async()=>{
    await start();click('#nodes-btn');
    edit('ring-count',0);
    assert(q('[data-do=apply]').disabled,'invalid');
    edit('ring-count',5);
    const layer=w.layers.find(l=>l.id===w.currentLayerId);
    layer.locked=true;
    try{action('apply');assert(!output()&&q('#geometry-nodes').open,'locked on apply');}
    finally{layer.locked=false;action('cancel');}
  });
  function preset(name){
    const el=q('#gn-examples');
    el.value=name;el.dispatchEvent(new w.Event('change'));
  }
  await check('Node library filters by kind, category, search terms and compatible ports',async()=>{
    await start();click('#nodes-btn');action('add');
    const search=q('.gn-picker input'),group=q('.gn-category');
    search.value='ぼろのい';search.dispatchEvent(new w.Event('input'));
    assert(q('[data-add=voronoi]')&&q('.gn-match').textContent==='1 件','kana');
    click('[data-filter=points]');
    assert(!q('[data-add=voronoi]')&&q('.gn-match').textContent==='0 件','type');
    search.value='';search.dispatchEvent(new w.Event('input'));
    group.value='計測';group.dispatchEvent(new w.Event('change'));
    click('[data-filter=number]');
    assert(q('[data-add=pathLength]')&&!q('[data-add=pi]'),'category');
    action('add');click('[data-id=ring] [data-input=count]');action('add');
    assert(!q('.gn-context').hidden&&q('[data-add=value]')&&!q('[data-add=line]'),'input filter');
    click('[data-add=value]');
    assert(paths()===12,'number inserted');
    action('undo');assert(!q('[data-type=value]')&&paths()===18,'single undo');
    action('cancel');
  });
  await check('Inserting a modifier into the last wire is one undo step and reopens from SVG',async()=>{
    await start();click('#nodes-btn');preset('seeds');
    assert(paths()===180,'seeds');
    click('[data-id=color] [data-output]');action('add');
    assert(q('[data-add=rotateSeries]')&&!q('[data-add=ellipse]'),'output filter');
    click('[data-add=rotateSeries]');
    assert(q('[data-type=rotateSeries] [data-input=geometry].connected')&&paths()===180,'auto link');
    action('undo');assert(!q('[data-type=rotateSeries]')&&paths()===180,'single undo');
    action('redo');action('apply');await tick();
    const saved=graph().nodes,added=saved.find(n=>n.type==='rotateSeries');
    assert(added.inputs.geometry==='color'&&saved.find(n=>n.id==='end').inputs.geometry===added.id,'wire');
    w.DrawingDocument.open(w.DrawingDocument.serialize());
    w.selectTool.selectObject(output());w.toolPropertiesPanel.updatePanel();click('[data-edit-nodes]');
    assert(paths()===180&&q('[data-type=rotateSeries]'),'reopen');
    action('cancel');
  });
  await check('Example switching updates geometry and selected numeric results',async()=>{
    await start();click('#nodes-btn');
    for(const [id,count] of Object.entries({glass:50,wave:22,wheels:2,threads:79,tunnel:28,daisies:56})){
      preset(id);assert(paths()===count&&!q('[data-do=apply]').disabled,id);
    }
    preset('gauges');click('[data-id=measure] .gn-handle');
    const readout=q('.gn-result');
    assert(!readout.hidden&&readout.textContent.includes('総延長'),'measurement');
    edit('guide-x2',Number(q('#gn-val-guide-x1').value)+140);
    assert(paths()===8&&readout.textContent.includes('140'),'live length');
    action('add');click('[data-add=pi]');
    assert(!readout.hidden&&readout.textContent.includes('3.14159'),'unconnected value');
    action('cancel');
  });
  await check('Series port offers compatible nodes, draws values and inserts into a drawing in one undo step',async()=>{
    await start();click('#nodes-btn');preset('pulse');
    const status=q('.gn-result');
    assert(paths()===288&&!status.hidden&&status.textContent.includes('288')&&status.querySelector('polyline'),'series preview');
    const longWire=doc.querySelectorAll('.gn-links path[data-kind=series]')[1];
    const card=q('[data-id=bars]'),pos=longWire.getPointAtLength(longWire.getTotalLength()/2);
    assert(pos.y<card.offsetTop||pos.y>card.offsetTop+card.offsetHeight,'wire avoids card');
    edit('wave-count',60);
    assert(paths()===60&&q('[data-id=bars] .gn-source').textContent.includes('60'),'length');
    click('[data-id=wave] [data-output]');click('[data-id=bars] [data-input=gain]');
    assert(q('.gn-guide').textContent.includes('同じ色')&&paths()===60,'different port types');
    click('[data-id=bars] [data-input=series]');action('add');
    assert(q('[data-add=linspace]')&&!q('[data-add=value]'),'only series candidates');
    click('[data-add=linspace]');assert(paths()===48,'series input');
    action('undo');assert(paths()===60&&!q('[data-type=linspace]'),'undo');
    action('apply');await tick();
    const saved=graph().nodes;
    assert(saved.find(n=>n.id==='bars').inputs.series==='wave'&&saved.find(n=>n.id==='tint').inputs.series==='wave','fan-out');
    w.DrawingDocument.open(w.DrawingDocument.serialize());
    w.selectTool.selectObject(output());w.toolPropertiesPanel.updatePanel();click('[data-edit-nodes]');
    assert(paths()===60&&q('#gn-val-wave-count').value==='60','restored');
    action('cancel');
  });
  await check('NURBS preview reacts to a weight edit, catches zero and restores with undo',async()=>{
    await start();click('#nodes-btn');preset('weights');
    const path=()=>q('.gn-paper path').getAttribute('d');
    const before=path();edit('weights-b',2);
    assert(paths()===10&&before!==path(),'shape changed');
    edit('weights-b',0);
    assert(q('[data-do=apply]').disabled&&q('[data-id=curve].gn-invalid'),'zero weight');
    action('undo');action('undo');assert(path()===before,'restored');
    action('cancel');
  });
  await check('Additional gallery examples and the series output filter are accessible',async()=>{
    await start();click('#nodes-btn');
    for(const [id,n] of Object.entries({bubbles:374,signal:95,tapes:9,lace:121,prism:24,
      butterfly:1000,crystal:243,fern:960,tree:511,labyrinth:255,net:159})){
      preset(id);assert(paths()===n&&!q('[data-do=apply]').disabled,id);
    }
    action('add');click('[data-filter=series]');
    assert(q('[data-add=pointData]')&&q('[data-add=waveSeries]')&&!q('[data-add=seriesStats]'),'series filter');
    action('add');action('cancel');
  });
  function adjust(id,value){
    const input=q('#gn-adjust-'+id);
    input.value=value;
    for(const name of ['input','change'])input.dispatchEvent(new w.Event(name,{bubbles:true}));
  }
  await check('Portrait controls edit the real graph, switch views and undo the pose as a single step',async()=>{
    await start();click('#nodes-btn');preset('portrait');
    assert(q('.gn-stats').textContent==='963 図形'&&!q('.gn-portrait').hidden,'portrait example');
    assert(doc.querySelectorAll('.gn-paper clipPath').length===5,'all eyes');
    click('[data-view=side]');
    assert(q('#gn-val-pose-view').value==='side'&&doc.querySelectorAll('.gn-paper clipPath').length===1,'profile');
    adjust('eyes-opening','0');
    assert(!q('.gn-paper clipPath')&&q('#gn-val-eyes-opening').value==='0','eyes closed');
    action('undo');assert(q('.gn-paper clipPath')&&q('#gn-adjust-eyes-opening').value==='100','undo blink');
    action('undo');assert(q('[data-view=sheet]').getAttribute('aria-pressed')==='true','undo view');
    action('studio');assert(q('.gn-portrait').hidden&&q('[data-type=compose]'),'graph visible');
    edit('face-smile',-4);action('studio');
    assert(q('#gn-adjust-face-smile').value==='-4','two-way edit');
    action('cancel');
  });
  await check('Portrait SVG keeps native curves, gradients, masks and editable node values after reopening',async()=>{
    await start();click('#nodes-btn');preset('headTurn');
    adjust('pose-hair','#8c441b');adjust('eyes-gaze','8');
    action('apply');await tick();
    w.DrawingDocument.open(w.DrawingDocument.serialize());
    const g=output();
    assert(g.querySelectorAll(':scope > path').length===343&&!g.querySelector('image'),'vector output');
    assert(g.querySelector('linearGradient')&&g.querySelector('radialGradient')&&g.querySelector('path[d*="C"]'),'paints');
    assert(g.querySelectorAll('clipPath').length===2&&g.querySelector('[clip-path]'),'eye masks');
    for(const el of g.querySelectorAll(':scope > path')){
      for(const key of ['clip-path','fill']){
        const ref=el.getAttribute(key);
        if(ref?.startsWith('url(#'))assert(g.querySelector(ref.slice(4,-1)),'local '+ref);
      }
    }
    w.selectTool.selectObject(g);w.toolPropertiesPanel.updatePanel();click('[data-edit-nodes]');
    assert(q('#gn-adjust-pose-hair').value==='#8c441b'&&q('#gn-adjust-eyes-gaze').value==='8','saved values');
    click('[data-view=side]');action('apply');await tick();
    assert(output()===g&&g.querySelectorAll('clipPath').length===1,'in-place');
  });
  await check('Crossing gaps, foreground movement and connected tangents update the live drawing',async()=>{
    await start();click('#nodes-btn');preset('crossWeave');
    const drawings=()=>[...doc.querySelectorAll('.gn-paper path')].map(el=>el.getAttribute('d')).join('|');
    const before=drawings();edit('aCut-gap',12);
    assert(paths()===10&&drawings()!==before,'alternate gaps');
    action('undo');assert(drawings()===before,'gap undo');
    preset('lineEclipse');const waves=drawings();
    edit('sun-x',200);assert(drawings()!==waves&&!q('[data-do=apply]').disabled,'recompute behind the circle');
    preset('flowRibbon');
    click('[data-id=shape] .gn-open');const rim=drawings();
    edit('spine-strength',70);assert(drawings()!==rim&&q('.gn-paper mask'),'tangent edit shades both sides');
    preset('tideMap');assert(q('.gn-paper path[fill-rule=evenodd]')&&q('[data-id=depth]'),'grid and contours');
    action('cancel');
  });
  await check('Dragging the shared curve moves a highlight across separate shapes and reopens without guides',async()=>{
    await start();click('#nodes-btn');preset('curveLight');click('[data-id=guide] .gn-handle');action('pins');
    const preview=()=>[...doc.querySelectorAll('.gn-paper path[fill-rule=evenodd]')].map(p=>p.getAttribute('d')).join('|');
    const svg=q('.gn-paper svg'),pin=q('.gn-handles circle[data-handle="1"]');
    const initial=preview(),r=pin.getBoundingClientRect();
    assert(initial&&q('.gn-handles path').getAttribute('d').includes('C'),'visible working curve');
    const pointer=(target,name,dy)=>target.dispatchEvent(new w.PointerEvent(name,{pointerId:35,button:0,
      clientX:r.x+r.width/2,clientY:r.y+r.height/2+dy,bubbles:true}));
    pointer(pin,'pointerdown',0);pointer(svg,'pointermove',24);pointer(svg,'pointerup',24);
    const changed=preview();assert(changed!==initial,'the field follows one handle');
    action('undo');assert(preview()===initial,'one undo');
    action('redo');assert(preview()===changed,'redo');
    action('apply');await tick();
    assert(!output().querySelector('image,.gn-handles')&&output().querySelectorAll('mask').length===2,'native color and coverage');
    w.DrawingDocument.open(w.DrawingDocument.serialize());
    w.selectTool.selectObject(output());w.toolPropertiesPanel.updatePanel();click('[data-edit-nodes]');
    assert(preview()===changed&&q('#gn-val-ribbon-levels').value==='45','reconstructed from original graph');
    action('cancel');
  });
  await check('Masks and blending operate on the rendered layer, including translucent pixels',async()=>{
    const {renderContours}=await import('../src/adapters/nodeArtwork.js');
    const {nodeTypes,createNode}=await import('../src/model/geometryNodes.js');
    const run=(type,params)=>nodeTypes[type].run({...createNode(type,'temp',0,0).values,...params});
    const rect=(x,w,fill,opacity=100)=>run('paint',{geometry:run('rectangle',{x,y:16,w,h:22}),fill,width:0,opacity});
    const pixels=async(shapes,zoom=1)=>{
      const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg');
      svg.setAttribute('width',96*zoom);svg.setAttribute('height',32*zoom);svg.setAttribute('viewBox','0 0 96 32');
      svg.append(renderContours(shapes));
      const image=new w.Image();
      image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new w.XMLSerializer().serializeToString(svg));
      await image.decode();
      const surface=doc.createElement('canvas');
      surface.width=image.width;surface.height=image.height;
      const ctx=surface.getContext('2d');
      ctx.drawImage(image,0,0);
      const data=ctx.getImageData(0,16*zoom,image.width,1).data;
      return x=>data.slice(x*4,x*4+4);
    };
    const white=rect(48,94,'#ffffff');
    const colors=[...rect(20,20,'#ff0000',50),...rect(50,20,'#0000ff'),...rect(80,20,'#ffffff')];
    const alpha=run('alphaMask',{geometry:colors});
    const maskPixels=mask=>pixels(run('applyMask',{geometry:[...white,...white],mask}));
    let p=await maskPixels(alpha);
    assert(Math.abs(p(20)[3]-128)<=2&&p(50)[3]===255&&p(35)[3]===0,'alpha once per group '+p(20));
    p=await maskPixels(run('invertMask',{mask:alpha}));
    assert(p(35)[3]===255&&p(50)[3]===0,'outside inverse '+p(35));
    p=await maskPixels(run('rangeMask',{geometry:colors,ink:'#fc0000',tolerance:4}));
    assert(Math.abs(p(20)[3]-128)<=3&&!p(50)[3]&&!p(80)[3]&&!p(35)[3],'RGB selection '+p(20)+' / '+p(50));
    p=await maskPixels(run('lumaMask',{geometry:colors}));
    assert(Math.abs(p(20)[3]-27)<4&&Math.abs(p(50)[3]-18)<4&&p(80)[3]===255,'luminance '+p(20)+' / '+p(50));
    p=await maskPixels(run('morphMask',{mask:alpha,radius:4}));
    assert(p(38)[3]===255&&p(35)[3]===0,'dilate');
    p=await maskPixels(run('morphMask',{mask:alpha,radius:4,mode:'erode'}));
    assert(!p(41)[3]&&p(45)[3]===255,'erode');
    p=await maskPixels(run('blurMask',{mask:alpha,sigma:3}));
    assert(p(38)[3]>0&&p(38)[3]<p(42)[3]&&p(42)[3]<255,'soft edge');
    const a=rect(30,48,'#ff0000'),b=rect(60,48,'#0000ff');
    p=await pixels(run('blendLayers',{a,b:[...b,...b],mode:'screen',amount:50}));
    assert(p(20)[2]===0&&p(42)[0]===255&&Math.abs(p(42)[2]-128)<2&&Math.abs(p(65)[3]-128)<2,'screen '+p(42));
    const line={points:[{x:2,y:16},{x:94,y:16}],closed:false};
    for(const zoom of [1,5]){
      const widths=new Array(47).fill(12);
      p=await pixels(run('fadeStroke',{geometry:[line],ink:'#1a237e',alpha:[.2,.8],widths}),zoom);
      for(let x=3*zoom;x<93*zoom;x++){
        const expected=(.2+.6*((x+.5)/zoom-2)/92)*255;
        assert(Math.abs(p(x)[3]-expected)<5,'joint at '+zoom+'× x='+x+' alpha='+p(x)[3]+' expected='+expected);
      }
    }
  });
  await check('Masked layers, stops and line bundles remain editable after SVG export',async()=>{
    await start();click('#nodes-btn');preset('inkVeil');
    edit('screen-amount',47);action('apply');await tick();
    const reopen=()=>{
      w.DrawingDocument.open(w.DrawingDocument.serialize());
      w.selectTool.selectObject(output());w.toolPropertiesPanel.updatePanel();click('[data-edit-nodes]');
    };
    reopen();
    const mix=output().querySelector('g[opacity="0.47"]');
    assert(mix?.style.mixBlendMode==='screen'&&output().querySelector('mask')&&output().querySelector('feGaussianBlur'),'saved mask and blend');
    assert(output().querySelector('linearGradient').children.length===5,'five stops');
    assert(q('#gn-val-screen-amount').value==='47'&&q('[data-id=eclipse]'),'graph and group');
    preset('inkThreads');edit('threads-copies',5);action('apply');await tick();
    reopen();
    assert(q('#gn-val-threads-copies').value==='5'&&output().querySelectorAll('mask').length===5,'five independent strands');
    preset('inkShine');assert(doc.querySelectorAll('.gn-paper mask').length===6,'mask plus five variable opacity strokes');
    action('cancel');
  });
  await check('Stroke pressure, palette stops and along-path gradients survive editing and SVG reload',async()=>{
    await start();click('#nodes-btn');preset('inkWave');
    const outer=()=>q('.gn-paper clipPath path').getAttribute('d');
    const prev=outer();
    const bands=()=>doc.querySelectorAll('.gn-paper linearGradient[gradientUnits="userSpaceOnUse"]');
    assert(bands().length>20&&q('.gn-stats').textContent==='1 図形','one continuous stroke');
    edit('pressure-middle',28);assert(outer()!==prev,'width changes');
    action('undo');assert(outer()===prev,'pressure undo');
    edit('swatches-start','#a81155');
    assert(bands()[0].firstElementChild.getAttribute('stop-color')==='#a81155','new color');
    click('[data-id=colors] .gn-handle');
    assert(q('.gn-result[data-kind=colors] .gn-swatch')&&q('.gn-result').textContent.includes('65'),'color series readout');
    edit('stroke-opacity',60);action('apply');await tick();
    assert(output().querySelector('g[clip-path]').getAttribute('opacity')==='0.6','joint opacity');
    w.DrawingDocument.open(w.DrawingDocument.serialize());
    assert(output().querySelector('linearGradient[gradientUnits="userSpaceOnUse"]'),'absolute gradients retained');
    w.selectTool.selectObject(output());w.toolPropertiesPanel.updatePanel();click('[data-edit-nodes]');
    assert(outer()===prev&&q('#gn-val-swatches-start').value==='#a81155','editable reload');
    action('cancel');
  });
  await check('Color ports work across groups and legacy color fields keep their local values',async()=>{
    await start();click('#nodes-btn');preset('inkEye');
    const stops=()=>[...doc.querySelectorAll('.gn-paper stop')].map(s=>s.getAttribute('stop-color'));
    const before=stops();
    edit('base-ink','#ea5341');
    assert(stops().includes('#ea5341')&&before.filter((c,i)=>c!==stops()[i]).length>=4,'linked shadow, iris, glow');
    click('[data-id=colorsGroup] .gn-open');
    assert(q('[data-id=ramp] [data-field=middle] .gn-source').textContent==='#ea5341','wired swatch');
    click('[data-id=ramp] [data-field=middle] .gn-cut');
    assert(q('#gn-val-ramp-middle').value==='#3d8ccf','local value restored');
    action('undo');assert(stops().includes('#ea5341'),'undo cut');
    action('add');click('[data-filter=palette]');
    assert(q('[data-add=palette3]')&&!q('[data-add=solidColor]'),'palette filter');
    action('add');preset('irisStudy');
    click('[data-id=ocean] [data-input=middle]');action('add');
    assert(q('[data-add=solidColor]')&&!q('[data-add=palette3]'),'only colors');
    click('[data-add=solidColor]');edit('n1-ink','#38ce87');
    assert(stops().includes('#38ce87'),'legacy gradient bound');
    click('[data-id=ocean] [data-field=middle] .gn-cut');
    assert(q('#gn-val-ocean-middle').value==='#235aba','legacy setting restored');
    action('cancel');
  });
  await check('Nested group cards preserve external wires, undo, edits and SVG reopening',async()=>{
    await start();click('#nodes-btn');
    const panel='.gn-group-panel',name=()=>q(panel+' input');
    function group(title,ids){
      action('groups');name().value=title;
      for(const box of doc.querySelectorAll('.gn-group-list input'))if(box.checked!==ids.includes(box.value))box.click();
      action('makeGroup');
      assert(q(panel).hidden,'group created');
    }
    group('種',['petal']);group('花',['group1','ring']);
    assert(paths()===18&&q('[data-id=petal]').hidden,'preview survives');
    assert(q('[data-id=group2] [data-node=ring]')&&q('.gn-links').children.length===3,'boundary ports');
    click('[data-id=group2] .gn-open');
    assert(q('[data-id=group1]')&&!q('[data-id=ring]').hidden,'inside');
    edit('ring-count',12);assert(paths()===12,'child edit');
    action('manage');name().value='全体の花';action('makeGroup');
    assert(q('[aria-current=page][data-scope=group2]').textContent==='全体の花','renamed');
    action('manage');action('ungroup');
    assert(!q('[data-id=group2]')&&q('[data-id=group1]'),'children promoted');
    action('undo');assert(q('[data-id=group2]'),'undo ungroup');
    action('redo');assert(!q('[data-id=group2]'),'redo ungroup');
    action('undo');action('flat');
    assert(!q('[data-id=petal]').hidden&&!q('[data-id=group2]'),'flat view');
    action('flat');
    click('[data-id=group2] [data-node=petal]');click('[data-id=end] [data-input=geometry]');
    assert(paths()===1,'wire from collapsed output');
    action('undo');assert(paths()===12,'undo rewiring');
    action('apply');await tick();
    const saved=graph();
    assert(saved.groups[1].members.includes('group1')&&saved.groups[1].title==='全体の花','saved metadata');
    w.DrawingDocument.open(w.DrawingDocument.serialize());
    w.selectTool.selectObject(output());w.toolPropertiesPanel.updatePanel();click('[data-edit-nodes]');
    click('[data-id=group2] .gn-open');click('[data-id=group1] .gn-open');
    assert(paths()===12&&!q('[data-id=petal]').hidden&&q('.gn-path [data-scope=group2]'),'reopened hierarchy');
    click('[data-id=petal] .gn-handle');
    action('copy');assert(q('[data-id=n1]')&&!q('[data-id=n1]').hidden,'copy stays inside');
    action('delete');click('[data-scope=""]');
    assert(q('[data-id=group2]')&&paths()===12,'root');
    action('cancel');
  });
  await check('Group navigation and moves support the generic drawing and cross-boundary edits',async()=>{
    await start();click('#nodes-btn');preset('blueInk');
    click('[data-id=faceGroup] .gn-open');
    for(const id of ['eyesGroup','noseGroup','mouthGroup'])assert(q('[data-id='+id+'] .gn-open'),id);
    action('groups');click('.gn-group-list [value=noseGroup]');
    q('.gn-move select').value='noseGroup';action('moveItems');
    assert(q('.gn-group-panel output').textContent.includes('自分自身'),'blocked self nesting');
    q('.gn-move select').value='mouthGroup';action('moveItems');
    assert(q('[data-scope=mouthGroup]')&&q('[data-id=noseGroup]'),'moved group');
    action('undo');
    const jump=q('#gn-jump');jump.value='irisGroup';jump.dispatchEvent(new w.Event('change'));
    assert(!q('[data-id=iris]').hidden&&q('.gn-path [data-scope=eyesGroup]'),'jump to nested group');
    action('flat');
    const visible=[...doc.querySelectorAll('.gn-card:not([hidden])')];
    assert(visible.length===64&&new Set(visible.map(el=>el.style.left+','+el.style.top)).size===64,'flat view has independent positions');
    action('flat');assert(q('[data-scope=irisGroup]'),'return');
    action('cancel');
  });
  await check('Ordinary curves drive a complete drawing and their handles commit a single undo step',async()=>{
    await start();click('#nodes-btn');preset('blueInk');
    assert(!q('[data-type=portrait]')&&!q('[data-type=eyes]')&&q('[data-type=curveFace]'),'generic graph');
    assert(doc.querySelectorAll('.gn-paper clipPath').length===2,'both clipped eyes');
    const jump=q('#gn-jump');jump.value='outline';jump.dispatchEvent(new w.Event('change'));
    action('pins');
    const svg=q('.gn-paper svg'),pin=q('.gn-handles circle[data-handle="2"]');
    const before=pin.getAttribute('cx'),r=pin.getBoundingClientRect();
    function pointer(target,name,x){target.dispatchEvent(new w.PointerEvent(name,{pointerId:137,button:0,clientX:x,clientY:r.y+r.height/2,bubbles:true}));}
    const x=r.x+r.width/2;pointer(pin,'pointerdown',x);pointer(svg,'pointermove',x+16);pointer(svg,'pointerup',x+16);
    assert(q('.gn-handles circle[data-handle="2"]').getAttribute('cx')!==before,'point moved');
    action('undo');
    assert(q('.gn-handles circle[data-handle="2"]').getAttribute('cx')===before,'point restored');
    action('apply');await tick();
    assert(!output().querySelector('image,.gn-handles')&&output().querySelectorAll(':scope > path').length===263,'clean export');
  });
  await check('Evening portrait controls, nested groups and paths survive SVG reopening',async()=>{
    await start();click('#nodes-btn');preset('portrait2');
    assert(q('[data-id=hairGroup] .gn-open')&&q('[data-id=faceGroup] .gn-open'),'portrait groups');
    edit('look-value',-6);edit('amber-ink','#24aea7');
    action('undo');assert(q('#gn-val-amber-ink').value==='#dd601a','undo color');
    action('redo');assert(q('#gn-val-amber-ink').value==='#24aea7','redo color');
    click('[data-id=faceGroup] .gn-open');click('[data-id=eyesGroup] .gn-open');
    click('[data-id=irisGroup] .gn-open');assert(!q('[data-id=pupils]').hidden,'deep edit');
    action('apply');await tick();
    w.DrawingDocument.open(w.DrawingDocument.serialize());
    const n=id=>graph().nodes.find(n=>n.id===id);
    assert(!output().querySelector('image')&&output().querySelector('path'),'vector art');
    assert(n('look').values.value===-6&&n('amber').values.ink==='#24aea7','controls saved');
    assert(n('irises').inputs.middle==='amber'&&n('gaze').inputs.dx==='look','wires saved');
  });
  await check('Alchan trace and Evening stay distinct, with tone controls and nested curves in the exported SVG',async()=>{
    await start();click('#nodes-btn');
    const option=id=>q('#gn-examples option[value="'+id+'"]').textContent;
    assert(option('portrait2').includes('夕風')&&option('portrait2v2').includes('アルちゃん'),'versions');
    preset('portrait2');assert(q('#gn-val-red-ink'),'v1 scarf');
    preset('portrait2v2');assert(!q('#gn-val-red-ink')&&q('#gn-val-screen-value'),'v2 hatching');
    edit('screen-value',0);action('undo');assert(q('#gn-val-screen-value').value==='26','restore hatching');
    action('redo');edit('look-value',-5);
    click('[data-id=hairGroup] .gn-open');click('[data-id=toneGroup] .gn-open');
    assert(!q('[data-id=toneAreas]').hidden,'hatching contours');
    action('apply');await tick();
    const saved=w.DrawingDocument.serialize();w.DrawingDocument.open(saved);
    const n=id=>graph().nodes.find(n=>n.id===id);
    assert(!output().querySelector('image')&&output().querySelector('mask'),'plain SVG with eyelid mask');
    assert(n('screen').values.value===0&&n('look').values.value===-5,'restored edits');
    assert(n('cap').strokes.length&&n('filaments').inputs.light==='sun','editable curves and light');
  });
  await check('Playback bar seeks, stops at the end and disappears on static drawings',async()=>{
    await start();click('#nodes-btn');
    const bar=q('.gn-time'),range=bar.querySelector('input[type=range]');
    assert(bar.hidden,'static graph');
    preset('timeDemo');click('[data-time=home]');
    assert(!bar.hidden&&q('[data-time=mic]').hidden,'time without microphone');
    const initial=q('.gn-paper [transform]').getAttribute('transform');
    range.value=.75;range.dispatchEvent(new w.Event('input',{bubbles:true}));
    assert(initial!==q('.gn-paper [transform]').getAttribute('transform'),'scrubbed transform');
    click('.gn-time input[type=checkbox]');
    const length=q('.gn-time input[type=number]');
    length.value=.1;length.dispatchEvent(new w.Event('change'));
    click('[data-time=play]');
    for(let i=0;i<60&&q('[data-time=play]').getAttribute('aria-pressed')==='true';i++)await paint();
    assert(+range.value===.1&&q('[data-time=play]').getAttribute('aria-pressed')==='false','one shot');
    preset('portrait2v2');
    assert(bar.hidden&&!q('#geometry-nodes').classList.contains('gn-has-time'),'static layout');
    action('cancel');
  });
  await check('Motion study has editable keys, snapshots the selected frame and keeps the graph playable',async()=>{
    await start();click('#nodes-btn');preset('portrait2v3');
    const seek=t=>{
      const el=q('.gn-time [type=range]');el.value=t;
      el.dispatchEvent(new w.Event('input',{bubbles:true}));
    };
    seek(1.41);
    assert(q('.gn-paper mask')&&q('.gn-paper [opacity="0"]')&&!q('.gn-paper image'),'masked eyelids');
    assert(q('[data-time=mic]').getAttribute('aria-pressed')==='false','microphone off');
    click('[data-time=stage]');assert(q('#geometry-nodes').classList.contains('gn-on-stage'),'stage');
    click('[data-time=clean]');assert(!q('.gn-time').offsetHeight,'no controls');
    click('.gn-paper');assert(q('.gn-time').offsetHeight,'restore controls');
    click('[data-time=stage]');seek(.735);
    click('[data-id=speech] .gn-open');click('[data-id=phrase] .gn-key-edit');
    const d=q('.gn-keys'),count=()=>d.querySelectorAll('.gn-track > div').length;
    const size=count();d.querySelector('footer button').click();
    assert(count()===size+1,'insert');
    const second=d.querySelector('.gn-track > div:nth-child(2) input');
    const old=second.value;
    second.value=0;second.dispatchEvent(new w.Event('input'));
    assert(d.querySelector('[type=submit]').disabled,'reject equal times');
    second.value=old;second.dispatchEvent(new w.Event('input'));d.querySelector('[type=submit]').click();
    await tick();
    action('undo');action('redo');seek(.8);
    action('apply');await tick();
    const svg=w.DrawingDocument.serialize();w.DrawingDocument.open(svg);
    const g=graph();
    assert(g.timeline.time===.8&&g.timeline.loop&&g.timeline.duration===12,'time saved');
    assert(g.nodes.find(n=>n.id==='phrase').samples.length===2*(size+1),'key history');
    assert(!output().querySelector('image,animate,script')&&output().querySelector('mask'),'static SVG');
  });
  await check('Boxing shares joint artwork, updates matrices and reopens at the selected punch',async()=>{
    await start();click('#nodes-btn');preset('boxing');
    const seek=t=>{
      const slider=q('.gn-time [type=range]');slider.value=t;
      slider.dispatchEvent(new w.Event('input',{bubbles:true}));
    };
    seek(0);
    const pose=()=>[...doc.querySelectorAll('.gn-paper g[transform]')].map(el=>el.getAttribute('transform')).join('');
    const rest=pose();seek(1.1);const jab=pose();seek(2.44);
    assert(rest!==jab&&jab!==pose()&&paths()>0,'three poses');
    click('[data-id=rearArmGroup] .gn-open');
    assert(!q('[data-id=rearArm]').hidden,'joint is editable');
    action('apply');await tick();
    w.DrawingDocument.open(w.DrawingDocument.serialize());
    assert(graph().timeline.time===2.44&&!output().querySelector('image,script'),'vector frame');
    assert(graph().nodes.filter(n=>n.type==='twoLink').length===4,'four chains');
  });
  await check('One light drives both ink and surface, while pressure stays independently editable',async()=>{
    await start();click('#nodes-btn');preset('relitPortrait');
    const paths=()=>[...doc.querySelectorAll('.gn-paper path')].map(p=>p.getAttribute('d')).join('');
    const before=paths();
    edit('sun-azimuth',-139);assert(paths()&&paths()!==before,'relit portrait');
    action('undo');assert(paths()===before,'lighting undo');
    preset('relitInk');
    const original=paths();
    edit('spot-x',600);assert(paths()!==original,'point light');
    click('[data-id=left] .gn-edit-samples');
    const field=q('.gn-samples[open] input');field.value=11;field.dispatchEvent(new w.Event('input'));
    click('.gn-samples[open] [type=submit]');action('apply');await tick();
    w.DrawingDocument.open(w.DrawingDocument.serialize());
    const n=id=>graph().nodes.find(n=>n.id===id);
    assert(n('lit').inputs.light==='spot'&&n('left').samples[0]===11&&n('spot').values.x===600,'stored inputs');
  });
  await check('Paint recovery compares the rendered SVG, toggles passes, edits a coat and reopens',async()=>{
    await start();click('#nodes-btn');action('trace');
    const trace=q('.gn-trace'),get=key=>trace.querySelector('[name='+key+']');
    get('mode').value='paint';get('mode').dispatchEvent(new w.Event('change'));
    get('materials').value='1';get('gradient').checked=false;
    assert(get('colors').disabled&&get('depth').disabled===false,'paint options');
    const image=doc.createElement('canvas');image.width=120;image.height=72;
    const c=image.getContext('2d');c.fillStyle='#5080b0';c.fillRect(0,0,120,72);
    c.fillStyle='#284058';c.fillRect(0,12,24,48);c.fillStyle='#c9e2fb';c.fillRect(78,11,32,28);
    const dt=new w.DataTransfer(),blob=await new Promise(done=>image.toBlob(done));
    dt.items.add(new w.File([blob],'paint.png',{type:'image/png'}));
    const file=trace.querySelector('input[type=file]');file.files=dt.files;file.dispatchEvent(new w.Event('change'));
    const submit=trace.querySelector('[type=submit]');
    const idle=async()=>{for(let i=0;i<450&&submit.disabled;i++)await new Promise(r=>setTimeout(r,20));};
    await idle();submit.click();await idle();
    const summary=()=>trace.querySelector('output').textContent;
    assert(!trace.querySelector('.gn-proof').hidden&&summary().includes('RGB平均絶対誤差'),summary());
    get('split').value=0;get('split').dispatchEvent(new w.Event('input'));
    get('shadow').click();await idle();assert(summary().includes('影 0'),'exclude shadows');
    get('shadow').click();await idle();assert(summary().includes('影 1')&&summary().includes('光 1'),'restore');
    submit.click();await tick();
    const select=q('.gn-material');assert(select.options.length===3,'three passes');
    select.selectedIndex=1;select.dispatchEvent(new w.Event('change'));
    const amount=q('.gn-regions input[id$="-amount"]');
    amount.value=48;amount.dispatchEvent(new w.Event('change'));
    action('apply');await tick();w.DrawingDocument.open(w.DrawingDocument.serialize());
    assert(!output().querySelector('image')&&graph().groups.length===1,'editable material');
    assert(graph().nodes.some(n=>n.type==='blendLayers'&&n.values.amount===48),'saved opacity');
    w.selectTool.selectObject(output());w.toolPropertiesPanel.updatePanel();click('[data-edit-nodes]');
    assert(q('.gn-material').options.length===3,'restored pass picker');action('cancel');
  });
  await check('Moving a shared light recomputes shadows and highlights and restores the saved light',async()=>{
    await start();click('#nodes-btn');preset('litStudio');
    const contours=()=>[...doc.querySelectorAll('.gn-paper path')].map(s=>s.getAttribute('d')).join(' ');
    const initial=contours();
    assert(initial&&q('[data-id=sun] [data-output=light]'),'sun socket');
    edit('sun-azimuth',-40);
    const changed=contours();
    assert(changed&&initial!==changed,'light moved');
    action('undo');assert(contours()===initial,'undo shared light');
    action('redo');assert(contours()===changed,'redo shared light');
    action('apply');await tick();
    w.DrawingDocument.open(w.DrawingDocument.serialize());
    assert(graph().nodes.find(n=>n.id==='sun').values.azimuth===-40,'light restored');
    w.selectTool.selectObject(output());w.toolPropertiesPanel.updatePanel();click('[data-edit-nodes]');
    assert(contours()===changed,'recomputed vectors');
    action('cancel');
  });
  await check('Stroke tracing imports editable pressure curves without retaining an image',async()=>{
    await start();click('#nodes-btn');action('trace');
    const trace=q('.gn-trace'),mode=trace.querySelector('[name=mode]');
    mode.value='strokes';mode.dispatchEvent(new w.Event('change'));
    const image=doc.createElement('canvas');image.width=80;image.height=64;
    image.getContext('2d').fillRect(4,20,72,7);
    const blob=await new Promise(done=>image.toBlob(done));
    const dt=new w.DataTransfer();dt.items.add(new w.File([blob],'ink.png',{type:'image/png'}));
    const input=trace.querySelector('input[type=file]');
    input.files=dt.files;input.dispatchEvent(new w.Event('change'));
    const submit=trace.querySelector('[type=submit]');
    const idle=async()=>{for(let i=0;i<400&&submit.disabled;i++)await new Promise(r=>setTimeout(r,20));};
    await idle();submit.click();await idle();
    assert(!trace.querySelector('.gn-branches').hidden&&submit.textContent.includes('筆圧 1本'),'branch preview');
    submit.click();await tick();
    assert(!trace.open&&paths(),'converted');
    click('[data-id=branch1] .gn-open');
    const drawn=()=>q('.gn-paper path').getAttribute('d');
    const before=drawn();
    click('[data-id=branch1left] .gn-edit-samples');
    const field=q('.gn-samples[open] input');
    field.value=65;field.dispatchEvent(new w.Event('input'));
    click('.gn-samples[open] [type=submit]');
    assert(drawn()!==before,'pressure preview');
    action('undo');assert(drawn()===before,'undo sample');action('redo');
    action('apply');await tick();
    w.DrawingDocument.open(w.DrawingDocument.serialize());
    assert(!output().querySelector('image')&&graph().groups.length===1,'standalone SVG');
    assert(graph().nodes.find(n=>n.id==='branch1left').samples[0]===65,'pressure restored');
  });
  await check('Image import traces colors locally, preserves holes, edits the source and reopens the saved graph',async()=>{
    await start();click('#nodes-btn');action('trace');
    const trace=q('.gn-trace'),image=doc.createElement('canvas');
    image.width=80;image.height=64;
    const ctx=image.getContext('2d');ctx.fillStyle='#1133cc';ctx.fillRect(0,0,80,64);ctx.clearRect(10,15,15,13);
    ctx.fillStyle='#ee9966';ctx.fillRect(35,5,32,52);
    const blob=await new Promise(done=>image.toBlob(done));
    const dt=new w.DataTransfer();dt.items.add(new w.File([blob],'test.png',{type:'image/png'}));
    const input=trace.querySelector('input[type=file]');
    input.files=dt.files;input.dispatchEvent(new w.Event('change'));
    const button=trace.querySelector('button[type=submit]');
    for(let i=0;i<250&&button.disabled;i++)await new Promise(r=>setTimeout(r,20));
    assert(!button.disabled,'bitmap loaded');
    button.click();
    for(let i=0;i<400&&trace.open&&button.disabled;i++)await new Promise(r=>setTimeout(r,20));
    assert(!trace.open,trace.querySelector('output').textContent);
    assert(doc.querySelectorAll('.gn-swatches button').length===2,'two colors');
    const ink=q('#gn-region-ink');ink.value='#008877';ink.dispatchEvent(new w.Event('change'));
    action('apply');await tick();
    w.DrawingDocument.open(w.DrawingDocument.serialize());
    assert(output().querySelector('path[fill="#008877"][fill-rule=evenodd]'),'color and winding rule');
    assert(!output().querySelector('image')&&graph().nodes[0].loops.length===3,'all holes and no bitmap');
    w.selectTool.selectObject(output());w.toolPropertiesPanel.updatePanel();click('[data-edit-nodes]');
    assert(q('#gn-region-ink').value==='#008877','saved ink');action('cancel');
  });
}
