// Exercise the production 3D failure callback and the observer engine's
// actual Canvas 2D failover. A failing mobile GPU must not reset Core state.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import ts from 'typescript';

const root = resolve(import.meta.dirname, '../../src');
const rendererCode = ts.transpileModule(
  readFileSync(resolve(root, 'render/world-renderer.ts'), 'utf8'),
  { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020,
  } },
).outputText;

let lastRenderer = null;
let lastWorld = null;
class TestGPU {
  info = { autoReset: true, reset() {}, render: { calls: 1, triangles: 2 }, memory: { geometries: 1, textures: 1 }, programs: [] };
  constructor(options) {
    this.options = options;
    this.domElement = options.canvas;
    this.contextLost = false;
    this.failNextRender = false;
    this.disposed = false;
    this.renderCalls = 0;
    lastRenderer = this;
  }
  setPixelRatio(value) { this.pixelRatio = value; }
  getPixelRatio() { return this.pixelRatio; }
  setSize() {}
  dispose() { this.disposed = true; }
  getContext() { return { isContextLost: () => this.contextLost }; }
  render() {
    if (this.failNextRender) throw Error('GPU render failed');
    this.renderCalls++;
  }
}
class TestWorld {
  constructor() { lastWorld = this; }
  deltas = [];
  scene = {};
  camera = {};
  update(dt) { this.deltas.push(dt); }
  updateReflections() {}
  breakFootTrafficContinuity() {}
  rebasePresentation() { this.rebased = (this.rebased ?? 0) + 1; }
  dispose() {}
}
let nextFrame = 1;
const scheduled = new Map();
const raf = callback => {
  const id = nextFrame++;
  scheduled.set(id, callback);
  return id;
};
const cancel = id => scheduled.delete(id);
let wall = 0;
function frame(at = wall + 16) {
  wall = at;
  const pending = [...scheduled.values()];
  scheduled.clear();
  for (const cb of pending) cb(at);
}
const oldWindow = globalThis.window;
const oldDocument = globalThis.document;
globalThis.window = { devicePixelRatio: 1 };
const visibilityListeners = new Set();
globalThis.document = { hidden: false,
  addEventListener(name, fn) { if (name === 'visibilitychange') visibilityListeners.add(fn); },
  removeEventListener(name, fn) { if (name === 'visibilitychange') visibilityListeners.delete(fn); } };
