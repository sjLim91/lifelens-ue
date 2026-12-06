import {makeSession,type Op} from './session';
import {encoder,type WirePayload} from './transport';
const execute=makeSession(),now=()=>performance.timeOrigin+performance.now();
let pack=encoder(),expected=1,busy=false,failed=false;
self.onmessage=async({data}:{data:{id:number;ops:Op[]}})=>{
  const {id,ops}=data;
  if(failed||busy||id!==expected||ops.length<1||ops.length>3){
    failed=true;self.postMessage({id,error:'invalid or unordered Core command'});return;
  }
  busy=true;expected++;
  const begin=now();
  try{
    const payload:WirePayload[]=[];
    for(const op of ops){if(op.kind==='restore')pack=encoder();payload.push(pack(await execute(op),true));}
    if(!failed)self.postMessage({id,payload,begin,end:now()});
  }catch(e){failed=true;self.postMessage({id,error:String(e)});}
  finally{busy=false;}
};
