import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// Mobile observation close controls must keep the shared 48px touch floor.
// The shared `@media (max-width: 800px) { button { min-height: 48px } }` rule
// is defeated when a component selector with higher specificity declares a
// smaller target outside the media query, so resolve the real CSS cascade for
// the rendered close buttons at a phone viewport (390x844, coarse pointer).

const root = resolve(import.meta.dirname, '../..');
const out = resolve(import.meta.dirname, 'review');
const compiled = new Map();
function compile(path) {
  const target = resolve(out, path.replace(/\.tsx?$/, '.mjs'));
  if (compiled.has(path)) return target;
  compiled.set(path, target);
  let code = ts.transpileModule(readFileSync(resolve(root, 'src', path), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  code = code.replace(/(from\s+['"])(\.[^'"]+)(['"])/g, (_, a, p, b) => {
    const base = resolve('/', dirname(path), p).slice(1);
    const absolute = existsSync(resolve(root, 'src', base + '.ts')) ? base + '.ts' : base + '.tsx';
    compile(absolute);
    return a + p + '.mjs' + b;
  });
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, code);
  return target;
}
const source = async (path) => import(pathToFileURL(compile(path)));

// 1. Real component markup: the two observation-UI close buttons.
const { ObservationFocusBanner } = await source('ui/observation-feed.tsx');
const { HumanTraceDetail } = await source('ui/human-traces.tsx');

const banner = renderToStaticMarkup(React.createElement(ObservationFocusBanner, {
  event: {
    id: 'obs:life:1', kind: 'life', minute: 10, importance: 'high',
    summary: '새 생명이 태어났습니다', detail: '가족 구성이 바뀌었습니다.',
  },
  onClear: () => {},
}));
assert.match(banner, /^<aside class="observation-focus-banner high"/,
  'focus banner markup must carry the observation-focus-banner class');
const bannerButton = banner.match(/<button type="button" aria-label="현장 관찰 닫기">×<\/button>/);
assert(bannerButton, 'focus banner must expose the 현장 관찰 닫기 × button');

const traceDetail = renderToStaticMarkup(React.createElement(HumanTraceDetail, {
  trace: {
    id: '7', kind: 'Residue', gridX: 10, gridY: 12,
    amount: 0.5, intensity: 0.6, radiusTiles: 2, sourceResidentId: '0',
  },
  residents: [],
  onClose: () => {},
}));
assert(traceDetail.includes('<div class="human-trace-heading"><strong>야외 용변 흔적</strong>'),
  'trace detail markup must carry the human-trace-heading wrapper');
assert(traceDetail.includes('<button type="button" class="human-trace-close" aria-label="장소 선택 해제">×</button>'),
  'trace detail must expose the human-trace-close × button');

const targets = [
  {
    name: 'observation focus banner close (현장 관찰 닫기 ×)',
    chain: [
      { tag: 'button', classes: [], id: null },
      { tag: 'aside', classes: ['observation-focus-banner', 'high'], id: null },
      { tag: 'div', classes: ['world'], id: null },
    ],
  },
  {
    name: 'human trace detail close (장소 선택 해제 ×)',
    chain: [
      { tag: 'button', classes: ['human-trace-close'], id: null },
      { tag: 'div', classes: ['human-trace-heading'], id: null },
      { tag: 'div', classes: ['human-trace-detail'], id: null },
      { tag: 'div', classes: ['mobile-modal-body'], id: null },
    ],
  },
];

// 2. Cascade evaluation of the stylesheets loaded by main.tsx (in that order)
//    plus the component stylesheets imported by App.
const stylesheets = ['src/styles.css', 'src/ui/observer-shell.css',
  'src/ui/resident-needs.css', 'src/ui/region-map-preview.css'];
const phone = { width: 390, height: 844, coarse: true, reducedMotion: false };

function mediaPartMatches(part) {
  const conditions = part.trim().split(/\s+and\s+/).map((c) => c.trim());
  return conditions.every((condition) => {
    let m;
    if ((m = /^\(max-width:\s*(\d+)px\)$/.exec(condition))) return phone.width <= Number(m[1]);
    if ((m = /^\(min-width:\s*(\d+)px\)$/.exec(condition))) return phone.width >= Number(m[1]);
    if ((m = /^\(max-height:\s*(\d+)px\)$/.exec(condition))) return phone.height <= Number(m[1]);
    if (/^\(pointer:\s*coarse\)$/.test(condition)) return phone.coarse;
    if (/^\(pointer:\s*fine\)$/.test(condition)) return !phone.coarse;
    if (/^\(orientation:\s*portrait\)$/.test(condition)) return phone.height >= phone.width;
    if (/^\(orientation:\s*landscape\)$/.test(condition)) return phone.width > phone.height;
    if (/^\(prefers-reduced-motion:\s*reduce\)$/.test(condition)) return phone.reducedMotion;
    // Unrelated feature queries (forced-colors etc.) do not apply here.
    if (/^\(forced-colors:\s*active\)$/.test(condition)) return false;
    throw new Error(`unhandled media condition: ${condition}`);
  });
}
const mediaMatches = (query) => query.split(',').some(mediaPartMatches);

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
function declaredPx(target, selectorListForRule, property) {
  let best = null;
  for (const rule of rules) {
    if (!rule.media.every(mediaMatches)) continue;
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

for (const target of targets) {
  const minHeight = declaredPx(target, null, 'min-height');
  const minWidth = declaredPx(target, null, 'min-width');
  const width = declaredPx(target, null, 'width');
  const height = declaredPx(target, null, 'height');
  const effectiveHeight = Math.max(minHeight?.px ?? 0, height?.px ?? 0);
  const effectiveWidth = Math.max(minWidth?.px ?? 0, width?.px ?? 0);
  console.log(`${target.name}: width ${effectiveWidth}px (min-width ${minWidth?.value ?? 'auto'}`
    + `${width ? `, width ${width.value}` : ''}), height ${effectiveHeight}px `
    + `(min-height ${minHeight?.value ?? 'auto'}${height ? `, height ${height.value}` : ''})`);
  assert(effectiveWidth >= 48,
    `${target.name} must keep a 48px mobile touch width, got ${effectiveWidth}px `
    + `(${minWidth?.file}: min-width ${minWidth?.value}; ${width?.file}: width ${width?.value})`);
  assert(effectiveHeight >= 48,
    `${target.name} must keep a 48px mobile touch height, got ${effectiveHeight}px `
    + `(min-height ${minHeight?.value} from ${minHeight?.file})`);
}

console.log('PASS mobile 390x844 observation close controls keep the 48px touch floor');
