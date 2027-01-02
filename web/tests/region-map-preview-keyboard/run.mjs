import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import ts from 'typescript';

// Drives the real RegionMapPreview component (transpiled TSX, no browser):
// pointer drag and arrow-key handlers are invoked through a tiny React hook
// runtime so keyboard navigation is verified after an actual pan.
const SRC = resolve(import.meta.dirname, '../../src');
const instance = { hooks: [], cursor: 0 };
let rendering = null;
let dirty = false;
let tree = null;
let props = null;

function registerEffect(kind, effect, deps) {
  const inst = rendering;
  const index = inst.cursor++;
  if (!(index in inst.hooks)) inst.hooks[index] = { kind, deps: null, cleanup: null, ran: false };
  inst.hooks[index].next = { effect, deps };
}

const React = {
  useState(initial) {
    const index = rendering.cursor++;
    if (!(index in rendering.hooks)) {
      rendering.hooks[index] = { value: typeof initial === 'function' ? initial() : initial };
    }
    const slot = rendering.hooks[index];
    const setState = next => {
      const value = typeof next === 'function' ? next(slot.value) : next;
      if (Object.is(value, slot.value)) return;
      slot.value = value;
      dirty = true;
    };
    return [slot.value, setState];
  },
  useRef(initial) {
    const index = rendering.cursor++;
    if (!(index in rendering.hooks)) rendering.hooks[index] = { current: initial };
    return rendering.hooks[index];
  },
  useEffect(effect, deps) { registerEffect('effect', effect, deps); },
  useLayoutEffect(effect, deps) { registerEffect('layout', effect, deps); },
};

const host = () => ({
  isConnected: true,
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 360, height: 240, right: 360, bottom: 240 }),
  focus() {},
  getContext: () => null,
  setPointerCapture() {},
  hasPointerCapture: () => false,
  releasePointerCapture() {},
  contains: () => false,
});

const jsxRuntime = {
  Fragment: Symbol('Fragment'),
  jsx(type, elementProps) {
    if (elementProps?.ref && typeof elementProps.ref === 'object' && !elementProps.ref.current) {
      elementProps.ref.current = host();
    }
    return { type, props: elementProps };
  },
  jsxs(type, elementProps) { return jsxRuntime.jsx(type, elementProps); },
};

const stubs = {
  react: React,
  'react/jsx-runtime': jsxRuntime,
  'react/jsx-dev-runtime': jsxRuntime,
};
const modules = new Map();
function load(file) {
  if (modules.has(file)) return modules.get(file).exports;
  const module = { exports: {} };
  modules.set(file, module);
  if (file.endsWith('.css')) return module.exports;
  const code = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
  new Function('require', 'module', 'exports', code)(id => {
    if (id in stubs) return stubs[id];
    if (!id.startsWith('.')) throw new Error(`unexpected import: ${id}`);
    if (id.endsWith('.css')) return {};
    const base = resolve(dirname(file), id);
    for (const candidate of [`${base}.ts`, `${base}.tsx`]) {
      if (existsSync(candidate)) return load(candidate);
    }
    throw new Error(`unresolved import: ${id} from ${file}`);
  }, module, module.exports);
  return module.exports;
}

function depsChanged(previous, next) {
  if (!previous || !next || previous.length !== next.length) return true;
  return next.some((value, index) => !Object.is(value, previous[index]));
}

function runEffects(kind) {
  for (const slot of instance.hooks) {
    if (slot?.kind !== kind || !slot.next) continue;
    const { effect, deps } = slot.next;
    slot.next = null;
    if (slot.ran && !depsChanged(slot.deps, deps)) continue;
    if (slot.cleanup) slot.cleanup();
    slot.cleanup = effect() || null;
    slot.deps = deps;
    slot.ran = true;
  }
}

function renderOnce() {
  rendering = instance;
  instance.cursor = 0;
  tree = RegionMapPreview(props);
  rendering = null;
  runEffects('layout');
  runEffects('effect');
}

function settle() {
  let rounds = 0;
  do {
    if (++rounds > 20) throw new Error('component did not settle');
    dirty = false;
    renderOnce();
  } while (dirty);
}

