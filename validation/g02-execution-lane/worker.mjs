import {openEngine} from './engine.mjs';
const engine=openEngine();
let ordered=Promise.resolve();
self.onmessage=({data:{id,command}})=>{
 ordered=ordered.then(async()=>{
   try{const execute=await engine;self.postMessage({id,result:execute(command)});}
   catch(error){self.postMessage({id,error:String(error)});}
 });
};
