// Isolated product lifecycle and clock functions. Only DOM, storage and
// browser-managed lock transport are controlled. The optional pinned WASM
// input allows real save comparisons; the ordinary suite needs no WASM artifact.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';import {resolve} from 'node:path';
import {createHash} from 'node:crypto';import ts from 'typescript';
const root=resolve(import.meta.dirname,'../../src');
const compile=(name,deps={})=>{const result={};new Function('exports','require',ts.transpileModule(readFileSync(resolve(root,name),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(result,name=>{assert(name in deps,'unexpected '+name);return deps[name]});return result};
const {acquireWorldWriterLease}=compile('runtime/world-writer-lease.ts');
const time=compile('runtime/lifelens-contract.ts',{'./generated-core-contract':compile('runtime/generated-core-contract.ts')});
const {SimulationClock}=compile('runtime/simulation-clock.ts',{'./lifelens-contract':time});
const fast=compile('state/fast-forward.ts');const engine=ts.transpileModule(readFileSync(resolve(root,'observer-engine.ts'),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext}}).outputText;
const slice=(a,b)=>{const start=engine.indexOf(a),end=engine.indexOf(b,start);assert(start>=0&&end>start);return engine.slice(start,end)};
const code=[slice('function onWorldVisibility()','let angle '),slice('function setSimulationSpeed(','function yieldToBrowser()'),slice('async function fastForwardDays(','function refreshSafely()'),slice('function refreshSafely()','const unbindActions'),slice('async function boot()', "document.addEventListener('visibilitychange'")].join('\n');
const exec=new Function('x',`
  const {observerStore,acquireWorldWriterLease,initializePresentation,readPersistedWorld,LifeLensCoreBridge,
    restoreDurableRuntime,readTabExitCheckpoint,checkpointRequiresFamilyPlanningReader,readHeldOrdinaryExitCheckpoint,clearTabExitCheckpoint,writePersistedWorld,
    WorldSession,residentContinuity,shadowObserver,residentAI,document,createWorld,resetAfterWorldCreated,storageStatus,
    drawWorld,console,SimulationClock,window,Date,normalizeSimulationSpeed,
    FAST_FORWARD_CHUNK_MINUTES,MAX_FAST_FORWARD_DAYS,MINUTES_PER_DAY,
    assertCoreMinuteAdvanceCapacity,captureFastForwardState,buildFastForwardSummary,
    runtimeDiagnostics,saveCheckpoint,yieldToBrowser,refresh,resumeThreeAfterFastForward,unbindActions}=x;
  const threeWorldRenderer=null,characterLayer=null,fieldRenderer=null;
  let stopped=false,authoritativeWorldReady=false,fastForwardRunning=false,viewNavigationPending=false,seedReplayOperation=null,
    worldWriterLease=null,ownedCore=null,worldSession=null,simulationClock=null,lastDurableCheckpoint,firstRestoredPredecessor,
    activeEarthOrigin,storageWorld=0,retainedOrdinaryExitGeneration=null;
  ${code}
  return {boot,onWorldVisibility,onWorldPageHide,onWorldPageShow,setSimulationSpeed,fastForwardDays,
    tickCallback:()=>simulationClock,ready:()=>authoritativeWorldReady};
`);
const stable=()=>new Promise(resolve=>setImmediate(resolve));
const sha=b=>createHash('sha256').update(b).digest('hex');
let wasmModule=null;
if(process.env.C04_WASM_RUNTIME_DIR){
  const runtime=process.env.C04_WASM_RUNTIME_DIR,js=readFileSync(resolve(runtime,'lifelens_core.js')),wasm=readFileSync(resolve(runtime,'lifelens_core.wasm'));
  assert.equal(sha(js),'d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642');
  assert.equal(sha(wasm),'65a4a8682cfbbf99c6c144f81df1d8973e1920ef2e6aaff3d8989505112c9121');
  const prev=globalThis.window;globalThis.window=globalThis;
  try{const {default:make}=await import('data:text/javascript;base64,'+js.toString('base64'));wasmModule=await make({wasmBinary:wasm,locateFile:k=>k});}finally{globalThis.window=prev}
}
function coreInstance(){if(wasmModule){const c=new wasmModule.LifeLensWebClient();assert(c.newGame('77','',4));return {runMinutes:n=>c.runMinutes(n),minute:()=>JSON.parse(c.worldOverviewJson()).minute,save:()=>Buffer.from(c.saveSnapshotBase64(),'base64'),dispose:(()=>{let disposed=false;return()=>{if(!disposed){disposed=true;c.delete()}}})()}}let minute=480;return {runMinutes:n=>minute+=n,minute:()=>minute,save:()=>Buffer.from(String(minute)),dispose:()=>{}}}
const oldNavigator=Object.getOwnPropertyDescriptor(globalThis,'navigator'),oldDocument=globalThis.document,oldWindow=globalThis.window,oldNow=Date.now;
const failures=[];
try{
for(const mode of ['foreground-control','foreground-loss','fast-forward-control','fast-forward-loss','final-yield-loss','presentation-boot-loss','durable-read-boot-loss','handoff-boot-loss','calendar-1x-control','calendar-1x-loss','calendar-4x-control','calendar-4x-loss']){
 const c=coreInstance();try{
  const timers=new Map,events=[],status=[],calls=[];let captured=0,aiSuspended=false,shadowSuspended=false,actionsUnbound=0,lostReason=null,coreConnections=0,now=1000,calendarSkew=0,yields=0,rejectRequest,lease=null,speed=1,disposed=false;
  const revocation=Error('controlled browser lock rejected after grant');
  const revoke=async()=>{rejectRequest(revocation);await lease.lost;await stable();assert(!lease.active)};
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{locks:{request(name,opt,fn){assert.equal(name,'lifelens-active-core-world');assert.equal(opt.mode,'exclusive');void fn({name,mode:'exclusive'});return new Promise((_,reject)=>{rejectRequest=reject})}}}});
  let tid=0;globalThis.window={performance:{now:()=>now},setInterval(fn){timers.set(++tid,fn);return tid},clearInterval(id){timers.delete(id)},setTimeout};globalThis.document={visibilityState:'visible',addEventListener(){},removeEventListener(){}};
  Date.now=()=>now+calendarSkew;
  const store={setRuntime(mode,msg){status.push([mode,msg]);},getSnapshot(){return {simulationSpeed:speed}},update(p){if(p.simulationSpeed!==undefined)speed=p.simulationSpeed},beginFastForward(){calls.push('begin')},updateFastForwardProgress(){calls.push('progress')},completeFastForward(){calls.push('complete')},failFastForward(msg){calls.push('failed:'+msg)}};
  const realCore={usesCompatibilityFloor:false,worldOverview(){return {minute:c.minute(),worldSeed:'77'}},dispose(){if(!disposed){disposed=true;c.dispose()}},runMinutes(n){c.runMinutes(n)}};
  const saved={minute:480,worldSeed:'77',earthOrigin:null,snapshotBase64:c.save().toString('base64')};
  let atRevocation=null;const clockTrace=[];const clockRecord=label=>clockTrace.push({label,minute:c.minute(),hash:sha(c.save()),elapsed:now,calendar:Date.now()});
  const doRevoke=async()=>{atRevocation=JSON.stringify({minute:c.minute(),hash:sha(c.save())});await revoke()};
  // Real boot path uses the existing guarded handoff write await; we control
  // its completion only for the boot-loss case, not the product codec.
  const handoff=mode==='handoff-boot-loss'? {...saved,minute:483}:null;
  const app=exec({observerStore:store,acquireWorldWriterLease:async()=>lease=await acquireWorldWriterLease(),initializePresentation:async()=>{if(mode==='presentation-boot-loss')await doRevoke()},readPersistedWorld:async()=>{if(mode==='durable-read-boot-loss')await doRevoke();return saved},LifeLensCoreBridge:{async connect(_,accept){++coreConnections;accept(realCore);return realCore}},restoreDurableRuntime(){},readTabExitCheckpoint:()=>handoff,checkpointRequiresFamilyPlanningReader:()=>Boolean(handoff),readHeldOrdinaryExitCheckpoint:()=>null,clearTabExitCheckpoint(){calls.push('clear')},writePersistedWorld:async()=>{if(handoff)await doRevoke()},WorldSession:class{constructor(){calls.push('attach')}runMinutes(n){calls.push('run:'+n);realCore.runMinutes(n)}recenterToResidents(){}},residentContinuity:null,shadowObserver:{attach(){},suspend(v){shadowSuspended=v;}},unbindActions(){++actionsUnbound},residentAI:{attach(){},suspend(v){aiSuspended=v;events.push('ai:'+v)},startAutomatically(){}},document:globalThis.document,createWorld(){assert.fail('unexpected new world')},resetAfterWorldCreated(){},storageStatus(){},drawWorld(){},console:{error(){},warn(_,reason){lostReason=reason}},SimulationClock,window:globalThis.window,Date,normalizeSimulationSpeed:time.normalizeSimulationSpeed,...fast,
  assertCoreMinuteAdvanceCapacity(){},captureFastForwardState:v=>v,buildFastForwardSummary(){return {}},runtimeDiagnostics:{recordCoreFailure(){}},saveCheckpoint(){captured++;return Promise.resolve(true)},yieldToBrowser:async()=>{if(++yields===(mode==='final-yield-loss'?4:1)&&['fast-forward-loss','final-yield-loss'].includes(mode)) await doRevoke()},refresh(){return {overview:{minute:c.minute()},residentDetails:[],civilization:{},worldObjects:{}}},resumeThreeAfterFastForward(){}});
  await app.boot();
  if(mode.endsWith('boot-loss')){
    assert.equal(coreConnections,mode==='handoff-boot-loss'?1:0,'must not start Core after loss during earlier boot await');
    const obs={mode,ready:app.ready(),status:status.at(-1),timers:timers.size,attached:calls.includes('attach'),handoffCleared:calls.includes('clear')};console.log(JSON.stringify(obs));assert(!obs.ready&&!obs.attached&&!obs.handoffCleared&&obs.timers===0&&obs.status[0]==='error');assert(shadowSuspended&&actionsUnbound===1&&speed===0&&lostReason===revocation);
  }else{
    const normalTick=[...timers.values()][0];assert.equal(typeof normalTick,'function');
    now+=84;normalTick();assert.equal(c.minute(),481);const initialHash=sha(c.save());
    if(mode.startsWith('calendar-')){
      // Independent monotonic and calendar inputs; actual clock and Core.
      const rate=mode.includes('4x')?4:1;app.setSimulationSpeed(rate);
      clockRecord('warm-up');
      calendarSkew+=3600000;normalTick();clockRecord('calendar-forward-no-elapsed');
      assert.equal(c.minute(),481,'calendar correction must not generate Core minutes while owner');
      assert.equal(clockTrace.at(-1).hash,clockTrace[0].hash);
      now+=250;calendarSkew-=7200000;normalTick();clockRecord('calendar-back-real-250ms');
      const expected=481+3*rate;assert.equal(c.minute(),expected,'valid elapsed time must survive backwards calendar jump');
      if(mode.endsWith('loss')){
        await doRevoke();calendarSkew+=10800000;normalTick();clockRecord('after-loss-calendar-forward');
        now+=500;calendarSkew-=14400000;normalTick();app.setSimulationSpeed(4);
        app.onWorldVisibility();app.onWorldPageShow({persisted:true});for(const cb of [...timers.values()])cb();await app.fastForwardDays(1);
        clockRecord('after-loss-calendar-back-real-500ms');
        assert.equal(c.minute(),expected);assert.equal(clockTrace.at(-1).hash,clockTrace[2].hash);
      }else{
        now+=500;calendarSkew-=3600000;normalTick();clockRecord('owner-calendar-back-real-500ms');
        assert.equal(c.minute(),expected+6*rate,'active owner positive control');
        lease.release();await stable();
      }
    }else if(mode==='foreground-loss'){
      await doRevoke();now+=250;normalTick();app.setSimulationSpeed(4);app.onWorldVisibility();app.onWorldPageShow({persisted:true});now+=500;for(const cb of [...timers.values()])cb();await app.fastForwardDays(1);
    }else if(mode.startsWith('fast-forward')||mode==='final-yield-loss'){
      await app.fastForwardDays(1);app.onWorldPageShow({persisted:true});
    }else{now+=84;normalTick();assert.equal(c.minute(),482);lease.release();await stable()}
    const obs={mode,minute:c.minute(),hash:sha(c.save()),initialHash,...(clockTrace.length?{clockTrace}:{}),atRevocation:atRevocation&&JSON.parse(atRevocation),runtime:status.at(-1),timers:timers.size,aiSuspended,calls,yields,captured};console.log(JSON.stringify(obs));
    if(mode.endsWith('loss')){
      assert.equal(obs.minute,obs.atRevocation.minute,'Core advanced after lease loss');assert.equal(obs.hash,obs.atRevocation.hash,'Core bytes changed after loss');assert.equal(obs.runtime[0],'error');assert.equal(obs.timers,0);assert.equal(obs.aiSuspended,true);assert(shadowSuspended&&actionsUnbound===1&&speed===0&&lostReason===revocation,'preserve old fail-closed UI, shadow and original exception');assert(!calls.includes('complete'),'lost run falsely reported complete');assert.equal(captured,0);
    }else if(mode==='fast-forward-control'){assert.equal(obs.minute,1921);assert.equal(obs.yields,4);assert(calls.includes('complete'));assert.equal(captured,1);assert.equal(obs.runtime[0],'ready');assert.equal(aiSuspended,false);lease.release()}
  }
 }catch(e){failures.push({mode,error:String(e)});console.error(mode,e)}finally{c.dispose()}
}
}finally{if(oldNavigator)Object.defineProperty(globalThis,'navigator',oldNavigator);else delete globalThis.navigator;if(oldDocument===undefined)delete globalThis.document;else globalThis.document=oldDocument;if(oldWindow===undefined)delete globalThis.window;else globalThis.window=oldWindow;Date.now=oldNow}
assert.deepEqual(failures,[],'writer authority regression');console.log('PASS writer authority loss: normal ticks, page resume, fast-forward slices, final yield, boot handoff and retained-owner controls');
