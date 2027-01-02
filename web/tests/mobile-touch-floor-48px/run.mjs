import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// D17 A-6: the shared mobile touch contract in styles.css is
// `@media (max-width: 800px) { button { min-height: 48px } }` — an element
// selector (0,0,1) that a component class rule always outranks. Six controls
// declared their own smaller targets with class specificity and stayed below
// the project's 48px mobile touch floor on a phone viewport (390x844, coarse).
// Resolve the real stylesheet cascade for the rendered ancestor chain of each
// control at phone and desktop viewports.
//
//   observer-shell.css:17      .world-style-switch           36px high
//   observer-shell.css:97,211  .world-playback button        44px wide / 44px high
//   observer-shell.css:212     .earth-globe-open             44px high
//   observer-shell.css:213     .mobile-asset-credits         44px high
//   styles.css:1457            .earth-scale-controls button  36x36px
//   styles.css:1468            .earth-life-region button / .earth-start-world 44px high
//
// The field-observer-world (현장 2.5D) media block re-declared the same
// `.world-playback button` at 37px and the sibling `.world-recenter` at 44px,
// so both are held to the same floor.

const root = resolve(import.meta.dirname, '../..');
const stylesheets = ['src/styles.css', 'src/ui/observer-shell.css',
  'src/ui/resident-needs.css', 'src/ui/region-map-preview.css'];
const viewports = {
  phone: { width: 390, height: 844, coarse: true, reducedMotion: false },
  desktop: { width: 1280, height: 800, coarse: false, reducedMotion: false },
};

// The class names are taken from the real components: App.tsx (topbar
// .earth-globe-open, .world-style-switch, mobile .mobile-asset-credits,
// section.world / section.world.field-observer-world), observer-controls.tsx
// (.mobile-observation-controls > .world-playback-row > .world-playback /
// .world-recenter) and earth-globe-preview.tsx (.earth-scale-controls,
// .earth-life-region, .earth-start-world).
function chainButtonWorld(classes = []) {
  return [
    { tag: 'button', classes, id: null },
    { tag: 'section', classes: ['world'], id: null },
  ];
}
const playbackChain = (worldClasses) => [
  { tag: 'button', classes: ['active'], id: null },
  { tag: 'div', classes: ['world-playback'], id: null },
  { tag: 'div', classes: ['world-playback-row'], id: null },
  { tag: 'div', classes: ['mobile-observation-controls'], id: null },
  { tag: 'section', classes: worldClasses, id: null },
];
const globeDialog = [
  { tag: 'section', classes: ['earth-globe-dialog'], id: null },
  { tag: 'div', classes: ['earth-globe-backdrop'], id: null },
];

const targets = [
  {
    name: 'world style switch (환경: 그림풍 보기)',
    chain: chainButtonWorld(['world-style-switch']),
    phone: { height: 48 }, desktop: { height: 36 },
  },
  {
    name: 'world playback button (재생 속도)',
    chain: playbackChain(['world']),
    phone: { width: 48, height: 48 },
  },
  {
    name: 'world playback button in field observer (현장 2.5D 재생 속도)',
    chain: playbackChain(['world', 'field-observer-world']),
    phone: { width: 48, height: 48 },
  },
  {
    name: 'world recenter button in field observer (주민 위치)',
    chain: [
      { tag: 'button', classes: ['world-recenter'], id: null },
      { tag: 'div', classes: ['world-playback-row'], id: null },
      { tag: 'div', classes: ['mobile-observation-controls'], id: null },
      { tag: 'section', classes: ['world', 'field-observer-world'], id: null },
    ],
    phone: { width: 48, height: 48 },
  },
  {
    name: 'earth globe open button (지구 관찰)',
    chain: [
      { tag: 'button', classes: ['earth-globe-open'], id: null },
      { tag: 'div', classes: ['earth-topbar-actions'], id: null },
      { tag: 'header', classes: ['topbar'], id: null },
    ],
    phone: { height: 48 }, desktop: { height: 40 },
  },
  {
    name: 'earth scale controls button (지구본 확대 ＋ / 축소 －)',
    chain: [
      { tag: 'button', classes: [], id: null },
      { tag: 'div', classes: ['earth-scale-controls'], id: null },
      ...globeDialog,
    ],
    phone: { width: 48, height: 48 }, desktop: { width: 36, height: 36 },
  },
  {
    name: 'earth life region action (이 지역의 주민 생활로 확대)',
    chain: [
      { tag: 'button', classes: [], id: null },
      { tag: 'div', classes: ['earth-life-region'], id: null },
      { tag: 'div', classes: ['earth-globe-footer'], id: null },
      ...globeDialog,
    ],
    phone: { height: 48 }, desktop: { height: 44 },
  },
  {
    name: 'earth start world action (선택한 지역 A에서 새로운 4인 생활 시작)',
    chain: [
      { tag: 'button', classes: ['earth-start-world'], id: null },
      { tag: 'div', classes: ['earth-globe-footer'], id: null },
      ...globeDialog,
    ],
    phone: { height: 48 }, desktop: { height: 44 },
  },
  {
    name: 'mobile asset credits link (3D 자산 출처 ↗)',
    chain: [
      { tag: 'a', classes: ['mobile-asset-credits'], id: null },
      { tag: 'div', classes: ['mobile-modal-body'], id: null },
      { tag: 'section', classes: ['mobile-modal', 'mobile-modal-menu'], id: null },
      { tag: 'dialog', classes: ['mobile-modal-backdrop'], id: null },
    ],
    phone: { height: 48 },
  },
];

