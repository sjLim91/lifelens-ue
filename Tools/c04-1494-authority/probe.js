import './src/styles.css';import './src/ui/observer-shell.css';
import React from 'react';import {createRoot} from 'react-dom/client';
// CONTROLLED fixture only. Real browser native Web Lock/IDB, actual App and
// real WASM. Only empty loopback contexts. No product or existing save writes.
const params=new URLSearchParams(location.search);
const lockName='lifelens-active-core-world', channelName='c04-1494-real-tabs';
const nap=ms=>new Promise(r=>setTimeout(r,ms));
const until=async(fn,ms=20000)=>{const end=performance.now()+ms;while(performance.now()<end){const v=await fn();if(v)return v;await nap(30);}throw Error('timed out '+fn.toString())};
const check=(cond,message)=>{if(!cond)throw Error(message)};
const set=v=>document.querySelector('#result').textContent=typeof v==='string'?v:JSON.stringify(v);
const hash=async(s)=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',Uint8Array.from(atob(s),c=>c.charCodeAt(0))))].map(n=>n.toString(16).padStart(2,'0')).join('');
check(location.hostname==='127.0.0.1'&&location.port.startsWith('463'),'isolated specified loopback only');
const bc=new BroadcastChannel(channelName);
function ask(type){return new Promise((resolve,reject)=>{const id=crypto.randomUUID();const timer=setTimeout(()=>{bc.removeEventListener('message',listen);reject(Error('peer '+type+' timeout'))},15000);
 function listen(e){if(e.data?.id!==id||e.data?.from!=='peer')return;clearTimeout(timer);bc.removeEventListener('message',listen);if(e.data.error)reject(Error(e.data.error));else resolve(e.data.result);}
 bc.addEventListener('message',listen);bc.postMessage({from:'writer',id,type});});}
