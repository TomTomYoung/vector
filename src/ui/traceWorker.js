import {traceImage} from '../model/nodes/trace.js';
self.onmessage=({data:{image,options}})=>{
  try{self.postMessage({trace:traceImage(image,options)});}
  catch(e){self.postMessage({error:e.message});}
};
