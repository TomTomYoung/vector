export async function checkGeometryExtensions({check,assert,w,doc,canvas,fixture,tick,paint,pointer,localScreen,
    createWorkbench,addEditableSpline,branchSimplificationInput,splineAction,splineField}){
  const byId=id=>doc.getElementById(id);
  const select=el=>{w.selectTool.selectObject(el);w.toolPropertiesPanel.updatePanel();};
  const action=name=>doc.querySelector('[data-constraint-action="'+name+'"]').click();
  const section=key=>doc.querySelector('[data-geometry-editor="'+key+'"]');
  const field=(label,value,event='change')=>{
    const el=section('constraints').querySelector('[aria-label="'+label+'"]');
    el.value=value;el.dispatchEvent(new w.Event(event));
  };
  const add=kind=>{field('拘束の種類',kind);action('add');};
  await check('Dimension drag, numeric edits, SVG persistence and undo share the same graph',async()=>{
    fixture('<polyline id="sketch" points="30,40 70,40 90,60" fill="none" stroke="navy" transform="translate(8 7)"/>');
    await tick();w.undoStack.length=0;
    const line=byId('sketch');select(line);action('begin');add('fixed');add('distance');
    const editor=w.toolPropertiesPanel.constraintEditor;
    const handle=canvas.querySelector('[data-dimension-control-index="1"]');
    pointer('pointerdown',handle,localScreen(line,{x:70,y:40}));
    pointer('pointermove',doc,localScreen(line,{x:30,y:110}));await paint();
    pointer('pointerup',doc,localScreen(line,{x:30,y:110}));
    assert(Math.abs(editor.controlPoints()[1].y-80)<1e-4,'drag projects to the fixed radius');
    assert(line.points[1].x===70&&!w.DrawingDocument.serialize().includes('data-vector-preview'),'only a draft');
    field('距離 1',50,'input');action('apply');await tick();
    assert(Math.abs(line.points[1].y-90)<1e-4&&line.points[0].y===40,'changed distance');
    assert(w.undoStack.length===1,'one edit');w.undo();
    assert(!byId('sketch').hasAttribute('data-vector-constraints'),'undo');
    w.redo();w.DrawingDocument.open(w.DrawingDocument.serialize());const saved=byId('sketch');select(saved);action('begin');
    assert(editor.draft.graph.constraints[0].value===50&&editor.draft.graph.fixed[0]===0,'reopened');
    action('cancel');
    w.toolManager.tools.polyline.setPolylinePoints(saved,[{x:90,y:40},{x:150,y:40},{x:90,y:60}]);
    assert(saved.points[0].x===30&&Math.abs(saved.points[1].x-80)<1e-4,'ordinary numeric editor enforces graph');
  });
  await check('Unsatisfied dimensions cannot commit and Escape discards the draft',async()=>{
    fixture('<line id="test-line" x1="10" y1="10" x2="50" y2="10" stroke="blue"/>');await tick();
    const el=byId('test-line');select(el);action('begin');add('distance');add('distance');field('距離 2',55,'input');
    assert(doc.querySelector('[data-constraint-action="apply"]').disabled&&section('constraints').textContent.includes('残差'),'conflict');
    doc.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
    assert(!el.hasAttribute('data-vector-constraints')&&!canvas.querySelector('[data-dimension-control-index]'),'cancelled');
  });
  await check('Mesh Worker blocks unmet targets, commits a wireframe once and reopens with the source boundary',async()=>{
    fixture('<rect id="plate" x="30" y="30" width="80" height="80" fill="navy" transform="rotate(6)"/>');await tick();
    const plate=byId('plate');select(plate);
    const editor=w.toolPropertiesPanel.meshEditor;
    const run=async n=>{
      editor.fields.maxSteiner.value=n;section('mesh').querySelector('button').click();
      for(let i=0;i<300&&editor.worker;i++)await new Promise(r=>setTimeout(r,15));
      assert(editor.result,'worker '+editor.message);
    };
    await run(0);assert(editor.applyButton.disabled&&editor.message.includes('未達'),'incomplete');
    await run(64);assert(editor.result.complete&&!editor.applyButton.disabled,'complete');
    assert(!w.DrawingDocument.serialize().includes('data-vector-preview'),'no UI in SVG');
    editor.applyButton.click();await tick();
    const path=canvas.querySelector('path[data-vector-quality-mesh]');
    assert(path&&path.getAttribute('transform')==='rotate(6)'&&plate.isConnected,'new wireframe');
    assert(JSON.parse(path.getAttribute('data-vector-quality-mesh')).triangles.length>=16,'saved cells');
    w.undo();assert(!canvas.querySelector('path[data-vector-quality-mesh]'),'undo mesh');w.redo();
    w.DrawingDocument.open(w.DrawingDocument.serialize());select(canvas.querySelector('path[data-vector-quality-mesh]'));
    assert(editor.input.points.length===4,'original geometry');
    editor.fields.maxArea.value=200;await run(64);editor.applyButton.click();
    assert(canvas.querySelectorAll('[data-vector-quality-mesh]').length===1,'regenerate in place');
  });
  await check('NURBS reference compares one finite branch, persists and rejects excessive edits',async()=>{
    fixture();await tick();const curve=addEditableSpline('nurbsCurve',branchSimplificationInput());
    select(curve);splineAction('begin');splineField('基準曲線の比較範囲','1','change');
    splineField('基準曲線からの許容差','0.05');splineAction('set-reference');splineAction('apply');await tick();
    const saved=JSON.parse(curve.getAttribute('data-vector-spline'));
    assert(saved.referenceBudget?.branchIndex===1&&saved.referenceBudget.version===2,'saved scope');
    w.DrawingDocument.open(w.DrawingDocument.serialize());const restored=byId('editable-spline');select(restored);splineAction('begin');
    const editor=w.toolPropertiesPanel.splineEditor;
    const text=editor.draft.pointsText.split('\n');text[text.length-1]='95, 30';
    splineField('編集する制御点（1行に x, y）',text.join('\n'));splineAction('preview');
    assert(editor.preview,'other branch can move');text[0]='180, 60';
    splineField('編集する制御点（1行に x, y）',text.join('\n'));splineAction('apply');
    assert(editor.message.includes('超え')&&editor.draft&&JSON.parse(restored.getAttribute('data-vector-spline')).model.points[0].x===45,'reject');
    splineAction('cancel');
  });
  await check('Workbench workers return exact rationals, mesh metrics and a branch bound',async()=>{
    const page=await createWorkbench();
    try{
      for(const [name,verify] of [
        ['exactSegmentContact',v=>v.point.x==='1/3'],['exactConvexIntersection',v=>v.kind==='polygon'&&v.area.includes('/')],
        ['qualityMesh',v=>v.complete&&v.maxArea<=1],['compareSplineBranch',v=>v.branch.index===1&&v.errorBound===.1]
      ]){page.choose('tool',name);assert(verify(JSON.parse(await page.run())),name);}
    }finally{await page.close();}
  });
  await check('Two selected SVG lines expose a rational intersection after coordinate conversion',async()=>{
    fixture('<line x1="0" y1="0" x2="1" y2="1" stroke="blue" id="a"/><line x1="0" y1="1" x2="1" y2="-1" stroke="black" id="b"/>');
    await tick();select(byId('a'));w.selectTool.selectObject(byId('b'),true);w.toolPropertiesPanel.updatePanel();
    const button=doc.querySelector('[data-exact-pair]');button.click();
    assert(button.nextElementSibling.textContent.includes('(1/3, 1/3)'),'exact fractions in editor');
  });
  await check('The fitted sheet and zoom controls preserve exact transformed line coordinates',async()=>{
    fixture('<line transform="translate(10 20) scale(2)" x1="0" y1="0" x2="1" y2="1" stroke="blue" id="a"/>'+
      '<line x1="10" y1="22" x2="12" y2="18" stroke="black" id="b"/>');
    await tick();select(byId('a'));w.selectTool.selectObject(byId('b'),true);w.toolPropertiesPanel.updatePanel();
    for(const id of ['fit-view','zoom-out-btn','zoom-in-btn','fit-view']){
      doc.getElementById(id).click();await paint();
      const button=doc.querySelector('[data-exact-pair]');button.click();
      assert(button.nextElementSibling.textContent==='交点 (32/3, 62/3)',id+': '+button.nextElementSibling.textContent);
    }
    assert(byId('a').transform.baseVal.numberOfItems===2,'reading transforms leaves SVG intact');
  });
  await check('Draft GPU renderer tracks the cursor, falls back to SVG and commits an editable native curve',async()=>{
    fixture();await tick();
    doc.getElementById('quadraticBezier-tool').click();
    const tool=w.toolManager.activeTool, gpu=doc.querySelector('[aria-label="作図中のGPU描画"]');
    gpu.click();
    const mouse=(type,x,y)=>{
      const screen=localScreen(canvas,{x,y});
      canvas.dispatchEvent(new w.MouseEvent(type,{clientX:screen.x,clientY:screen.y,button:0,bubbles:true}));
    };
    const click=(x,y)=>{mouse('mousedown',x,y);mouse('mouseup',x,y);};
    click(60,140);click(120,40);mouse('mousemove',220,120);await paint();
    const overlay=tool.gpuView?.overlay;
    if(overlay)assert(tool.previewElement.style.visibility==='hidden','GPU owns the visible draft');
    else assert(tool.previewElement.style.visibility!=='hidden'&&!new URL(location.href).searchParams.has('requireGpu'),'fallback');
    const first=tool.gpuView?.previous;
    mouse('mousemove',210,150);await paint();
    if(overlay)assert(tool.gpuView.previous!==first,'cursor tracked');
    click(210,150);await tick();
    assert(!canvas.querySelector('foreignObject')&&canvas.querySelector('path[data-quadratic-bezier-tool]')?.getAttribute('d').includes('Q'),'native commit');
    doc.querySelector('[aria-label="作図中のGPU描画"]').click();
  });
  await check('WebGL draws quadratic and cubic spans or preserves SVG when unavailable',async()=>{
    const d='M40 70 Q80 10 120 70 C140 50 180 90 200 70';
    fixture('<path id="gpu-path" d="'+d+'" stroke="#123" fill="none"/>');await tick();
    const path=byId('gpu-path');select(path);
    const view=w.toolPropertiesPanel.gpuView;
    section('gpu').querySelector('button').click();await paint();
    if(view.overlay){
      const gl=view.surface.getContext('webgl2');
      const pixels=new Uint8Array(view.surface.width*view.surface.height*4);
      gl.readPixels(0,0,view.surface.width,view.surface.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      assert(pixels.some((v,i)=>i%4===3&&v>120),'visible GPU fragments');
      assert(!w.DrawingDocument.serialize().includes('foreignObject'),'surface not saved');
      const old=view.previous;path.setAttribute('transform','translate(15 0)');await paint();await paint();
      assert(view.previous!==old,'matrix update');view.toggle.click();
    }else assert(view.message.includes('WebGL 2 を使用できません')&&!new URL(location.href).searchParams.has('requireGpu'),view.message);
    assert(path.getAttribute('d')===d&&!canvas.querySelector('foreignObject'),'SVG intact');
  });
}
