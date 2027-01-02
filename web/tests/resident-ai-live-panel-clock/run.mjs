import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import ts from 'typescript';

// Renders the real ResidentAILivePanel (transpiled TSX, no browser) with a
// stubbed live-resident-ai store. World minutes shown to the observer must use
// the shared formatDay clock ("N일차 · HH:MM"), never raw "N분".
const SRC = resolve(import.meta.dirname, '../../src');

const React = {
  useSyncExternalStore(_subscribe, getSnapshot) {
    return getSnapshot();
  },
};

const jsxRuntime = {
  Fragment: Symbol('Fragment'),
  jsx(type, elementProps) { return { type, props: elementProps }; },
  jsxs(type, elementProps) { return jsxRuntime.jsx(type, elementProps); },
};

let snapshot = null;
let auditReport = null;
const aiStub = {
  residentAI: {
    subscribe: () => () => {},
    getSnapshot: () => snapshot,
    getAuditReport: () => auditReport,
  },
  residentAIStatusText: () => 'Qwen 추론 연결됨',
};

const stubs = {
  react: React,
  'react/jsx-runtime': jsxRuntime,
  'react/jsx-dev-runtime': jsxRuntime,
};
const modules = new Map();
function load(file) {
  if (modules.has(file)) return modules.get(file).exports;
  if (file.endsWith('cognition/live-resident-ai.ts')) return aiStub;
  const module = { exports: {} };
  modules.set(file, module);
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
    const base = resolve(dirname(file), id);
    for (const candidate of [`${base}.ts`, `${base}.tsx`]) {
      if (existsSync(candidate)) return load(candidate);
    }
    throw new Error(`unresolved import: ${id} from ${file}`);
  }, module, module.exports);
  return module.exports;
}

const { ResidentAILivePanel } = load(resolve(SRC, 'ui/resident-ai-live-panel.tsx'));
const { formatDay } = load(resolve(SRC, 'ui/observer-format.ts'));

function text(node) {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(text).join('');
  if (typeof node === 'object') return text(node.props?.children);
  return '';
}

function render(state, report) {
  snapshot = state;
  auditReport = report;
  const tree = ResidentAILivePanel({ resident: { id: '1', name: '가람', alive: true } });
  return text(tree).replace(/\s+/g, ' ').trim();
}

function baseState(decision) {
  return {
    enabled: true, automatic: false, discovering: false, suspended: false,
    pendingActor: null, accepted: 4, rejected: 1, inferenceAttempts: 3,
    lastInferenceMs: 1500, maxInferenceMs: 2100, inferenceTimeouts: 0,
    modelLoadMs: null, configuration: null,
    byResident: decision ? { '1': decision } : {},
  };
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

test('latest personal experience time uses the shared day and clock format', () => {
  assert.equal(formatDay(472), '1일차 · 07:52');
  const visible = render(baseState({
    actor: '1', minute: 500, status: 'recorded', intent: 'ImproveFoodSecurity', target: null,
    latestPersonalExperience: { minute: 472, what: '실제 수분 섭취에 성공했다', kind: 'action' },
  }), null);
  assert(visible.includes(`최근 참고한 실제 경험 (${formatDay(472)}):`),
    `experience time must use formatDay: ${visible}`);
  assert(!visible.includes('472분'), `raw experience minutes leaked: ${visible}`);
});

test('experience time after midnight shows day and clock, not raw minutes', () => {
  assert.equal(formatDay(1500), '2일차 · 01:00');
  const visible = render(baseState({
    actor: '1', minute: 1520, status: 'recorded', intent: 'ImproveFoodSecurity', target: null,
    latestPersonalExperience: { minute: 1500, what: '직접 목격', kind: 'action' },
  }), null);
  assert(visible.includes(`최근 참고한 실제 경험 (${formatDay(1500)}):`),
    `second-day experience time must use formatDay: ${visible}`);
  assert(!visible.includes('1500분'), `raw experience minutes leaked: ${visible}`);
});

test('session audit observation interval uses the shared day and clock format', () => {
  const report = {
    startMinute: 450, endMinute: 1500,
    decisions: { recorded: 3, stale: 0, rejected: 0, unavailable: 0, error: 0 },
    coreCivilizationSuccessEvidenceDelta: 1, coreCivilizationFailureEvidenceDelta: 2,
  };
  const visible = render(baseState(null), report);
  assert(visible.includes(`관찰 ${formatDay(450)} → ${formatDay(1500)} ·`),
    `audit interval must use formatDay: ${visible}`);
  assert(!visible.includes('450~1500분'), `raw audit minutes leaked: ${visible}`);
});

if (process.exitCode) {
  console.error('resident AI live panel clock format regressions failed');
} else {
  console.log(`PASS resident AI live panel clock format: ${passed} checks`);
}
