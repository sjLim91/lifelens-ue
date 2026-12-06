import {makeSession,type Op} from './session';
const execute=makeSession();
let expected=1, busy=false;
self.onmessage=async({data}:{data:{id:number;op:Op}})=>{
  const {id,op}=data;
  if (busy||id!==expected) { self.postMessage({id,error:'out-of-order Core command'}); return; }
  busy=true; expected++;
  try {
    const payload=await execute(op);
    self.postMessage({id,payload});
  } catch (e) {
    self.postMessage({id,error:String(e)});
  } finally { busy=false; }
};
