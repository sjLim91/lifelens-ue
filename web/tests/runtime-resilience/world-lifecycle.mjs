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
      storageNotice: null,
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


  // Desktop buttons and Enter use the same real React callbacks. Exercise
  // those callbacks through the existing staged-save fixture.
  const app = readFileSync(join(root, 'App.tsx'), 'utf8');
  const panelBegin = app.indexOf('function ObserverPanel(');
  const panelEnd = app.indexOf('\nfunction ', panelBegin + 1);
  const desktopPanel = app.slice(panelBegin, panelEnd);
  assert(panelBegin >= 0 && panelEnd > panelBegin);
  assert(app.includes('{mobileViewport ? null : <ObserverPanel'));
  assert(desktopPanel.includes('onClick={createWorld}'));
  assert(desktopPanel.includes('onClick={createWorldFromSeed}'));
  assert(desktopPanel.includes("if (event.key === 'Enter') createWorldFromSeed();"));
  const desktopBegin = desktopPanel.indexOf('  const createWorld =');
  const desktopEnd = desktopPanel.indexOf('\n  return (', desktopBegin);
  assert(desktopBegin >= 0 && desktopEnd > desktopBegin);
  const desktopHandlers = new Function('observerActions', 'window', 'seed', 'setSeedError', 'controlsDisabled',
    stripTypeScriptTypes(desktopPanel.slice(desktopBegin, desktopEnd), { mode: 'transform' })
    + '\nreturn {createWorld,createWorldFromSeed};');
  const { observerActions } = await import(pathToFileURL(compile('state/observer-actions.ts')));
  function desktopRequest(f, action, input, approve, repeat = 1, controlsDisabled = false) {
    const confirmation = [], errors = [];
    const unbind = observerActions.bind(f);
    try {
      const handlers = desktopHandlers(observerActions, {
        confirm(message) { confirmation.push(message); return approve; },
      }, input, value => errors.push(value), controlsDisabled);
      for (let n = 0; n < repeat; ++n) handlers[action]();
    } finally { unbind(); }
    return { confirmation, errors };
  }

  const blank = fixture(1);
  assert.deepEqual(desktopRequest(blank, 'createWorldFromSeed', '  ', true), { confirmation: [], errors: [true] });
  assert.deepEqual(blank.calls, []);
  for (const [action, input, seed] of [
    ['createWorld', '', '123'],
    ['createWorldFromSeed', ' 42 ', '42'],
    ['createWorldFromSeed', '88', '88'],
  ]) {
    const declined = fixture(1);
    const denied = desktopRequest(declined, action, input, false);
    assert.equal(denied.confirmation.length, 1);
    assert.deepEqual(denied.errors, []);
    assert.deepEqual(declined.calls, [], 'Cancel must not prepare or write a replacement');
    assert.equal(declined.ownedSeed(), '88');
    assert.equal(declined.storageWorld(), 0);

    const accepted = fixture(1);
    const affirm = desktopRequest(accepted, action, input, true, seed === '88' ? 1 : 2);
    assert.equal(affirm.confirmation.length, seed === '88' ? 1 : 2);
    if (seed === '88') {
      assert.deepEqual(accepted.calls, [['existing-replay', '88']]);
      continue;
    }
    const row = await accepted.captured;
    assert.equal(row.worldSeed, seed);
    assert.equal(accepted.ownedSeed(), '88', 'A remains visible before committing B');
    assert(!accepted.calls.includes('adopt-B'));
    assert.equal(accepted.calls.filter(call => call === 'write-explicit').length, 1);
    assert.equal(accepted.calls.filter(call => Array.isArray(call) && call[0] === 'stage').length, 1);
    accepted.acceptWrite(row);
    await accepted.flush();
    assert(accepted.calls.indexOf('write-explicit') < accepted.calls.indexOf('adopt-B'));
    assert(!accepted.calls.includes('save-world'), 'approval commits only the replacement');
  }
  const disabled = fixture(1);
  assert.deepEqual(desktopRequest(disabled, 'createWorldFromSeed', '42', true, 1, true),
    { confirmation: [], errors: [] });
  assert.deepEqual(disabled.calls, []);
  console.log('PASS desktop confirmation gates world replacement, rejects empty seeds and preserves the committed save on cancel');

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
  function navigationFixture({ready = true, running = false, overview} = {}) {
    const calls = [];
    let finish;
    let reject;
    let tickCheckpoint;
    let minute = 591;
    const commit = new Promise((resolve, fail) => { finish = resolve; reject = fail; });
    const deps = {
      worldSession: { saveWorld: () => { calls.push('capture'); return 'AA=='; } },
      stopped: false,
      ownedCore: { worldOverview: overview ?? (() => ({ worldSeed: '12345', minute })) },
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
      + engine.slice(engine.indexOf('function startExplicitNewWorld('), engine.indexOf('function resetAfterWorldCreated('))
      + engine.slice(timerBegin, timerEnd)
      + '\nreturn {navigateAfterViewCheckpoint,onWorldPageHide,onWorldPageShow,saveCheckpoint,replayCurrentSeed,startExplicitNewWorld};')(...Object.values(deps));
    return { ...api, calls, finish, reject, tickCheckpoint, revoke: () => { deps.worldWriterLease.active = false; },
      setMinute: value => { minute = value; } };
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
  const lostWriter = navigationFixture();
  const admitted = lostWriter.saveCheckpoint(5000);
  await settle();
  lostWriter.setMinute(592);
  const queued = lostWriter.saveCheckpoint(5001);
  lostWriter.revoke();
  lostWriter.finish();
  assert.equal(await admitted, true, 'a write which already passed put is not rolled back');
  assert.equal(await queued, false, 'the previously queued capture cannot start a revoked write');
  assert.deepEqual(lostWriter.calls.filter(c => Array.isArray(c) && c[0] === 'write'),
    [['write', '12345', 591]]);
  const lostNavigation = navigationFixture();
  const alreadyWriting = lostNavigation.tickCheckpoint();
  await settle();
  lostNavigation.setMinute(603);
  const deferredView = lostNavigation.navigateAfterViewCheckpoint(() => lostNavigation.calls.push('must-not-navigate'));
  lostNavigation.revoke();
  lostNavigation.finish();
  await Promise.all([alreadyWriting, deferredView]);
  assert.deepEqual(lostNavigation.calls.filter(c => Array.isArray(c) && c[0] === 'write'), [['write','12345',591]]);
  assert(!lostNavigation.calls.includes('must-not-navigate'), 'revoked observer cannot navigate even after the prior accepted commit');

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

  for (const earth of [null, {latitudeDeg:35,longitudeDeg:129}]) {
    assert.equal(noDurable.startExplicitNewWorld('98765', earth), false);
    assert.deepEqual(noticeHistory(), beforeReplay, 'a refused world replacement must retain the actual failure reason');
  }
  const awaitingFirst = navigationFixture();
  assert.equal(awaitingFirst.startExplicitNewWorld('98765', null), false);
  const waitingNotices = () => awaitingFirst.calls.filter(c => Array.isArray(c) && c[0] === 'error');
  assert.match(waitingNotices().at(-1)[1], /저장본이 아직 확인되지/);
  assert(!awaitingFirst.calls.some(c => Array.isArray(c) && c[0] === 'write'));
  const firstRetry = awaitingFirst.saveCheckpoint(1000);
  await settle();
  assert.notEqual(waitingNotices().at(-1)[1], null, 'a pending write is not durable');
  awaitingFirst.finish();
  assert.equal(await firstRetry, true);
  assert.deepEqual(waitingNotices().at(-1), ['error', null], 'resolved missing-checkpoint warning must clear on commit');

  // A failed overview has a document generation even before a seed is known.
  let canReadSeed = false;
  const capture = navigationFixture({overview: () => canReadSeed
    ? {worldSeed:'12345', minute:591} : {minute:591}});
  const captureNotices = () => capture.calls.filter(c => Array.isArray(c) && c[0] === 'error');
  assert.equal(await capture.saveCheckpoint(1000), false);
  const missingSeed = captureNotices();
  assert.equal(missingSeed.length, 1);
  assert.match(missingSeed[0][1], /Core 월드 시드가 없습니다/);
  canReadSeed = true;
  assert.equal(await capture.replayCurrentSeed('12345'), false);
  assert.deepEqual(captureNotices(), missingSeed, 'replay refusal keeps the original capture failure');
  assert.equal(capture.calls.filter(c => Array.isArray(c) && c[0] === 'write').length, 0);
  const retry = capture.saveCheckpoint(1001);
  await settle();
  assert.deepEqual(captureNotices(), missingSeed, 'pending retry cannot clear a failed capture');
  capture.finish();
  assert.equal(await retry,true);
  assert.deepEqual(captureNotices().at(-1),['error', null], 'committed retry clears the stale warning');
  const unconfirmed = navigationFixture();
  assert.equal(await unconfirmed.replayCurrentSeed('12345'), false);
  assert(unconfirmed.calls.some(call => Array.isArray(call) && call[0] === 'error'
    && call[1].includes('저장본을 확인하지 못해') && !call[1].includes('저장본은 유지했습니다')));
  assert(!unconfirmed.calls.some(call => Array.isArray(call) && call[0] === 'write'));

  // Verify provenance comes from the source selected by the loader, not
  // from a value in another source's payload.
  const runtimeLoading = await import(pathToFileURL(compile('runtime/runtime-loading.ts')));
  const bridgeSource = stripTypeScriptTypes(readFileSync(join(root,'runtime/core-bridge.ts'),'utf8'),{mode:'transform'});
  const connectBegin = bridgeSource.indexOf('static async connect(');
  const connectEnd = bridgeSource.indexOf('static async initialize(',connectBegin);
  assert(connectBegin >= 0 && connectEnd > connectBegin);
  const dir = '/app/runtime-compat/reviewed-floor/';
  const bytes = { js:'export default () => {};', wasmBuffer:Uint8Array.from([0,97,115,109,1,0,0,0]).buffer };
  for (const primaryUnavailable of [false,true]) {
    const loads = [];
    const connect = new Function('connectRuntimeSources','verifyRuntimeCandidate','loadRuntimeFromDirectory',
      'runtimeCompatibilityBase','DEFAULT_RUNTIME_LOAD_POLICY','RAW_GITHUB_RUNTIME_BASE','__LIFELENS_RUNTIME_READER_FLOOR__',
      'return class {' + bridgeSource.slice(connectBegin,connectEnd).replace('import.meta.env.BASE_URL', '"/app/"')
      + 'static initialize(payload,policy,usesCompatibilityFloor) { return {usesCompatibilityFloor}; } }')(
      runtimeLoading.connectRuntimeSources,runtimeLoading.verifyRuntimeCandidate,
      async url => {
        loads.push(url);
        if (primaryUnavailable && url === '/app/runtime/') throw Error('test primary unavailable');
        return {...bytes,moduleUrl:dir+'lifelens_core.js'};
      }, () => dir, {}, '/ignored/', 'reviewed-floor');
    const result = await connect.connect();
    assert.equal(result.usesCompatibilityFloor,primaryUnavailable,
      'only the actual selected packaged source establishes compatibility mode, even with the same module URL');
    assert.deepEqual(loads,primaryUnavailable ? ['/app/runtime/',dir] : ['/app/runtime/']);
  }

  // Exercise the real boot and ordinary-exit envelope logic. The real WASM
  // decoder/IndexedDB fallback is verified separately in a genuine browser.
  const recovery = await import(pathToFileURL(compile('runtime/offline-world-store.ts')));
  const bootBegin = engine.indexOf('async function boot()');
  const bootEnd = engine.indexOf("document.addEventListener('visibilitychange'", bootBegin);
  assert(bootBegin >= 0 && bootEnd > bootBegin);
  const exitKey = 'lifelens-exit-checkpoint-v1';
  const A = Object.freeze({ key:'active-world', schemaVersion:1, worldSeed:'42', minute:480,
    snapshotBase64:'QUJDREVGR0hJSktMTU5PUA==', earthOrigin:null, savedAtWallMs:1000 });
  const B = Object.freeze({ ...A, minute:481, snapshotBase64:'U1RVVldYWVpbXF1eX2BhYg==', savedAtWallMs:1001 });
  function bootFixture(input, { floor, canRestore, store = new Map() }) {
    const calls = [], status = [];
    let durable = A, active = false, ready = false, promoted = 0;
    if (input !== undefined) store.set(exitKey,input);
    const restore = (client, record) => {
      calls.push(['restore', record.minute]);
      if (record !== A && !canRestore) throw Error('Core rejected B');
    };
    const core = { usesCompatibilityFloor:floor, dispose: () => calls.push(['dispose']) };
    const lease = { get active() { return active; }, lost: new Promise(() => {}), release() { active=false; calls.push(['release']); } };
    const handlers = {
      observerStore: { setRuntime: (...args) => status.push(args) },
      acquireWorldWriterLease: async () => { assert(!active); active=true; return lease; },
      initializePresentation: async () => {},
      readPersistedWorld: async () => durable,
      readTabExitCheckpoint: recovery.readTabExitCheckpoint,
      checkpointRequiresFamilyPlanningReader: recovery.checkpointRequiresFamilyPlanningReader,
      LifeLensCoreBridge: { async connect(policy, accept) { accept(core); return core; } },
      restoreDurableRuntime: restore,
      readHeldOrdinaryExitCheckpoint: recovery.readHeldOrdinaryExitCheckpoint,
      writePersistedWorld: () => assert.fail('ordinary handoff must use exactly one predecessor-verified write'),
      async promoteOrdinaryExitCheckpoint(next, predecessor, held) {
        assert.equal(active,true);
        assert.equal(held,lease);
        assert.equal(predecessor,A);
        assert.deepEqual(next,B);
        assert.equal(store.get(exitKey),earlier, 'handoff survives until durable commit');
        promoted++;
        durable=next;
        calls.push(['commit',next.minute]);
      },
      clearTabExitCheckpoint() { recovery.clearTabExitCheckpoint(); calls.push(['clear']); },
      WorldSession: class { constructor(value) { assert.equal(value,core); calls.push(['attach']); } },
      shadowObserver: { attach() {} },
      residentAI: { attach() {}, suspend() {}, startAutomatically() {} },
      document: { visibilityState:'visible' },
      resetAfterWorldCreated() {},
      startSimulationClock() { ready=true; calls.push(['run']); },
      drawWorld() {},
      console: { error() {} },
    };
    const earlier = store.get(exitKey);
    const fn = new Function(...Object.keys(handlers),
      'let stopped=false, worldWriterLease=null, ownedCore=null, worldSession=null, residentContinuity=null, authoritativeWorldReady=false, lastDurableCheckpoint=null, firstRestoredPredecessor=null, activeEarthOrigin=null, storageWorld=0, retainedOrdinaryExitGeneration=null;\n'
      + engine.slice(bootBegin,bootEnd) + '\nreturn boot;')(...Object.values(handlers));
    return { calls,status,store,fn, get durable() { return durable; }, get active() { return active; },
      get ready() { return ready; }, get promoted() { return promoted; } };
  }
  const savedSessionStorage = Object.getOwnPropertyDescriptor(globalThis,'sessionStorage');
  const expose = store => Object.defineProperty(globalThis,'sessionStorage',{
    configurable:true, value:{
      getItem:key => store.get(key) ?? null,
      setItem:(key,value) => store.set(key,value),
      removeItem:key => store.delete(key),
    },
  });
  try {
    const seedStore = new Map();
    expose(seedStore);
    assert.equal(recovery.stageTabExitCheckpoint(B,A),true);
    const exactEnvelope = seedStore.get(exitKey);
    const rejected = bootFixture(exactEnvelope,{ floor:true,canRestore:false });
    expose(rejected.store);
    await rejected.fn();
    assert.equal(rejected.status.at(-1)[0],'error','an older reader must not restart from older A');
    assert.match(rejected.status.at(-1)[1], /이 탭을 새로고침/);
    assert.equal(rejected.store.get(exitKey),exactEnvelope,'unsupported incoming B kept byte-for-byte');
    assert.deepEqual(rejected.durable,A);
    assert.equal(rejected.promoted,0);
    assert.equal(rejected.ready,false);
    assert.equal(rejected.active,false);
    assert.deepEqual(rejected.calls,[['restore',480],['restore',481],['dispose'],['release']]);
    const resumed = bootFixture(undefined,{ floor:false,canRestore:true,store:rejected.store });
    expose(resumed.store);
    // The original exact envelope remains the input on the next attempt.
    await resumed.fn();
    assert.deepEqual(resumed.durable,B);
    assert.equal(resumed.promoted,1);
    assert(!resumed.store.has(exitKey));
    assert.deepEqual(resumed.calls,[['restore',480],['restore',481],['commit',481],['clear'],['attach'],['run']]);
    for (const unrelated of [
      undefined, '{',
      JSON.stringify({ ...JSON.parse(exactEnvelope),record:{ ...B,worldSeed:'43' } }),
      JSON.stringify({ ...JSON.parse(exactEnvelope),record:{ ...B,minute:A.minute } }),
    ]) {
      const harmless = bootFixture(unrelated,{ floor:true,canRestore:false });
      expose(harmless.store);
      await harmless.fn();
      assert.equal(harmless.ready,true,'A-only or unrelated input keeps ordinary fallback available');
      assert.equal(harmless.promoted,0);
      assert.deepEqual(harmless.durable,A);
      assert(!harmless.store.has(exitKey));
      assert.deepEqual(harmless.calls,[['restore',480],['clear'],['attach'],['run']]);
    }
    const unreadable = bootFixture(exactEnvelope,{ floor:false,canRestore:false });
    expose(unreadable.store);
    await unreadable.fn();
    assert(unreadable.ready && !unreadable.store.has(exitKey),'full reader retains existing invalid-input handling');
    assert.equal(unreadable.promoted,0);
    assert.deepEqual(unreadable.durable,A);
    console.log('PASS selected compatibility floor blocks boot without writing or losing the exact newer same-tab handoff');
  } finally {
    if (savedSessionStorage) Object.defineProperty(globalThis,'sessionStorage',savedSessionStorage);
    else delete globalThis.sessionStorage;
  }

  console.log('PASS periodic saves bound snapshot captures under backpressure; lifecycle saves and retry survive');
  console.log('PASS view navigation waits for a durable world checkpoint and retains the view on error');
  console.log('PASS world lifecycle: selection reset, clock/render speed alignment, wildlife reset, fast-forward isolation');
} finally {
  rmSync(temporary, { recursive: true, force: true });
}

