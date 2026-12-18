import {tracePaint} from '../model/nodes/paintTrace.js';
import {traceStrokes} from '../model/nodes/inkSkeleton.js';
import {traceImage} from '../model/nodes/trace.js';
self.onmessage=({data:{image,options}})=>{
  try{self.postMessage({trace:options.mode==='strokes'?traceStrokes(image,options):
    options.mode==='paint'?tracePaint(image,options):traceImage(image,options)});}
  catch(e){self.postMessage({error:e.message});}
};