function mediaPartMatches(part, viewport) {
  const conditions = part.trim().split(/\s+and\s+/).map((condition) => condition.trim());
  return conditions.every((condition) => {
    let match;
    if ((match = /^\(max-width:\s*(\d+)px\)$/.exec(condition))) return viewport.width <= Number(match[1]);
    if ((match = /^\(min-width:\s*(\d+)px\)$/.exec(condition))) return viewport.width >= Number(match[1]);
    if ((match = /^\(max-height:\s*(\d+)px\)$/.exec(condition))) return viewport.height <= Number(match[1]);
    if (/^\(pointer:\s*coarse\)$/.test(condition)) return viewport.coarse;
    if (/^\(pointer:\s*fine\)$/.test(condition)) return !viewport.coarse;
    if (/^\(orientation:\s*portrait\)$/.test(condition)) return viewport.height >= viewport.width;
    if (/^\(orientation:\s*landscape\)$/.test(condition)) return viewport.width > viewport.height;
    if (/^\(prefers-reduced-motion:\s*reduce\)$/.test(condition)) return viewport.reducedMotion;
    // Unrelated feature queries (forced-colors etc.) do not apply here.
    if (/^\(forced-colors:\s*active\)$/.test(condition)) return false;
    throw new Error(`unhandled media condition: ${condition}`);
  });
}
const mediaMatches = (query, viewport) => query.split(',').some((part) => mediaPartMatches(part, viewport));

function parseCompound(compound) {
  if (/[:[\]]/.test(compound)) return null; // pseudo classes/elements never match a resting target
  const parsed = { tag: null, classes: [], id: null };
  const re = /(^[a-zA-Z][\w-]*)|(\.[\w-]+)|(#[\w-]+)|(\*)/g;
  let consumed = 0;
  let m;
  while ((m = re.exec(compound))) {
    if (m.index !== consumed) return null;
    consumed = re.lastIndex;
    if (m[1]) parsed.tag = m[1].toLowerCase();
    else if (m[2]) parsed.classes.push(m[2].slice(1));
    else if (m[3]) parsed.id = m[3].slice(1);
  }
  return consumed === compound.length ? parsed : null;
}
function compoundMatches(compound, element) {
  if (!compound) return false;
  if (compound.tag && compound.tag !== element.tag) return false;
  if (compound.id && compound.id !== element.id) return false;
  return compound.classes.every((name) => element.classes.includes(name));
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
  if (parts.some((part) => part.compound === null)) return 0;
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
      for (let step = anchor + 1; step < chain.length; step += 1) {
        if (compoundMatches(compound, chain[step])) { anchor = step; found = true; break; }
      }
      if (!found) return 0;
    } else return 0; // sibling combinators do not match these controls
  }
  return parts.reduce((sum, part) => sum + (part.compound.id ? 1 : 0) * 100
    + part.compound.classes.length * 10 + (part.compound.tag ? 1 : 0), 0);
}

function cssRules(text, file, inheritedMedia, rules) {
  const css = text.replace(/\/\*[\s\S]*?\*\//g, '');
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
        file, media: inheritedMedia, selectors: prelude.split(',').map((s) => s.trim()).filter(Boolean),
        declarations, order: rules.length,
      });
    }
    index = cursor;
  }
  return rules;
}
const rules = [];
for (const file of stylesheets) cssRules(readFileSync(resolve(root, file), 'utf8'), file, [], rules);

const spacing = /^(?:0|[0-9.]+px)$/;
function declaredPx(target, viewport, property) {
  let best = null;
  for (const rule of rules) {
    if (!rule.media.every((query) => mediaMatches(query, viewport))) continue;
    let specificity = 0;
    for (const selector of rule.selectors) specificity = Math.max(specificity, selectorMatches(selector, target.chain));
    if (!specificity) continue;
    const value = rule.declarations[property];
    if (value === undefined || !spacing.test(value)) continue;
    const px = value === '0' ? 0 : Number.parseFloat(value);
    if (!best || specificity > best.specificity || (specificity === best.specificity && rule.order > best.order)) {
      best = { specificity, order: rule.order, px, value, file: rule.file };
    }
  }
  return best;
}
function size(target, viewport, property) {
  const limit = declaredPx(target, viewport, property);
  const box = property === 'min-height' ? 'height' : 'width';
  const fixed = declaredPx(target, viewport, box);
  return {
    px: Math.max(limit?.px ?? 0, fixed?.px ?? 0),
    detail: `${property} ${limit?.value ?? 'auto'}${limit ? ` (${limit.file})` : ''}`
      + `${fixed ? `, ${box} ${fixed.value}` : ''}`,
  };
}

const failures = [];
for (const target of targets) {
  for (const [viewportName, viewport] of Object.entries(viewports)) {
    const expected = target[viewportName];
    if (!expected) continue;
    if (expected.width !== undefined) {
      const width = size(target, viewport, 'min-width');
      console.log(`${target.name} @${viewportName}: width ${width.px}px (${width.detail})`);
      if (width.px !== expected.width) {
        failures.push(`${target.name} @${viewportName} width must be ${expected.width}px, got ${width.px}px (${width.detail})`);
      }
    }
    if (expected.height !== undefined) {
      const height = size(target, viewport, 'min-height');
      console.log(`${target.name} @${viewportName}: height ${height.px}px (${height.detail})`);
      if (height.px !== expected.height) {
        failures.push(`${target.name} @${viewportName} height must be ${expected.height}px, got ${height.px}px (${height.detail})`);
      }
    }
  }
}
assert.equal(failures.length, 0, `${failures.length} mobile touch floor violations:\n${failures.join('\n')}`);

console.log('PASS mobile touch floor: A-6 controls keep 48px at 390x844 and desktop geometry is unchanged');
