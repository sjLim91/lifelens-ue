import {pins} from './pins.mjs';
import {createObserverFixture} from './observer-fixture.mjs';
import * as fast from './fast-forward.mjs';
const result=document.querySelector('#result'),args=new URL(location.href).searchParams,arm=args.get('arm');
const a=(v,m)=>{if(!v)throw Error(m||'assertion')},same=(x,y,m)=>a(JSON.stringify(x)===JSON.stringify(y),m);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const nativeDate=Date.now,nativePerformance=performance.now,nativeSetInterval=window.setInterval,nativeClearInterval=window.clearInterval;
const performanceDescriptor=Object.getOwnPropertyDescriptor(performance,'now');
const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)),sha=async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('');
const chan=new BroadcastChannel('k06-controlled-authority-local-only');
if(args.has('peer')){
 const holds=new Map();
 chan.addEventListener('message',({data})=>{
  if(data.type==='steal')void navigator.locks.request('lifelens-active-core-world',{mode:'exclusive',steal:true},async lock=>{
   a(lock&&lock.mode==='exclusive','peer native grant');await new Promise(done=>{holds.set(data.id,done);chan.postMessage({type:'granted',id:data.id,name:lock.name,mode:lock.mode})});holds.delete(data.id);chan.postMessage({type:'released',id:data.id});
  }).catch(e=>chan.postMessage({type:'error',id:data.id,error:String(e)}));
  if(data.type==='release')holds.get(data.id)?.();
 });
 result.textContent='PEER_READY';
}else{
 const rows=[],trace=[],errors=[],diagnostics=[];let stage='boot';
 addEventListener('unhandledrejection',e=>errors.push(String(e.reason)));
 function message(type,id){return new Promise((resolve,reject)=>{let timer;const on=({data})=>{if(data.id!==id)return;if(data.type===type||data.type==='error'){clearTimeout(timer);chan.removeEventListener('message',on);data.type===type?resolve(data):reject(Error(data.error))}};chan.addEventListener('message',on);timer=setTimeout(()=>{chan.removeEventListener('message',on);reject(Error('peer timeout '+type))},10000)})}
 async function neutral(label){const end=nativePerformance.call(performance)+4000;let polls=0;do{const q=await navigator.locks.query(),held=q.held.filter(x=>x.name==='lifelens-active-core-world').length,pending=q.pending.filter(x=>x.name==='lifelens-active-core-world').length;if(!held&&!pending){trace.push({label,polls:++polls,held,pending});return}polls++;await sleep(8)}while(nativePerformance.call(performance)<end);throw Error('actual native lock not released: '+label)}
 function resetClocks(){Date.now=nativeDate;window.setInterval=nativeSetInterval;window.clearInterval=nativeClearInterval;if(performanceDescriptor)Object.defineProperty(performance,'now',performanceDescriptor);else delete performance.now}
 try{
  a(['stock','candidate'].includes(arm)&&isSecureContext&&document.visibilityState==='visible','native browser required');
  const [{SimulationClock},{normalizeSimulationSpeed},{acquireWorldWriterLease}]=await Promise.all([import('./'+arm+'/simulation-clock.mjs'),import('./'+arm+'/lifelens-contract.mjs'),import('./'+arm+'/world-writer-lease.mjs')]);
  const j=await fetch('/runtime/lifelens_core.js'),w=await fetch('/runtime/lifelens_core.wasm');a(j.ok&&w.ok);
  const js=new Uint8Array(await j.arrayBuffer()),wasmBinary=new Uint8Array(await w.arrayBuffer());same([await sha(js),await sha(wasmBinary)],[pins.js,pins.wasm],'exact actual runtime');
  const {default:create}=await import('/runtime/lifelens_core.js');const M=await create({wasmBinary,locateFile:x=>'/runtime/'+x,printErr:x=>diagnostics.push(String(x))});
  let caseId=0;
  for(const mode of ['foreground-control','foreground-loss','fast-forward-control','fast-forward-loss','final-yield-loss','presentation-boot-loss','durable-read-boot-loss','handoff-boot-loss','calendar-1x-control','calendar-1x-loss','calendar-4x-control','calendar-4x-loss']){
   stage=mode;await neutral('before '+mode);const c=new M.LifeLensWebClient();let lease,peer,disposed=false;
   const timers=new Map,status=[],calls=[],clockTrace=[];let id=0,now=1000,calendarSkew=0,captured=0,speed=1,aiSuspended=false,shadowSuspended=false,actionsUnbound=0,lostReason,actualReason,coreConnections=0,yields=0,atRevocation=null;
   const minute=()=>JSON.parse(c.worldOverviewJson()).minute,save=()=>decode(c.saveSnapshotBase64()),hash=()=>sha(save());
   const record=async label=>clockTrace.push({label,minute:minute(),hash:await hash(),elapsed:now,calendar:Date.now()});
   const doRevoke=async()=>{atRevocation={minute:minute(),hash:await hash()};caseId++;const grant=message('granted',caseId);chan.postMessage({type:'steal',id:caseId});peer=await grant;actualReason=await Promise.race([lease.lost,sleep(4000).then(()=>{throw Error('native loss not signalled')})]);await sleep(0);a(!lease.active&&actualReason.name==='AbortError','actual revoked lock');a(peer.name==='lifelens-active-core-world'&&peer.mode==='exclusive','actual peer ownership')};
   try{
    a(c.newGame('77','',4));Date.now=()=>now+calendarSkew;
    // Controlled independent browser clocks/intervals in this separate
    // harness ONLY. True Performance clock was independently measured.
    Object.defineProperty(performance,'now',{configurable:true,value:()=>now});
    window.setInterval=fn=>{timers.set(++id,fn);return id};window.clearInterval=key=>timers.delete(key);
    const store={setRuntime(mode,msg){status.push([mode,msg])},getSnapshot(){return{simulationSpeed:speed}},update(p){if(p.simulationSpeed!==undefined)speed=p.simulationSpeed},beginFastForward(){calls.push('begin')},updateFastForwardProgress(){calls.push('progress')},completeFastForward(){calls.push('complete')},failFastForward(msg){calls.push('failed:'+msg)}};
    const realCore={usesCompatibilityFloor:false,worldOverview(){return{minute:minute(),worldSeed:'77'}},dispose(){if(!disposed){disposed=true;c.delete()}},runMinutes(n){c.runMinutes(n)}};
    const saved={minute:480,worldSeed:'77',earthOrigin:null,snapshotBase64:c.saveSnapshotBase64()};
    const handoff=mode==='handoff-boot-loss'?{...saved,minute:483}:null;
    const app=createObserverFixture({observerStore:store,acquireWorldWriterLease:async()=>lease=await acquireWorldWriterLease(),initializePresentation:async()=>{if(mode==='presentation-boot-loss')await doRevoke()},readPersistedWorld:async()=>{if(mode==='durable-read-boot-loss')await doRevoke();return saved},LifeLensCoreBridge:{async connect(_,accept){++coreConnections;accept(realCore);return realCore}},restoreDurableRuntime(){},readTabExitCheckpoint:()=>handoff,checkpointRequiresFamilyPlanningReader:()=>Boolean(handoff),readHeldOrdinaryExitCheckpoint:()=>null,clearTabExitCheckpoint(){calls.push('clear')},writePersistedWorld:async()=>{if(handoff)await doRevoke()},WorldSession:class{constructor(){calls.push('attach')}runMinutes(n){calls.push('run:'+n);realCore.runMinutes(n)}recenterToResidents(){}},residentContinuity:null,shadowObserver:{attach(){},suspend(v){shadowSuspended=v}},unbindActions(){++actionsUnbound},residentAI:{attach(){},suspend(v){aiSuspended=v},startAutomatically(){}},document,createWorld(){throw Error('unexpected new world')},resetAfterWorldCreated(){},storageStatus(){},drawWorld(){},console:{error(){},warn(_,reason){lostReason=reason}},SimulationClock,window,Date,normalizeSimulationSpeed,...fast,assertCoreMinuteAdvanceCapacity(){},captureFastForwardState:v=>v,buildFastForwardSummary(){return{}},runtimeDiagnostics:{recordCoreFailure(){}},saveCheckpoint(){captured++;return Promise.resolve(true)},yieldToBrowser:async()=>{if(++yields===(mode==='final-yield-loss'?4:1)&&['fast-forward-loss','final-yield-loss'].includes(mode))await doRevoke()},refresh(){return{overview:{minute:minute()},residentDetails:[],civilization:{},worldObjects:{}}},resumeThreeAfterFastForward(){}});
    await app.boot();
    if(mode.endsWith('boot-loss')){
     a(coreConnections===(mode==='handoff-boot-loss'?1:0),'boot-loss Core connection boundary');
     const r={mode,ready:app.ready(),status:status.at(-1),timers:timers.size,attached:calls.includes('attach'),handoffCleared:calls.includes('clear')};
     a(!r.ready&&!r.attached&&!r.handoffCleared&&r.timers===0&&r.status[0]==='error','boot-loss fail closed');a(shadowSuspended&&actionsUnbound===1&&speed===0&&lostReason===actualReason,'boot-loss UI/AI original error');rows.push(r);
    }else{
     const tick=[...timers.values()][0];a(typeof tick==='function');now+=84;tick();a(minute()===481,'normal warm-up');const initialHash=await hash();
     if(mode.startsWith('calendar-')){
      const rate=mode.includes('4x')?4:1;app.setSimulationSpeed(rate);await record('warm-up');
      calendarSkew+=3600000;tick();await record('calendar-forward-no-elapsed');
      if(arm==='candidate'){a(minute()===481&&clockTrace.at(-1).hash===initialHash,'calendar spent time')}
      else a(minute()===(rate===1?601:721),'expected baseline false jump not reproduced');
      // A stock 4x false forward jump may leave a catch-up accumulator.
      // Reject it on the observed bad forward result; do not invent an
      // exact historical subsequent backlog. Candidate must continue all
      // positive/backward elapsed controls; stock loss still proves freeze.
      if(arm==='candidate'){
       now+=250;calendarSkew-=7200000;tick();await record('calendar-back-real-250ms');
       a(minute()===481+3*rate,'controlled backward elapsed result');
      }
      const expected=arm==='candidate'?481+3*rate:rate===1?601:721;
      if(mode.endsWith('loss')){
       await doRevoke();calendarSkew+=10800000;tick();await record('after-loss-calendar-forward');
       now+=500;calendarSkew-=14400000;tick();app.setSimulationSpeed(4);app.onWorldVisibility();app.onWorldPageShow({persisted:true});for(const cb of [...timers.values()])cb();await app.fastForwardDays(1);
       await record('after-loss-calendar-back-real-500ms');a(minute()===expected&&clockTrace.at(-1).hash===atRevocation.hash,'revoked progressed');
      }else{
       if(arm==='candidate'){
        now+=500;calendarSkew-=3600000;tick();await record('owner-calendar-back-real-500ms');
        a(minute()===expected+6*rate,'owner elapsed control');
       }
       lease.release();await sleep(0);
      }
     }else if(mode==='foreground-loss'){await doRevoke();now+=250;tick();app.setSimulationSpeed(4);app.onWorldVisibility();app.onWorldPageShow({persisted:true});now+=500;for(const cb of [...timers.values()])cb();await app.fastForwardDays(1)}
     else if(mode.startsWith('fast-forward')||mode==='final-yield-loss'){await app.fastForwardDays(1);app.onWorldPageShow({persisted:true})}
     else{now+=84;tick();a(minute()===482);lease.release();await sleep(0)}
     const r={mode,minute:minute(),hash:await hash(),initialHash,atRevocation,runtime:status.at(-1),timers:timers.size,aiSuspended,calls,yields,captured,...(clockTrace.length?{clockTrace}:{})};
     if(mode.endsWith('loss')){
      a(r.minute===atRevocation.minute&&r.hash===atRevocation.hash,'Core changed after native writer loss');a(r.runtime[0]==='error'&&r.timers===0&&r.aiSuspended,'native authority fail closed');a(shadowSuspended&&actionsUnbound===1&&speed===0&&lostReason===actualReason);
      a(!r.calls.includes('complete')&&r.captured===0,'revoked write/fast-forward falsely completed');
     }else if(mode==='fast-forward-control'){a(r.minute===1921&&r.yields===4&&r.calls.includes('complete')&&r.captured===1&&r.runtime[0]==='ready'&&!r.aiSuspended,'normal owner fast-forward changed');lease.release()}
     rows.push(r);
    }
    if(peer){lease.release();const q=await navigator.locks.query();a(q.held.filter(x=>x.name==='lifelens-active-core-world').length===1,'old cleanup released actual peer');trace.push({label:'stale-cleanup-peer-preserved '+mode,held:1})}
   }finally{
    resetClocks();if(!disposed)c.delete();lease?.release();
    if(peer){const done=message('released',caseId);chan.postMessage({type:'release',id:caseId});await done}
    await neutral('after '+mode);
   }
  }
  a(rows.length===12&&errors.length===0&&diagnostics.length===0,'unexpected errors/control counts');
  result.textContent=JSON.stringify({pass:true,arm,rows,trace,errors,diagnostics,scope:'exact observer lifecycle function ranges in actual native Chromium, actual Web Locks/real Core WASM, controlled independent clock inputs and narrow presentation/storage stubs; actual native monotonic elapsed and storage separate gate'});
 }catch(e){result.textContent=JSON.stringify({pass:false,arm,stage,error:String(e),stack:e.stack,rows,trace,errors,diagnostics})}
 finally{resetClocks()}
}