function findElement(node, type) {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findElement(child, type);
      if (found) return found;
    }
    return null;
  }
  if (node.type === type) return node;
  if (node.type === jsxRuntime.Fragment) return findElement(node.props?.children, type);
  return findElement(node.props?.children, type);
}

function chunk(x, y) {
  return {
    x, y, elevation01: 0.5, waterKind: 'None', waterAvailability: 0,
    forestCoverage01: 0.2, rockCoverage01: 0.1, moisture01: 0.5, grassCoverage01: 0.3,
  };
}

const terrain = {
  available: true, worldSeed: '52', centerChunkX: 0, centerChunkY: 0,
  chunks: [-1, 0, 1, 2].flatMap(x => [-1, 0, 1, 2].map(y => chunk(x, y))),
};

globalThis.window = { addEventListener() {}, removeEventListener() {}, devicePixelRatio: 1 };
globalThis.document = { activeElement: null, body: {} };
globalThis.ResizeObserver = class {
  observe() {}
  disconnect() {}
};

const { RegionMapPreview } = load(resolve(SRC, 'ui/region-map-preview.tsx'));

function mount() {
  const focusCalls = [];
  props = {
    terrain,
    civilization: { available: false, settlements: [] },
    residents: [],
    centerChunkX: 0,
    centerChunkY: 0,
    returnFocusTo: null,
    onClose() {},
    onFocusChunk: (x, y) => focusCalls.push({ x, y }),
  };
  instance.hooks.length = 0;
  instance.cursor = 0;
  rendering = null;
  dirty = false;
  settle();
  return focusCalls;
}

function fire(handler, event) {
  const canvas = findElement(tree, 'canvas');
  const fn = canvas.props[handler];
  assert.equal(typeof fn, 'function', `missing ${handler}`);
  fn({
    currentTarget: canvas.props.ref.current,
    preventDefault() {},
    altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, repeat: false,
    ...event,
  });
  settle();
}

function drag(dx, dy) {
  const startX = 180, startY = 120;
  fire('onPointerDown', { button: 0, pointerId: 1, clientX: startX, clientY: startY });
  fire('onPointerMove', { button: 0, pointerId: 1, clientX: startX + dx, clientY: startY + dy });
  fire('onPointerUp', { button: 0, pointerId: 1, clientX: startX + dx, clientY: startY + dy });
}

function key(keyName) {
  fire('onKeyDown', { key: keyName });
}

let passed = 0;
function test(name, run) {
  try {
    run();
    passed += 1;
    console.log(`PASS ${name}`);
  } catch (error) {
    console.error(`FAIL ${name}: ${error.stack}`);
    process.exitCode = 1;
  }
}

test('arrow keys and Enter navigate observed chunks from the initial center', () => {
  const focusCalls = mount();
  key('ArrowRight');
  key('Enter');
  assert.deepEqual(focusCalls, [{ x: 1, y: 0 }]);
  key('ArrowDown');
  key('Enter');
  assert.deepEqual(focusCalls, [{ x: 1, y: 0 }, { x: 1, y: 1 }]);
});

test('arrow keys after dragging past the observed edge step from the panned center', () => {
  const focusCalls = mount();
  // tile = 52px at 360x240 with this 4x4 chunk window; -145.6px pans center to x=2.8,
  // whose rounded chunk (3,0) is not observed (keyboardTarget is null).
  drag(-145.6, 0);
  key('Enter');
  assert.deepEqual(focusCalls, [], 'off-window center must not focus a chunk');
  key('ArrowLeft');
  key('Enter');
  assert.deepEqual(focusCalls, [{ x: 2, y: 0 }],
    'arrow fallback must continue from the current panned center, not the initial centerChunkX/Y');
});

test('arrow keys from outside the observed window never jump back to the observer chunk', () => {
  const focusCalls = mount();
  drag(290, 220);
  key('Enter');
  assert.deepEqual(focusCalls, []);
  key('ArrowRight');
  key('Enter');
  assert.deepEqual(focusCalls, [],
    'arrow fallback must not re-anchor to the initial centerChunkX/Y while panned outside');
});

if (process.exitCode) {
  console.error('region map preview keyboard regressions failed');
} else {
  console.log(`PASS region map preview keyboard: ${passed} checks`);
}
