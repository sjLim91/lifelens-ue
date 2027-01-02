import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import ts from 'typescript';

// D18: the resident causal timeline ("생각과 실제 행동") wraps its records in
// `<div aria-label="생각과 실제 행동 기록">` in both the connected Core journal
// view and the legacy per-observation fallback. A plain <div> maps to the ARIA
// `generic` role, where aria-label is prohibited, so assistive technology drops
// the label and the record container has no accessible name. Render the real
// component (open) in both branches and check that the labelled container
// carries a role that permits an accessible name.

const SRC = resolve(import.meta.dirname, '../../src');

// --- Minimal hook runtime so the real TSX renders without a browser.
const instance = { hooks: [], cursor: 0 };
let rendering = null;
let dirty = false;
let tree = null;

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
  useEffect(effect, deps) {
    const index = rendering.cursor++;
    if (!(index in rendering.hooks)) rendering.hooks[index] = { deps: null, cleanup: null, ran: false };
    rendering.hooks[index].next = { effect, deps };
  },
  useSyncExternalStore(_subscribe, getSnapshot) {
    return getSnapshot();
  },
  useRef(initial) {
    const index = rendering.cursor++;
    if (!(index in rendering.hooks)) rendering.hooks[index] = { current: initial };
    return rendering.hooks[index];
  },
};

const jsxRuntime = {
  Fragment: Symbol('Fragment'),
  jsx(type, elementProps) { return { type, props: elementProps ?? {} }; },
  jsxs(type, elementProps) { return jsxRuntime.jsx(type, elementProps); },
};

const world = { worldSeed: 42, populationSeed: '', generationVersion: 4, minute: 120 };
const observerSnapshot = { world, residents: [], observations: [] };
const connectedJournal = {
  schema: 1, actor: '1', minute: 120, worldSeed: '42', populationSeed: '',
  generationVersion: 4, olderRecords: 0,
  records: [{
    id: '1', accepted: true, selectionState: 1, rejection: 0, minute: 100,
    observedMinute: 100, contextFingerprint: '123', observedFingerprint: '123',
    intent: 'AcquireMaterials', target: '0', omittedSteps: 0,
    steps: [{
      token: '9', previousToken: '0', exchangeFact: '0', issuedMinute: 100,
      resultMinute: 110, kind: 2, source: 0, result: 1, attempted: true, target: '0',
      action: 'Gather', material: 'Wood', technique: 'None', reason: 'social-executed',
      learning: {
        changed: false, subject: '0', proposition: '', beforeCount: '0', afterCount: '0',
        beforeStance: 0, afterStance: 0,
      },
    }],
  }],
};
let coreJournal = connectedJournal;
const aiStub = {
  residentAI: {
    subscribe: () => () => {},
    getSnapshot: () => ({ byResident: {} }),
    inspectCoreCausalJournal: () => coreJournal,
  },
};
const snapshotStub = { useObserverSnapshot: () => observerSnapshot };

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
  if (file.endsWith('cognition/live-resident-ai.ts')) { module.exports = aiStub; return module.exports; }
  if (file.endsWith('state/use-observer-snapshot.ts')) { module.exports = snapshotStub; return module.exports; }
  const code = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX,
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

function expand(node) {
  if (node === null || node === undefined || typeof node === 'boolean') return null;
  if (typeof node === 'string' || typeof node === 'number') return node;
  if (Array.isArray(node)) return node.map(expand);
  if (typeof node.type === 'function') return expand(node.type(node.props ?? {}));
  if (node.type === jsxRuntime.Fragment) return expand(node.props?.children);
  return { type: node.type, props: { ...node.props, children: expand(node.props?.children) } };
}
function depsChanged(previous, next) {
  if (!previous || !next || previous.length !== next.length) return true;
  return next.some((value, index) => !Object.is(value, previous[index]));
}
function runEffects() {
  for (const slot of instance.hooks) {
    if (!slot?.next) continue;
    const { effect, deps } = slot.next;
    slot.next = null;
    if (slot.ran && !depsChanged(slot.deps, deps)) continue;
    if (slot.cleanup) slot.cleanup();
    slot.cleanup = effect() || null;
    slot.deps = deps;
    slot.ran = true;
  }
}
function settle(element) {
  let rounds = 0;
  do {
    if (++rounds > 20) throw new Error('component did not settle');
    dirty = false;
    rendering = instance;
    instance.cursor = 0;
    tree = expand(element);
    rendering = null;
    runEffects();
  } while (dirty);
  return tree;
}
function cleanup() {
  for (const slot of instance.hooks) if (slot?.cleanup) { slot.cleanup(); slot.cleanup = null; }
}
function find(node, predicate) {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = find(child, predicate);
      if (found) return found;
    }
    return null;
  }
  if (!node || typeof node !== 'object') return null;
  if (predicate(node)) return node;
  if (node.props && 'children' in node.props) return find(node.props.children, predicate);
  return null;
}
function findAll(node, predicate, found = []) {
  if (Array.isArray(node)) {
    for (const child of node) findAll(child, predicate, found);
    return found;
  }
  if (!node || typeof node !== 'object') return found;
  if (predicate(node)) found.push(node);
  if (node.props && 'children' in node.props) findAll(node.props.children, predicate, found);
  return found;
}
const text = node => {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(text).join('');
  if (typeof node === 'object') return text(node.props?.children);
  return '';
};
const isRecordContainer = node => node.type === 'div' && node.props?.['aria-label'] === '생각과 실제 행동 기록';
// Roles whose accessible name may be supplied by the author (aria-label).
const NAME_FROM_AUTHOR = new Set(['region', 'group', 'img', 'list', 'navigation']);

