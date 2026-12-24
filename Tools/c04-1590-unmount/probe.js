import './src/styles.css';import './src/ui/observer-shell.css';
import React from 'react';import {createRoot} from 'react-dom/client';
async function run(){
 if(location.hostname!=='127.0.0.1')throw Error('isolated loopback only');
 const params=new URLSearchParams(location.search),stock=__C04_STOCK__,abort=params.get('abort')==='1';
 if((params.get('code')==='stock')!==stock)throw Error('wrong arm');
 const {REAL_MS_PER_SIMULATION_MINUTE_AT_1X:minuteMs}=await import('./src/runtime/lifelens-contract.ts');
 const {default:App}=await import('./src/App.tsx'),{LifeLensCoreBridge}=await import('./src/runtime/core-bridge.ts'),{readPersistedWorld,writePersistedWorld,clearTabExitCheckpoint}=await import('./src/runtime/offline-world-store.ts'),{observerStore}=await import('./src/state/observer-store.ts');
 const nap=(ms)=>new Promise(done=>setTimeout(done,ms)),until=async(fn,ms)=>{let end=performance.now()+ms;while(performance.now()<end){if(await fn())return;await nap(50)}throw Error('timed out: '+fn)};
 // Seed a real-world durable record through the exact released Core in a unique loopback context.
 const core=await LifeLensCoreBridge.connect(); if(!core.createWorld('77'))throw Error('cannot seed control');let ov=core.worldOverview();const A={key:'active-world',schemaVersion:1,worldSeed:'77',minute:Number(ov.minute),savedAtWallMs:Date.now(),snapshotBase64:core.saveSnapshotBase64(),earthOrigin:null};core.dispose();clearTabExitCheckpoint();
 await writePersistedWorld(A);const trace=[],unhandled=[],transactionEvents=[];window.addEventListener('unhandledrejection',e=>{unhandled.push(String(e.reason));});
 // Controlled wall time selects exactly one natural Core minute; real browser tasks,
 // elapsed timers, IndexedDB stores, transactions, React and Web Locks are not replaced.
 const realNow=Date.now;let controlledNow=A.savedAtWallMs;Date.now=()=>controlledNow;
 const req=LockManager.prototype.request;LockManager.prototype.request=function(name,opts,fn){if(name!=='lifelens-active-core-world')return req.apply(this,arguments);return req.call(this,name,opts,async(l)=>{trace.push('acquire');try{return await fn(l)}finally{trace.push('release')}})};
 const root=createRoot(document.querySelector('#root'));root.render(React.createElement(App));
 await until(()=>observerStore.getSnapshot().runtime.status==='ready',50000);controlledNow+=Math.ceil(minuteMs);await until(()=>observerStore.getSnapshot().world.minute>A.minute,30000);
 const real=IDBObjectStore.prototype.put,realTransaction=IDBDatabase.prototype.transaction;
 let B=null,putCount=0,reacquired=false,mountedBefore=null,unmountedAfter=null,txEvent=null,targetTransaction=null;
 // Register at native transaction creation, BEFORE production installs its own
 // callbacks. Late listeners added from put() can be invoked after promise
 // microtasks even in the same complete/abort event dispatch.
 IDBDatabase.prototype.transaction=function(...args){
   const tx=realTransaction.apply(this,args);
   if(tx.mode==='readwrite'&&tx.objectStoreNames.contains('checkpoints')){
     for(const event of ['complete','abort','error'])tx.addEventListener(event,()=>{
       if(tx!==targetTransaction)return;
       transactionEvents.push({event,releaseAlreadyObserved:trace.includes('release')});
       if(event!=='error'){txEvent=event;trace.push(event);}
     });
   }
   return tx;
 };
 IDBObjectStore.prototype.put=function(...args){const ret=real.apply(this,args);if(this.name==='checkpoints'&&this.transaction.mode==='readwrite'&&args[0].key==='active-world'){++putCount;if(B)return ret;B=args[0];const tx=this.transaction;targetTransaction=tx;trace.push('put');mountedBefore=document.querySelector('#root').childElementCount;root.unmount();unmountedAfter=document.querySelector('#root').childElementCount;trace.push('unmounted');if(abort)tx.abort();}return ret};
 try{window.dispatchEvent(new Event('pagehide'));await until(()=>trace.includes('release'),10000);await nap(250);reacquired=await req.call(navigator.locks,'lifelens-active-core-world',{mode:'exclusive',ifAvailable:true},lock=>!!lock);window.dispatchEvent(new Event('pagehide'));await nap(250);}
 finally{IDBObjectStore.prototype.put=real;IDBDatabase.prototype.transaction=realTransaction;LockManager.prototype.request=req;Date.now=realNow}
 const got=await readPersistedWorld(),hash=async(s)=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',Uint8Array.from(atob(s),c=>c.charCodeAt(0))))].map(n=>n.toString(16).padStart(2,'0')).join('');
 const exp=abort?A:B,pass=mountedBefore>0&&unmountedAfter===0&&txEvent===(abort?'abort':'complete')&&putCount===1&&reacquired&&A.minute===480&&B.minute===481&&got.snapshotBase64===exp.snapshotBase64&&got.minute===exp.minute&&trace.join(',')==='acquire,put,unmounted,'+(abort?'abort':'complete')+',release'&&unhandled.length===(stock&&abort?1:0);
 return {pass,stock,abort,mountedBefore,unmountedAfter,txEvent,transactionEvents,trace,unhandled,putCount,reacquired,minutes:[A.minute,B.minute,got.minute],bytes:[A,B,got].map(x=>atob(x.snapshotBase64).length),hashes:await Promise.all([A,B,got].map(x=>hash(x.snapshotBase64))),ua:navigator.userAgent};
}
run().then(r=>{document.querySelector('#result').textContent=JSON.stringify(r);}).catch(e=>{document.querySelector('#result').textContent='FAILED '+String(e)+' '+e.stack;});
