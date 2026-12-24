import * as stock from './stock.mjs';
import * as candidate from './candidate.mjs';
import * as tracedStock from './stock-instrumented.mjs';
import * as tracedCandidate from './candidate-instrumented.mjs';
import {acquireWorldWriterLease} from './lease.mjs';
const display=document.querySelector('#result');
const a=(ok,message)=>{if(!ok)throw Error(message)};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const resultRows=[],errors=[],lockTrace=[];let stage='boot';
addEventListener('unhandledrejection',e=>errors.push(String(e.reason)));
const chan=new BroadcastChannel('c03-1535-fixture-local-only');
if(new URL(location.href).searchParams.has('peer')){
 const holds=new Map();
 chan.addEventListener('message',({data})=>{
  if(data.type==='steal')void navigator.locks.request('lifelens-active-core-world',{mode:'exclusive',steal:true},async lock=>{
   if(!lock)throw Error('second tab not granted');
   await new Promise(done=>{holds.set(data.id,done);chan.postMessage({type:'granted',id:data.id,name:lock.name,mode:lock.mode});});
   holds.delete(data.id);chan.postMessage({type:'released',id:data.id});
  }).catch(e=>chan.postMessage({type:'peerError',id:data.id,error:String(e)}));
  if(data.type==='release')holds.get(data.id)?.();
 });
 display.textContent='PEER_READY';
}else{
 const message=(type,id)=>new Promise((resolve,reject)=>{
  let t;const on=({data})=>{if(data.id!==id)return;if(data.type===type||data.type==='peerError'){clearTimeout(t);chan.removeEventListener('message',on);data.type===type?resolve(data):reject(Error(data.error));}};
  chan.addEventListener('message',on);t=setTimeout(()=>{chan.removeEventListener('message',on);reject(Error('peer timeout '+type));},10000);
 });
 async function awaitNativeRelease(label){
  const deadline=performance.now()+4000;let polls=0;let state;
  do{
   const queried=await navigator.locks.query();
   state={held:queried.held.filter(x=>x.name==='lifelens-active-core-world').length,pending:queried.pending.filter(x=>x.name==='lifelens-active-core-world').length};
   polls++;
   if(state.held===0&&state.pending===0){lockTrace.push({label,polls,...state});return}
   await sleep(8);
  }while(performance.now()<deadline);
  lockTrace.push({label,polls,...state});throw Error('native lock did not actually release: '+label);
 }
 async function acquireChecked(label){
  await awaitNativeRelease('before '+label);const lease=await acquireWorldWriterLease();
  a(lease.active,'actual native lock not active');lockTrace.push({label:'granted '+label});return lease;
 }
 async function releaseChecked(lease,label){lease.release();await awaitNativeRelease('after '+label)}
 const db=()=>new Promise((resolve,reject)=>{const q=indexedDB.open('LifeLensContinuingWorld',1);q.onupgradeneeded=()=>q.result.createObjectStore('checkpoints',{keyPath:'key'});q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)});
 async function resetInput(record){const d=await db();try{await new Promise((resolve,reject)=>{const tx=d.transaction('checkpoints','readwrite');tx.objectStore('checkpoints').put(record);tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);tx.onerror=()=>reject(tx.error);});}finally{d.close()}}
 const sha=async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('');
 const decode=base64=>Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
 const exact=async expected=>{const x=await stock.readPersistedWorld();a(x&&['key','schemaVersion','worldSeed','minute','savedAtWallMs','snapshotBase64'].every(k=>x[k]===expected[k])&&JSON.stringify(x.earthOrigin)===JSON.stringify(expected.earthOrigin),'durable record not byte/metadata identical');return{minute:x.minute,bytes:decode(x.snapshotBase64).length,sha256:await sha(decode(x.snapshotBase64))}};
 async function input(pin){
  const r=await fetch('/fixtures/'+pin.file);a(r.ok,'cannot read fixture');
  const b=new Uint8Array(await r.arrayBuffer()),view=new DataView(b.buffer);a(b.length===pin.bytes&&await sha(b)===pin.sha256,'fixture SHA');
  a(String.fromCharCode(...b.subarray(0,8))==='LLSNAP01'&&view.getUint32(8,true)===pin.format&&view.getInt32(16,true)===pin.minute&&view.getBigUint64(20,true).toString()===pin.seed,'fixture state identity mismatch');
  const chunks=[];for(let i=0;i<b.length;i+=32768)chunks.push(String.fromCharCode(...b.subarray(i,i+32768)));
  return{key:'active-world',schemaVersion:1,worldSeed:pin.seed,minute:pin.minute,savedAtWallMs:1740000000000+1000*(pin.file.endsWith('-A.bin')?0:pin.file.endsWith('-B.bin')?1:2),snapshotBase64:btoa(chunks.join('')),earthOrigin:null};
 }
 function mod(name,trace=false){return name==='stock'?(trace?tracedStock:stock):(trace?tracedCandidate:candidate)}
 async function sample(prior,incoming,arm,lease,trace,route){
  const b={...incoming};await resetInput(prior);const m=mod(arm,trace);
  if(trace)m.beginBase64Observation(prior.snapshotBase64,b.snapshotBase64);
  const started=performance.now();await m.writePersistedWorld(b,route==='exact-cas'?prior:undefined,lease);const elapsedMs=performance.now()-started;
  const scans=trace?m.finishBase64Observation():null;
  if(scans){a(scans.length===(arm==='stock'?3:2),'canonical scan total');a(scans.filter(x=>x.lane==='incoming').length===(arm==='stock'?2:1),'incoming scan count');a(scans.filter(x=>x.lane==='predecessor').length===1&&scans.every(x=>x.ok),'predecessor scan count')}
  return {arm,route,elapsedMs:trace?null:elapsedMs,scans,durable:await exact(b)};
 }
 async function barrier(){
  const d=await db();let stop=false,polls=0,started;const ready=new Promise(r=>{started=r});
  const tx=d.transaction('checkpoints','readwrite'),store=tx.objectStore('checkpoints');
  const end=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);tx.onerror=()=>reject(tx.error)});
  const next=()=>{const q=store.get('active-world');q.onsuccess=()=>{polls++;if(polls===1)started();if(!stop)next();}};
  next();await ready;const timer=setTimeout(()=>{stop=true},8000);
  return{release:async()=>{stop=true;clearTimeout(timer);try{await end}finally{d.close();}},polls:()=>polls};
 }
 async function actualLeaseLoss(arm,prior,incoming,id){
  await resetInput(prior);const lease=await acquireChecked('native-loss '+arm);const m=mod(arm,true),hold=await barrier();
  let granted,err,reason,settled=false;const b={...incoming};const scansExpected=arm==='stock'?1:1;
  try{
   m.beginBase64Observation(prior.snapshotBase64,b.snapshotBase64);
   const pending=m.writePersistedWorld(b,prior,lease).then(()=>{settled=true;return null},e=>{settled=true;return e.message});
   const waiter=message('granted',id);chan.postMessage({type:'steal',id});granted=await waiter;reason=await Promise.race([lease.lost,sleep(5000).then(()=>{throw Error('native lease not revoked')})]);a(!lease.active&&!settled,'must revoke while IDB pending');
   await hold.release();err=await pending;const scans=m.finishBase64Observation();
   a(granted.mode==='exclusive'&&granted.name==='lifelens-active-core-world'&&reason.name==='AbortError','actual peer ownership not established');
   a(typeof err==='string'&&err.includes('쓰기 잠금이 해제'),'candidate failed closed at wrong boundary');
   a(scans.filter(x=>x.lane==='incoming').length===scansExpected,'loss must not admit post-await second incoming canonical scan');
   lease.release();const held=await navigator.locks.query();a(held.held.filter(x=>x.name==='lifelens-active-core-world').length===1,'old cleanup released peer lock');
   return {id,arm,reason:reason.name,err,scans,polls:hold.polls(),durable:await exact(prior),peerPreserved:true};
  }finally{await hold.release().catch(()=>{});lease.release();if(granted){const waiter=message('released',id);chan.postMessage({type:'release',id});await waiter;}await awaitNativeRelease('after native-loss peer '+arm);}
 }
 async function negative(arm,caseName,prior,incoming,other,lease) {
  await resetInput(prior);const m=mod(arm,true),b={...incoming},bad=b.snapshotBase64.slice(0,-4)+'AAB=';
  a(bad.length===b.snapshotBase64.length&&bad!==b.snapshotBase64,'noncanonical same-size fixture');
  let expected=prior,error=null,restorePut;const terminalOrder=[];
  m.beginBase64Observation(prior.snapshotBase64,b.snapshotBase64);
  try{
   if(caseName==='same-bytes-invalid-metadata'){const p=m.writePersistedWorld(b,prior,lease);b.minute=-1;await p;}
   else if(caseName==='same-size-noncanonical'){const p=m.writePersistedWorld(b,prior,lease);b.snapshotBase64=bad;await p;}
   else if(caseName==='same-size-valid-other'){const p=m.writePersistedWorld(b,prior,lease);b.snapshotBase64=other.snapshotBase64;b.minute=other.minute;await p;expected=b;}
   else if(caseName==='independent-concurrent'){const c={...other};const p=m.writePersistedWorld(b,undefined,lease),q=m.writePersistedWorld(c,undefined,lease);c.snapshotBase64=bad;const [one,two]=await Promise.allSettled([p,q]);a(one.status==='fulfilled'&&two.status==='rejected','independent concurrent write result');expected=b;error=two.reason.message}
   else if(caseName==='native-abort'){
    const origPut=IDBObjectStore.prototype.put,origTx=IDBDatabase.prototype.transaction;
    restorePut=()=>{IDBObjectStore.prototype.put=origPut;IDBDatabase.prototype.transaction=origTx};
    // Register before the production adapter's onabort so an event-listener
    // microtask checkpoint cannot make the observer appear artificially late.
    IDBDatabase.prototype.transaction=function(...args){
      const tx=origTx.apply(this,args);
      if(tx.mode==='readwrite')tx.addEventListener('abort',()=>terminalOrder.push('terminal:abort'),{once:true});
      return tx;
    };
    IDBObjectStore.prototype.put=function(...args){const q=origPut.apply(this,args);terminalOrder.push('put');queueMicrotask(()=>this.transaction.abort());return q};
    await m.writePersistedWorld(b,prior,lease);
   }
   else if(caseName==='stale-cas-same-identity-other-bytes'){await m.writePersistedWorld(b,{...prior,snapshotBase64:other.snapshotBase64},lease);}
   else if(caseName==='stale-cas-peer-successor'){await resetInput(other);expected=other;await m.writePersistedWorld(b,prior,lease);}
   else if(caseName==='stale-minute'){b.minute=prior.minute-1;await m.writePersistedWorld(b,undefined,lease);}
   else throw Error('unknown countercase');
  }catch(e){error=e.message;if(caseName==='native-abort')terminalOrder.push('promise:rejected')}finally{restorePut?.()}
  const scans=m.finishBase64Observation(),durable=await exact(expected);
  if(caseName==='same-size-valid-other'){a(error===null&&scans.some(x=>x.lane==='other'&&x.ok),'other valid exact equal-size input not checked');}
  else {a(error!==null,'negative write succeeded');if(caseName==='same-size-noncanonical'||caseName==='independent-concurrent')a(scans.some(x=>x.lane==='other'&&!x.ok),'noncanonical variant not checked');}
  if(caseName.startsWith('stale-cas-'))a(typeof error==='string'&&error.includes('원래 월드 저장본이 달라져'),'exact CAS predecessor not rejected');
  if(caseName==='native-abort')a(terminalOrder.join(',')==='put,terminal:abort,promise:rejected','native abort did not settle before write rejection '+terminalOrder);
  return{arm,caseName,error,scans,durable,terminalOrder};
 }
 try{
  a(window.isSecureContext&&typeof navigator.locks?.request==='function','native browser environment required');
  const fixtures=await (await fetch('/fixtures/fixtures.json')).json();
  a(fixtures.length>=3,'need distinct input sizes');
  for(const fixture of fixtures){
   const inputs=await Promise.all(fixture.pins.map(input)),[prior,b]=inputs;
   a(b.minute===prior.minute+1&&prior.worldSeed===b.worldSeed,'fixture chronology');
   const samples=[],trace=[],row={fixture,samples,trace,negatives:[],loss:[]};resultRows.push(row);
   stage=fixture.label+' measurements';const lease=await acquireChecked(stage);
   try{
    for(const route of ['ordinary','exact-cas']){
     stage=fixture.label+' '+route+' timing';
     for(let i=0;i<9;i++)for(const arm of i%2?['candidate','stock']:['stock','candidate'])samples.push({pair:i,warmup:i<2,...await sample(prior,b,arm,lease,false,route)});
     stage=fixture.label+' '+route+' trace';
     for(let i=0;i<3;i++)for(const arm of i%2?['candidate','stock']:['stock','candidate'])trace.push({pair:i,...await sample(prior,b,arm,lease,true,route)});
    }
   }finally{await releaseChecked(lease,fixture.label+' measurements')}
   if(fixture.label==='small'){
    const other=inputs[2];a(other.minute===b.minute+1&&other.snapshotBase64.length===b.snapshotBase64.length&&other.snapshotBase64!==b.snapshotBase64,'same-size actual other snapshot fixture');
    stage='small negative controls';const lease=await acquireChecked(stage);
    try{
     for(const name of ['same-bytes-invalid-metadata','same-size-noncanonical','same-size-valid-other','independent-concurrent','native-abort','stale-minute','stale-cas-same-identity-other-bytes','stale-cas-peer-successor']){
      stage='small negative '+name;
      const s=await negative('stock',name,prior,b,other,lease),c=await negative('candidate',name,prior,b,other,lease);
      a(s.error===c.error&&JSON.stringify(s.durable)===JSON.stringify(c.durable),'candidate negative case changed durable/error semantics '+name);row.negatives.push([s,c]);
     }
    }finally{await releaseChecked(lease,'small negative controls')}
    stage='small native lease loss stock';row.loss.push(await actualLeaseLoss('stock',prior,b,1));
    stage='small native lease loss candidate';row.loss.push(await actualLeaseLoss('candidate',prior,b,2));a(row.loss[0].err===row.loss[1].err&&JSON.stringify(row.loss[0].durable)===JSON.stringify(row.loss[1].durable),'actual lock loss regression');
   }
  }
  a(errors.length===0,'unhandled rejection(s)');display.textContent=JSON.stringify({pass:true,scope:'actual browser native IDB adapter only; synthetic/generated save inputs, separate scans and timings, no whole product or physical mobile inference',rows:resultRows,errors,lockTrace});
 }catch(e){display.textContent=JSON.stringify({pass:false,error:String(e),rows:resultRows,errors,stage,lockTrace,stack:e.stack})}
}
