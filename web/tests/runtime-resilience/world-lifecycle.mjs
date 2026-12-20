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
  function fixture(speed, running = false, options = {}) {
    observerStore.resetWorld();
    observerStore.update({ simulationSpeed: speed });
    const calls = [];
    const clock = {
      speed,
      resetAccumulator() { calls.push('reset-clock'); },
      setSpeed(value) { this.speed = value; calls.push('speed-clock'); },
      stop() { calls.push('frozen'); },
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
    let acceptWrite, rejectWrite, resolveCaptured;
    const pendingWrite = new Promise((ok, no) => { acceptWrite = ok; rejectWrite = no; });
    const captured = new Promise(ok => { resolveCaptured = ok; });
    const A = { key:'active-world', schemaVersion:1, worldSeed:'88', minute:623,
      snapshotBase64:'AAAA',earthOrigin:null,savedAtWallMs:2000 };
    const candidate = { worldOverview: () => ({ worldSeed:'42',minute:480 }),
      dispose: () => calls.push('dispose-B') };
    const predecessor = { worldOverview: () => ({ worldSeed:'88',minute:623 }),
      prepareExplicitNewWorld(seed,earth) {
        calls.push(['stage',seed,earth]);
        if (options.refuseEarth && earth) throw Error('refused');
        return { bridge:candidate, worldSeed:seed, minute:480, snapshotBase64:'BBBB', earthOrigin:earth };
      }, dispose: () => calls.push('dispose-A') };
    class PredecessorChanged extends Error {}
    const dependencies = {
      worldSession: { createWorld: seed => { calls.push('world:' + seed); } },
      worldWriterLease: { active:true },
      authoritativeWorldReady: true, stopped:false, document:{visibilityState:'visible'},
      SeedReplayPredecessorChanged:PredecessorChanged,
      writePreparedExplicitNewWorld(record, base, lease, signal) {
        assert.deepEqual(base,A);
        assert.equal(lease.active,true);
        assert.equal(signal.aborted,false);
        resolveCaptured(record);
        calls.push('write-explicit');
        return pendingWrite;
      },
      WorldSession:class { constructor(core,continuity,restored) { assert.equal(core,candidate); assert.equal(restored,true); calls.push('adopt-B'); } },
      residentContinuity:{},
      storageStatus: message => { calls.push(['status',message]); },
      onWorldVisibility: () => calls.push('resume'),
      replayCurrentSeed: seed => { calls.push(['existing-replay',seed]); },
      initialDurable:options.noPrior ? null : A,
      ownedCore:predecessor,
      fastForwardRunning: running,
      viewNavigationPending: false,
      seedReplayOperation: null,
      saveCheckpoint: () => { calls.push('save-world'); },
      generateWorldSeed: () => '123',
      characterLayer: null,
      simulationClock: clock,
      observerStore,
      shadowObserver: { resetWorld() { calls.push('reset-shadow'); }, attach() { calls.push('attach-shadow'); } },
      residentAI: { resetWorld() { calls.push('reset-resident-ai'); }, attach() { calls.push('attach-resident-ai'); }, suspend() {} },
      threeWorldRenderer: renderer,
      fieldRenderer,
      refresh: () => { calls.push('refresh'); },
    };
    const api = new Function(...Object.keys(dependencies),
      'let centerX,centerY,followResidents,localPanX,localPanZ,residentSnapshot,terrain,activeEarthOrigin;\n'
      + 'let storageWorld=0, storageNoticeOrder=0, lastDurableCheckpoint=initialDurable, firstRestoredPredecessor=null; let pendingSaves=Promise.resolve(); activeEarthOrigin=null;\n'
      + engine.slice(begin, end)
      + '\nreturn {createWorld,createEarthWorld,storageWorld:()=>storageWorld,ownedSeed:()=>ownedCore.worldOverview().worldSeed,flush:()=>pendingSaves};')(...Object.values(dependencies));
    return { ...api, clock, renderer, fieldRenderer, calls,captured,acceptWrite,rejectWrite,PredecessorChanged };
  }
  for (const speed of [0, 4]) {
    const f = fixture(speed);
    f.createWorld('42', true);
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
  active.createWorld('43', true);
  assert.deepEqual(active.calls, [], 'new-world actions must be ignored during yielded fast-forward work');
  assert.equal(active.storageWorld(), 0, 'blocked creation must not change save notice lineage');
  assert.deepEqual([...active.fieldRenderer.observedWildlife], ['previous-world-deer']);
  assert.equal(observerStore.getSnapshot().simulationSpeed, 4);
  // Run the real checkpoint/navigation functions with a deferred IDB write.
  const staged = fixture(1);
  staged.createWorld('42');
  assert.equal(staged.ownedSeed(),'88','display authority remains A during Genesis');
  const approved = await staged.captured;
  assert.equal(approved.worldSeed,'42');
  assert.equal(staged.ownedSeed(),'88','A still owns the renderer during the actual transaction');
  assert(!staged.calls.includes('adopt-B'));
  staged.createWorld('43');
  assert.equal(staged.calls.filter(x=>Array.isArray(x)&&x[0]==='stage').length,1,'duplicate confirmed entry cannot stage B twice');
  staged.acceptWrite(approved);
  await staged.flush();
  assert.equal(staged.ownedSeed(),'42');
  assert(staged.calls.indexOf('write-explicit')<staged.calls.indexOf('adopt-B'));
  assert(staged.calls.indexOf('adopt-B')<staged.calls.indexOf('dispose-A'));
  assert(!staged.calls.includes('save-world'),'successful Genesis does not duplicate the durable write');
  assert.equal(staged.storageWorld(),1);
  for (const stale of [false,true]) {
    const blocked=fixture(1);
    blocked.createWorld('42');
    await blocked.captured;
    blocked.rejectWrite(stale?new blocked.PredecessorChanged('C exists'):Error('AbortError'));
    await blocked.flush();
    assert.equal(blocked.ownedSeed(),'88','failure must never expose B');
    assert(blocked.calls.includes('dispose-B')&&!blocked.calls.includes('dispose-A')&&!blocked.calls.includes('adopt-B'));
    assert.equal(blocked.storageWorld(),0);
  }
  const rejectedEarth=fixture(1,false,{refuseEarth:true});
  assert.equal(rejectedEarth.createEarthWorld(0,0),false);
  assert.equal(rejectedEarth.ownedSeed(),'88');
  assert(!rejectedEarth.calls.includes('write-explicit'));
  const noPrior=fixture(1,false,{noPrior:true});
  noPrior.createWorld('42');
  assert(!noPrior.calls.some(x=>Array.isArray(x)&&x[0]==='stage'),'explicit Genesis may not replace an uncommitted A');
  console.log('PASS further Genesis leaves A visible until the durable commit and retains the original early Earth rejection');

  // A view must never leave before the commit or on a failed write.
  const saveBegin = engine.indexOf('function saveCheckpoint(');
  const saveEnd = engine.indexOf('let angle =', saveBegin);
  const replayBegin = engine.indexOf('function replayCurrentSeed(');
  const replayEnd = engine.indexOf('function createWorld(', replayBegin);
  assert(replayBegin >= 0 && replayEnd > replayBegin);
  const intervalBegin = engine.indexOf('const checkpointTimer = window.setInterval(');
  const periodicGuard = engine.indexOf('let periodicCheckpointPending');
  const timerBegin = periodicGuard >= 0 ? periodicGuard : intervalBegin;
  const timerEnd = engine.indexOf('}, 15000);', timerBegin) + '}, 15000);'.length;
  assert(saveBegin >= 0 && saveEnd > saveBegin && timerBegin >= 0 && timerEnd > timerBegin);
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
      activeEarthOrigin: null,
      pendingSaves: Promise.resolve(),
      window: { setInterval: callback => { tickCheckpoint = callback; } },
      firstRestoredPredecessor: null,
      storageNoticeOrder: 0,
      storageWorld: 1,
      retainedOrdinaryExitGeneration: null,
      storageNotice: null,
      SeedReplayPredecessorChanged: class extends Error {},
      authoritativeWorldReady: ready,
      lastDurableCheckpoint: null,
      stageTabExitCheckpoint: () => calls.push('stage-exit'),
      storageStatus: message => calls.push(['error', message]),
      writePersistedWorld: saved => { calls.push(['write', saved.worldSeed, saved.minute]); return commit; },
      viewNavigationPending: false,
      seedReplayOperation: null,
      fastForwardRunning: running,
      observerStore: { getSnapshot: () => ({ runtime: { status: ready ? 'ready' : 'loading' } }) },
      residentAI: { suspend: value => calls.push(value ? 'suspend' : 'resume') },
      simulationClock: {
        stop: () => calls.push('stop'), start: () => calls.push('start'),
        resetAccumulator: () => calls.push('reset-accumulator'),
      },
      document: { visibilityState: 'visible' },
    };
    const api = new Function(...Object.keys(deps),
      'const reportStorage = storageStatus; storageStatus = (message, order, failedSave) => {'
      + 'storageNotice = message === null ? null : { order, failedSave }; reportStorage(message); };\n'
      + engine.slice(saveBegin, saveEnd)
      + engine.slice(replayBegin, replayEnd)
      + engine.slice(timerBegin, timerEnd)
      + '\nreturn {navigateAfterViewCheckpoint,onWorldPageHide,onWorldPageShow,saveCheckpoint,replayCurrentSeed};')(...Object.values(deps));
    return { ...api, calls, finish, reject, tickCheckpoint, setMinute: value => { minute = value; } };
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
  const noDurable = navigationFixture();
  const firstSave = noDurable.saveCheckpoint(1000);
  await settle();
  noDurable.reject(new DOMException('test quota', 'QuotaExceededError'));
  assert.equal(await firstSave, false);
  const noticeHistory = () => noDurable.calls.filter(call => Array.isArray(call) && call[0] === 'error');
  const beforeReplay = noticeHistory();
  assert.deepEqual(beforeReplay, [['error', '월드 저장 실패: 저장 공간이 부족합니다.']]);
  assert.equal(await noDurable.replayCurrentSeed('12345'), false);
  assert.deepEqual(noticeHistory(), beforeReplay, 'a refused replay must not hide the first save failure');
  assert.equal(noDurable.calls.filter(call => Array.isArray(call) && call[0] === 'write').length, 1);

  const unconfirmed = navigationFixture();
  assert.equal(await unconfirmed.replayCurrentSeed('12345'), false);
  assert(unconfirmed.calls.some(call => Array.isArray(call) && call[0] === 'error'
    && call[1].includes('저장본을 확인하지 못해') && !call[1].includes('저장본은 유지했습니다')));
  assert(!unconfirmed.calls.some(call => Array.isArray(call) && call[0] === 'write'));
  console.log('PASS periodic saves bound snapshot captures under backpressure; lifecycle saves and retry survive');
  console.log('PASS view navigation waits for a durable world checkpoint and retains the view on error');
  console.log('PASS world lifecycle: selection reset, clock/render speed alignment, wildlife reset, fast-forward isolation');
} finally {
  rmSync(temporary, { recursive: true, force: true });
}

