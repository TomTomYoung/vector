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
}
