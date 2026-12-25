import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const modules = new Map();

function load(path) {
  if (modules.has(path)) return modules.get(path).exports;
  const module = { exports: {} };
  modules.set(path, module);
  const code = ts.transpileModule(readFileSync(path, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  new Function('require', 'module', 'exports', code)(
    id => id.startsWith('.')
      ? load(resolve(dirname(path), id + '.ts'))
      : require(id),
    module,
    module.exports,
  );
  return module.exports;
}

const {
  buildFastForwardSummary,
  captureFastForwardState,
  FAST_FORWARD_CHUNK_MINUTES,
  MAX_FAST_FORWARD_DAYS,
  MINUTES_PER_DAY,
} = load(resolve(
  import.meta.dirname,
  '../../src/state/fast-forward.ts',
));

assert.equal(MINUTES_PER_DAY, 1440);
assert.equal(FAST_FORWARD_CHUNK_MINUTES, 360);
assert.equal(MAX_FAST_FORWARD_DAYS, 3650);

const before = captureFastForwardState({
  world: {
    minute: 1440,
    totalResidents: 4,
    livingResidents: 4,
    deceasedResidents: 0,
    households: 1,
    activeCouples: 0,
    activePregnancies: 0,
    majorLifeEvents: 2,
  },
  residents: [
    {
      id: 'a',
      name: '서윤',
      alive: true,
      lifeHistory: [{ type: 'Birth', minute: 0 }],
    },
    {
      id: 'b',
      name: '민재',
      alive: true,
      lifeHistory: [{ type: 'Birth', minute: 0 }],
    },
  ],
  civilization: {
    available: true,
    facilityCount: 1,
    techniqueFactCount: 1,
    totalStoredUnits: 5,
    facilities: [{
      id: 'f1',
      kind: 'Shelter',
      state: 'UnderConstruction',
      gridX: 1,
      gridY: 1,
      initiatedBy: 'a',
      lastWorkedBy: 'a',
      startedMinute: 800,
      completedMinute: 0,
      constructionWork: 2,
      requiredWork: 5,
      workProgress: 0.4,
      durability: 1,
      active: true,
      linkedStorage: '',
      requiredMaterialUnits: 4,
      deliveredMaterialUnits: 4,
      fuelUnits: 0,
      charcoalUnits: 0,
      oreUnits: 0,
      metalUnits: 0,
      heatLevel: 0,
      lit: false,
      burnMinutesRemaining: 0,
      lastFireMinute: 0,
      requirements: [],
    }],
    resources: [
      {
        id: 'wood',
        gridX: 0,
        gridY: 0,
        material: 'Wood',
        quantity: 100,
        maxQuantity: 100,
        renewable: true,
        regenerationPerDay: 1,
      },
      {
        id: 'stone',
        gridX: 0,
        gridY: 1,
        material: 'Stone',
        quantity: 20,
        maxQuantity: 50,
        renewable: false,
        regenerationPerDay: 0,
      },
    ],
    recentDiscoveries: [{
      factId: 'd1',
      technique: 'SharpFlake',
      discovererId: 'a',
      discovererName: '서윤',
      minute: 900,
      recipientCount: 0,
      livingKnowerCount: 1,
    }],
  },
  worldObjects: {
    available: true,
    sanitationSites: [{
      id: 's1',
      kind: 'DesignatedArea',
      gridX: 2,
      gridY: 2,
      establishedBy: 'a',
      establishedMinute: 1000,
      active: true,
      useCount: 1,
      improvementWork: 0,
      improvedBy: '',
      improvedMinute: 0,
    }],
  },
});

const after = captureFastForwardState({
  world: {
    minute: 44640,
    totalResidents: 5,
    livingResidents: 4,
    deceasedResidents: 1,
    households: 2,
    activeCouples: 1,
    activePregnancies: 1,
    majorLifeEvents: 7,
  },
  residents: [
    {
      id: 'a',
      name: '서윤',
      alive: true,
      lifeHistory: [
        { type: 'Birth', minute: 0 },
        { type: 'Married', minute: 22000 },
      ],
    },
    {
      id: 'b',
      name: '민재',
      alive: false,
      lifeHistory: [
        { type: 'Birth', minute: 0 },
        { type: 'Death', minute: 40000 },
      ],
    },
    {
      id: 'c',
      name: '하린',
      alive: true,
      lifeHistory: [{ type: 'Birth', minute: 30000 }],
    },
  ],
  civilization: {
    available: true,
    facilityCount: 2,
    techniqueFactCount: 3,
    totalStoredUnits: 17,
    facilities: [
      {
        id: 'f1',
        kind: 'Shelter',
        state: 'Operational',
        gridX: 1,
        gridY: 1,
        initiatedBy: 'a',
        lastWorkedBy: 'a',
        startedMinute: 800,
        completedMinute: 3000,
        constructionWork: 5,
        requiredWork: 5,
        workProgress: 1,
        durability: 1,
        active: true,
        linkedStorage: '',
        requiredMaterialUnits: 4,
        deliveredMaterialUnits: 4,
        fuelUnits: 0,
        charcoalUnits: 0,
        oreUnits: 0,
        metalUnits: 0,
        heatLevel: 0,
        lit: false,
        burnMinutesRemaining: 0,
        lastFireMinute: 0,
        requirements: [],
      },
      {
        id: 'f2',
        kind: 'FirePit',
        state: 'Operational',
        gridX: 10,
        gridY: 10,
        initiatedBy: 'a',
        lastWorkedBy: 'a',
        startedMinute: 5000,
        completedMinute: 7000,
        constructionWork: 2,
        requiredWork: 2,
        workProgress: 1,
        durability: 1,
        active: true,
        linkedStorage: '',
        requiredMaterialUnits: 2,
        deliveredMaterialUnits: 2,
        fuelUnits: 3,
        charcoalUnits: 0,
        oreUnits: 0,
        metalUnits: 0,
        heatLevel: 1,
        lit: true,
        burnMinutesRemaining: 30,
        lastFireMinute: 44600,
        requirements: [],
      },
    ],
    resources: [
      {
        id: 'wood',
        gridX: 0,
        gridY: 0,
        material: 'Wood',
        quantity: 70,
        maxQuantity: 100,
        renewable: true,
        regenerationPerDay: 1,
      },
      {
        id: 'stone',
        gridX: 0,
        gridY: 1,
        material: 'Stone',
        quantity: 40,
        maxQuantity: 50,
        renewable: false,
        regenerationPerDay: 0,
      },
    ],
    recentDiscoveries: [
      {
        factId: 'd1',
        technique: 'SharpFlake',
        discovererId: 'a',
        discovererName: '서윤',
        minute: 900,
        recipientCount: 0,
        livingKnowerCount: 1,
      },
      {
        factId: 'd2',
        technique: 'FireMaking',
        discovererId: 'a',
        discovererName: '서윤',
        minute: 6000,
        recipientCount: 1,
        livingKnowerCount: 2,
      },
    ],
  },
  worldObjects: {
    available: true,
    sanitationSites: [
      {
        id: 's1',
        kind: 'DesignatedArea',
        gridX: 2,
        gridY: 2,
        establishedBy: 'a',
        establishedMinute: 1000,
        active: true,
        useCount: 3,
        improvementWork: 0,
        improvedBy: '',
        improvedMinute: 0,
      },
      {
        id: 's2',
        kind: 'DugPit',
        gridX: 8,
        gridY: 8,
        establishedBy: 'a',
        establishedMinute: 5000,
        active: true,
        useCount: 0,
        improvementWork: 1,
        improvedBy: 'a',
        improvedMinute: 5500,
      },
    ],
  },
});

const summary = buildFastForwardSummary(30, before, after);

assert.equal(summary.startMinute, 1440);
assert.equal(summary.endMinute, 44640);
assert.equal(summary.endMinute - summary.startMinute, 30 * 1440);
assert.equal(summary.totalResidentsBefore, 4);
assert.equal(summary.totalResidentsAfter, 5);
assert.equal(summary.livingResidentsBefore, 4);
assert.equal(summary.livingResidentsAfter, 4);
assert.equal(summary.deceasedResidentsAfter, 1);
assert.equal(summary.householdsAfter, 2);
assert.equal(summary.couplesAfter, 1);
assert.equal(summary.pregnanciesAfter, 1);
assert.equal(summary.facilitiesBefore, 1);
assert.equal(summary.facilitiesAfter, 2);
assert.equal(summary.techniqueFactsBefore, 1);
assert.equal(summary.techniqueFactsAfter, 3);
assert.equal(summary.storedUnitsBefore, 5);
assert.equal(summary.storedUnitsAfter, 17);

assert.deepEqual(summary.newResidents, [{ id: 'c', name: '하린' }]);
assert.deepEqual(summary.newlyDeceased, [{ id: 'b', name: '민재' }]);
assert.equal(summary.facilityChanges.length, 2);
assert.ok(summary.facilityChanges.some(change => (
  change.id === 'f1'
  && change.fromState === 'UnderConstruction'
  && change.toState === 'Operational'
)));
assert.ok(summary.facilityChanges.some(change => (
  change.id === 'f2'
  && change.kind === 'FirePit'
  && change.toState === 'Operational'
)));
assert.deepEqual(summary.newDiscoveries.map(item => item.factId), ['d2']);
assert.ok(summary.lifeEvents.some(event => event.type === 'Married' && event.residentName === '서윤'));
assert.ok(summary.lifeEvents.some(event => event.type === 'Death' && event.residentName === '민재'));
assert.ok(summary.lifeEvents.some(event => event.type === 'Birth' && event.residentName === '하린'));

// Same global world, different bounded resource rows after the view recenters.
const node = (id, material, quantity) => ({ id, material, quantity });
const view = (resources, count, total) => ({
  ...before, civilization: { ...before.civilization, resources, resourceNodeCount: count, totalResourceUnits: total },
});
const windowA = view([node('w1', 'Wood', 30), node('s1', 'Stone', 20)], 3, 55);
const windowB = view([node('s1', 'Stone', 20), node('f1', 'Fiber', 5)], 3, 55);
const panOnly = buildFastForwardSummary(1, windowA, windowB);
assert.deepEqual(panOnly.resourceChanges, []);
assert.equal(panOnly.resourceCoverageChanged, true);
assert.deepEqual(panOnly.naturalResourceTotal, { before: 55, after: 55 });
const panAndUse = buildFastForwardSummary(1, windowA,
  view([node('s1', 'Stone', 19), node('f1', 'Fiber', 5)], 3, 54));
assert.deepEqual(panAndUse.resourceChanges, [{ material: 'Stone', before: 20, after: 19, delta: -1 }]);
assert.deepEqual(panAndUse.naturalResourceTotal, { before: 55, after: 54 });
const fullCensus = buildFastForwardSummary(1,
  view([node('w1', 'Wood', 10)], 1, 10), view([node('s1', 'Stone', 4)], 1, 4));
assert.equal(fullCensus.resourceCoverageChanged, false);
assert.deepEqual(fullCensus.resourceChanges.map(row => [row.material, row.delta]), [['Wood', -10], ['Stone', 4]]);
assert.equal(buildFastForwardSummary(1, windowA, view([], undefined, undefined)).naturalResourceTotal, undefined);

const wood = summary.resourceChanges.find(change => change.material === 'Wood');
const stone = summary.resourceChanges.find(change => change.material === 'Stone');
assert.equal(wood?.delta, -30);
assert.equal(stone?.delta, 20);
assert.equal(summary.sanitationSitesBefore, 1);
assert.equal(summary.sanitationSitesAfter, 2);

before.world.minute = 999999;
assert.equal(summary.startMinute, 1440, 'summary must remain detached from mutable snapshots');

console.log('PASS authoritative day fast-forward summary');

// Load the real private scheduler helper without starting the observer or Core.
// Keep browser interaction/timing verification separate from these contract tests.
const engine = ts.createSourceFile(
  'observer-engine.ts',
  readFileSync(resolve(import.meta.dirname, '../../src/observer-engine.ts'), 'utf8'),
  ts.ScriptTarget.ES2022,
  true,
);
const observer = engine.statements.find(
  node => ts.isFunctionDeclaration(node) && node.name?.text === 'startObserverEngine',
);
const yieldDeclaration = observer?.body?.statements.find(
  node => ts.isFunctionDeclaration(node) && node.name?.text === 'yieldToBrowser',
);
assert.ok(yieldDeclaration, 'the observer must yield between Core batches');
const yieldCode = ts.transpileModule(yieldDeclaration.getText(engine), {
  compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText;
const loadYield = new Function('window', 'document', yieldCode + '\nreturn yieldToBrowser;');

for (const visibilityState of ['visible', 'hidden']) {
  let nativeCalls = 0;
  const timers = [];
  const yieldOneTask = loadYield({
    // Controlled regression: the browser accepted the background task but
    // never entered its callback, despite ordinary tasks continuing.
    scheduler: {
      postTask() {
        nativeCalls += 1;
        return new Promise(() => {});
      },
    },
    setTimeout(fn, delay) {
      assert.equal(delay, 0);
      timers.push(fn);
    },
  }, { visibilityState });

  for (let batch = 0; batch < 2; batch += 1) {
    let resumed = false;
    const boundary = yieldOneTask().then(() => { resumed = true; });
    await Promise.resolve();
    assert.equal(nativeCalls, 0, 'do not enqueue a starvation-prone background task');
    assert.equal(timers.length, 1, 'each batch must yield through one ordinary timer task');
    assert.equal(resumed, false, 'microtask draining alone must not continue the Core');
    timers.shift()();
    await boundary;
    assert.equal(resumed, true, 'only the scheduled timer callback releases the next batch');
    assert.equal(timers.length, 0, 'no duplicate callback, timer race, or rearm');
  }
}
console.log('PASS fast-forward yields through one ordinary browser task per batch');

// Exercise renderer scheduling using the actual WorldRenderer methods.
{
  const originals = new Map(['document', 'requestAnimationFrame', 'cancelAnimationFrame']
    .map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const queued = new Map();
  const noop = () => {};
  let next = 0, rebases = 0, residentRebases = 0, draws = 0;
  try {
    globalThis.document = { hidden: false };
    globalThis.requestAnimationFrame = callback => { queued.set(++next, callback); return next; };
    globalThis.cancelAnimationFrame = id => queued.delete(id);
    const code = ts.transpileModule(readFileSync(resolve(import.meta.dirname, '../../src/render/world-renderer.ts'), 'utf8'),
      { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
    const rendererModule = { exports: {} };
    new Function('require', 'module', 'exports', code)(id => {
      if (id === './render-performance') return { renderPerformance: { breakContinuity: noop, resume: noop, stop: noop, record: noop } };
      if (id === './render-frame-pacer') return { RenderFramePacer: class { advance() { return 0.016; } } };
      return {};
    }, rendererModule, rendererModule.exports);
    const renderer = Object.assign(Object.create(rendererModule.exports.WorldRenderer.prototype), {
      enabled: false, occluded: false, failed: false, framesSuspended: false, animationFrame: null,
      world: { breakFootTrafficContinuity: noop, rebasePresentation() { rebases++; },
        rebaseResidentPresentation() {
          assert.equal(queued.size, 0, 'rebase must precede the first restored frame');
          residentRebases++;
        }, setSimulationMinute: noop, update: noop, updateReflections: noop },
      renderer: { getContext: () => ({ isContextLost: () => false }), info: { reset: noop, render: {}, memory: {} }, render() { draws++; } },
    });
    renderer.start();
    assert.equal(queued.size, 1);
    renderer.setFramesSuspended(true);
    renderer.setFramesSuspended(true);
    assert.equal(queued.size, 0);
    assert.equal(renderer.occluded, false);
    assert.equal(rebases, 0);
    renderer.setOccluded(true);
    renderer.setOccluded(false);
    assert.equal(queued.size, 0, 'view reopening does not restart a suspended renderer');
    globalThis.document.hidden = true;
    renderer.setFramesSuspended(false);
    assert.equal(queued.size, 0, 'resume respects visibility');
    globalThis.document.hidden = false;
    renderer.updatePresentationVisibility();
    renderer.setFramesSuspended(false);
    assert.equal(queued.size, 1);
    const [id, render] = [...queued][0]; queued.delete(id); render(1);
    assert.equal(draws, 1, 'renderer draws after resuming');
    assert.equal(queued.size, 1);
    renderer.stop();
    assert.equal(queued.size, 0);
    renderer.setSimulationMinute(1920);
    renderer.setFramesSuspended(true);
    renderer.setSimulationMinute(1920);
    renderer.setFramesSuspended(false);
    assert.equal(residentRebases, 0, 'same-minute/no-progress suspension preserves the current pose');
    renderer.setFramesSuspended(true);
    renderer.setSimulationMinute(3360);
    renderer.setFramesSuspended(false);
    assert.equal(residentRebases, 1, 'authoritative elapsed world time during frame suspension resets resident interpolation');
    renderer.setFramesSuspended(false);
    renderer.setSimulationMinute(3361);
    assert.equal(residentRebases, 1, 'repeated resume and normal live minute updates do not snap the resident');
    assert.equal(rebases, 1, 'the new hook never rebases the general world or wildlife');
    const pauseEngine = readFileSync(resolve(import.meta.dirname, '../../src/observer-engine.ts'), 'utf8');
    assert.match(pauseEngine, /try\s*{\s*threeWorldRenderer\?\.setFramesSuspended\(true\)/);
    const recovery = pauseEngine.match(/    try {\n          resumeThreeAfterFastForward\(\);[\s\S]*?          if \(authoritativeWorldReady && worldWriterLease\?\.active\) {\n            void saveCheckpoint\(Date.now\(\)\);\n            if \(document.visibilityState === 'visible'\) simulationClock\?\.start\(\);\n          }\n        }/);
    assert.ok(recovery,'presentation recovery leaves save and clock in their own authority-guarded finally');
    const exerciseRecovery = new Function('resumeThreeAfterFastForward','saveCheckpoint',
      'simulationClock','document','console','authoritativeWorldReady','worldWriterLease',recovery[0]);
    for (const [ready, active, visibility, graphicsError, expected] of [
      [true, true, 'visible', true, ['warn','save','clock']],
      [true, true, 'visible', false, ['save','clock']],
      [true, true, 'hidden', true, ['warn','save']],
      [true, false, 'visible', true, ['warn']],
      [false, true, 'visible', true, ['warn']],
      [false, false, 'visible', false, []],
    ]) {
      const lifecycle=[];
      exerciseRecovery(
        ()=>{if(graphicsError)throw Error('synthetic graphics failure');},()=>lifecycle.push('save'),
        {start:()=>lifecycle.push('clock')},{visibilityState:visibility},{warn:()=>lifecycle.push('warn')},
        ready,{active},
      );
      assert.deepEqual(lifecycle,expected,'graphics recovery never authorizes storage or ticking');
    }
    const resume = pauseEngine.match(/  function resumeThreeAfterFastForward\(\): void {([\s\S]*?)\n  }/);
    assert.ok(resume,'deferred resize is isolated to surviving Three renderer');
    const body=ts.transpileModule(resume[0],{ compilerOptions:{module:ts.ModuleKind.CommonJS} }).outputText;
    const recovered=[];
    const exercise = new Function('threeWorldRenderer','enterCanvasFailover',
      'let threeResizeAfterFastForward=[390,844];'+body+'resumeThreeAfterFastForward(); return threeResizeAfterFastForward;');
    assert.equal(exercise(null,()=>recovered.push('failover')),null);
    assert.deepEqual(recovered,[]);
    assert.equal(exercise({resize(){throw Error('resize fallback');}},()=>recovered.push('failover')),null);
    assert.deepEqual(recovered,['failover']);
  } finally {
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
}
console.log('PASS default 3D frame pause preserves visibility, avoids duplicate loops and resumes');

const { observerStore } = load(resolve(import.meta.dirname, '../../src/state/observer-store.ts'));
const reads = [];
const unsubscribe = observerStore.subscribe(() => reads.push([
  observerStore.getSnapshot(),
  observerStore.getPresentationSnapshot(),
  observerStore.getFastForwardSnapshot(),
]));

const beforeRuntime = observerStore.getPresentationSnapshot();
observerStore.setRuntime('ready', null);
assert.notEqual(observerStore.getPresentationSnapshot(), beforeRuntime);
assert.equal(observerStore.getPresentationSnapshot(), observerStore.getSnapshot());
assert.equal(observerStore.getPresentationSnapshot().runtime.status, 'ready');
const idleView = observerStore.getPresentationSnapshot();
observerStore.beginFastForward(1, 1440);
const begunView = observerStore.getPresentationSnapshot();
assert.notEqual(begunView, idleView);
assert.equal(begunView.fastForward.status, 'running');
assert.equal(observerStore.getFastForwardSnapshot().completedMinutes, 0);
for (const minute of [360, 720, 1080, 1440]) {
  observerStore.updateFastForwardProgress(minute);
  const [whole, presentation, progress] = reads.at(-1);
  assert.equal(presentation, begunView, 'ordinary view remains referentially stable');
  assert.equal(progress, whole.fastForward, 'progress is the authoritative current state');
  assert.equal(progress.completedMinutes, minute);
  assert.equal(progress.progress01, minute / 1440);
  assert.equal(whole.world, begunView.world);
  assert.equal(whole.residents, begunView.residents);
}
observerStore.completeFastForward({ ...summary, requestedDays: 1, startMinute: 480, endMinute: 1920 });
assert.equal(observerStore.getPresentationSnapshot(), observerStore.getSnapshot());
assert.equal(observerStore.getFastForwardSnapshot().status, 'complete');
assert.equal(observerStore.getFastForwardSnapshot().completedMinutes, 1440);
observerStore.clearFastForwardResult();
assert.equal(observerStore.getFastForwardSnapshot().status, 'idle');

observerStore.beginFastForward(7, 10080);
observerStore.updateFastForwardProgress(360);
observerStore.failFastForward('오류 상태는 숨기지 않음');
assert.equal(observerStore.getPresentationSnapshot(), observerStore.getSnapshot());
assert.equal(observerStore.getFastForwardSnapshot().status, 'error');
assert.equal(observerStore.getFastForwardSnapshot().errorMessage, '오류 상태는 숨기지 않음');
const failure = observerStore.getSnapshot();
observerStore.updateFastForwardProgress(720);
assert.equal(observerStore.getSnapshot(), failure, 'progress is ignored outside an active run');
unsubscribe();


// The mobile navigation has no progress label; it must still receive normal
// snapshots and running/complete transitions without observing each chunk.
const navModule = { exports: {} };
const navSource = readFileSync(resolve(import.meta.dirname, '../../src/ui/observer-controls.tsx'), 'utf8');
const navCode = ts.transpileModule(navSource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
}).outputText;
let navSnapshot;
new Function('require', 'module', 'exports', navCode)(id => {
  if (id === '../state/use-observer-snapshot') return {
    useObserverSnapshot: () => (navSnapshot = observerStore.getSnapshot()),
    useObserverPresentationSnapshot: () => (navSnapshot = observerStore.getPresentationSnapshot()),
  };
  if (id === '../state/observer-actions') return { observerActions: {} };
  if (id === './first-look-cue') return { firstLookCue: () => null };
  return require(id);
}, navModule, navModule.exports);
const renderNavigation = () => {
  const tree = navModule.exports.MobileObservationControls({ view: 'world' });
  return { snapshot: navSnapshot, disabled: tree.props.children[1].props.children.props.disabled };
};
observerStore.clearFastForwardResult();
observerStore.setRuntime('ready', null);
assert.equal(renderNavigation().disabled, false);
observerStore.beginFastForward(1, 1440);
const runningNavigation = renderNavigation();
assert.equal(runningNavigation.disabled, true);
observerStore.updateFastForwardProgress(360);
const progressedNavigation = renderNavigation();
assert.equal(progressedNavigation.snapshot, runningNavigation.snapshot);
assert.equal(progressedNavigation.disabled, true);
assert.equal(observerStore.getFastForwardSnapshot().completedMinutes, 360);
observerStore.completeFastForward({ ...summary, requestedDays: 1, startMinute: 480, endMinute: 1920 });
assert.equal(renderNavigation().disabled, false);
console.log('PASS mobile navigation does not observe fast-forward progress-only snapshots');
