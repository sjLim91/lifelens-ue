import {makeSession,type Op} from './session';
import { encoder } from './transport';
const execute=makeSession();
let pack=encoder();
let expected=1, busy=false;
self.onmessage=async({data}:{data:{id:number;op:Op;reuse:boolean}})=>{
  const {id,op,reuse}=data;
  if (busy||id!==expected) { self.postMessage({id,error:'out-of-order Core command'}); return; }
  busy=true; expected++;
  try {
    if(op.kind==='restore')pack=encoder();
    const payload=pack(await execute(op),reuse);
    self.postMessage({id,payload});
  } catch (e) {
    self.postMessage({id,error:String(e)});
  } finally { busy=false; }
};
