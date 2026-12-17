import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dirname, '../../src');
const temporary = mkdtempSync(join(tmpdir(), 'lifelens-lifecycle-'));
try {
  writeFileSync(join(temporary, 'package.json'), '{"type":"module"}');
  const compiled = new Set();
  function compile(path) {
    const target = join(temporary, path.replace(/\.ts$/, '.js'));
    if (compiled.has(path)) return target;
    compiled.add(path);
    const source = stripTypeScriptTypes(readFileSync(join(root, path), 'utf8'), { mode: 'transform' });
    const code = source.replace(/(from\s+['"])(\.[^'"]+)(['"])/g, (_, prefix, dependency, suffix) => {
      const resolved = resolve(root, dirname(path), dependency + '.ts');
      compile(resolved.slice(root.length + 1));
      return prefix + dependency + '.js' + suffix;
    });
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, code);
    return target;
  }
  const { observerStore } = await import(pathToFileURL(compile('state/observer-store.ts')));
  observerStore.update({ civilization: { available: true, settlements: [{ id: '7' }] } });
  observerStore.selectSettlement('7');
  assert.equal(observerStore.getSnapshot().selectedSettlementId, '7');
  observerStore.resetWorld();
  assert.equal(observerStore.getSnapshot().selectedSettlementId, null, 'a new world cannot retain old settlement selection');

  // Execute the production new-world orchestration with injected runtime and
  // renderer dependencies. No browser/WASM boot or duplicate reset logic.
  const engine = stripTypeScriptTypes(readFileSync(join(root, 'observer-engine.ts'), 'utf8'), { mode: 'transform' });
  const begin = engine.indexOf('function createWorld(');
  const end = engine.indexOf('function selectResident(', begin);
  assert(begin >= 0 && end > begin);
  function fixture(speed, running = false) {
    observerStore.resetWorld();
    observerStore.update({ simulationSpeed: speed });
    const calls = [];
    const clock = {
      speed,
      resetAccumulator() { calls.push('reset-clock'); },
      setSpeed(value) { this.speed = value; calls.push('speed-clock'); },
    };
    const renderer = {
      speed,
      selectedSettlement: '7',
      resetSocialEvents() {}, setSelectedResident() {}, setSelectedHumanTrace() {},
      setSelectedSettlement(value) { this.selectedSettlement = value; },
      setSimulationSpeed(value) { this.speed = value; calls.push('speed-renderer'); },
    };
    const fieldRenderer = {
      observedWildlife: new Set(['previous-world-deer']),
      resetMotion() { calls.push('reset-field-motion'); },
      resetWildlife() {
        this.observedWildlife.clear();
        calls.push('reset-field-wildlife');
      },
    };
    const dependencies = {
      worldSession: { createWorld: seed => { calls.push('world:' + seed); } },
      fastForwardRunning: running,
      viewNavigationPending: false,
      saveCheckpoint: () => { calls.push('save-world'); },
      generateWorldSeed: () => '123',
      characterLayer: null,
      simulationClock: clock,
      observerStore,
      shadowObserver: { resetWorld() { calls.push('reset-shadow'); } },
      residentAI: { resetWorld() { calls.push('reset-resident-ai'); } },
      threeWorldRenderer: renderer,
      fieldRenderer,
      refresh: () => { calls.push('refresh'); },
    };
    const api = new Function(...Object.keys(dependencies),
      'let centerX,centerY,followResidents,localPanX,localPanZ,residentSnapshot,terrain,activeEarthOrigin;\n'
      + 'let storageWorld=0;\n' + engine.slice(begin, end) + '\nreturn {createWorld, storageWorld:()=>storageWorld};')(...Object.values(dependencies));
    return { ...api, clock, renderer, fieldRenderer, calls };
  }
  for (const speed of [0, 4]) {
    const f = fixture(speed);
    f.createWorld('42');
    assert.equal(f.storageWorld(), 1, 'new world gets its own save notice lineage');
    assert(f.calls.indexOf('reset-shadow') < f.calls.indexOf('refresh'), 'shadow observations must clear before new-world refresh');
    assert(f.calls.indexOf('reset-resident-ai') < f.calls.indexOf('refresh'), 'live AI state must reset before new-world refresh');
    assert.equal(f.clock.speed, observerStore.getSnapshot().simulationSpeed, 'clock must match displayed new-world speed');
    assert.equal(f.renderer.speed, f.clock.speed, 'resident animation speed must match simulation');
    assert.equal(f.renderer.selectedSettlement, null);
    assert(f.calls.indexOf('reset-field-motion') >= 0
      && f.calls.indexOf('reset-field-motion') < f.calls.indexOf('refresh'),
      'new-world rendering must discard stale observed actor steps before refresh');
    const wildlifeReset = f.calls.indexOf('reset-field-wildlife');
    assert(wildlifeReset >= 0 && wildlifeReset < f.calls.indexOf('refresh'),
      'new-world rendering must discard prior wildlife before its first refresh');
    assert.equal(f.fieldRenderer.observedWildlife.size, 0);
    assert(f.calls.indexOf('reset-clock') < f.calls.indexOf('speed-clock'), 'old accumulated time must be discarded before changing speed');
  }
  const active = fixture(4, true);
  active.createWorld('43');
  assert.deepEqual(active.calls, [], 'new-world actions must be ignored during yielded fast-forward work');
  assert.equal(active.storageWorld(), 0, 'blocked creation must not change save notice lineage');
  assert.deepEqual([...active.fieldRenderer.observedWildlife], ['previous-world-deer']);
  assert.equal(observerStore.getSnapshot().simulationSpeed, 4);
  // Run the real checkpoint/navigation functions with a deferred IDB write.
  // A view must never leave before the commit or on a failed write.
  const saveBegin = engine.indexOf('function saveCheckpoint(');
  const saveEnd = engine.indexOf('let angle =', saveBegin);
  const intervalBegin = engine.indexOf('const checkpointTimer = window.setInterval(');
  const periodicGuard = engine.indexOf('let periodicCheckpointPending');
  const timerBegin = periodicGuard >= 0 ? periodicGuard : intervalBegin;
  const timerEnd = engine.indexOf('}, 15000);', timerBegin) + '}, 15000);'.length;
  assert(saveBegin >= 0 && saveEnd > saveBegin && timerBegin >= 0 && timerEnd > timerBegin);
  const freezeBegin = engine.indexOf('function stopForLostWriter(');
  const freezeEnd = engine.indexOf('function storageStatus(', freezeBegin);
  assert(freezeBegin >= 0 && freezeEnd > freezeBegin);
  const callsOnLoss = [];
  const liveLease = { active: false };
  const applyLoss = new Function('initial','calls',`
    let stopped=false, authoritativeWorldReady=true, worldWriterLease=initial, fastForwardRunning=true;
    const writerLostMessage='controlled loss status';
    const simulationClock={stop(){calls.push('stop');}};
    const shadowObserver={suspend(value){calls.push(['shadow',value]);}};
    const residentAI={suspend(value,reason){calls.push(['ai',value,reason]);}};
    const unbindActions=()=>calls.push('unbind');
    const observerStore={failFastForward(s){calls.push(['fast-stop',s]);},
      update(p){calls.push(['speed',p.simulationSpeed]);},
      setRuntime(r,s){calls.push(['runtime',r,s]);}};
    const console={warn(_,error){calls.push(['reason',error]);}};
    ${engine.slice(freezeBegin,freezeEnd)}
    return {stopForLostWriter,status:()=>[stopped,authoritativeWorldReady]};
  `)(liveLease,callsOnLoss);
  const lockError = new DOMException('controlled post-grant failure','AbortError');
  applyLoss.stopForLostWriter({ active: false },lockError);
  assert.deepEqual(callsOnLoss,[], 'ignore a loss from another lease');
  assert.deepEqual(applyLoss.status(),[false,true]);
  applyLoss.stopForLostWriter(liveLease,lockError);
  assert.deepEqual(applyLoss.status(),[true,false]);
  assert.deepEqual(callsOnLoss,['stop',['shadow',true],['ai',true,'stopped'],'unbind',
    ['fast-stop','controlled loss status'],['speed',0],['runtime','error','controlled loss status'],['reason',lockError]]);
  applyLoss.stopForLostWriter(liveLease,lockError);
  assert.equal(callsOnLoss.length,8,'terminal loss is handled once');

  function navigationFixture({ready = true, running = false} = {}) {
    const calls = [];
    let finish;
    let reject;
    let tickCheckpoint;
    let minute = 591;
    const commit = new Promise((resolve, fail) => { finish = resolve; reject = fail; });
    const deps = {
      worldSession: { saveWorld: () => { calls.push('capture'); return 'AA=='; } },
      stopped: false,
      ownedCore: { worldOverview: () => ({ worldSeed: '12345', minute }) },
      worldWriterLease: { active: true },
      writerLostMessage: 'controlled authority loss',
      activeEarthOrigin: null,
      pendingSaves: Promise.resolve(),
      window: { setInterval: callback => { tickCheckpoint = callback; } },
      firstRestoredPredecessor: null,
      storageNoticeOrder: 0,
      storageWorld: 1,
      storageNotice: null,
      authoritativeWorldReady: ready,
      lastDurableCheckpoint: null,
      stageTabExitCheckpoint: () => calls.push('stage-exit'),
      storageStatus: message => calls.push(['error', message]),
      writePersistedWorld: saved => { calls.push(['write', saved.worldSeed, saved.minute]); return commit; },
      viewNavigationPending: false,
      fastForwardRunning: running,
      observerStore: { getSnapshot: () => ({ runtime: { status: ready ? 'ready' : 'loading' } }) },
      residentAI: { suspend: value => calls.push(value ? 'suspend' : 'resume') },
      simulationClock: {
        stop: () => calls.push('stop'), start: () => calls.push('start'),
        resetAccumulator: () => calls.push('reset-accumulator'),
      },
      document: { visibilityState: 'visible' },
    };
    const api = new Function(...Object.keys(deps), engine.slice(saveBegin, saveEnd)
      + engine.slice(timerBegin, timerEnd)
      + '\nreturn {navigateAfterViewCheckpoint,onWorldPageHide,onWorldPageShow};')(...Object.values(deps));
    return { ...api, calls, finish, reject, tickCheckpoint, setMinute: value => { minute = value; },
      revoke: () => { deps.worldWriterLease.active = false; } };
  }
  const nav = navigationFixture();
  const switchView = nav.navigateAfterViewCheckpoint(() => nav.calls.push('navigate'));
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(nav.calls, ['suspend', 'stop', 'capture', ['write', '12345', 591]]);
  await nav.navigateAfterViewCheckpoint(() => nav.calls.push('duplicate-navigation'));
  nav.onWorldPageHide();
  assert(!nav.calls.includes('navigate'));
  nav.finish();
  await switchView;
  assert.deepEqual(nav.calls.slice(-2), [['write', '12345', 591], 'navigate']);
  nav.onWorldPageShow({ persisted: true });
  assert.deepEqual(nav.calls.slice(-3), ['resume', 'reset-accumulator', 'start']);

  const failed = navigationFixture();
  const attempt = failed.navigateAfterViewCheckpoint(() => failed.calls.push('navigate'));
  await Promise.resolve();
  await Promise.resolve();
  failed.reject(new Error('test disk failure'));
  await attempt;
  assert(!failed.calls.includes('navigate'));
  assert(failed.calls.some(call => Array.isArray(call) && call[1].includes('test disk failure')));
  assert.deepEqual(failed.calls.slice(-3), ['resume', 'reset-accumulator', 'start']);

  for (const opts of [{ ready: false }, { running: true }]) {
    const blocked = navigationFixture(opts);
    await blocked.navigateAfterViewCheckpoint(() => blocked.calls.push('navigate'));
    assert.deepEqual(blocked.calls, []);
  }
  const periodic = navigationFixture();
  const settle = () => new Promise(resolve => setImmediate(resolve));
  periodic.tickCheckpoint();
  await settle();
  for (let i = 592; i <= 599; i++) {
    periodic.setMinute(i);
    periodic.tickCheckpoint();
  }
  assert.equal(periodic.calls.filter(call => call === 'capture').length, 1,
    'a stalled IndexedDB write must not retain a full snapshot per periodic interval');
  periodic.setMinute(600);
  periodic.onWorldPageHide();
  assert(periodic.calls.includes('stage-exit'), 'page exit must still stage the latest world immediately');
  periodic.setMinute(601);
  const switchAfterBackpressure =
    periodic.navigateAfterViewCheckpoint(() => periodic.calls.push('navigate'));
  assert(!periodic.calls.includes('navigate'));
  periodic.finish();
  await switchAfterBackpressure;
  assert.deepEqual(periodic.calls.filter(call => Array.isArray(call) && call[0] === 'write')
    .map(call => call[2]), [591, 600, 601], 'retained lifecycle saves must remain in capture order');
  assert.equal(periodic.calls.at(-1), 'navigate');
  periodic.onWorldPageShow({ persisted: true });
  periodic.setMinute(602);
  periodic.tickCheckpoint();
  await settle();
  assert.deepEqual(periodic.calls.at(-1), ['write', '12345', 602],
    'periodic autosave must restart when the backlog clears');
  const revoked = navigationFixture();
  const startedBeforeLoss = revoked.tickCheckpoint();
  await settle();
  revoked.setMinute(603);
  const navigationQueued = revoked.navigateAfterViewCheckpoint(() => revoked.calls.push('must-not-navigate'));
  revoked.revoke();
  revoked.finish(); // this controlled write had started before revocation
  await Promise.all([startedBeforeLoss,navigationQueued]);
  assert.deepEqual(revoked.calls.filter(call => Array.isArray(call) && call[0] === 'write'),
    [['write','12345',591]], 'queued save cannot write after loss; do not claim started write canceled');
  assert(!revoked.calls.includes('must-not-navigate'));
  const cleanupMark = engine.indexOf('void boot();');
  const cleanupStart = engine.indexOf('const lease = worldWriterLease;', cleanupMark);
  const cleanupEnd = engine.indexOf('shadowObserver.dispose();', cleanupStart);
  assert(cleanupMark >= 0 && cleanupStart > cleanupMark && cleanupEnd > cleanupStart);
  const stopWithQueue = new Function('pendingSaves','testLease',
    'let worldWriterLease=testLease;\n' + engine.slice(cleanupStart,cleanupEnd));
  const queueError = Error('controlled queued rejection after lock loss');
  const teardownErrors = [];
  const observeUnhandled = error => teardownErrors.push(error);
  let releasesAfterFailure = 0;
  process.on('unhandledRejection',observeUnhandled);
  try {
    let rejectQueue;
    const failedQueue = new Promise((_,reject)=>{rejectQueue=reject;});
    const originalResult = assert.rejects(failedQueue, error=>error===queueError);
    stopWithQueue(failedQueue,{release(){releasesAfterFailure++;}});
    rejectQueue(queueError);
    await originalResult;
    await settle();
    assert.equal(releasesAfterFailure,1,'release even when the pending queue rejects');
    assert.deepEqual(teardownErrors,[],'do not create a detached rejected cleanup promise');
  } finally { process.off('unhandledRejection',observeUnhandled); }
  const periodicFailure = navigationFixture();
  periodicFailure.tickCheckpoint();
  await settle();
  periodicFailure.reject(new Error('test disk failure'));
  await settle();
  periodicFailure.setMinute(630);
  periodicFailure.tickCheckpoint();
  await settle();
  assert(periodicFailure.calls.some(call => Array.isArray(call) && call[0] === 'write' && call[2] === 630),
    'an aborted write must not permanently suppress ordinary autosaves');
  console.log('PASS periodic saves bound snapshot captures under backpressure; lifecycle saves and retry survive');
  console.log('PASS view navigation waits for a durable world checkpoint and retains the view on error');
  console.log('PASS world lifecycle: selection reset, clock/render speed alignment, wildlife reset, fast-forward isolation');
} finally {
  rmSync(temporary, { recursive: true, force: true });
}

