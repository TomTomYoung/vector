// main.js
// ベクターエディタのエントリーポイント

// ページ読み込み完了時の処理
document.addEventListener("DOMContentLoaded", function () {
  // アプリケーションの初期化
  const app = new App(window.vectorEditorOptions);
  app.init();
  const example = new URLSearchParams(location.search).get("example");
  if (example === "geometry") {
    const {geometrySample,sampleNurbs}=window.VectorUtils;
    DrawingDocument.open(geometrySample);
    const shape=app.host.execute('nurbsCurve',sampleNurbs);
    const curve=app.host.render(shape,null,{toolName:'nurbsCurve',renderer:'default'});
    window.SvgUtils.setAttributes(curve,{fill:'none',stroke:'#12668b','stroke-width':5});
    document.getElementById('canvas').append(curve);
    app.host.save();
  } else if (example === "selection") {
    DrawingDocument.open(window.VectorUtils.selectionSample);
    app.host.save();
  }
});
