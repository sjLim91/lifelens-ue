import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import ts from 'typescript';

// D17: the Earth globe preview (지구 자연지리 관찰 미리보기) declares
// role="dialog" aria-modal="true", but unlike the region-map dialog it never
// moves focus into the modal, never contains Tab inside it, and never returns
// focus to the topbar opener when it closes. A keyboard user opening the globe
// therefore keeps focus on the background page (which aria-modal tells assistive
// technology is inert), and Tab walks the hidden world/observer controls behind
// the backdrop. Render the real EarthGlobePreview through a tiny hook runtime
// and fake DOM, open it from an opener button, and verify the dialog contract.

const SRC = resolve(import.meta.dirname, '../../src');

// --- fake DOM ---------------------------------------------------------------
const documentStub = {
  activeElement: null,
  body: null,
  hidden: false,
  visibilityState: 'visible',
  addEventListener() {},
  removeEventListener() {},
  createElement(tag) { return makeNode(tag); },
};
globalThis.document = documentStub;
documentStub.body = makeNode('body');

const windowListeners = new Map();
globalThis.window = {
  navigator: { userAgent: '' },
  location: { search: '' },
  devicePixelRatio: 1,
  matchMedia: () => ({ matches: false }),
  addEventListener(type, handler) {
    if (!windowListeners.has(type)) windowListeners.set(type, new Set());
    windowListeners.get(type).add(handler);
  },
  removeEventListener(type, handler) {
    windowListeners.get(type)?.delete(handler);
  },
};
globalThis.fetch = async () => { throw new Error('offline in dialog-focus test'); };
globalThis.requestAnimationFrame = () => 1;
globalThis.cancelAnimationFrame = () => {};
globalThis.ResizeObserver = class { observe() {} disconnect() {} };

function makeNode(tag) {
  return {
    tag,
    children: [],
    parent: null,
    isConnected: true,
    disabled: false,
    props: {},
    className: '',
    setAttribute(name, value) { this[name] = value; },
    appendChild(child) {
      if (child) { child.parent = this; this.children.push(child); }
    },
    remove() {
      if (this.parent) this.parent.children = this.parent.children.filter((child) => child !== this);
    },
    contains(other) {
      let current = other;
      while (current) {
        if (current === this) return true;
        current = current.parent;
      }
      return false;
    },
    focus() { documentStub.activeElement = this; },
    getBoundingClientRect() { return { left: 0, top: 0, width: 300, height: 200 }; },
    getContext() { return null; },
    setPointerCapture() {},
    hasPointerCapture() { return false; },
    releasePointerCapture() {},
    querySelectorAll(selector) {
      const wantButtons = selector.includes('button');
      const skipDisabled = selector.includes(':not(:disabled)');
      const found = [];
      const visit = (node) => {
        for (const child of node.children) {
          if (!wantButtons || (child.tag === 'button' && (!skipDisabled || !child.disabled))) found.push(child);
          visit(child);
        }
      };
      visit(this);
      return found;
    },
  };
}

function disconnectTree(node) {
  if (!node) return;
  node.isConnected = false;
  for (const child of node.children) disconnectTree(child);
}

// --- minimal hook runtime so the real TSX component renders without React ---
let rendering = null;
let dirty = false;
let rootNode = null;
const instance = { hooks: [], cursor: 0 };

function registerEffect(kind, effect, deps) {
  const index = rendering.cursor++;
  if (!(index in rendering.hooks)) rendering.hooks[index] = { kind, deps: null, cleanup: null, ran: false };
  rendering.hooks[index].kind = kind;
  rendering.hooks[index].next = { effect, deps };
}

