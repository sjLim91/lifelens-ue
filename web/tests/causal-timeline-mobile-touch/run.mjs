import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import ts from 'typescript';

// D18: the resident causal timeline ("생각과 실제 행동") and lineage/life-history
// ("생애 기록") surfaces are disclosure controls (`<details><summary>`). On a
// phone viewport (390x844, coarse pointer) their tap targets are only ~19–43px
// tall because observer-shell.css never gives them the shared 48px mobile touch
// floor that `button` receives in styles.css. Render the real components through
// a tiny hook runtime, capture the actual DOM ancestor chain of each summary,
// then resolve the stylesheet cascade for the mobile and desktop viewports.

const SRC = resolve(import.meta.dirname, '../../src');

// --- Minimal hook runtime so the real TSX components render without a browser.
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
const journal = {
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
const aiStub = {
  residentAI: {
    subscribe: () => () => {},
    getSnapshot: () => ({}),
    inspectCoreCausalJournal: () => journal,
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
function cleanup(tree) {
  for (const slot of instance.hooks) if (slot?.cleanup) { slot.cleanup(); slot.cleanup = null; }
}
function find(node, predicate, ancestors = []) {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = find(child, predicate, ancestors);
      if (found) return found;
    }
    return null;
  }
  if (!node || typeof node !== 'object') return null;
  if (predicate(node, ancestors)) return { node, ancestors };
  if (node.props && 'children' in node.props) return find(node.props.children, predicate, [node, ...ancestors]);
  return null;
}
const classesOf = node => String(node.props?.className ?? '').split(/\s+/).filter(Boolean);
const hasClass = (node, name) => classesOf(node).includes(name);
function text(node) {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(text).join('');
  if (typeof node === 'object') return text(node.props?.children);
  return '';
}
const chainOf = ({ node, ancestors }) => [
  { tag: node.type, classes: classesOf(node), id: null },
  ...ancestors.map(parent => ({ tag: parent.type, classes: classesOf(parent), id: null })),
];

// --- 1. Render the real causal timeline and ask it to open its records.
// window timers are stubbed so the 1s journal poll never keeps Node alive.
globalThis.window = { setInterval: () => 1, clearInterval: () => {} };
const { ResidentCausalTimeline } = load(resolve(SRC, 'ui/resident-causal-timeline.tsx'));
const { ResidentLifeHistory } = load(resolve(SRC, 'ui/resident-life-history.tsx'));

const resident = { id: '1', name: '가람', alive: true, memories: [], beliefs: [], lifeHistory: [] };
instance.hooks.length = 0;
const closed = settle(jsxRuntime.jsx(ResidentCausalTimeline, { resident, residents: [resident] }));
const timeline = find(closed, node => node.type === 'details' && hasClass(node, 'resident-causal-timeline'));
assert(timeline, 'ResidentCausalTimeline must render details.resident-causal-timeline');
assert(text(find(timeline.node, node => node.type === 'summary')?.node) === '생각과 실제 행동',
  'causal timeline disclosure must be labelled 생각과 실제 행동');
assert.equal(typeof timeline.node.props.onToggle, 'function', 'causal timeline must toggle open');
timeline.node.props.onToggle({ currentTarget: { open: true } });
const opened = settle(jsxRuntime.jsx(ResidentCausalTimeline, { resident, residents: [resident] }));
const stepSummary = find(opened, (node, ancestors) => node.type === 'summary'
  && ancestors.some(parent => parent.type === 'details' && hasClass(parent, 'causal-step')));
assert(stepSummary, 'open causal timeline must render a details.causal-step summary toggle');
assert.match(text(stepSummary.node), /^행동 #9 · /, 'step summary must name the real action token');
const timelineSummaryNode = find(opened, (node, ancestors) => node.type === 'summary'
  && ancestors[0]?.type === 'details' && hasClass(ancestors[0], 'resident-causal-timeline'));
assert(timelineSummaryNode, 'open causal timeline keeps its section summary');
cleanup(opened);

// --- 2. Render the real life-history (lineage) disclosure.
const lifeHistory = Array.from({ length: 5 }, (_, index) => ({
  type: index === 0 ? 'Birth' : index === 4 ? 'Death' : 'LifeStageChanged',
  minute: index * 100, relatedCharacterIds: [],
}));
const lineageResident = { id: '1', name: '가람', alive: true, memories: [], beliefs: [], lifeHistory };
instance.hooks.length = 0;
const historyTree = settle(jsxRuntime.jsx(ResidentLifeHistory, { resident: lineageResident, residents: [lineageResident] }));
const historySection = find(historyTree, node => node.type === 'section' && hasClass(node, 'resident-life-history'));
assert(historySection, 'ResidentLifeHistory must render section.resident-life-history');
const historySummary = find(historyTree, (node, ancestors) => node.type === 'summary'
  && ancestors[0]?.type === 'details'
  && ancestors.some(parent => parent.type === 'section' && hasClass(parent, 'resident-life-history')));
assert(historySummary, 'more than three life events must render the 이전 기록 disclosure summary');
assert.equal(text(historySummary.node), '이전 기록 2건', 'life-history summary must name older records');
cleanup(historyTree);

const targets = [
  { name: 'causal timeline section summary (생각과 실제 행동)', chain: chainOf(timelineSummaryNode) },
  { name: `causal step summary (${text(stepSummary.node)})`, chain: chainOf(stepSummary) },
  { name: 'life history summary (이전 기록 2건)', chain: chainOf(historySummary) },
];

// --- 3. Resolve the real CSS cascade for the stylesheets main.tsx/App load.
const stylesheets = ['src/styles.css', 'src/ui/observer-shell.css',
  'src/ui/resident-needs.css', 'src/ui/region-map-preview.css'];
const viewports = {
  phone: { width: 390, height: 844, coarse: true, reducedMotion: false },
  desktop: { width: 1280, height: 800, coarse: false, reducedMotion: false },
};

function mediaPartMatches(part, viewport) {
  const conditions = part.trim().split(/\s+and\s+/).map(condition => condition.trim());
  return conditions.every(condition => {
    let match;
    if ((match = /^\(max-width:\s*(\d+)px\)$/.exec(condition))) return viewport.width <= Number(match[1]);
    if ((match = /^\(min-width:\s*(\d+)px\)$/.exec(condition))) return viewport.width >= Number(match[1]);
    if ((match = /^\(max-height:\s*(\d+)px\)$/.exec(condition))) return viewport.height <= Number(match[1]);
    if (/^\(pointer:\s*coarse\)$/.test(condition)) return viewport.coarse;
    if (/^\(pointer:\s*fine\)$/.test(condition)) return !viewport.coarse;
    if (/^\(orientation:\s*portrait\)$/.test(condition)) return viewport.height >= viewport.width;
    if (/^\(orientation:\s*landscape\)$/.test(condition)) return viewport.width > viewport.height;
    if (/^\(prefers-reduced-motion:\s*reduce\)$/.test(condition)) return viewport.reducedMotion;
    if (/^\(forced-colors:\s*active\)$/.test(condition)) return false;
    throw new Error(`unhandled media condition: ${condition}`);
  });
}
const mediaMatches = (query, viewport) => query.split(',').some(part => mediaPartMatches(part, viewport));

function parseCompound(compound) {
  if (/[:[\]]/.test(compound)) return null;
  const parsed = { tag: null, classes: [], id: null };
  let index = 0;
  while (index < compound.length) {
    const rest = compound.slice(index);
    let match;
    if ((match = /^([a-zA-Z][\w-]*)/.exec(rest))) parsed.tag = match[1].toLowerCase();
    else if ((match = /^\.([\w-]+)/.exec(rest))) parsed.classes.push(match[1]);
    else if ((match = /^#([\w-]+)/.exec(rest))) parsed.id = match[1];
    else if (rest[0] === '*') match = ['*'];
    else return null;
    index += match[0].length;
  }
  return parsed;
}
function compoundMatches(compound, element) {
  if (!compound) return false;
  if (compound.tag && compound.tag !== element.tag) return false;
  if (compound.id && compound.id !== element.id) return false;
  return compound.classes.every(name => element.classes.includes(name));
}
function selectorMatches(selector, chain) {
  const tokens = selector.replace(/\s*>\s*/g, ' > ').trim().split(/\s+/);
  const parts = [];
  let pending = ' ';
  for (const token of tokens) {
    if (token === '>') { pending = '>'; continue; }
    parts.push({ compound: parseCompound(token), combinator: pending });
    pending = ' ';
  }
  if (parts.some(part => part.compound === null)) return 0;
  if (!compoundMatches(parts[parts.length - 1].compound, chain[0])) return 0;
  let anchor = 0;
  for (let index = parts.length - 2; index >= 0; index -= 1) {
    const combinator = parts[index + 1].combinator;
    const compound = parts[index].compound;
    if (combinator === '>') {
      anchor += 1;
      if (anchor >= chain.length || !compoundMatches(compound, chain[anchor])) return 0;
    } else if (combinator === ' ') {
      let found = false;
      for (let stepIndex = anchor + 1; stepIndex < chain.length; stepIndex += 1) {
        if (compoundMatches(compound, chain[stepIndex])) { anchor = stepIndex; found = true; break; }
      }
      if (!found) return 0;
    } else return 0;
  }
  return parts.reduce((sum, part) => sum + (part.compound.id ? 100 : 0)
    + part.compound.classes.length * 10 + (part.compound.tag ? 1 : 0), 0);
}

function cssRules(source, file, inheritedMedia, rules) {
  const css = source.replace(/\/\*[\s\S]*?\*\//g, '');
  let index = 0;
  while (index < css.length) {
    const brace = css.indexOf('{', index);
    if (brace < 0) break;
    const prelude = css.slice(index, brace).trim();
    let depth = 1;
    let cursor = brace + 1;
    while (cursor < css.length && depth > 0) {
      if (css[cursor] === '{') depth += 1;
      else if (css[cursor] === '}') depth -= 1;
      cursor += 1;
    }
    const body = css.slice(brace + 1, cursor - 1);
    if (prelude.startsWith('@media')) {
      cssRules(body, file, [...inheritedMedia, prelude.slice('@media'.length).trim()], rules);
    } else if (!prelude.startsWith('@') && prelude.length > 0) {
      const declarations = {};
      for (const item of body.split(';')) {
        const colon = item.indexOf(':');
        if (colon < 0) continue;
        declarations[item.slice(0, colon).trim().toLowerCase()] = item.slice(colon + 1).trim();
      }
      rules.push({
        file, media: inheritedMedia,
        selectors: prelude.split(',').map(selector => selector.trim()).filter(Boolean),
        declarations, order: rules.length,
      });
    }
    index = cursor;
  }
  return rules;
}
const rules = [];
for (const file of stylesheets) cssRules(readFileSync(resolve(SRC, '..', file), 'utf8'), file, [], rules);

const length = /^(0|[0-9.]+)(px|rem)$/;
function lengthPx(value) {
  if (value === undefined) return null;
  if (value === '0') return 0;
  const match = length.exec(value);
  if (!match) return null;
  return Number.parseFloat(match[1]) * (match[2] === 'rem' ? 16 : 1);
}
function bestDeclaration(chain, viewport, property) {
  const target = { chain };
  let best = null;
  for (const rule of rules) {
    if (!rule.media.every(media => mediaMatches(media, viewport))) continue;
    let specificity = 0;
    for (const selector of rule.selectors) specificity = Math.max(specificity, selectorMatches(selector, chain));
    if (!specificity) continue;
    const value = rule.declarations[property];
    if (value === undefined) continue;
    if (!best || specificity > best.specificity || (specificity === best.specificity && rule.order > best.order)) {
      best = { specificity, order: rule.order, value, file: rule.file };
    }
  }
  return best;
}
function fontPx(chain, viewport) {
  // Resolve the target's own font-size first, then its nearest ancestor that
  // declares one; the document default is 16px.
  for (let index = 0; index < chain.length; index += 1) {
    const found = bestDeclaration(chain.slice(index), viewport, 'font-size');
    const px = lengthPx(found?.value);
    if (px !== null) return px;
  }
  return 16;
}
function measure(target, viewport) {
  const chain = target.chain;
  const declarations = property => bestDeclaration(chain, viewport, property);
  const minHeight = lengthPx(declarations('min-height')?.value);
  const height = lengthPx(declarations('height')?.value);
  const paddingBlock = lengthPx(declarations('padding-block')?.value);
  let paddingTop = paddingBlock ?? lengthPx(declarations('padding')?.value) ?? 0;
  let paddingBottom = paddingTop;
  const paddingTopValue = lengthPx(declarations('padding-top')?.value);
  const paddingBottomValue = lengthPx(declarations('padding-bottom')?.value);
  if (paddingTopValue !== null) paddingTop = paddingTopValue;
  if (paddingBottomValue !== null) paddingBottom = paddingBottomValue;
  const fontSize = fontPx(chain, viewport);
  const lineHeightValue = declarations('line-height')?.value;
  let lineHeight;
  if (lineHeightValue === undefined || lineHeightValue === 'normal') {
    lineHeight = fontSize * 1.2; // browser normal line box approximation for this font stack
  } else if (lengthPx(lineHeightValue) !== null) {
    lineHeight = lengthPx(lineHeightValue);
  } else {
    lineHeight = Number.parseFloat(lineHeightValue) * fontSize;
  }
  const natural = paddingTop + paddingBottom + lineHeight;
  const effective = Math.max(minHeight ?? 0, height ?? 0, natural);
  return {
    effective, natural, minHeight, height, paddingTop, paddingBottom, fontSize, lineHeight,
    minHeightValue: declarations('min-height')?.value ?? 'auto',
    minHeightFile: declarations('min-height')?.file ?? null,
  };
}
const round = value => Math.round(value * 10) / 10;
const failures = [];
for (const target of targets) {
  const phone = measure(target, viewports.phone);
  const desktop = measure(target, viewports.desktop);
  console.log(`${target.name}: mobile 390x844 coarse height ${round(phone.effective)}px `
    + `(font ${phone.fontSize}px, line ${round(phone.lineHeight)}px, padding ${phone.paddingTop}+${phone.paddingBottom}px, `
    + `min-height ${phone.minHeightValue}${phone.minHeightFile ? ` from ${phone.minHeightFile}` : ''}); `
    + `desktop ${round(desktop.effective)}px`);
  if (phone.effective < 48) {
    failures.push(`${target.name} must keep a 48px mobile touch height, got ${round(phone.effective)}px `
      + `(natural ${round(phone.natural)}px, min-height ${phone.minHeightValue})`);
  }
  assert(desktop.effective < 48 && Math.abs(desktop.effective - desktop.natural) < 0.001,
    `${target.name} desktop layout must keep its original compact height, got ${round(desktop.effective)}px`);
}
assert.deepEqual(failures, [], failures.join('; '));

console.log('PASS mobile 390x844 causal timeline and life-history disclosures keep the 48px touch floor');