async function peer(){
 let release=null,handoff=null;
 bc.addEventListener('message',async(e)=>{const d=e.data;if(d?.from!=='writer')return;const reply=(result,error)=>bc.postMessage({from:'peer',id:d.id,result,error});
 try{if(d.type==='deny'){
   const got=await navigator.locks.request(lockName,{mode:'exclusive',ifAvailable:true},lock=>Boolean(lock));reply({denied:!got});
 }else if(d.type==='steal'){
   check(!handoff,'duplicate steal');
   handoff=navigator.locks.request(lockName,{mode:'exclusive',steal:true},async lock=>{
    check(lock&&lock.name===lockName,'no real second-tab lock');reply({granted:true,name:lock.name,mode:lock.mode});
    await new Promise(done=>{release=done;});
   });handoff.catch(e=>reply(null,String(e)));
 }else if(d.type==='read'){
   const db=await new Promise((ok,bad)=>{const o=indexedDB.open('LifeLensContinuingWorld',1);o.onupgradeneeded=()=>{o.transaction.abort();bad(Error('missing original DB'))};o.onsuccess=()=>ok(o.result);o.onerror=()=>bad(o.error)});
   try{const rec=await new Promise((ok,bad)=>{const tx=db.transaction('checkpoints','readonly'),r=tx.objectStore('checkpoints').get('active-world');tx.oncomplete=()=>ok(r.result);tx.onabort=tx.onerror=()=>bad(tx.error)});
    reply({minute:rec.minute,sha256:await hash(rec.snapshotBase64),bytes:atob(rec.snapshotBase64).length,seed:rec.worldSeed});
   }finally{db.close()}
 }else if(d.type==='held'){
   const state=await navigator.locks.query();const actualHeld=state.held.filter(x=>x.name===lockName&&x.mode==='exclusive');
   reply({count:actualHeld.length,peerAwaitingRelease:typeof release==='function'});
 }else if(d.type==='release'){if(release)release();if(handoff)await handoff;reply({released:true});}
 }catch(err){reply(null,String(err));}});
 set('PEER_READY');
}
async function writer(){
 const stock=__C04_STOCK__,test=params.get('test'),loss=params.get('loss')==='1';check((params.get('code')==='stock')===stock&&['queue','ai'].includes(test),'wrong arm');
 const {REAL_MS_PER_SIMULATION_MINUTE_AT_1X:minuteMs}=await import('./src/runtime/lifelens-contract.ts');
 const {default:App}=await import('./src/App.tsx'),{LifeLensCoreBridge}=await import('./src/runtime/core-bridge.ts'),{readPersistedWorld,writePersistedWorld,clearTabExitCheckpoint}=await import('./src/runtime/offline-world-store.ts'),{observerStore}=await import('./src/state/observer-store.ts'),{residentAI}=await import('./src/cognition/live-resident-ai.ts'),{observerActions}=await import('./src/state/observer-actions.ts');
 const seedCore=await LifeLensCoreBridge.connect();check(seedCore.createWorld('77'),'seed failed');const A={key:'active-world',schemaVersion:1,worldSeed:'77',minute:Number(seedCore.worldOverview().minute),snapshotBase64:seedCore.saveSnapshotBase64(),savedAtWallMs:Date.now(),earthOrigin:null};seedCore.dispose();clearTabExitCheckpoint();await writePersistedWorld(A);
 const Ahash=await hash(A.snapshotBase64);check(A.minute===480&&Ahash==='b4565cb8906c8ce038924164c97bca31aa5f10fa4613f69eacbeee4c8c7ec544','wrong actual current seed input');
 const trace=[],unhandled=[],steps=[],captures=[],puts=[],submits=[];let actualCore=null,revoked=false,holdFirst=false,firstTx=null,firstFinish=null,controlPeer=null,root,outcome=null;
 const realNow=Date.now,realReq=LockManager.prototype.request,realAttach=residentAI.attach,realPut=IDBObjectStore.prototype.put,realTxn=IDBDatabase.prototype.transaction,realGet=IDBObjectStore.prototype.get,realRun=LifeLensCoreBridge.prototype.runMinutes,realSave=LifeLensCoreBridge.prototype.saveSnapshotBase64,realSubmit=LifeLensCoreBridge.prototype.submitLocalCognitiveProposal;
 let now=A.savedAtWallMs;Date.now=()=>now;
 const onUnhandled=e=>unhandled.push(String(e.reason));window.addEventListener('unhandledrejection',onUnhandled);
 // Observe native request rejection without substituting the browser transport.
 LockManager.prototype.request=function(name,...args){const p=realReq.call(this,name,...args);if(name===lockName)p.then(()=>trace.push('old-lock-resolved'),e=>{revoked=true;trace.push('old-lock-rejected:'+e.name)});return p;};
 residentAI.attach=function(source,...args){actualCore=source;return realAttach.call(this,source,...args);};
 LifeLensCoreBridge.prototype.runMinutes=function(n){const m=this.worldOverview().minute;const out=realRun.call(this,n);if(this===actualCore)steps.push({from:m,to:this.worldOverview().minute,revoked});return out;};
 LifeLensCoreBridge.prototype.saveSnapshotBase64=function(){const out=realSave.call(this);if(this===actualCore)captures.push({minute:this.worldOverview().minute,revoked});return out;};
 LifeLensCoreBridge.prototype.submitLocalCognitiveProposal=function(...args){const before=realSave.call(this),accepted=realSubmit.apply(this,args),after=realSave.call(this);if(this===actualCore)submits.push({accepted,revoked,changed:before!==after,minute:this.worldOverview().minute});return accepted;};
 // First actual IDB transaction stays active with genuine get requests,
 // for deterministic ordering only. Native tx does the commit/abort.
 IDBDatabase.prototype.transaction=function(...args){const tx=realTxn.apply(this,args);if(tx.mode==='readwrite'&&tx.objectStoreNames.contains('checkpoints')){
  for(const event of ['complete','abort','error'])tx.addEventListener(event,()=>{if(tx===firstTx){trace.push('first:'+event);if(event!=='error')firstFinish=event;}});
 }return tx};
 IDBObjectStore.prototype.put=function(...args){const ret=realPut.apply(this,args);if(this.name==='checkpoints'&&args[0]?.key==='active-world'){
   const rec=args[0],tx=this.transaction;puts.push({minute:rec.minute,revoked});trace.push('put:'+rec.minute);
   if(test==='queue'&&!firstTx){firstTx=tx;holdFirst=true;
    const keep=()=>{if(!holdFirst)return;try{const r=realGet.call(this,'active-world');r.addEventListener('success',keep,{once:true});}catch(e){trace.push('keepalive:'+e.name)}};
    ret.addEventListener('success',keep,{once:true});
   }
 }return ret};
 try{
  root=createRoot(document.querySelector('#root'));root.render(React.createElement(App));
  await until(()=>observerStore.getSnapshot().runtime.status==='ready'&&actualCore,40000);
  check(document.visibilityState==='visible','writer tab is not visible');const denied=await ask('deny');check(denied.denied,'native two-tab exclusivity failed');
  const readCore=()=>({minute:actualCore.worldOverview().minute,b64:realSave.call(actualCore)});
  const advance=async(m)=>{now+=Math.ceil(minuteMs);await until(()=>readCore().minute>=m,7000);check(readCore().minute===m,'controlled minute differs');};
  let result;
  if(test==='queue'){
   await advance(481);const B=readCore();const beforeB=captures.length;window.dispatchEvent(new Event('pagehide'));check(captures.slice(beforeB).some(x=>x.minute===481&&!x.revoked),'B was not captured by the actual lifecycle call');await until(()=>firstTx);
   window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));await advance(482);const C=readCore();const beforeC=captures.length;window.dispatchEvent(new Event('pagehide'));const queuedCapture=captures.slice(beforeC);check(queuedCapture.some(x=>x.minute===482&&!x.revoked),'C was not captured by the real lifecycle call');
   check(!firstFinish&&puts.length===1&&puts[0].minute===481,'first tx not held, no actual queue or extra write');
   if(loss){controlPeer=await ask('steal');check(controlPeer.granted,'native second owner not granted');await until(()=>revoked,8000);await nap(40);}
   holdFirst=false;await until(()=>firstFinish==='complete');
   // Stock trace must reproduce a post-loss put at m482. Candidate must
   // reject the captured C at the queued/get→put authority boundary.
   if(!loss||stock)await until(()=>puts.some(x=>x.minute===482));
   await nap(400);
   const durable=await readPersistedWorld(),peerRead=await ask('read'),savedHash=await hash(durable.snapshotBase64);
   check(peerRead.sha256===savedHash&&peerRead.minute===durable.minute,'second-tab actual IDB disagreement');
   const expected=loss&&!stock?B:C;
   const lossRead=readCore();window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));now+=Math.ceil(minuteMs);await nap(1300);
   const after=readCore(),runtime=observerStore.getSnapshot().runtime.status;
   const pass=denied.denied&&firstFinish==='complete'&&durable.snapshotBase64===expected.b64&&durable.minute===expected.minute&&
     (!loss?(puts.some(x=>x.minute===482&&!x.revoked)&&after.minute>lossRead.minute):
       stock?(puts.some(x=>x.minute===482&&x.revoked)&&after.minute>lossRead.minute):
       (!puts.some(x=>x.revoked)&&after.minute===lossRead.minute&&after.b64===lossRead.b64&&runtime==='error'));
   result={pass,test,loss,stock,denied,controlPeer,revoked,displaySpeed:observerStore.getSnapshot().simulationSpeed,actionsReady:observerActions.ready,firstFinish,initial:[A.minute,Ahash],B:[B.minute,await hash(B.b64)],C:[C.minute,await hash(C.b64)],durable:[durable.minute,savedHash],peerRead,queuedCapture,lossState:[lossRead.minute,await hash(lossRead.b64)],after:[after.minute,await hash(after.b64)],runtime,steps,captures,puts,trace,unhandled};
  }else{
   let answer;residentAI.setProvider({name:'browser-authority-deterministic-control',reason:r=>new Promise(resolve=>{answer=()=>{const intent=r.allowedIntents.find(x=>['ImproveFoodSecurity','ImproveWaterSecurity','AcquireMaterials','CraftUsefulTools','ExploreOpportunity'].includes(x));check(intent,'no real allowed proposal');resolve({actor:r.actor,intent,priority:.9,targetResident:null,rationale:'현재 필요에 따라 개선 방법을 검토함'});};})});
   check(residentAI.setEnabled(true),'provider start failed');residentAI.suspend(false);
   const pending=residentAI.sample('1');await until(()=>answer);const before=readCore();
   if(loss){controlPeer=await ask('steal');check(controlPeer.granted,'native second owner not granted');await until(()=>revoked,8000);await nap(40);}
   answer();await pending;await nap(300);const after=readCore();
   const status=observerStore.getSnapshot().runtime.status,aiState=residentAI.getSnapshot();
   const pass=denied.denied&&(!loss?submits.some(x=>x.accepted&&x.changed&&!x.revoked):
      stock?submits.some(x=>x.accepted&&x.changed&&x.revoked):
      (!submits.some(x=>x.revoked&&x.changed)&&before.b64===after.b64&&status==='error'&&aiState.suspended));
   result={pass,test,stock,loss,denied,controlPeer,revoked,displaySpeed:observerStore.getSnapshot().simulationSpeed,actionsReady:observerActions.ready,minute:after.minute,before:await hash(before.b64),after:await hash(after.b64),status,suspended:aiState.suspended,submits,steps,trace,unhandled,provider:'deterministic controlled existing test hook, not Qwen'};
  }
  if(loss&&!stock)result.pass&&=result.displaySpeed===0&&!result.actionsReady&&!steps.some(x=>x.revoked&&x.to>x.from);
  outcome=result;return result;
 }finally{
  holdFirst=false;
  if(root)root.unmount();
  Date.now=realNow;LockManager.prototype.request=realReq;residentAI.attach=realAttach;
  IDBDatabase.prototype.transaction=realTxn;IDBObjectStore.prototype.put=realPut;
  LifeLensCoreBridge.prototype.runMinutes=realRun;LifeLensCoreBridge.prototype.saveSnapshotBase64=realSave;LifeLensCoreBridge.prototype.submitLocalCognitiveProposal=realSubmit;
  if(controlPeer?.granted){
   // The stale writer's actual root.unmount must not free its successor's
   // native lock. Read the peer's held lock table after stale cleanup.
   await nap(50);const stillHeld=await ask('held');
   if(outcome){outcome.peerStillOwnerAfterStaleCleanup=stillHeld;outcome.pass&&=stillHeld.count===1&&stillHeld.peerAwaitingRelease===true;}
   await ask('release');
  }
  window.removeEventListener('unhandledrejection',onUnhandled);
 }
}
if(params.get('peer')==='1')peer().catch(e=>set('FAILED '+String(e)));else writer().then(set,e=>set('FAILED '+String(e)+' '+e.stack));