// --- 1. Connected Core journal branch.
globalThis.window = { setInterval: () => 1, clearInterval: () => {} };
const { ResidentCausalTimeline } = load(resolve(SRC, 'ui/resident-causal-timeline.tsx'));
const resident = { id: '1', name: '가람', alive: true, memories: [], beliefs: [], lifeHistory: [] };

coreJournal = connectedJournal;
instance.hooks.length = 0;
const closed = settle(jsxRuntime.jsx(ResidentCausalTimeline, { resident, residents: [resident] }));
const details = find(closed, node => node.type === 'details');
assert(details && String(details.props.className).split(/\s+/).includes('resident-causal-timeline'),
  'ResidentCausalTimeline must render details.resident-causal-timeline');
const summary = find(details, node => node.type === 'summary');
assert.equal(text(summary), '생각과 실제 행동', 'disclosure summary must stay 생각과 실제 행동');
assert.equal(typeof details.props.onToggle, 'function', 'causal timeline must toggle open');
details.props.onToggle({ currentTarget: { open: true } });
const connected = settle(jsxRuntime.jsx(ResidentCausalTimeline, { resident, residents: [resident] }));
const connectedContainer = find(connected, isRecordContainer);
assert(connectedContainer, 'connected causal timeline must keep its 생각과 실제 행동 기록 container');
// Control: the real connected record stays inside the labelled container.
const connectedText = text(connectedContainer);
assert(connectedText.includes('판단 #1') && connectedText.includes('판단 제안') && connectedText.includes('Core 검증'),
  'connected container must still include the Core journal record');
cleanup();

// --- 2. Legacy per-observation fallback branch (journal unavailable).
coreJournal = null;
instance.hooks.length = 0;
const fallbackClosed = settle(jsxRuntime.jsx(ResidentCausalTimeline, { resident, residents: [resident] }));
const fallbackDetails = find(fallbackClosed, node => node.type === 'details');
fallbackDetails.props.onToggle({ currentTarget: { open: true } });
const legacy = settle(jsxRuntime.jsx(ResidentCausalTimeline, { resident, residents: [resident] }));
const legacyContainer = find(legacy, isRecordContainer);
assert(legacyContainer, 'legacy causal timeline must keep its 생각과 실제 행동 기록 container');
// Control: the legacy fallback text stays inside the labelled container.
const legacyText = text(legacyContainer);
assert(legacyText.includes('현재 세션에서 이 주민의 판단 제안이 기록되지 않았습니다.'),
  'legacy container must still include the per-observation hint');
cleanup();

// --- 3. Both labelled containers must expose their name through a role that
// permits naming. aria-label on the generic role (plain <div>) is ignored.
const containers = [['connected', connectedContainer], ['legacy', legacyContainer]];
for (const [branch, node] of containers) {
  const role = node.props.role;
  assert(role && NAME_FROM_AUTHOR.has(role),
    `the ${branch} 생각과 실제 행동 기록 container <${node.type}> has role ${role ?? '(none)'}; aria-label is ignored on the generic role`);
  assert.equal(node.props['aria-label'], '생각과 실제 행동 기록');
}

console.log('PASS causal timeline 생각과 실제 행동 기록 container exposes an accessible name through a valid role');
