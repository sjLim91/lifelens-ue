// Exact product component conversion only for isolated browser execution.
import assert from 'node:assert/strict';
import {readFileSync as read,writeFileSync as write,mkdirSync as mkdir} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {createHash} from 'node:crypto';import {join} from 'node:path';
const [stock,candidate,out]=process.argv.slice(2);
const files=['simulation-clock','lifelens-contract','generated-core-contract','offline-world-store','world-writer-lease'];
const sha=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
for(const name of files){
 const a=read(join(stock,'web/src/runtime',name+'.ts')),b=read(join(candidate,'web/src/runtime',name+'.ts'));
 if(name==='simulation-clock'){assert.equal(sha(a),'b821200bf7ebe2579ef9d74db55ab56dff6425d6');assert.equal(sha(b),'f400e40a403e03f01e33bffd555944ec57dc970f')}
 else assert.deepEqual(a,b,'unchanged product dependency '+name);
 for(const [side,raw] of [['stock',a],['candidate',b]]){
  let source=stripTypeScriptTypes(raw.toString(),{mode:'transform'});source=source.replace(/(from\s+['"])(\.[^'"]+)(['"])/g,(_,x,n,z)=>{assert(files.includes(n.slice(2)),'unexpected fixture source dependency '+n);return x+n+'.mjs'+z});
  const dest=join(out,side);mkdir(dest,{recursive:true});write(join(dest,name+'.mjs'),source);
 }
}
// The registered writer-advance regression exercises these exact product
// function ranges. Reuse those ranges as an ES module rather than eval.
for(const name of ['observer-engine.ts','state/fast-forward.ts']){
 const a=read(join(stock,'web/src',name)),b=read(join(candidate,'web/src',name));assert.deepEqual(a,b,'K06 cannot alter product authority '+name);
 if(name==='observer-engine.ts')assert.equal(sha(a),'d850320931c3be379c199b54f79a4503905cddfc');
 const source=stripTypeScriptTypes(a.toString(),{mode:'transform'});
 if(name==='state/fast-forward.ts'){assert(!/^import\s/m.test(source));write(join(out,'fast-forward.mjs'),source);continue}
 const slice=(a,b)=>{const i=source.indexOf(a),j=source.indexOf(b,i);assert(i>=0&&j>i,a);return source.slice(i,j)};
 const code=[slice('function onWorldVisibility()','let angle '),slice('function setSimulationSpeed(','function yieldToBrowser()'),slice('async function fastForwardDays(','function refreshSafely()'),slice('function refreshSafely()','const unbindActions'),slice('async function boot()', "document.addEventListener('visibilitychange'")].join('\n');
 write(join(out,'observer-fixture.mjs'),`// Exact source ranges, only test dependencies supplied by probe.
 export function createObserverFixture(x){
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
  return {boot,onWorldVisibility,onWorldPageHide,onWorldPageShow,setSimulationSpeed,fastForwardDays,tickCallback:()=>simulationClock,ready:()=>authoritativeWorldReady};
 }`);
}
