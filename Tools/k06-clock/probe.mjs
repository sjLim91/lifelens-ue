// Actual native Performance clock and Web Core/IndexedDB. Only Date.now is
// offset in the controlled calendar correction. No hidden simulation or
// browser security bypass. Long tick interval isolates public setSpeed tick;
// a separate unchanged default timer arm tests normal native cadence.
import {pins} from './pins.mjs';
const result=document.querySelector('#result'),arm=new URL(location.href).searchParams.get('arm');
const a=(v,m)=>{if(!v)throw Error(m)},same=(x,y,m)=>a(JSON.stringify(x)===JSON.stringify(y),m);
const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)),sha=async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));const nativeDate=Date.now,nativePerformance=performance.now;let skew=0,lease=null;
const rows=[],errors=[],diagnostics=[];let stage='boot',activeClock=null;
addEventListener('unhandledrejection',e=>errors.push(String(e.reason)));
try{
 a(['stock','candidate'].includes(arm)&&isSecureContext&&document.visibilityState==='visible','native browser visibility/authority required');
 const [{SimulationClock},{REAL_MS_PER_SIMULATION_MINUTE_AT_1X:oneMinute},{writePersistedWorld,readPersistedWorld},{acquireWorldWriterLease}]=await Promise.all([import('./'+arm+'/simulation-clock.mjs'),import('./'+arm+'/lifelens-contract.mjs'),import('./'+arm+'/offline-world-store.mjs'),import('./'+arm+'/world-writer-lease.mjs')]);
 a(oneMinute===120000/1440,'existing simulation contract');
 const j=await fetch('/runtime/lifelens_core.js'),w=await fetch('/runtime/lifelens_core.wasm');a(j.ok&&w.ok,'actual runtime fetch');
 const js=new Uint8Array(await j.arrayBuffer()),wasmBinary=new Uint8Array(await w.arrayBuffer());same([await sha(js),await sha(wasmBinary)],[pins.js,pins.wasm],'actual runtime pins');
 const {default:create}=await import('/runtime/lifelens_core.js');const M=await create({wasmBinary,locateFile:x=>'/runtime/'+x,printErr:x=>diagnostics.push(String(x))});
 const snap=c=>{const base64=c.saveSnapshotBase64(),v=JSON.parse(c.worldOverviewJson());return{key:'active-world',schemaVersion:1,worldSeed:v.worldSeed,minute:v.minute,savedAtWallMs:Date.now(),snapshotBase64:base64,earthOrigin:null}};
 const state=async c=>{const r=snap(c);return{minute:r.minute,bytes:decode(r.snapshotBase64).length,sha256:await sha(decode(r.snapshotBase64))}};
 async function readExact(checkpoint){
  const d=await readPersistedWorld();a(d&&['worldSeed','minute','snapshotBase64'].every(k=>d[k]===checkpoint[k]),'native durable exact state mismatch');
  return{minute:d.minute,sha256:await sha(decode(d.snapshotBase64)),savedAtWallMs:d.savedAtWallMs};
 }
 lease=await acquireWorldWriterLease();a(lease.active,'actual native writer lease required');
 for(const rate of [1,4]){
  stage='calendar '+rate;const c=new M.LifeLensWebClient();const events=[];
  try{
   a(c.newGame(String(77+rate),'',4));a(lease.active);
   Date.now=nativeDate;skew=0;
   const original=snap(c);await writePersistedWorld(original,undefined,lease);const initial=await readExact(original);
   Date.now=()=>nativeDate()+skew;
   const clock=new SimulationClock({initialSpeed:rate,tickIntervalMs:10000,refreshIntervalMs:10000,onAdvance:minutes=>{events.push({minuteBefore:JSON.parse(c.worldOverviewJson()).minute,minutes,performanceMs:nativePerformance.call(performance),calendarMs:Date.now()});c.runMinutes(minutes)},onRefresh(){},onError:(phase,e)=>errors.push(phase+':'+e)});
   activeClock=clock;clock.start();clock.setSpeed(rate);
   const warm=await state(c);clock.resetAccumulator();
   const perfStart=performance.now(),calendarStart=Date.now();
   // Same JS task: only the calendar is changed. Bound real measured interval.
   skew+=3600000;const beforeCall=performance.now();clock.setSpeed(rate);const afterCall=performance.now();
   const forward=await state(c),forwardDelta=forward.minute-warm.minute;
   const realForwardMs=beforeCall-perfStart;
   a(realForwardMs>=0&&realForwardMs<50,'native real forward interval not sufficiently bounded');
   if(arm==='stock')a(forwardDelta>=120,'historical false advance not reproduced');
   else a(forwardDelta<=Math.ceil((realForwardMs+2)/oneMinute*rate),'calendar jump spent unelapsed Core time');
   const forwardSave=snap(c);await writePersistedWorld(forwardSave,undefined,lease);const forwardDurable=await readExact(forwardSave);
   clock.resetAccumulator();const backStart=performance.now();await sleep(250);skew-=7200000;const backCall=performance.now();clock.setSpeed(rate);const backEnd=performance.now();
   const reverse=await state(c),realReverseMs=backCall-backStart,reverseDelta=reverse.minute-forward.minute;
   a(realReverseMs>=240&&realReverseMs<1500,'native real reverse interval not bounded');
   if(arm==='stock')a(reverseDelta===0,'historical backwards-jump lost time not reproduced');
   else a(reverseDelta>=Math.floor((realReverseMs-2)/oneMinute*rate)&&reverseDelta<=Math.ceil((backCall-backStart+2)/oneMinute*rate),'real elapsed time not conserved through backwards calendar correction');
   const reverseSave=snap(c);a(reverseSave.savedAtWallMs<forwardDurable.savedAtWallMs,'calendar did not move backwards');
   await writePersistedWorld(reverseSave,undefined,lease);const reverseDurable=await readExact(reverseSave);
   a(reverseDurable.savedAtWallMs===forwardDurable.savedAtWallMs+(reverseDelta>0?1:0),'ordinary clock rollback canonicalization drifted');
   clock.setSpeed(0);const paused=await state(c);await sleep(150);clock.setSpeed(0);const afterPause=await state(c);same(afterPause,paused,'pause advanced actual Core');
   clock.stop();activeClock=null;Date.now=nativeDate;
   const c2=new M.LifeLensWebClient();let nativeClock,controlStart,controlStop,controlBase,controlEnd;
   try{
    a(c2.newGame(String(177+rate),'',4));controlBase=await state(c2);
    nativeClock=new SimulationClock({initialSpeed:rate,onAdvance:n=>c2.runMinutes(n),onRefresh(){},onError:(phase,e)=>errors.push(phase+':'+e)});
    controlStart=performance.now();nativeClock.start();await sleep(550);nativeClock.stop();controlStop=performance.now();controlEnd=await state(c2);
    a(controlEnd.minute>controlBase.minute&&controlEnd.minute-controlBase.minute<=Math.ceil((controlStop-controlStart+8)/oneMinute*rate),'normal native timer pacing failed');
   }finally{nativeClock?.stop();c2.delete()}
   a(performance.now===nativePerformance,'monotonic browser clock was replaced');
   rows.push({rate,initial,warm,calendarStart,forward:{...forward,delta:forwardDelta,realMs:realForwardMs,callDurationMs:afterCall-beforeCall,durable:forwardDurable},reverse:{...reverse,delta:reverseDelta,realMs:realReverseMs,callDurationMs:backEnd-backCall,durable:reverseDurable},paused,afterPause,normalTimer:{initial:controlBase,final:controlEnd,realMs:controlStop-controlStart},events});
  }finally{activeClock?.stop();activeClock=null;Date.now=nativeDate;c.delete()}
 }
 a(errors.length===0&&diagnostics.length===0,'unexpected errors/diagnostics');lease.release();lease=null;
 result.textContent=JSON.stringify({pass:true,arm,rows,errors,diagnostics,scope:'actual Chromium component SimulationClock, Date.now offset only, real Performance API, true Core WASM and native IndexedDB; separate default timer observation. Not full app natural use or physical device'});
}catch(e){result.textContent=JSON.stringify({pass:false,arm,stage,error:String(e),stack:e.stack,rows,errors,diagnostics});}
finally{Date.now=nativeDate;activeClock?.stop();lease?.release()}