const React = {
  useState(initial) {
    const index = rendering.cursor++;
    if (!(index in rendering.hooks)) {
      rendering.hooks[index] = { value: typeof initial === 'function' ? initial() : initial };
    }
    const slot = rendering.hooks[index];
    const setState = (next) => {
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

const jsxRuntime = {
  Fragment: Symbol('Fragment'),
  jsx(type, elementProps) { return { type, props: elementProps ?? {} }; },
  jsxs(type, elementProps) { return jsxRuntime.jsx(type, elementProps); },
  jsxDEV(type, elementProps) { return jsxRuntime.jsx(type, elementProps); },
};

// 'three' must fail inside the async start effect: the dialog-focus contract
// is observable before any WebGL renderer exists (and a browser without WebGL
// shows the same error message inside the dialog footer).
const stubs = {
  react: React,
  'react/jsx-runtime': jsxRuntime,
  'react/jsx-dev-runtime': jsxRuntime,
  three: new Proxy({}, { get() { throw new Error('three unavailable in dialog-focus test'); } }),
};
const modules = new Map();
function load(file) {
  if (modules.has(file)) return modules.get(file).exports;
  const module = { exports: {} };
  modules.set(file, module);
  if (file.endsWith('.css')) return module.exports;
  const source = readFileSync(file, 'utf8').replaceAll('import.meta.env.BASE_URL', '"/"');
  const code = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
  new Function('require', 'module', 'exports', code)((id) => {
    if (id in stubs) return stubs[id];
    if (id.endsWith('.css')) return {};
    if (!id.startsWith('.')) throw new Error(`unexpected import: ${id}`);
    const base = resolve(dirname(file), id);
    for (const candidate of [`${base}.ts`, `${base}.tsx`, `${base}.js`]) {
      if (existsSync(candidate)) return load(candidate);
    }
    throw new Error(`unresolved import: ${id} from ${file}`);
  }, module, module.exports);
  return module.exports;
}

function elementChildren(children) {
  const out = [];
  const walk = (value) => {
    if (value === null || value === undefined || typeof value === 'boolean'
      || typeof value === 'string' || typeof value === 'number') return;
    if (Array.isArray(value)) { for (const child of value) walk(child); return; }
    out.push(value);
  };
  walk(children);
  return out;
}

// Patch in place, like React: host nodes keep their identity across re-renders
// so refs, focus and the dialog containment chain stay stable.
function reconcile(vnode, oldNode, parent) {
  if (!vnode || typeof vnode !== 'object') return null;
  const { type, props } = vnode;
  if (typeof type !== 'string') throw new Error(`unexpected vnode type: ${String(type)}`);
  const reused = oldNode && oldNode.tag === type ? oldNode : null;
  const node = reused ?? makeNode(type);
  node.props = props ?? {};
  node.className = typeof node.props.className === 'string' ? node.props.className : '';
  node.disabled = typeof node.props.disabled === 'boolean' ? node.props.disabled : false;
  node.parent = parent;
  if (node.props.ref && typeof node.props.ref === 'object') node.props.ref.current = node;
  const oldChildren = reused ? [...reused.children] : [];
  const nextChildren = [];
  for (const [index, childVnode] of elementChildren(node.props.children).entries()) {
    const child = reconcile(childVnode, oldChildren[index], node);
    if (child) nextChildren.push(child);
  }
  node.children = nextChildren;
  return node;
}

function findFirst(node, predicate) {
  if (!node) return null;
  if (predicate(node)) return node;
  for (const child of node.children) {
    const hit = findFirst(child, predicate);
    if (hit) return hit;
  }
  return null;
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

function renderOnce(Component, props) {
  rendering = instance;
  instance.cursor = 0;
  const vnode = Component(props);
  rendering = null;
  rootNode = reconcile(vnode, rootNode, null);
  runEffects('layout');
  runEffects('effect');
}

async function settle(Component, props) {
  for (let i = 0; i < 8; i += 1) {
    await Promise.resolve();
    if (dirty) {
      dirty = false;
      renderOnce(Component, props);
    }
  }
}

function unmount() {
  for (const slot of instance.hooks) {
    if (slot?.cleanup) {
      const cleanup = slot.cleanup;
      slot.cleanup = null;
      cleanup();
    }
  }
  const active = documentStub.activeElement;
  if (rootNode) disconnectTree(rootNode);
  if (active && !active.isConnected) documentStub.activeElement = documentStub.body;
}

// --- drive the real component ------------------------------------------------
const { EarthGlobePreview } = load(resolve(SRC, 'ui/earth-globe-preview.tsx'));
let closedCount = 0;
const props = {
  onClose: () => { closedCount += 1; },
  onBeginEarthWorld: () => false,
  onEnterLife: () => {},
  earthScenario: { available: false },
  earthSolar: { available: false },
  world: { worldSeed: '42', generationVersion: 1, minute: 0 },
};

const opener = makeNode('button');
opener.isConnected = true;
documentStub.activeElement = opener;

const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };

renderOnce(EarthGlobePreview, props);

const dialog = findFirst(rootNode, (node) => node.tag === 'section' && node.props?.role === 'dialog');
check(Boolean(dialog), 'EarthGlobePreview must render a section[role="dialog"]');
if (dialog) {
  check(dialog.props['aria-modal'] === 'true', 'the globe dialog must keep aria-modal="true"');
  check(dialog.props['aria-label'] === '지구 자연지리 관찰 미리보기',
    'the globe dialog must keep its Korean accessible name');
  const buttons = dialog.querySelectorAll('button');
  check(buttons.length === 5, `the open globe dialog must expose 5 buttons (닫기, ＋, －, 지역 A, 지역 B), got ${buttons.length}`);
  check(dialog.contains(opener) === false, 'the topbar opener must stay outside the globe dialog');
  check(dialog.contains(documentStub.activeElement),
    'opening the globe dialog must move focus into the modal dialog (document.activeElement is still the background opener)');

  const controls = dialog.querySelectorAll('button:not(:disabled)');
  const first = controls[0];
  const last = controls[controls.length - 1];
  const pressTab = ({ shiftKey = false, active }) => {
    documentStub.activeElement = active;
    let prevented = false;
    if (typeof dialog.props.onKeyDown === 'function') {
      dialog.props.onKeyDown({
        key: 'Tab', shiftKey, altKey: false, ctrlKey: false, metaKey: false,
        currentTarget: dialog, preventDefault() { prevented = true; },
      });
    }
    return prevented;
  };
  check(typeof dialog.props.onKeyDown === 'function',
    'the globe dialog must trap Tab focus (missing onKeyDown handler)');
  check(pressTab({ active: last }) === true,
    'Tab on the last dialog control must wrap focus back into the dialog');
  check(documentStub.activeElement === first,
    'Tab on the last dialog control must move focus to the first control (지구본 닫기)');
  check(pressTab({ active: first, shiftKey: true }) === true,
    'Shift+Tab on the first dialog control must wrap focus to the last control');
  check(documentStub.activeElement === last,
    'Shift+Tab on the first dialog control must move focus to the last dialog control');
  check(pressTab({ active: controls[1] }) === false,
    'Tab between inner dialog controls must not be intercepted');
}

// Escape still closes the dialog through the existing window listener.
for (const handler of windowListeners.get('keydown') ?? []) handler({ key: 'Escape' });
check(closedCount === 1, `Escape must still call onClose once, got ${closedCount}`);

await settle(EarthGlobePreview, props);
check(dirty === false, 'the failed WebGL setup must settle without leaving pending state updates');
const settledDialog = findFirst(rootNode, (node) => node.tag === 'section' && node.props?.role === 'dialog');
check(Boolean(settledDialog) && settledDialog.contains(documentStub.activeElement),
  'after the WebGL error re-render the focused control must stay inside the globe dialog');

// Closing (unmount) must restore focus to the opener when focus was inside.
const settledClose = settledDialog?.querySelectorAll('button:not(:disabled)')[0];
if (settledClose) documentStub.activeElement = settledClose;
unmount();
check(documentStub.activeElement === opener,
  'closing the globe dialog must restore focus to the topbar opener');

if (failures.length > 0) {
  console.error(`FAIL Earth globe dialog focus containment: ${failures.length} failed assertion(s)`);
  for (const failure of failures) console.error(` - ${failure}`);
  assert.fail(failures[0]);
}
console.log('PASS Earth globe dialog moves focus in, contains Tab, and restores focus to the opener');
