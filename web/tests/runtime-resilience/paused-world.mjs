// Exercise actual production pause/resume handlers: a 45-day absence runs zero Core ticks.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import ts from 'typescript';

const root = resolve(import.meta.dirname, '../../src');
const engine = ts.transpileModule(readFileSync(resolve(root, 'observer-engine.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
}).outputText;
const start = engine.indexOf('function onWorldVisibility()');
const end = engine.indexOf('let angle ', start);
assert(start >= 0 && end > start, 'production page lifecycle handlers must exist');
assert(!engine.includes('resumeOfflineWorld('));
assert(!engine.includes('elapsedOfflineMinutes('));
assert(engine.includes('restoreDurableRuntime(candidate, durable)'),
  'a saved Core snapshot must still restore exactly');
const boot = engine.slice(engine.indexOf('async function boot()'), engine.indexOf('void boot()'));
assert(boot.indexOf('await acquireWorldWriterLease()') < boot.indexOf('await readPersistedWorld()'));
assert(boot.indexOf('await readPersistedWorld()') < boot.indexOf('await LifeLensCoreBridge.connect('));
assert(boot.indexOf('restoreDurableRuntime(candidate, durable)') < boot.indexOf('shadowObserver.attach(core)'));
const code = engine.slice(start, end);
const documentStub = { visibilityState: 'visible' };
let now = 1790000000000;
const calls = [], checkpointTimes = [], exitCaptures = [], aiCalls = [];
const aiStub = {
  suspend(suspended, reason) { aiCalls.push({ suspended, reason }); },
};
const world = {
  runMinutes() { throw Error('A hidden/reopened world must never fast-forward!'); },
};
const clockStub = {
  stop() { calls.push('stop'); },
  start() { calls.push('start'); },
  resetAccumulator() { calls.push('reset'); },
};
const factory = new Function(
  'document', 'Date', 'worldSession', 'simulationClock', 'saveCheckpoint', 'residentAI',
  `let stopped = false, fastForwardRunning = false, viewNavigationPending = false, authoritativeWorldReady = true, seedReplayOperation = null, worldWriterLease = { active: true };
  ${code}
  return { onWorldVisibility, onWorldPageHide, onWorldPageShow };`,
);
const lifecycle = factory(documentStub, { now: () => now }, world, clockStub,
  (time,leaving) => { checkpointTimes.push(time);exitCaptures.push(leaving===true);return Promise.resolve(); }, aiStub);
documentStub.visibilityState = 'hidden';
lifecycle.onWorldVisibility();
assert.deepEqual(calls, ['stop']);
assert.deepEqual(aiCalls, [{ suspended: true, reason: 'stopped' }],
  'hiding a mobile tab must cancel pending resident reasoning');
assert.deepEqual(checkpointTimes, [1790000000000]);
now += 45 * 86400000;
documentStub.visibilityState = 'visible';
lifecycle.onWorldVisibility();
assert.deepEqual(aiCalls.at(-1), { suspended: false, reason: undefined },
  'returning to the observer must resume the same resident AI');
assert.deepEqual(calls, ['stop', 'reset', 'start'],
  'visibility return must discard the paused accumulator');
assert.deepEqual(checkpointTimes, [1790000000000],
  'resume cannot fabricate a progressed checkpoint');
lifecycle.onWorldPageHide();
assert.equal(calls.at(-1), 'stop');
assert.deepEqual(aiCalls.at(-1), { suspended: true, reason: 'stopped' },
  'pagehide must cancel in-flight AI proposals before saving Core');
assert.equal(checkpointTimes.at(-1), now);
assert.deepEqual(exitCaptures,[false,true],'only real page exit stages a tab handoff');
lifecycle.onWorldPageShow({ persisted: true });
assert.deepEqual(aiCalls.at(-1), { suspended: false, reason: undefined },
  'BFCache return must allow new resident inference');
assert.deepEqual(calls.slice(-2), ['reset', 'start'],
  'BFCache pageshow must restart at the stored Core minute without replay');
assert.equal(checkpointTimes.length, 2);


// Independently exercise production SimulationClock under throttled mobile timers.
const source = ts.transpileModule(
  readFileSync(resolve(root, 'runtime/simulation-clock.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  },
).outputText;
const oldDocument = globalThis.document;
const oldWindow = globalThis.window;
const oldNow = Date.now;
const events = new Map(), timers = new Map();
let id = 0, advanced = 0, calendarSkew = 0;
try {
  globalThis.document = {
    visibilityState: 'visible',
    addEventListener(name, handler) { events.set(name, handler); },
    removeEventListener(name) { events.delete(name); },
  };
  globalThis.window = {
    performance: { now: () => now },
    setInterval(callback) { const n = ++id; timers.set(n, callback); return n; },
    clearInterval(n) { timers.delete(n); },
  };
  Date.now = () => now + calendarSkew;
  const exports = {};
  new Function('require', 'exports', source)(name => {
    assert.equal(name, './lifelens-contract');
    return {
      REAL_MS_PER_SIMULATION_MINUTE_AT_1X: 100,
      SIMULATION_TIME_CONTRACT: {
        tickIntervalMs: 10, refreshIntervalMs: 20,
        maxCatchupMs: 9000000000, maxAdvanceMinutesPerTick: 100000,
        defaultSpeed: 1,
      },
      normalizeSimulationSpeed: speed => speed,
    };
  }, exports);
  const clock = new exports.SimulationClock({
    onAdvance: minutes => { advanced += minutes; },
    onRefresh: () => {},
  });
  clock.start();
  const tick = [...timers.values()][0];
  now += 1000;
  tick();
  assert.equal(advanced, 10, 'foreground should advance Core normally');
  // Manual clock correction / NTP must not spend unelapsed minutes.
  calendarSkew += 3600000; tick();
  assert.equal(advanced, 10, 'forward calendar correction is not elapsed time');
  calendarSkew -= 7200000; now += 200; tick();
  assert.equal(advanced, 12, 'backward calendar correction must not discard elapsed time');
  globalThis.document.visibilityState = 'hidden';
  now += 30 * 86400000;
  tick();
  assert.equal(advanced, 12, 'hidden timer callbacks must not advance Core');
  globalThis.document.visibilityState = 'visible';
  events.get('visibilitychange')?.();
  tick();
  assert.equal(advanced, 12, 'reopening must drop all prior wall time');
  now += 500;
  tick();
  assert.equal(advanced, 17, 'subsequent foreground ticks run normally');
  clock.stop();
  assert.equal(timers.size, 0);
} finally {
  Date.now = oldNow;
  if (oldDocument === undefined) delete globalThis.document;
  else globalThis.document = oldDocument;
  if (oldWindow === undefined) delete globalThis.window;
  else globalThis.window = oldWindow;
}
console.log('PASS paused world: no implicit replay after page exit or hidden tab');

// A v9 in-flight family-planning checkpoint cannot be consumed by a v8
// compatibility reader. Run the real boot/loader/storage extraction against
// deterministic adapters so writer authority and promotion order are observable.
const transpile = name => ts.transpileModule(readFileSync(resolve(root, name), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
function moduleExports(name) {
  const exports = {};
  new Function('exports', transpile(name))(exports);
  return exports;
}
const offline = moduleExports('runtime/offline-world-store.ts');
const restore = moduleExports('runtime/durable-runtime-restore.ts');
const loading = moduleExports('runtime/runtime-loading.ts');
const binary = (version, salt) => Buffer.concat([
  Buffer.from('LLSNAP01'), Buffer.from([version, 0, 0, 0, salt]),
]).toString('base64');
const base = { key: 'active-world', schemaVersion: 1, worldSeed: '77', minute: 480,
  savedAtWallMs: 1790000000000, snapshotBase64: binary(8, 1), earthOrigin: null };
const guarded = { ...base, minute: 483, savedAtWallMs: base.savedAtWallMs + 1000,
  snapshotBase64: binary(9, 2) };
const corruptOrdinary = { ...guarded, snapshotBase64: binary(8, 3) };
const validOrdinary = { ...guarded, snapshotBase64: binary(8, 5) };
assert.equal(offline.checkpointRequiresFamilyPlanningReader(base), false);
assert.equal(offline.checkpointRequiresFamilyPlanningReader(guarded), true);

const resetWorldCode = engine.slice(engine.indexOf('function resetAfterWorldCreated('),
  engine.indexOf('function selectResident('));
const adoptWorldCode = engine.slice(engine.indexOf('function adoptCommittedWorld('),
  engine.indexOf('function startExplicitNewWorld('));
const captureCode = engine.slice(engine.indexOf('function saveCheckpoint('),
  engine.indexOf('async function navigateAfterViewCheckpoint('));
// Keep the production lease-settlement boundary, not a hand-coded copy.
const teardownStart = engine.indexOf('stopped = true;', engine.indexOf('void boot();'));
const teardownEnd = engine.indexOf('shadowObserver.dispose();', teardownStart);
assert(teardownStart !== -1 && teardownEnd > teardownStart);
const teardownCode = engine.slice(teardownStart, teardownEnd);
const bootFactory = new Function('x', `
  const { acquireWorldWriterLease, initializePresentation, readPersistedWorld, LifeLensCoreBridge,
    restoreDurableRuntime, checkpointRequiresFamilyPlanningReader, readTabExitCheckpoint,
    clearTabExitCheckpoint, writePersistedWorld, WorldSession, residentContinuity, shadowObserver,
    OrdinaryExitPromotionFailure, promoteOrdinaryExitCheckpoint, readHeldOrdinaryExitCheckpoint,
    retainOrdinaryExitCheckpoint, samePersistedCheckpoint, storageStatus,
    residentAI, observerStore, document, createWorld, startSimulationClock,
    stageTabExitCheckpoint, writeRestoredCheckpointAfterClockRollback, drawWorld, console } = x;
  const fieldRenderer = null, characterLayer = null, simulationClock = null, threeWorldRenderer = null;
  let closeupResident, centerX, centerY, followResidents, localPanX, localPanZ, residentSnapshot, terrain;
  let pendingSaves = Promise.resolve(), storageNoticeOrder=0, storageNotice=null, seedReplayOperation=null;
  function refresh() {}
  let stopped = false, authoritativeWorldReady = false, storageWorld=0, retainedOrdinaryExitGeneration=null, worldWriterLease, ownedCore,
    worldSession, lastDurableCheckpoint, activeEarthOrigin, firstRestoredPredecessor;
  ${captureCode}
  ${resetWorldCode}
  ${adoptWorldCode}
  ${code}
  let fastForwardRunning = false, viewNavigationPending = false;
  ${boot.slice(0, boot.indexOf("document.addEventListener"))}
  return async () => {
    await boot();
    return { authoritativeWorldReady, lastDurableCheckpoint,
      teardown() { ${teardownCode} },
      dispatch(record, type) {
        if (!ownedCore.restoreSnapshotBase64(record.snapshotBase64)) throw Error('fixture checkpoint missing');
        document.visibilityState = 'hidden';
        const realNow = Date.now;
        Date.now = () => record.savedAtWallMs;
        try { if (type === 'pagehide') onWorldPageHide(); else onWorldVisibility(); }
        finally { Date.now = realNow; }
        return pendingSaves;
      },
      capture(record, leaving = true) {
        if (!ownedCore.restoreSnapshotBase64(record.snapshotBase64)) throw Error('fixture checkpoint missing');
        return saveCheckpoint(record.savedAtWallMs, leaving);
      },
      adoptReplay(core, record) { adoptCommittedWorld(ownedCore, core, record, true, () => {}); }
    };
  };
`);
const snapshotMap = new Map();
const oldStorage = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
const restoreStorage = () => oldStorage
  ? Object.defineProperty(globalThis, 'sessionStorage', oldStorage)
  : delete globalThis.sessionStorage;
const backing = new Map();
const fakeStore = {
  getItem: key => backing.get(key) ?? null,
  setItem(key, value) { backing.set(key, value); },
  removeItem(key) { backing.delete(key); },
};
function setStorage(value) {
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value });
}
async function bootWith(order, held = base, failCAS = false, ordinaryFailure = null, hooks = {}) {
  const events = [], writes = [], clients = [];
  let durable = held;
  const wasmHeader = Uint8Array.from([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0]).buffer;
  const lease = { active: true, lost: new Promise(() => {}), release() { this.active = false; events.push('release'); } };
  const createClient = name => {
    let current = null;
    const c = {
      captureBytes: () => current.snapshotBase64,
      worldOverview: () => ({ worldSeed: current?.worldSeed, minute: current?.minute }),
      earthScenario: () => ({ available: false }),
      dispose: () => events.push('dispose:' + name),
      restoreSnapshotBase64(bytes) {
        const wanted = snapshotMap.get(bytes);
        events.push('restore:' + name + ':' + (wanted?.minute ?? 'invalid'));
        if (!wanted || wanted === corruptOrdinary
          || (offline.checkpointRequiresFamilyPlanningReader(wanted) && name === 'old')) return false;
        current = wanted;
        return true;
      },
    };
    clients.push(c);
    return c;
  };
  const bootState = await bootFactory({
    acquireWorldWriterLease: async () => { events.push('lease'); return lease; },
    initializePresentation: async () => {},
    readPersistedWorld: async () => durable,
    LifeLensCoreBridge: { connect(_policy, accept) {
      return loading.connectRuntimeSources(order.map(name => ({ name, load: async () => ({
        js: name, wasmBuffer: wasmHeader,
      }) })), async payload => loading.verifyRuntimeCandidate(createClient(payload.js), accept));
    } },
    restoreDurableRuntime: restore.restoreDurableRuntime,
    checkpointRequiresFamilyPlanningReader: offline.checkpointRequiresFamilyPlanningReader,
    readTabExitCheckpoint: offline.readTabExitCheckpoint,
    OrdinaryExitPromotionFailure: offline.OrdinaryExitPromotionFailure,
    readHeldOrdinaryExitCheckpoint: offline.readHeldOrdinaryExitCheckpoint,
    retainOrdinaryExitCheckpoint: offline.retainOrdinaryExitCheckpoint,
    samePersistedCheckpoint: offline.samePersistedCheckpoint,
    storageStatus(message) { events.push("notice:" + message); },
    stageTabExitCheckpoint: offline.stageTabExitCheckpoint,
    writeRestoredCheckpointAfterClockRollback() { throw Error('unexpected fixture clock rollback'); },
    promoteOrdinaryExitCheckpoint: async (record, expected, holder) => {
      assert.equal(expected, held);
      assert.equal(holder, lease);
      events.push("ordinary-promotion");
      if (hooks.promotion) await hooks.promotion();
      if (ordinaryFailure) throw ordinaryFailure;
      writes.push(record);
      durable = record;
    },
    clearTabExitCheckpoint: () => { events.push('clear'); offline.clearTabExitCheckpoint(); },
    writePersistedWorld: async (record, expected) => {
      if (expected !== undefined) {
        assert.equal(expected, held, 'selected writer must pass exact durable CAS base');
        if (failCAS) throw Error('test CAS rejection');
      }
      if (hooks.write) await hooks.write(record);
      writes.push(record);
      durable = record;
    },
    WorldSession: class {
      constructor(core) { this.core=core; events.push('session:' + core.worldOverview().minute); }
      saveWorld() { return this.core.captureBytes(); }
    },
    residentContinuity: {},
    shadowObserver: { attach() { events.push('attach'); }, resetWorld() {} },
    residentAI: { attach() {}, suspend() {}, startAutomatically() {}, resetWorld() {} },
    observerStore: { setRuntime(mode) { events.push('status:' + mode); },
      resetWorld() {}, getSnapshot() { return { simulationSpeed: 1 }; } },
    document: { visibilityState: 'visible' },
    createWorld() { throw Error('a saved world may never create a replacement'); },
    startSimulationClock: () => events.push('ticks'),
    drawWorld() {},
    console: { error() {} },
  })();
  function makeClientWith(record) {
    const core = createClient('replacement');
    assert(core.restoreSnapshotBase64(record.snapshotBase64));
    return core;
  }
  return { bootState, events, writes, clients, getDurable: () => durable, makeClientWith };
}
try {
  setStorage(fakeStore);
  snapshotMap.set(base.snapshotBase64, base);
  snapshotMap.set(guarded.snapshotBase64, guarded);
  snapshotMap.set(corruptOrdinary.snapshotBase64, corruptOrdinary);
  snapshotMap.set(validOrdinary.snapshotBase64, validOrdinary);

  // A failing implementation produces an unhandled rejection and fails this
  // Node process. Exercise successful release timing on the same path as well.
  for (const abort of [false, true]) {
    let entered, settle;
    const writing = new Promise(resolve => { entered = resolve; });
    const gate = new Promise(resolve => { settle = resolve; });
    const doc = await bootWith(['new'], base, false, null, { async write() {
      entered();
      await gate;
      if (abort) throw new DOMException('controlled write abort', 'AbortError');
    } });
    const capture = doc.bootState.capture(validOrdinary, false);
    await writing;
    doc.bootState.teardown();
    assert.equal(doc.events.filter(e => e === 'release').length, 0);
    assert.equal(await doc.bootState.capture(validOrdinary, false), false, 'no writes after teardown');
    settle();
    assert.equal(await capture, !abort);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(doc.events.filter(e => e === 'release').length, 1);
    assert.equal(doc.writes.length, abort ? 0 : 1);
    assert.deepEqual(doc.getDurable(), abort ? base : validOrdinary);
  }
  console.log('PASS teardown releases once after successful or aborted checkpoint');
  assert(offline.stageTabExitCheckpoint(guarded, base));
  const changedBase = { ...base, snapshotBase64: binary(8, 4) };
  assert.equal(offline.readTabExitCheckpoint(changedBase), null,
    'matching timestamps must not resurrect a guarded checkpoint from different bytes');
  snapshotMap.set(changedBase.snapshotBase64, changedBase);
  const unrelated = await bootWith(['old'], changedBase);
  assert(unrelated.events.includes('ticks') && unrelated.writes.length === 0,
    'stale guarded metadata must not block valid unrelated durable history');

  assert(offline.stageTabExitCheckpoint(guarded, base));
  const mixed = await bootWith(['old', 'new']);
  assert.deepEqual(mixed.events.filter(x => x.startsWith('restore:')), [
    'restore:old:480', 'restore:old:483', 'restore:new:480', 'restore:new:483',
  ]);
  assert(mixed.events.includes('dispose:old') && mixed.events.includes('session:483'));
  assert(mixed.events.includes('clear') && mixed.events.includes('ticks'));
  assert.deepEqual(mixed.writes, [guarded]);
  assert.equal(offline.readTabExitCheckpoint(base), null);

  assert(offline.stageTabExitCheckpoint(guarded, base));
  const unsupported = await bootWith(['old']);
  assert.deepEqual(unsupported.writes, []);
  assert(unsupported.events.includes('status:error') && unsupported.events.includes('release'));
  assert(!unsupported.events.includes('ticks') && !unsupported.events.includes('clear'));
  assert.deepEqual(offline.readTabExitCheckpoint(base), guarded);

  const conflicted = await bootWith(['new'], base, true);
  assert.deepEqual(conflicted.writes, []);
  assert(conflicted.events.includes('dispose:new') && conflicted.events.includes('release'));
  assert(!conflicted.events.includes('ticks') && !conflicted.events.includes('clear'));
  assert.deepEqual(offline.readTabExitCheckpoint(base), guarded);

  assert(offline.stageTabExitCheckpoint(corruptOrdinary, base));
  const ordinary = await bootWith(['old', 'new']);
  assert.deepEqual(ordinary.writes, []);
  assert(ordinary.events.includes('session:480') && ordinary.events.includes('clear') && ordinary.events.includes('ticks'));
  assert(!ordinary.events.some(x => x.startsWith('restore:new')));

  const key='lifelens-exit-checkpoint-v1';
  const normalEnvelope=JSON.stringify({base: {worldSeed:base.worldSeed,minute:base.minute,savedAtWallMs:base.savedAtWallMs,earthOrigin:base.earthOrigin},record:validOrdinary});
  assert(offline.stageTabExitCheckpoint(validOrdinary,base));
  assert.equal(backing.get(key),normalEnvelope,'normal v8 exit has no additional bytes');
  const healthy=await bootWith(['new']);
  assert.deepEqual(healthy.writes,[validOrdinary]);
  assert(healthy.events.includes('session:483')&&healthy.events.includes('clear'));

  assert(offline.stageTabExitCheckpoint(validOrdinary,base));
  const abortAfterA=new offline.OrdinaryExitPromotionFailure(Error('transaction abort'),true,false);

  // Real production boot/lifecycle functions, controlled IO promises, not a native IDB test.
  for (const delayedCase of ['first','reopen']) {
    function deferred() {
      let release;
      const until = new Promise(resolve => { release = resolve; });
      return { release, until };
    }
    const record = (minute, salt) => {
      const r = {...base, minute, savedAtWallMs:base.savedAtWallMs+minute-480, snapshotBase64:binary(8,salt)};
      snapshotMap.set(r.snapshotBase64,r);
      return r;
    };
    const visibility=record(481,41), exit=record(482,42);
    const promotionEntered=deferred(), abortPromotion=deferred(), writeEntered=deferred(), allowCommit=deferred();
    const trace=[];
    const hook=async r=>{
      trace.push('begin:'+r.minute);
      if(r.minute===481){writeEntered.release();await allowCommit.until;}
      trace.push('complete:'+r.minute);
    };
    try {
      const initial=backing.get(key);
      setStorage({...fakeStore,setItem(k,v){
        if(v.includes('baseSnapshotBase64'))throw new DOMException('simulated quota','QuotaExceededError');
        fakeStore.setItem(k,v);
      }});
      const booting=bootWith(['new'],base,false,abortAfterA,{
        async promotion(){trace.push('promotion:start');promotionEntered.release();await abortPromotion.until;trace.push('promotion:abort');},
        write:hook,
      });
      await promotionEntered.until;
      assert.equal(backing.get(key),initial);
      abortPromotion.release();
      let doc=await booting;
      const held=backing.get(key);
      assert.equal(offline.readHeldOrdinaryExitCheckpoint()?.minute,483);
      assert.equal(doc.getDurable().minute,480);
      if(delayedCase==='reopen'){
        doc=await bootWith(['new'],base,false,null,{write:hook});
        assert(!doc.events.includes('ordinary-promotion'));
      }
      const v=doc.bootState.dispatch(visibility,'visibilitychange');
      await writeEntered.until;
      const e=doc.bootState.dispatch(exit,'pagehide');
      assert.deepEqual(trace,['promotion:start','promotion:abort','begin:481']);
      assert.equal(doc.getDurable().minute,480);
      console.log('DELAYED_EXIT '+JSON.stringify({case:delayedCase,
        durable:480,pending:481,exit:482,held:offline.readHeldOrdinaryExitCheckpoint()?.minute??null,
        replacement:offline.readTabExitCheckpoint(base)?.minute??null}));
      assert.equal(backing.get(key),held,'pagehide must not replace the held checkpoint before pending commit');
      allowCommit.release();
      await Promise.all([v,e]);
      assert.deepEqual(trace,['promotion:start','promotion:abort','begin:481','complete:481','begin:482','complete:482']);
      assert.deepEqual(doc.getDurable(),exit);
      assert.equal(backing.get(key),held);
      console.log('DELAYED_PASS '+delayedCase+' '+trace.join(','));
    } finally {
      abortPromotion.release();allowCommit.release();
      backing.delete(key);setStorage(fakeStore);
    }
    assert(offline.stageTabExitCheckpoint(validOrdinary,base));
  }
  const interrupted=await bootWith(['new'],base,false,abortAfterA);
  assert(!interrupted.events.includes('ticks')&&!interrupted.events.includes('clear'));
  assert(interrupted.events.includes('status:error')&&interrupted.events.includes('release'));
  assert.equal(JSON.parse(backing.get(key)).baseSnapshotBase64,base.snapshotBase64);
  const retry=await bootWith(['new']);
  assert.deepEqual(retry.writes,[validOrdinary]);
  assert(retry.events.includes('session:483')&&retry.events.includes('clear'));

  assert(offline.stageTabExitCheckpoint(validOrdinary,base));
  await bootWith(['new'],base,false,abortAfterA);
  const newC=await bootWith(['new'],changedBase);
  assert.deepEqual(newC.writes,[],'same metadata but different C bytes never promote old B');
  assert(!newC.events.includes('ordinary-promotion')&&newC.events.includes('session:480'));

  assert(offline.stageTabExitCheckpoint(validOrdinary,base));
  setStorage({...fakeStore, setItem(key,value) {
    if(value.includes('baseSnapshotBase64'))throw new DOMException('simulated quota','QuotaExceededError');
    fakeStore.setItem(key,value);
  }});
  const noProof=await bootWith(['new'],base,false,abortAfterA);
  assert(noProof.events.includes('status:ready')&&noProof.events.includes('session:480'));
  assert(noProof.events.some(x=>x.startsWith('notice:'))&&!noProof.events.includes('clear'));
  assert.deepEqual(offline.readHeldOrdinaryExitCheckpoint(),validOrdinary);
  assert.equal(offline.readTabExitCheckpoint(base),null);
  assert(backing.get(key).length<normalEnvelope.length,'quota hold is smaller than the legacy envelope');
  const noRetry=await bootWith(['new']);
  assert(!noRetry.events.includes('ordinary-promotion')&&noRetry.events.includes('session:480'));
  assert.deepEqual(offline.readHeldOrdinaryExitCheckpoint(),validOrdinary);
  {
    const sample = (minute, wallDelta, byte) => {
      const value = { ...base, minute, savedAtWallMs:base.savedAtWallMs+wallDelta,
        snapshotBase64:binary(8,byte) };
      snapshotMap.set(value.snapshotBase64,value);
      return value;
    };
    const early = sample(481,500,9);
    const newer = sample(484,1200,10);
    const evenLater = sample(485,1300,11);
    const replay = sample(480,2000,12);
    const replayNext = sample(481,2050,13);

    const retained = backing.get(key);
    // Run the real reset and save capture in the first fallback document
    // and in a new document reopening the already-held recovery.
    for (const [label, observed] of [['first fallback',noProof],['same-tab reopen',noRetry]]) {
      const write = observed.bootState.capture(early);
      const next = offline.readHeldOrdinaryExitCheckpoint()?.minute ?? null;
      console.log('held-save-capture',label,JSON.stringify({ expected:validOrdinary.minute,
        actual:next, replacement:offline.readTabExitCheckpoint(base)?.minute ?? null }));
      assert.equal(backing.get(key),retained,label+' cannot replace the unproven newer recovery with an earlier exit');
      assert(await write,label+' retains ordinary durable saves');
      assert.deepEqual(observed.getDurable(),early);
      assert.deepEqual(offline.readHeldOrdinaryExitCheckpoint(),validOrdinary);
    }

    const laterDocument=await bootWith(['new'],newer);
    assert(laterDocument.events.includes('session:484'));
    assert(!laterDocument.events.includes('ordinary-promotion'));
    assert.deepEqual(laterDocument.getDurable(),newer,'older sidecar cannot replace newer durable bytes');
    assert(await laterDocument.bootState.capture(evenLater));
    assert.deepEqual(laterDocument.getDurable(),evenLater,'protected sidecar does not block normal newer progress');
    assert.equal(backing.get(key),retained,'the held bytes are not repurposed for a different recovery');

    // Exercise adoption after an intentional committed same-seed restart,
    // not the separately-tested replacement CAS itself.
    laterDocument.bootState.adoptReplay(laterDocument.makeClientWith(replay),replay);
    assert.equal(backing.has(key),false);
    const replayWrite=laterDocument.bootState.capture(replayNext);
    assert.deepEqual(offline.readTabExitCheckpoint(replay),replayNext,'new generation can stage after explicit replay');
    assert(await replayWrite);

    backing.delete(key);
    const normalDocument=await bootWith(['new']);
    const normalWrite=normalDocument.bootState.capture(early);
    assert.deepEqual(offline.readTabExitCheckpoint(base),early,'normal restore stages the next checkpoint');
    assert(await normalWrite);

    backing.delete(key);
    assert(offline.stageTabExitCheckpoint(validOrdinary,base));
    const promoted=await bootWith(['new']);
    assert.deepEqual(promoted.writes,[validOrdinary]);
    const postPromotion=promoted.bootState.capture(newer);
    assert.deepEqual(offline.readTabExitCheckpoint(validOrdinary),newer);
    assert(await postPromotion);
    console.log('PASS held ordinary recovery never regresses on exit; later saves, intentional replay and normal handoff are unchanged');
  }
  setStorage(fakeStore);
  backing.delete(key);
  console.log('PASS ordinary v8 promotion, exact retry, changed predecessor refusal and compact quota hold');

  const firstChoice = await bootWith(['old', 'new'], guarded);
  assert(firstChoice.events.includes('dispose:old') && firstChoice.events.includes('session:483'));
  assert(firstChoice.events.includes('ticks'));
  assert.deepEqual(firstChoice.writes, []);

  setStorage({ getItem() { throw Error('disabled'); }, setItem() { throw Error('quota'); } });
  assert.equal(offline.stageTabExitCheckpoint(guarded, base), false);
  assert.equal(offline.readTabExitCheckpoint(base), null);
  const withoutStorage = await bootWith(['old']);
  assert(withoutStorage.events.includes('session:480') && withoutStorage.events.includes('ticks'));
} finally { restoreStorage(); }
console.log('PASS guarded v9 handoff: exact lineage, candidate order, compare-and-swap, pause, and ordinary fallback');
