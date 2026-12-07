class SelectTool extends BaseTool {
  constructor(canvas, toolManager) {
    super(canvas, toolManager);
    this.selectedObject = null;
    this.isDragging = false;
    this.isRotating = false; // isRotizing → isRotating に修正
    this.isResizing = false;
    this.resizeHandle = null;
    this.initialMatrix = null;
    this.initialBBox = null;
    this.fixedPoint = null;
    this.startVector = null;
    this.startPoint = null;
    this.startAngle = 0; // 追加：初期角度
    this.multiInitialMatrices = [];
    this.handleOptions = {
      resize: true,
      rotate: true,
      translate: true,
    };
    this.isMarqueeSelecting = false;
    this.marqueeStart = null;
    this.marqueeRect = null;
    this.selectionPreferences = window.VectorUtils.createSelectionPreferences(toolManager.selectionPreferenceOptions);
    this.selectionOptions = this.selectionPreferences.value;
    this.selectionGeometry = (toolManager.selectionGeometryFactory ?? window.VectorUtils.createRenderedSelectionGeometry)({canvas,canSelect:el=>this.canSelect(el)});
    this.selectionMessage = '';
    this.selectionCandidatesPreview = [];
  }

  sanitizeColorValue(value, fallback = "#000000") {
    if (typeof value !== "string") {
      return fallback;
    }

    const trimmed = value.trim();
    if (trimmed.length === 0 || trimmed.toLowerCase() === "none") {
      return fallback;
    }

    const colorPattern = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
    return colorPattern.test(trimmed) ? trimmed : fallback;
  }

  sanitizeNumericValue(value, fallback) {
    const parsed = parseFloat(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  normalizeGeometryForTransform(element) {
    if (!element || !element.tagName) return;

    const tag = element.tagName.toLowerCase();
    if (tag !== "rect") return;

    let x = Number(element.getAttribute("x"));
    let y = Number(element.getAttribute("y"));

    if (!Number.isFinite(x)) x = 0;
    if (!Number.isFinite(y)) y = 0;

    if (x === 0 && y === 0) return;

    const translation = new DOMMatrix().translate(x, y);
    const transformAttr = element.getAttribute("transform");
    const baseMatrix = transformAttr
      ? new DOMMatrix(transformAttr)
      : new DOMMatrix();
    const combined = baseMatrix.multiply(translation);

    element.setAttribute("x", 0);
    element.setAttribute("y", 0);
    element.setAttribute("transform", combined.toString());
  }

  getTitle() {
    return "選択";
  }

  getInstructions() {
    return [
      "左クリック: オブジェクトを選択",
      "Shift/Ctrl+左クリック: 複数選択",
      "ドラッグ: 選択オブジェクトを移動",
      "中心ハンドルドラッグ: 平行移動",
      "ハンドルをドラッグ: サイズ変更",
      "回転ハンドルをドラッグ: 回転",
      "空白ドラッグ: 指定形状で範囲選択。Shift/Ctrlで選択を反転",
      "円: 開始点が中心。直線: 交差した対象。なげなわ: 離すと閉じる",
      "Esc: 範囲選択を取り消す",
      "Delete: 選択削除",
      "Ctrl+C/V/X: コピー/貼り付け/切り取り",
      "Ctrl+A: すべて選択",
    ];
  }

  getToolProperties() {
    return [
      {type:'number',label:'クリック選択半径（画面px）',value:this.selectionOptions.radius,min:0,max:100,step:0.5,
        onChange:value=>this.setSelectionOptions({radius:value})},
      {type:'select',label:'ドラッグ選択の形状',value:this.selectionOptions.shape,
        options:[{value:'rectangle',label:'矩形'},{value:'circle',label:'円（開始点が中心）'},{value:'line',label:'直線（交差選択）'},{value:'lasso',label:'なげなわ'}],
        onChange:value=>this.setSelectionOptions({shape:value})},
      {type:'select',label:'ドラッグ選択の判定',value:this.selectionOptions.shape==='line'?'touch':this.selectionOptions.match,
        disabled:this.selectionOptions.shape==='line',
        options:[{value:'contain',label:'完全に内包した対象'},{value:'touch',label:'触れた対象（内包も含む）'}],
        onChange:value=>this.setSelectionOptions({match:value})},
      {type:'custom',label:'選択判定の実装',render:container=>{
        const description=document.createElement('p');description.textContent=this.selectionGeometry.algorithm;
        const note=document.createElement('p');note.textContent='半径0は直接ヒットのみ。境界付近は約0.5pxの差が生じる場合があります。';
        const link=document.createElement('a');link.href='doc/selection.md';link.textContent='対応形状・計算方法・参照資料';link.target='_blank';link.rel='noopener';
        const status=document.createElement('p');status.dataset.selectionStatus='';status.setAttribute('role','status');status.textContent=this.selectionMessage||this.selectionPreferences.state.message;
        container.append(description,note,link,status);
      }},
      {
        type: "checkbox",
        label: "リサイズハンドル",
        checkLabel: "表示する",
        value: this.handleOptions.resize,
        onChange: (checked) => {
          this.handleOptions.resize = checked;
          this.refreshHandles();
        },
      },
      {
        type: "checkbox",
        label: "回転ハンドル",
        checkLabel: "表示する",
        value: this.handleOptions.rotate,
        onChange: (checked) => {
          this.handleOptions.rotate = checked;
          this.refreshHandles();
        },
      },
      {
        type: "checkbox",
        label: "中心ハンドル",
        checkLabel: "表示する",
        value: this.handleOptions.translate,
        onChange: (checked) => {
          this.handleOptions.translate = checked;
          this.refreshHandles();
        },
      },
      {
        type: "custom",
        label: "オブジェクトプロパティ",
        render: (container) => this.renderSelectedObjectStyles(container),
      },
    ];
  }

  updatePanel() {
    if (window.toolPropertiesPanel) {
      window.toolPropertiesPanel.updatePanel();
    }
  }

  refreshHandles() {
    if (this.selectedObject) {
      this.addControlPoints();
    }
  }

  activate() {
    super.activate();
    this.canvas.style.cursor = "default";
  }

  deactivate() {
    this.isDragging = this.isResizing = this.isRotating = false; // isRotizing → isRotating
    this.cancelMarqueeSelection();
    super.deactivate();
  }

  deselectObject(trigger = "deselect") {
    this.cancelMarqueeSelection();
    const selections = Array.isArray(window.selectedObjects)
      ? window.selectedObjects
      : [];
    const hasSelection = !!this.selectedObject || selections.length > 0;

    if (!hasSelection) return;
    // 全ての選択されたオブジェクトから点線を削除
    selections.forEach((obj) =>
      obj.removeAttribute("data-vector-selected")
    );
    this.removeControlPoints();
    this.selectedObject = null;
    window.selectedObject = null;
    window.selectedObjects = [];
    this.cancelMarqueeSelection();

    if (
      this.toolManager &&
      typeof this.toolManager.restorePreviousTool === "function"
    ) {
      this.toolManager.restorePreviousTool(trigger);
    }
  }

  // 選択されたオブジェクトを削除
  deleteSelectedObjects() {
    if (window.selectedObjects.length === 0) return;

    // 状態を保存
    this.saveState();

    // 選択された全てのオブジェクトを削除
    window.selectedObjects.forEach((obj) => {
      if (obj.parentNode) {
        obj.parentNode.removeChild(obj);
      }
    });

    // コントロールポイントを削除
    this.removeControlPoints();

    // 選択状態をクリア
    this.selectedObject = null;
    window.selectedObject = null;
    window.selectedObjects = [];

    if (
      this.toolManager &&
      typeof this.toolManager.restorePreviousTool === "function"
    ) {
      this.toolManager.restorePreviousTool("deselect");
    }
  }

  // 選択されたオブジェクトをコピー
  copySelectedObjects() {
    if (window.selectedObjects.length === 0) return;

    // クリップボードをクリア
    window.clipboard = [];

    // 選択されたオブジェクトをクローン
    window.selectedObjects.forEach((obj) => {
      window.clipboard.push(obj.cloneNode(true));
    });
  }

  // クリップボードのオブジェクトをペースト
  pasteObjects() {
    if (window.clipboard.length === 0) return;

    // 状態を保存
    this.saveState();

    // 既存の選択を解除
    this.deselectObject("internal");

    const pastedObjects = [];

    // クリップボードからオブジェクトをペースト
    window.clipboard.forEach((obj) => {
      const clone = obj.cloneNode(true);
      for (const node of [clone, ...clone.querySelectorAll("*")]) {
        for (const attr of ["data-vector-selected", "data-vector-highlight", "data-vector-indice", "data-rectangle-id",
          "data-line-id", "data-circle-id", "data-vector-corner-draft-id", "data-vector-offset-draft-id", "data-vector-boundary-draft-id", "data-path-id", "data-polyline-id", "data-polygon-id"]) node.removeAttribute(attr);
      }

      // 少しずらして配置（10px右下）
      const currentTransform = clone.getAttribute("transform") || "";
      const offset = new DOMMatrix().translate(10, 10);

      if (currentTransform) {
        const currentMatrix = new DOMMatrix(currentTransform);
        const newMatrix = offset.multiply(currentMatrix);
        clone.setAttribute("transform", newMatrix.toString());
      } else {
        clone.setAttribute("transform", offset.toString());
      }

      // キャンバスに追加
      this.canvas.appendChild(clone);
      pastedObjects.push(clone);
    });

    // ペーストしたオブジェクトを選択
    pastedObjects.forEach((obj, index) => {
      if (index === 0) {
        this.selectObject(obj, false);
      } else {
        this.selectObject(obj, true);
      }
    });

    // クリップボードを更新（連続ペースト用）
    window.clipboard = pastedObjects.map((obj) => obj.cloneNode(true));
  }

  // 選択されたオブジェクトをカット
  cutSelectedObjects() {
    if (window.selectedObjects.length === 0) return;

    // コピーしてから削除
    this.copySelectedObjects();
    this.deleteSelectedObjects();
  }

  // 全てのオブジェクトを選択
  selectAll() {
    // キャンバス内の全ての図形要素を取得
    const allObjects = Array.from(this.canvas.children).filter((el) => this.canSelect(el));

    if (allObjects.length === 0) return;

    // 既存の選択を解除
    this.deselectObject("internal");

    // 全てのオブジェクトを選択
    allObjects.forEach((obj, index) => {
      if (index === 0) {
        this.selectObject(obj, false);
      } else {
        this.selectObject(obj, true);
      }
    });
  }

  // マウスダウン時の処理
  handleMouseDown(event) {
    this.cancelMarqueeSelection();
    super.handleMouseDown(event);
    // まずすべてリセット
    this.isDragging = false;
    this.isResizing = false;
    this.isRotating = false; // isRotizing → isRotating
    this.resizeHandle = null;
    this.currentPoint = this.getSVGPoint(event);
    this.multiInitialMatrices = [];

    // Shift/Ctrlキーの状態を取得
    const isMultiSelect = event.shiftKey || event.ctrlKey;

    // 状態を保存
    this.saveState();

    // リサイズハンドルなら
    if (
      event.target.classList &&
      event.target.classList.contains("control-handle")
    ) {
      this.isResizing = true;
      this.resizeHandle = event.target;
      this.normalizeGeometryForTransform(this.selectedObject);
      this.initialMatrix = this.selectedObject.getCTM() || new DOMMatrix();
      this.initialBBox = this.selectedObject.getBBox();

      // 固定点（ハンドルの対角）を計算
      const cls = this.resizeHandle.classList;
      let opp = { x: 0, y: 0 };
      if (cls.contains("nw")) {
        opp = {
          x: this.initialBBox.x + this.initialBBox.width,
          y: this.initialBBox.y + this.initialBBox.height,
        };
      } else if (cls.contains("ne")) {
        opp = {
          x: this.initialBBox.x,
          y: this.initialBBox.y + this.initialBBox.height,
        };
      } else if (cls.contains("sw")) {
        opp = {
          x: this.initialBBox.x + this.initialBBox.width,
          y: this.initialBBox.y,
        };
      } else {
        // se
        opp = { x: this.initialBBox.x, y: this.initialBBox.y };
      }
      // ローカル→グローバル
      const pt = this.canvas.createSVGPoint();
      pt.x = opp.x;
      pt.y = opp.y;
      this.fixedPoint = pt.matrixTransform(this.selectedObject.getCTM());
      // 開始ベクトル
      this.startVector = {
        x: this.currentPoint.x - this.fixedPoint.x,
        y: this.currentPoint.y - this.fixedPoint.y,
      };
      return;
    }

    if (
      event.target.classList &&
      event.target.classList.contains("translate-handle")
    ) {
      if (window.selectedObjects.length > 1) {
        this.multiInitialMatrices = window.selectedObjects.map(
          (obj) => obj.getCTM() || new DOMMatrix()
        );
      } else if (this.selectedObject) {
        this.initialMatrix = this.selectedObject.getCTM() || new DOMMatrix();
      }
      this.startPoint = { ...this.currentPoint };
      this.captureMoveMatrices();
      this.isDragging = true;
      return;
    }

    // 回転ハンドルなら
    if (
      event.target.classList &&
      event.target.classList.contains("rotate-handle")
    ) {
      this.isRotating = true; // ここも修正
      this.initialMatrix = this.selectedObject.getCTM() || new DOMMatrix();
      // 回転中心はバウンディングボックスの中心
      const bb = this.selectedObject.getBBox();
      const center = { x: bb.x + bb.width / 2, y: bb.y + bb.height / 2 };
      const pt = this.canvas.createSVGPoint();
      pt.x = center.x;
      pt.y = center.y;
      this.fixedPoint = pt.matrixTransform(this.selectedObject.getCTM());
      // 開始角度
      const dx = this.currentPoint.x - this.fixedPoint.x;
      const dy = this.currentPoint.y - this.fixedPoint.y;
      this.startAngle = (Math.atan2(dy, dx) * 180) / Math.PI;
      return;
    }

    const point = {x:event.clientX, y:event.clientY};
    const native = event.target !== this.canvas && this.canSelect(event.target);
    const controller = new AbortController();
    try {
      const nativeTarget = native && this.clickTarget(event.target);
      const trusted = nativeTarget && !this.selectionGeometry.requiresPaintHit?.(event.target) &&
        !this.selectionGeometry.requiresPaintHit?.(nativeTarget);
      // Filter output may cover an ordinary native target well outside the source path.
      // Only a direct painted hit in front can displace that native hit.
      const candidates = this.getSelectionCandidates(false, trusted ? nativeTarget : null);
      const request = {signal:controller.signal};
      const fallback = trusted ? nativeTarget : null;
      let target = fallback;
      if (candidates.length) {
        const items = this.selectionGeometry.snapshot(candidates, request);
        const hit = this.selectionGeometry.pick(items, point, trusted ? 0 : this.selectionOptions.radius, request);
        target = hit?.then ? hit.then(el => el ?? fallback) : hit ?? fallback;
      }
      if (target?.then) {
        const down = {...this.currentPoint};
        this.startMarqueeSelection(point, isMultiSelect, controller);
        this.awaitingPick = true;
        target.then(hit => this.finishPendingPick(controller, hit, down))
          .catch(error => this.selectionFailed(controller, error));
      } else if (target) {
        this.beginObjectDrag(target, isMultiSelect, this.currentPoint);
      } else {
        this.startMarqueeSelection(point, isMultiSelect, controller);
      }
    } catch (error) {
      this.cancelMarqueeSelection();
      controller.abort();
      this.reportSelection(error.message);
    }
  }

  beginObjectDrag(target, additive, down) {
    if (additive || !window.selectedObjects.includes(target)) this.selectObject(target, additive);
    if (!window.selectedObjects.includes(target)) return;
    this.isDragging = true;
    if (window.selectedObjects.length > 1) this.multiInitialMatrices = window.selectedObjects.map(obj=>obj.getCTM()||new DOMMatrix());
    else this.initialMatrix = this.selectedObject.getCTM() || new DOMMatrix();
    this.startPoint = {...down};
    this.captureMoveMatrices();
  }

  finishPendingPick(controller, target, down) {
    if (!this.gestureCurrent(controller)) return;
    this.awaitingPick = false;
    if (!target) {
      if (this.marqueeRegion) this.queryMarqueeSelection();
      return;
    }
    const {marqueeEnd:end, marqueeStart:start, marqueeAdditive:additive, marqueeReleased:released} = this;
    this.cancelMarqueeSelection();
    if (!this.canSelect(target)) return;
    this.beginObjectDrag(target, additive, down);
    if (this.isDragging && (end.x !== start.x || end.y !== start.y)) {
      this.currentPoint = this.getSVGPoint({clientX:end.x, clientY:end.y});
      this.moveObject();
    }
    if (released) this.handleMouseUp();
  }

  handleMouseMove(event) {
    // スーパークラスの処理を呼び出し
    super.handleMouseMove(event);

    // 現在位置を更新
    this.currentPoint = this.getSVGPoint(event);

    if (this.isMarqueeSelecting) {
      if (this.marqueeReleased) return;
      this.updateMarqueeSelection({x:event.clientX,y:event.clientY});
      return;
    }

    if (this.isResizing) {
      this.resizeObject();
      return;
    }
    if (this.isRotating) {
      // isRotizing → isRotating
      this.rotateObject();
      return;
    }
    if (this.isDragging) {
      this.moveObject();
    }
  }

  handleMouseUp(event) {
    if (this.isMarqueeSelecting) {
      if (!this.marqueeReleased) {
        this.marqueeReleased = true;
        this.updateMarqueeSelection({x:event.clientX,y:event.clientY});
      }
      return;
    }

    if (this.isDragging || this.isRotating || this.isResizing) this.saveState();
    this.isDragging = this.isResizing = this.isRotating = false; // isRotizing → isRotating
    this.resizeHandle = null;
    this.multiInitialMatrices = [];
    if (this.selectedObject) this.addControlPoints();
  }

  handleKeyDown(event) {
    if (event.key === "Escape") {
      if (this.isMarqueeSelecting) {this.cancelMarqueeSelection();return;}
      if (this.isDragging || this.isResizing || this.isRotating) {
        this.isDragging = this.isResizing = this.isRotating = false;
        this.resizeHandle = null;
      }

      this.deselectObject("cancel");
    }
  }

  canSelect(el) {
    if (!el || el === this.canvas || !el.getBBox ||
        el.closest(DrawingDocument.helpers + ", defs, metadata, symbol, clipPath, mask, pattern, marker")) return false;
    for (let node = el; node && node !== this.canvas; node = node.parentElement) {
      const id = Number(node.getAttribute("data-layer"));
      const layer = window.layers.find((item) => item.id === id);
      if (layer && (layer.locked || !layer.visible)) return false;
    }
    if(el.localName==='g' && [...el.querySelectorAll('[data-layer]')].some(node=>window.layers.find(layer=>layer.id===Number(node.getAttribute('data-layer')))?.locked))return false;
    const style=getComputedStyle(el);
    if(style.visibility!=='visible')return false;
    for(let node=el;node&&node!==this.canvas;node=node.parentElement) {
      const s=getComputedStyle(node);if(s.display==='none'||Number(s.opacity)===0)return false;
    }
    return true;
  }

  selectionTarget(el) {return el?.closest?.('g[data-vector-pointset]')??el;}

  selectObject(el, addToSelection = false) {
    if (!this.canSelect(el)) return;
    el=this.selectionTarget(el);
    if (!this.canSelect(el)) return;

    const previous = window.selectedObjects;
    const candidates = previous.includes(el) ? previous : [...previous, el];
    const ids = this.run("select", {
      selected: previous.map((_, i) => i), target: candidates.indexOf(el), toggle: addToSelection,
    });
    const next = ids.map(i => candidates[i]);
    previous.forEach(obj => obj.removeAttribute("data-vector-selected"));
    this.removeControlPoints();
    next.forEach(obj => obj.setAttribute("data-vector-selected", ""));
    window.selectedObjects = next;
    this.selectedObject = next.includes(el) ? el : next[0] ?? null;
    window.selectedObject = this.selectedObject;
    if (this.selectedObject) this.addControlPoints();
    if (!addToSelection) this.updatePanel();
  }

  captureMoveMatrices() {
    this.moveInitialMatrices=new Map(window.selectedObjects.map(obj=>[obj,obj.parentElement.getScreenCTM().inverse().multiply(obj.getScreenCTM())]));
  }

  // Pointer deltas are projected into each object's parent frame, including nested groups/viewBox.
  moveObject() {
    if(!this.isDragging||!this.selectedObject||!this.startPoint)return;
    const screen=this.canvas.getScreenCTM();
    for(const obj of window.selectedObjects) {
      const initial=this.moveInitialMatrices?.get(obj);if(!initial)continue;
      const parent=obj.parentElement.getScreenCTM().inverse().multiply(screen);
      const start=new DOMPoint(this.startPoint.x,this.startPoint.y).matrixTransform(parent);
      const end=new DOMPoint(this.currentPoint.x,this.currentPoint.y).matrixTransform(parent);
      const m=new DOMMatrix().translate(end.x-start.x,end.y-start.y).multiply(initial);
      if([m.a,m.b,m.c,m.d,m.e,m.f].every(Number.isFinite))obj.setAttribute('transform',m.toString());
    }
  }

  // 回転処理
  rotateObject() {
    if (!this.isRotating || !this.fixedPoint || !this.selectedObject) return;
    const dx = this.currentPoint.x - this.fixedPoint.x;
    const dy = this.currentPoint.y - this.fixedPoint.y;
    const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    const delta = angle - this.startAngle;
    if (!isFinite(delta)) return;
    const m = new DOMMatrix()
      .translate(this.fixedPoint.x, this.fixedPoint.y)
      .rotate(delta)
      .translate(-this.fixedPoint.x, -this.fixedPoint.y)
      .multiply(this.initialMatrix);
    if (![m.a, m.b, m.c, m.d, m.e, m.f].every(isFinite)) return;
    this.selectedObject.setAttribute("transform", m.toString());
  }

  // リサイズ処理
  resizeObject() {
    if (
      !this.isResizing ||
      !this.fixedPoint ||
      !this.startVector ||
      !this.selectedObject
    )
      return;
    const vx = this.currentPoint.x - this.fixedPoint.x;
    const vy = this.currentPoint.y - this.fixedPoint.y;
    let sx = vx / this.startVector.x;
    let sy = vy / this.startVector.y;

    // スケール値が小さすぎる場合は制限
    if (Math.abs(sx) < 0.1) sx = Math.sign(sx) * 0.1;
    if (Math.abs(sy) < 0.1) sy = Math.sign(sy) * 0.1;

    if (!isFinite(sx) || !isFinite(sy)) return;
    const m = new DOMMatrix()
      .translate(this.fixedPoint.x, this.fixedPoint.y)
      .scale(sx, sy)
      .translate(-this.fixedPoint.x, -this.fixedPoint.y)
      .multiply(this.initialMatrix);
    if (![m.a, m.b, m.c, m.d, m.e, m.f].every(isFinite)) return;
    this.selectedObject.setAttribute("transform", m.toString());
  }

  // SVGPoint を取得
  getSVGPoint(event) {
    return this.toolManager.getMousePosition(event);
  }

  // ローカル座標→グローバル座標
  localToGlobal(pt) {
    const svgPt = this.canvas.createSVGPoint();
    svgPt.x = pt.x;
    svgPt.y = pt.y;
    return svgPt.matrixTransform(this.initialMatrix);
  }

  addControlPoints() {
    if (!this.selectedObject) return;
    this.removeControlPoints();
    const splineEditor=window.toolPropertiesPanel?.splineEditor;
    if(splineEditor?.draft && splineEditor.element===this.selectedObject)return;
    const circleEditor=window.toolPropertiesPanel?.circleEditor;
    if(circleEditor?.draft && circleEditor.element===this.selectedObject)return;
    const chamferEditor=window.toolPropertiesPanel?.chamferEditor;
    if(chamferEditor?.draft && chamferEditor.element===this.selectedObject)return;
    const filletEditor=window.toolPropertiesPanel?.filletEditor;
    if(filletEditor?.draft && filletEditor.element===this.selectedObject)return;
    const pointSetEditor=window.toolPropertiesPanel?.pointSetEditor;
    if(pointSetEditor?.draft && pointSetEditor.element===this.selectedObject)return;
    const arcEditor=window.toolPropertiesPanel?.arcEditor;
    if(arcEditor?.draft && arcEditor.element===this.selectedObject)return;
    const bb = this.selectedObject.getBBox();
    const handles = [
      { x: bb.x, y: bb.y, cls: "nw", cursor: "nwse-resize" },
      { x: bb.x + bb.width, y: bb.y, cls: "ne", cursor: "nesw-resize" },
      { x: bb.x, y: bb.y + bb.height, cls: "sw", cursor: "nesw-resize" },
      {
        x: bb.x + bb.width,
        y: bb.y + bb.height,
        cls: "se",
        cursor: "nwse-resize",
      },
    ];

    // SVG要素の変換を取得
    const ctm = this.selectedObject.getCTM() || new DOMMatrix();

    // ハンドルを追加（変換を適用）
    if (this.handleOptions.resize) {
      handles.forEach((h) => {
        // ローカル座標→グローバル座標に変換
        const pt = this.canvas.createSVGPoint();
        pt.x = h.x;
        pt.y = h.y;
        const transformed = pt.matrixTransform(ctm);

        const r = document.createElementNS(this.svgNS, "rect");
        r.setAttribute("x", transformed.x - 4);
        r.setAttribute("y", transformed.y - 4);
        r.setAttribute("width", 8);
        r.setAttribute("height", 8);
        r.setAttribute("fill", "white");
        r.setAttribute("stroke", "black");
        r.setAttribute("cursor", h.cursor);
        r.classList.add("control-handle", h.cls);
        this.canvas.appendChild(r);
      });
    }

    // 回転中心とハンドル位置を計算（変換適用）
    const center = { x: bb.x + bb.width / 2, y: bb.y + bb.height / 2 };
    const topCenter = { x: bb.x + bb.width / 2, y: bb.y };

    const ptCenter = this.canvas.createSVGPoint();
    ptCenter.x = center.x;
    ptCenter.y = center.y;
    const transformedCenter = ptCenter.matrixTransform(ctm);

    const ptTop = this.canvas.createSVGPoint();
    ptTop.x = topCenter.x;
    ptTop.y = topCenter.y;
    const transformedTop = ptTop.matrixTransform(ctm);

    // 回転ハンドル位置を計算
    const rotateHandleOffset = 20; // 回転ハンドルの距離
    const dx = transformedTop.x - transformedCenter.x;
    const dy = transformedTop.y - transformedCenter.y;
    const len = Math.sqrt(dx * dx + dy * dy);
    const ux = dx / len;
    const uy = dy / len;

    const rotHandlePos = {
      x: transformedCenter.x + ux * (len + rotateHandleOffset),
      y: transformedCenter.y + uy * (len + rotateHandleOffset),
    };

    // 回転ハンドル
    if (this.handleOptions.rotate) {
      const rot = document.createElementNS(this.svgNS, "circle");
      rot.setAttribute("cx", rotHandlePos.x);
      rot.setAttribute("cy", rotHandlePos.y);
      rot.setAttribute("r", 5);
      rot.setAttribute("fill", "white");
      rot.setAttribute("stroke", "black");
      rot.setAttribute("cursor", "pointer");
      rot.classList.add("rotate-handle");
      this.canvas.appendChild(rot);

      // 回転ハンドルへの線
      const line = document.createElementNS(this.svgNS, "line");
      line.setAttribute("x1", transformedCenter.x);
      line.setAttribute("y1", transformedCenter.y);
      line.setAttribute("x2", rotHandlePos.x);
      line.setAttribute("y2", rotHandlePos.y);
      line.setAttribute("stroke", "black");
      line.setAttribute("stroke-dasharray", "2 2");
      line.classList.add("rotate-line");
      this.canvas.appendChild(line);
    }

    if (this.handleOptions.translate) {
      const translateHandle = document.createElementNS(this.svgNS, "circle");
      translateHandle.setAttribute("cx", transformedCenter.x);
      translateHandle.setAttribute("cy", transformedCenter.y);
      translateHandle.setAttribute("r", 6);
      translateHandle.setAttribute("fill", "#ffffff");
      translateHandle.setAttribute("stroke", "#4a90e2");
      translateHandle.setAttribute("stroke-width", "1.5");
      translateHandle.setAttribute("cursor", "move");
      translateHandle.classList.add("translate-handle");
      this.canvas.appendChild(translateHandle);
    }
  }

  removeControlPoints() {
    document
      .querySelectorAll(
        ".control-handle, .rotate-handle, .rotate-line, .translate-handle"
      )
      .forEach((el) => {
        if (el.parentNode) el.parentNode.removeChild(el);
      });
  }

  setSelectionOptions(patch) {
    this.cancelMarqueeSelection();
    try {this.selectionOptions=this.selectionPreferences.set(patch);this.selectionMessage='';}
    catch(error){this.selectionMessage=error.message;}
    this.updatePanel();
  }

  reportSelection(message) {
    this.selectionMessage=message;
    const status=document.querySelector('[data-selection-status]');if(status)status.textContent=message;
  }

  clickTarget(el) {
    return this.selectionTarget(this.selectionGeometry.pickTarget?.(el) ?? el);
  }

  getSelectionCandidates(area=true, above=null) {
    if (area) return [...this.canvas.children].filter(el => this.canSelect(el));
    const geometry = this.selectionGeometry;
    if (above && !geometry.requiresPaintHit) return [];
    const candidates = new Set();
    for (const el of this.canvas.querySelectorAll('g,svg,a,switch,path,line,rect,circle,ellipse,polygon,polyline,text,image,use')) {
      if (above && !(above.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
      if ((above || el.matches('g,svg,a,switch')) && !geometry.requiresPaintHit?.(el)) continue;
      if (!this.canSelect(el)) continue;
      const target = this.clickTarget(el);
      if (target !== above && (el === target || this.canSelect(target))) candidates.add(target);
    }
    return [...candidates];
  }

  clearSelectionPreview() {
    this.selectionCandidatesPreview?.forEach(el=>el.removeAttribute('data-vector-selection-candidate'));
    this.selectionCandidatesPreview=[];
  }

  cancelMarqueeSelection() {
    this.gestureObserver?.disconnect();
    this.gestureObserver = null;
    this.gestureController?.abort();
    this.gestureController = null;
    this.awaitingPick = false;
    this.marqueeReleased = false;
    this.marqueeRegion = null;
    this.isMarqueeSelecting=false;
    this.marqueeRect?.remove();this.marqueeRect=null;this.marqueeStart=null;this.marqueeItems=null;
    this.clearSelectionPreview();
    if(this.marqueeListeners) {
      for(const [name,listener] of Object.entries(this.marqueeListeners))window.removeEventListener(name,listener);
      this.marqueeListeners=null;
    }
  }

  handleMouseLeave(event) {
    if(!this.isMarqueeSelecting)super.handleMouseLeave(event);
  }

  selectionViewportMatrix() {
    const m=this.canvas.getScreenCTM();
    return new DOMMatrix([m.a,m.b,m.c,m.d,m.e,m.f]);
  }

  selectionFailed(controller, error) {
    if (this.gestureController !== controller) return;
    this.cancelMarqueeSelection();
    this.reportSelection(error.message);
  }

  artworkChanged(records) {
    return records.some(record => {
      const el = record.target.nodeType === Node.ELEMENT_NODE ? record.target : record.target.parentElement;
      if (el?.closest(DrawingDocument.helpers)) return false;
      if (record.type === 'attributes') return !['data-vector-selection-candidate','data-vector-selected','data-vector-highlight'].includes(record.attributeName);
      if (record.type !== 'childList') return true;
      return [...record.addedNodes, ...record.removedNodes].some(node => !node.matches?.(DrawingDocument.helpers));
    });
  }

  gestureCurrent(controller) {
    if (controller !== this.gestureController) return false;
    if (this.selectionViewportMatrix().toString() !== this.marqueeViewport ||
        this.artworkChanged(this.gestureObserver?.takeRecords() ?? [])) {
      this.selectionFailed(controller, Error('図形または表示位置・倍率が変わったため選択を取り消しました。'));
      return false;
    }
    return true;
  }

  startMarqueeSelection(point, additive=false, controller=new AbortController()) {
    this.gestureController = controller;
    this.selectionMessage = '';
    this.marqueeItems = this.selectionGeometry.snapshot(this.getSelectionCandidates(), {signal:controller.signal});
    this.isMarqueeSelecting=true;this.marqueeStart={...point};this.marqueeEnd={...point};
    this.marqueePoints=[{...point}];this.marqueeAdditive=additive;
    this.marqueeViewport=this.selectionViewportMatrix().toString();
    this.marqueeRect=document.createElementNS(this.svgNS,'path');this.marqueeRect.classList.add('marquee-selection');
    this.marqueeRect.setAttribute('fill-rule','evenodd');this.marqueeRect.setAttribute('vector-effect','non-scaling-stroke');
    this.canvas.append(this.marqueeRect);
    this.marqueeListeners={
      mousemove:event=>{if(!this.marqueeReleased&&!this.canvas.contains(event.target))this.updateMarqueeSelection({x:event.clientX,y:event.clientY});},
      mouseup:event=>{if(this.isMarqueeSelecting)this.handleMouseUp(event);},
      blur:()=>this.cancelMarqueeSelection(),
      pointercancel:()=>this.cancelMarqueeSelection(),
    };
    for(const [name,listener] of Object.entries(this.marqueeListeners))window.addEventListener(name,listener);
    this.gestureObserver = new MutationObserver(records => {
      if (this.artworkChanged(records)) this.selectionFailed(controller, Error('図形が変わったため選択を取り消しました。'));
    });
    this.gestureObserver.observe(this.canvas, {subtree:true, childList:true, attributes:true, characterData:true});
  }

  updateMarqueeSelection(point) {
    if(!this.isMarqueeSelecting)return;
    if (!this.gestureCurrent(this.gestureController)) return;
    this.marqueeEnd={...point};
    const last=this.marqueePoints.at(-1);
    if(Math.hypot(point.x-last.x,point.y-last.y)>=1)this.marqueePoints.push({...point});
    if(this.marqueePoints.length>8192){this.cancelMarqueeSelection();this.reportSelection('なげなわの入力点数上限です。短い範囲に分けて選択してください。');return;}
    const shape=this.selectionOptions.shape;
    const points=[...this.marqueePoints];if(points.at(-1).x!==point.x||points.at(-1).y!==point.y)points.push(point);
    const region=window.VectorUtils.makeSelectionRegion(shape,this.marqueeStart,point,points);
    this.marqueeRegion=region;
    let path;
    if(shape==='circle') {
      const {x,y}=region.center,r=region.radius;
      path=`M ${x-r} ${y} A ${r} ${r} 0 1 0 ${x+r} ${y} A ${r} ${r} 0 1 0 ${x-r} ${y} Z`;
    } else path=region.points.map((p,i)=>`${i?'L':'M'} ${p.x} ${p.y}`).join(' ')+(shape==='line'?'':' Z');
    this.marqueeRect.setAttribute('d',path);
    this.marqueeRect.style.fill=shape==='line'?'none':'';
    this.marqueeRect.setAttribute('transform',this.selectionViewportMatrix().inverse().toString());
    if (!this.awaitingPick) this.queryMarqueeSelection();
  }

  queryMarqueeSelection() {
    const region = this.marqueeRegion, controller = this.gestureController;
    const current = () => this.marqueeRegion === region && this.gestureCurrent(controller);
    const preview = candidates => {
      if (!current()) return;
      this.clearSelectionPreview();
      this.selectionCandidatesPreview = candidates.filter(el => el.isConnected && this.canSelect(el));
      for (const el of this.selectionCandidatesPreview) {
        const filtered = getComputedStyle(el).filter !== 'none';
        el.setAttribute('data-vector-selection-candidate', filtered ? 'filtered' : '');
      }
      if (this.marqueeReleased) this.finalizeMarqueeSelection();
      else this.reportSelection(`${this.selectionCandidatesPreview.length}個の候補${this.marqueeAdditive?'（選択を反転）':''}`);
    };
    try {
      const items = this.marqueeItems.filter(item => item.element.isConnected && this.canSelect(item.element));
      const hits = this.selectionGeometry.query(items, region, this.selectionOptions.match, {signal:controller.signal, current});
      if (hits?.then) {
        this.clearSelectionPreview();
        this.reportSelection('SVGの描画を読み込み中です。');
        hits.then(preview).catch(error => { if (current()) this.selectionFailed(controller, error); });
      } else preview(hits);
    } catch (error) {
      this.selectionFailed(controller, error);
    }
  }

  finalizeMarqueeSelection() {
    if(!this.isMarqueeSelecting)return;
    const start=this.marqueeStart,end=this.marqueeEnd,region=this.marqueeRegion;
    const additive=this.marqueeAdditive,objects=[...this.selectionCandidatesPreview];
    const traveled=this.marqueePoints.some(p=>Math.hypot(p.x-start.x,p.y-start.y)>=2)||Math.hypot(end.x-start.x,end.y-start.y)>=2;
    const valid=traveled&&region&&(region.shape==='line'||region.shape==='circle'||(region.bounds.width>0&&region.bounds.height>0));
    this.cancelMarqueeSelection();
    if(!valid){if(!additive&&!traveled)this.deselectObject();return;}
    const previous=window.selectedObjects;
    const next=additive?[...previous.filter(el=>!objects.includes(el)),...objects.filter(el=>!previous.includes(el))]:objects;
    previous.forEach(el=>el.removeAttribute('data-vector-selected'));this.removeControlPoints();
    next.forEach(el=>el.setAttribute('data-vector-selected',''));
    window.selectedObjects=next;this.selectedObject=next[0]??null;window.selectedObject=this.selectedObject;
    if(this.selectedObject)this.addControlPoints();
    this.reportSelection(`${next.length}個を選択`);this.updatePanel();
  }

  getBoundingBox(obj) {
    try {
      const bb = obj.getBBox();
      const ctm = obj.getCTM() || new DOMMatrix();
      if (ctm.isIdentity) return bb;
      const pts = [
        new DOMPoint(bb.x, bb.y),
        new DOMPoint(bb.x + bb.width, bb.y),
        new DOMPoint(bb.x + bb.width, bb.y + bb.height),
        new DOMPoint(bb.x, bb.y + bb.height),
      ].map((pt) => pt.matrixTransform(ctm));
      const xs = pts.map((p) => p.x),
        ys = pts.map((p) => p.y);
      return {
        x: Math.min(...xs),
        y: Math.min(...ys),
        width: Math.max(...xs) - Math.min(...xs),
        height: Math.max(...ys) - Math.min(...ys),
      };
    } catch (e) {
      console.error("バウンディングボックスの取得に失敗しました", e);
      // フォールバック処理
      return null;
    }
  }

  renderSelectedObjectStyles(container) {
    const selectedObj = window.selectedObject;

    if (!selectedObj || window.selectedObjects.length !== 1) {
      const empty = document.createElement("div");
      empty.textContent = "オブジェクトを選択すると編集できます";
      empty.style.fontSize = "12px";
      empty.style.color = "#666";
      container.appendChild(empty);
      return;
    }

    const style = window.SvgUtils.getElementStyle(selectedObj);

    const wrapper = document.createElement("div");
    wrapper.style.display = "flex";
    wrapper.style.flexDirection = "column";
    wrapper.style.gap = "8px";
    wrapper.style.marginTop = "10px";

    // 線色
    const strokeRow = document.createElement("div");
    strokeRow.style.display = "flex";
    strokeRow.style.flexDirection = "column";

    const strokeLabel = document.createElement("label");
    strokeLabel.textContent = "線色";
    strokeLabel.style.fontSize = "12px";
    strokeLabel.style.color = "#555";
    strokeLabel.style.marginBottom = "2px";
    strokeRow.appendChild(strokeLabel);

    const strokeInput = document.createElement("input");
    strokeInput.type = "color";
    strokeInput.value = this.normalizeColorForInput(style.stroke);
    strokeInput.style.width = "60px";
    strokeInput.style.height = "34px";
    strokeInput.style.padding = "0";
    strokeInput.style.border = "none";
    strokeInput.addEventListener("change", (event) => {
      selectedObj.setAttribute("stroke", event.target.value);
      this.saveState();
    });
    strokeRow.appendChild(strokeInput);
    wrapper.appendChild(strokeRow);

    // 線幅
    const widthRow = document.createElement("div");
    widthRow.style.display = "flex";
    widthRow.style.flexDirection = "column";

    const widthLabel = document.createElement("label");
    widthLabel.textContent = "線幅";
    widthLabel.style.fontSize = "12px";
    widthLabel.style.color = "#555";
    widthLabel.style.marginBottom = "2px";
    widthRow.appendChild(widthLabel);

    const widthInput = document.createElement("input");
    widthInput.type = "number";
    widthInput.value = style.strokeWidth;
    widthInput.min = "0";
    widthInput.step = "0.5";
    widthInput.style.cssText = `
      width: 100%;
      padding: 6px;
      border-radius: 4px;
      border: 1px solid #ccc;
      font-size: 12px;
    `;
    widthInput.addEventListener("change", (event) => {
      const width = parseFloat(event.target.value);
      selectedObj.setAttribute("stroke-width", Number.isFinite(width) ? width : 1);
      this.saveState();
    });
    widthRow.appendChild(widthInput);
    wrapper.appendChild(widthRow);

    // 線スタイル
    const dashRow = document.createElement("div");
    dashRow.style.display = "flex";
    dashRow.style.flexDirection = "column";

    const dashLabel = document.createElement("label");
    dashLabel.textContent = "線スタイル";
    dashLabel.style.fontSize = "12px";
    dashLabel.style.color = "#555";
    dashLabel.style.marginBottom = "2px";
    dashRow.appendChild(dashLabel);

    const dashSelect = document.createElement("select");
    dashSelect.style.cssText = `
      width: 100%;
      padding: 6px;
      border-radius: 4px;
      border: 1px solid #ccc;
      font-size: 12px;
    `;
    const dashOptions = [
      { value: "solid", label: "実線" },
      { value: "dashed", label: "破線" },
      { value: "dotted", label: "点線" },
    ];
    const currentStyle = this.getStrokeStyleKey(selectedObj);
    dashOptions.forEach((opt) => {
      const option = document.createElement("option");
      option.value = opt.value;
      option.textContent = opt.label;
      if (opt.value === currentStyle) {
        option.selected = true;
      }
      dashSelect.appendChild(option);
    });
    dashSelect.addEventListener("change", (event) => {
      this.applyStrokeStyle(selectedObj, event.target.value);
      this.saveState();
      this.updatePanel();
    });
    dashRow.appendChild(dashSelect);
    wrapper.appendChild(dashRow);

    // 塗り色
    const fillRow = document.createElement("div");
    fillRow.style.display = "flex";
    fillRow.style.flexDirection = "column";

    const fillLabel = document.createElement("label");
    fillLabel.textContent = "塗り色";
    fillLabel.style.fontSize = "12px";
    fillLabel.style.color = "#555";
    fillLabel.style.marginBottom = "2px";
    fillRow.appendChild(fillLabel);

    const fillInput = document.createElement("input");
    fillInput.type = "color";
    fillInput.value = this.normalizeColorForInput(style.fill);
    fillInput.style.width = "60px";
    fillInput.style.height = "34px";
    fillInput.style.padding = "0";
    fillInput.style.border = "none";
    fillInput.addEventListener("change", (event) => {
      selectedObj.setAttribute("fill", event.target.value);
      this.saveState();
    });
    fillRow.appendChild(fillInput);
    wrapper.appendChild(fillRow);

    // 不透明度
    const opacityRow = document.createElement("div");
    opacityRow.style.display = "flex";
    opacityRow.style.flexDirection = "column";

    const opacityLabel = document.createElement("label");
    opacityLabel.textContent = "不透明度";
    opacityLabel.style.fontSize = "12px";
    opacityLabel.style.color = "#555";
    opacityLabel.style.marginBottom = "2px";
    opacityRow.appendChild(opacityLabel);

    const opacityInput = document.createElement("input");
    opacityInput.type = "number";
    opacityInput.value = style.opacity;
    opacityInput.min = "0";
    opacityInput.max = "1";
    opacityInput.step = "0.05";
    opacityInput.style.cssText = `
      width: 100%;
      padding: 6px;
      border-radius: 4px;
      border: 1px solid #ccc;
      font-size: 12px;
    `;
    opacityInput.addEventListener("change", (event) => {
      let value = parseFloat(event.target.value);
      if (!Number.isFinite(value)) {
        value = 1;
      }
      value = Math.min(1, Math.max(0, value));
      selectedObj.setAttribute("opacity", value);
      this.saveState();
    });
    opacityRow.appendChild(opacityInput);
    wrapper.appendChild(opacityRow);

    container.appendChild(wrapper);
  }

  normalizeColorForInput(value) {
    const rgb = window.StyleUtils.parseColor(value);
    if (rgb) {
      return window.StyleUtils.rgbToHex(rgb.r, rgb.g, rgb.b);
    }
    return "#000000";
  }

  getStrokeStyleKey(element) {
    if (!element) return "solid";

    const dashArray = element.getAttribute("stroke-dasharray");
    if (!dashArray || dashArray === "none") return "solid";

    const normalized = dashArray.trim().replace(/\s+/g, " ");

    if (window.StyleUtils && window.StyleUtils.LINE_STYLES) {
      for (const [key, pattern] of Object.entries(window.StyleUtils.LINE_STYLES)) {
        if (pattern === normalized) {
          return key;
        }
      }
    }

    if (normalized.includes("5 5") || normalized.includes("10 10")) {
      return "dashed";
    }
    if (normalized.includes("2 2") || normalized.includes("1 1")) {
      return "dotted";
    }

    return "solid";
  }

  applyStrokeStyle(element, styleKey) {
    if (!element) return;

    if (styleKey === "solid") {
      element.removeAttribute("stroke-dasharray");
      return;
    }

    if (window.StyleUtils && window.StyleUtils.LINE_STYLES) {
      const pattern = window.StyleUtils.LINE_STYLES[styleKey];
      if (pattern) {
        element.setAttribute("stroke-dasharray", pattern);
        return;
      }
    }

    const fallbackPatterns = {
      dashed: "10 10",
      dotted: "2 2",
    };

    const pattern = fallbackPatterns[styleKey];
    if (pattern) {
      element.setAttribute("stroke-dasharray", pattern);
    }
  }
}

window.SelectTool = SelectTool;
