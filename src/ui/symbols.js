import {symbols,symbolGeometry,symbolPreview} from '../model/symbols/catalog.js';
import {applyGraph,editableLayer} from '../adapters/nodeArtwork.js';
import {createSymbolKit} from './symbolBrowser.js';

export function installSymbols(){
  const canvas=document.getElementById('canvas');
  const button=document.createElement('button');
  button.id='symbols-btn';
  button.title='記号ライブラリ';
  button.setAttribute('aria-label',button.title);
  button.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M1 12h5m12 0h5M6 5l12 7-12 7zM18 5v14"/></svg><span>記号</span>';
  document.getElementById('nodes-btn').before(button);
  let kit;
  button.onclick=()=>{
    kit??=createSymbolKit(symbols.map(symbolPreview));
    kit.open('緑の点は端子です。配置後は「ノード」で線や塗りを編集できます。',(id,options)=>{
      try{editableLayer()}catch(err){alert(err.message);return}
      window.toolManager.activateTool('select');
      window.selectTool.deselectObject('internal');
      kit.place({canvas,id,options,
        toPoint(event,ghost){
          const point=window.CoordinatesUtils.screenToSVG(canvas,event.clientX,event.clientY);
          return window.snapManager.snapPoint(point,ghost);
        },
        onCancel:()=>window.snapManager.hideSnapIndicator(),
        commit(placement){
          const symbol=symbolGeometry(symbols.find(item=>item.id===id),placement);
          applyGraph(canvas,symbol.graph,null,symbol);
        }
      });
    });
  };
}