try {
  const exports = {};
  function dependency(path) {
    const result = {};
    new Function('exports', ts.transpileModule(
      readFileSync(resolve(root, path), 'utf8'),
      { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } },
    ).outputText)(result);
    return result;
  }
  const devicePerformance = dependency('runtime/device-performance.ts');
  const framePacer = dependency('render/render-frame-pacer.ts');
  const renderPerformance = dependency('render/render-performance.ts');
  const mockRequire = id => {
    if (id === 'three') return { WebGLRenderer: TestGPU, SRGBColorSpace: 'srgb' };
    if (id === './world-scene') return { WorldScene: TestWorld };
    if (id === '../runtime/device-performance') return devicePerformance;
    if (id === './render-frame-pacer') return framePacer;
    if (id === './render-performance') return renderPerformance;
    throw Error('Unmocked render dependency: ' + id);
  };
  new Function(
    'require', 'exports', 'requestAnimationFrame', 'cancelAnimationFrame',
    'performance',
    rendererCode,
  )(mockRequire, exports, raf, cancel, { now: () => wall });
  const { WorldRenderer } = exports;
  function canvas() {
    const handlers = new Map();
    return {
      handlers,
      width: 400, height: 300,
      getBoundingClientRect() { return { width: 400, height: 300, left: 0, top: 0 }; },
      addEventListener(name, callback) { handlers.set(name, callback); },
      removeEventListener(name) { handlers.delete(name); },
    };
  }

  {
    const c = canvas(), failures = [];
    const renderer = new WorldRenderer(c, (...args) => failures.push(args));
    renderer.start();
    assert.equal(scheduled.size, 1);
    lastRenderer.contextLost = true;
    frame();
    assert.equal(failures.length, 1, 'Silent GPU context loss must trigger failover');
    assert.match(failures[0][0], /그래픽 장치/);
    assert.equal(scheduled.size, 0, 'Dead GPU must not keep scheduling frames');
    renderer.dispose();
    assert(!c.handlers.has('webglcontextlost'));
  }
  {
    const renderer = new WorldRenderer(canvas()); renderer.start(); frame();
    const world = lastWorld, submitted = lastRenderer.renderCalls;
    renderer.setOccluded(true); assert.equal(scheduled.size, 0);
    frame(wall + 20000); assert.equal(lastRenderer.renderCalls, submitted);
    globalThis.document.hidden = true; renderer.setOccluded(false); assert.equal(scheduled.size, 0);
    globalThis.document.hidden = false; for (const listener of visibilityListeners) listener();
    assert.equal(scheduled.size, 1); frame(); assert(lastRenderer.renderCalls > submitted);
    assert.equal(world.rebased, 1, 'returning uses latest Core positions without hidden-path replay');
    renderer.stop(); for (const listener of visibilityListeners) listener(); assert.equal(scheduled.size, 0);
    renderer.dispose(); assert.equal(visibilityListeners.size, 0);
  }
  {
    const c = canvas(), failures = [];
    const renderer = new WorldRenderer(c, (...args) => failures.push(args));
    renderer.start();
    lastRenderer.failNextRender = true;
    frame();
    assert.equal(failures.length, 1, 'Render exceptions must trigger failover');
    assert.match(failures[0][1].message, /GPU render failed/);
    assert.equal(scheduled.size, 0);
    renderer.dispose();
  }
  {
    const c = canvas(), failures = [];
    const renderer = new WorldRenderer(c, (...args) => failures.push(args));
    renderer.start();
    let defaultPrevented = false;
    c.handlers.get('webglcontextlost')({
      preventDefault() { defaultPrevented = true; },
    });
    assert(defaultPrevented, 'Restore-capable context loss must be acknowledged');
    assert.equal(failures.length, 1);
    c.handlers.get('webglcontextlost')({
      preventDefault() {},
    });
    assert.equal(failures.length, 1, 'Context loss must fail over exactly once');
    renderer.dispose();
  }

  {
    // The target Android/phone configuration must not allocate desktop-size
    // antialiased buffers for every frame, even on a high-DPR display.
    globalThis.window.devicePixelRatio = 3;
    globalThis.window.matchMedia = () => ({ matches: true });
    const c = canvas(), renderer = new WorldRenderer(c);
    assert.equal(lastRenderer.pixelRatio, 1.35);
    assert.equal(lastRenderer.options.antialias, false);
    assert.equal(lastRenderer.options.powerPreference, 'low-power');
    renderer.dispose();
    globalThis.window.devicePixelRatio = 1;
    delete globalThis.window.matchMedia;
  }

  {
    const queries = [];
    globalThis.window.matchMedia = query => {
      queries.push(query);
      return { matches: query === '(pointer: coarse)' };
    };
    assert(devicePerformance.useMobilePerformanceProfile(),
      'landscape phones and large coarse-pointer tablets retain the mobile budget');
    assert.deepEqual(queries, ['(pointer: coarse)']);
    globalThis.window.matchMedia = () => ({ matches: false });
    assert.equal(devicePerformance.useMobilePerformanceProfile(), false,
      'a fine-pointer desktop keeps its existing budget');
    delete globalThis.window.matchMedia;
  }

  for (const hz of [60, 90, 120, 144]) {
    globalThis.window.matchMedia = () => ({ matches: true });
    const renderer = new WorldRenderer(canvas());
    const startedAt = wall;
    renderer.start();
    for (let i = 1; i <= hz * 10; i++) frame(startedAt + i * 1000 / hz);
    assert.equal(lastRenderer.renderCalls, 300,
      `${hz}Hz mobile must perform 30 renders per second`);
    assert.equal(lastWorld.deltas.length, 300,
      'skip scene updates and reflection work along with the GPU draw');
    assert(Math.abs(lastWorld.deltas.reduce((sum, dt) => sum + dt, 0) - 10) < 0.001,
      'presentation receives elapsed time across skipped frames');
    renderer.stop();
    assert.equal(scheduled.size, 0, 'stopping cancels the paced RAF loop');
    renderer.dispose();
    delete globalThis.window.matchMedia;
  }

  {
    const renderer = new WorldRenderer(canvas());
    const startedAt = wall;
    renderer.start();
    frame(startedAt - 1);
    assert.equal(lastRenderer.renderCalls, 1,
      'desktop also renders a queued RAF timestamp just before start()');
    for (let i = 1; i <= 240; i++) frame(startedAt + i * 1000 / 120);
    assert.equal(lastRenderer.renderCalls, 241,
      'desktop rendering retains the display refresh rate');
    renderer.dispose();
  }

  {
    globalThis.window.matchMedia = () => ({ matches: true });
    const renderer = new WorldRenderer(canvas());
    renderer.start();
    frame(wall + 10000);
    assert.equal(lastRenderer.renderCalls, 1, 'a long pause never replays render work');
    assert.equal(lastWorld.deltas[0], 0.05, 'retain the existing animation delta cap');
    frame(wall);
    assert.equal(lastRenderer.renderCalls, 1);
    renderer.dispose();
    delete globalThis.window.matchMedia;
  }

  const engineSource = ts.transpileModule(
    readFileSync(resolve(root, 'observer-engine.ts'), 'utf8'),
    { compilerOptions: {
      module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020,
    } },
  ).outputText;
  {
    const androidChrome = 'Mozilla/5.0 (Linux; Android 13; SM-S918B) Chrome/131.0.0.0 Mobile Safari/537.36';
    const androidWebView = 'Mozilla/5.0 (Linux; Android 13; SM-S918B; wv) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36';
    const requires = devicePerformance.canvasCompatibilityRequired;
    assert.equal(requires(androidWebView, ''), true);
    assert.equal(requires(androidChrome + ' ChatGPT/1.2026', ''), true);
    assert.equal(requires(androidChrome, ''), false);
    assert.equal(requires('Desktop Chrome', ''), false);
    assert.equal(requires(androidChrome, '?safe=1'), true,
      'a custom tab with an ordinary Chrome UA can use the recovery URL');
    assert.equal(requires(androidChrome, '?safe=0'), false);
    assert.equal(requires(androidWebView, '?safe=0'), true);

    const initStart = engineSource.indexOf('const canvasCompatibility =');
    const initEnd = engineSource.indexOf('function enterCanvasFailover(', initStart);
    const presentationStart = engineSource.indexOf('async function initializePresentation()');
    const presentationEnd = engineSource.indexOf('let followResidents', presentationStart);
    assert(initStart >= 0 && initEnd > initStart);
    assert(presentationStart >= 0 && presentationEnd > presentationStart);
    const presentation = engineSource.slice(presentationStart, presentationEnd)
      .replace(/await import\(['"]\.\/render\/world-renderer['"]\)/g, 'await loadWorldRenderer()')
      .replace(/await import\(['"]\.\/character-layer['"]\)/g, 'await loadCharacterLayer()');
    const initialize = new Function('useCanvasCompatibilityProfile', 'readRenderMode',
      'loadWorldRenderer', 'loadCharacterLayer', 'console', 'observerStore', `
      const canvas = {style:{}}, threeWorldCanvas = {style:{}}, characterCanvas = {style:{}};
      let stopped = false;
      ${engineSource.slice(initStart, initEnd)}
      const residentContinuity = {};
      const document = {createElement:()=>({setAttribute(){}})};
      class LegacyCanvasWorldRenderer {}
      class IsometricCanvasWorldRenderer {}
      class FieldObserverRenderer { dispose() {} }
      function drawWorld() {}
      function resizeCanvas() {}
      function enterCanvasFailover() {}
      ${presentation}
      return { ready: initializePresentation(), stop:()=>{stopped=true},
        state:()=>({requestedRenderMode,effectiveRenderMode}) };
    `);
    for (const [ua, query, stored, mode, gpuCount] of [
      [androidWebView, '', 'three-world', 'legacy-canvas', 0],
      [androidChrome, '?safe=1', 'three-world', 'legacy-canvas', 0],
      [androidChrome, '', 'three-world', 'three-world', 1],
      [androidChrome, '', 'legacy-canvas', 'legacy-canvas', 1],
      [androidWebView, '', 'isometric-canvas', 'isometric-canvas', 0],
      [androidWebView, '?view=2.5d', 'field-canvas', 'field-canvas', 0],
    ]) {
      let constructed = 0, imports = 0, finishResidentAssets;
      const published = [];
      class GPU {
        constructor(_canvas, _onFailure, onAssetsSettled) { constructed++; finishResidentAssets = onAssetsSettled; }
        start() {}
      }
      const result = initialize(() => requires(ua, query), () => stored,
        async()=>{imports++;return {WorldRenderer:GPU}},
        async()=>{imports++;return {CharacterLayer:GPU}}, { warn() {} },
        { update(patch) { published.push(patch.classicResidentAssets); } });
      await result.ready;
      assert.equal(result.state().effectiveRenderMode, mode);
      assert.equal(constructed, gpuCount,
        'compatibility startup must avoid both world and avatar WebGL contexts');
      assert.equal(imports, gpuCount,
        'compatibility startup must not download or evaluate the heavy 3D dependency graph');
      if (mode === 'three-world') {
        assert.deepEqual(published, ['loading']);
        finishResidentAssets('ready');
        assert.deepEqual(published, ['loading', 'ready']);
        result.stop();
        finishResidentAssets('unavailable');
        assert.deepEqual(published, ['loading', 'ready'], 'a disposed renderer cannot revive the notice');
      } else {
        assert.deepEqual(published, [], 'only an active classic renderer may report resident assets');
      }
    }
    let complete, obsoleteAllocations=0;
    const pending=initialize(()=>false,()=> 'three-world',
      ()=>new Promise(resolve=>{complete=resolve}),async()=>{}, {warn(){}}, {update(){}});
    pending.stop();
    complete({WorldRenderer:class{constructor(){obsoleteAllocations++}}});
    await pending.ready;
    assert.equal(obsoleteAllocations,0,'a disposed engine cannot allocate a late GPU renderer');
    console.log('PASS Android embedded/recovery startup creates no GPU context; ordinary browser keeps 3D');
  }
  const begin = engineSource.indexOf('function enterCanvasFailover(');
  const end = engineSource.indexOf('let worldSession =', begin);
  assert(begin >= 0 && end > begin);
  const failoverCode = engineSource.slice(begin, end);

  class TestCanvas2DWorld {
    constructor(canvas, overlay) {
      assert.equal(overlay.ready, false, 'GPU fallback must avoid a second WebGL renderer');
      this.canvas = canvas;
    }
    draw() {}
  }
  const domNodes = [];
  const fakeDocument = {
    createElement() {
      const element = {
        attrs: {},
        textContent: '',
        setAttribute(name, value) { this.attrs[name] = value; },
      };
      domNodes.push(element);
      return element;
    },
  };
  let disposeCount = 0;
  let resizeCount = 0;
  const restoredCore = { minute: 123, active: true };
  const clearedAssetState = [];
  const createFailover = new Function(
    'LegacyCanvasWorldRenderer', 'document', 'console', 'worldSession', 'observerStore',
    'incrementDispose', 'incrementResize',
    `
    let stopped = false;
    let effectiveRenderMode = 'three-world';
    const canvas = { style: {}, parentElement: { appendChild() {} } };
    const threeWorldCanvas = { style: {} };
    const characterCanvas = { style: {} };
    const residentContinuity = {};
    let renderFailureBanner = null;
    let legacyRenderer = null;
    let isometricRenderer = null;
    let fieldRenderer = null;
    let threeWorldRenderer = { dispose() { incrementDispose(); } };
    function resizeCanvas() { incrementResize(); }
    ${failoverCode}
    return {
      enterCanvasFailover,
      state: () => ({
        effectiveRenderMode, renderFailureBanner, legacyRenderer,
        threeWorldRenderer, worldSession,
        canvasVisible: canvas.style.opacity,
        threeVisible: threeWorldCanvas.style.opacity,
        threeVisibility: threeWorldCanvas.style.visibility,
      }),
    };
    `,
  );
  const fixture = createFailover(
    TestCanvas2DWorld, fakeDocument, { warn() {}, error() {} },
    restoredCore, { update(patch) { clearedAssetState.push(patch.classicResidentAssets); } },
    () => disposeCount++, () => resizeCount++,
  );
  fixture.enterCanvasFailover('Test GPU failure');
  assert.equal(fixture.state().effectiveRenderMode, 'legacy-canvas');
  assert.equal(fixture.state().canvasVisible, '1');
  assert.equal(fixture.state().threeVisible, '0');
  assert.equal(fixture.state().threeVisibility, 'hidden');
  assert.equal(fixture.state().worldSession, restoredCore,
    'Rendering fallback must preserve the real world/Core session');
  assert.equal(fixture.state().renderFailureBanner.attrs.role, 'status');
  assert.equal(resizeCount, 1);
  fixture.enterCanvasFailover('Duplicate event');
  assert.equal(disposeCount, 1);
  assert.equal(domNodes.length, 1, 'Failover notice cannot multiply');
  assert.deepEqual(clearedAssetState, [null], 'Only the effective renderer transition clears the graphic notice');
  console.log('PASS GPU loss, render exceptions and live Core-preserving 2D failover');
} finally {
  if (oldWindow === undefined) delete globalThis.window;
  else globalThis.window = oldWindow;
  globalThis.document = oldDocument;
}

