import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import ts from 'typescript';
import React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import { renderToStaticMarkup } from 'react-dom/server';

// D17: the 지역 지도 (illustrated region map) zoom/reset controls live in
// `.illustrated-map-controls`, whose own rule declares a compact 40x42 target.
// The shared mobile touch contract in styles.css is only
// `@media (max-width: 800px) { button { min-height: 48px } }` — a lower
// specificity selector that the component rule always defeats, so on a phone
// (390x844, coarse pointer) the map's − + 현재 위치 buttons stay 40px wide and
// 42px tall (below both WCAG 2.5.5 44px and the project 48px mobile floor).
// Render the real RegionMapPreview markup, take each button's real ancestor
// chain, and resolve the stylesheet cascade for phone, tablet and desktop.

const SRC = resolve(import.meta.dirname, '../../src');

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
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
  new Function('require', 'module', 'exports', code)(id => {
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

// 1. Real component markup: the illustrated region map dialog.
const { RegionMapPreview } = load(resolve(SRC, 'ui/region-map-preview.tsx'));
const markup = renderToStaticMarkup(React.createElement(RegionMapPreview, {
  terrain: null,
  civilization: { available: false, resources: [], storages: [], facilities: [], recentDiscoveries: [] },
  residents: [],
  centerChunkX: 0,
  centerChunkY: 0,
  returnFocusTo: null,
  onClose: () => {},
  onFocusChunk: () => {},
}));
assert.match(markup, /^<section class="illustrated-map-backdrop" role="dialog" aria-modal="true"/,
  'region map must render section.illustrated-map-backdrop dialog');
assert(markup.includes('<header class="illustrated-map-header">'),
  'region map must render header.illustrated-map-header');
assert(markup.includes('<button type="button" aria-label="지역 지도 닫기">닫기</button>'),
  'region map header must expose the 지역 지도 닫기 button');
assert(markup.includes('<div class="illustrated-map-stage">'),
  'region map must render div.illustrated-map-stage around the canvas');
const controls = markup.match(/<div class="illustrated-map-controls">([\s\S]*?)<\/div>/);
assert(controls, 'region map must render div.illustrated-map-controls');
const controlButtons = [...controls[1].matchAll(/<button type="button"([^>]*)>([^<]*)<\/button>/g)]
  .map(match => ({ attributes: match[1], label: match[2] }));
assert.deepEqual(controlButtons.map(button => button.label), ['−', '+', '현재 위치'],
  'map controls must be the 축소 · 확대 · 현재 위치 buttons');
assert(controlButtons[0].attributes.includes('aria-label="지도 축소"')
  && controlButtons[1].attributes.includes('aria-label="지도 확대"'),
  'map zoom buttons must keep their Korean accessible names');
// The controls block sits inside the stage, which sits inside the backdrop.
assert(markup.indexOf('<div class="illustrated-map-stage">') < markup.indexOf('<div class="illustrated-map-controls">')
  && markup.indexOf('</footer>') > markup.indexOf('<div class="illustrated-map-controls">'),
  'controls must live inside the map stage, before the dialog footer');

const controlChain = [
  { tag: 'button', classes: [], id: null },
  { tag: 'div', classes: ['illustrated-map-controls'], id: null },
  { tag: 'div', classes: ['illustrated-map-stage'], id: null },
  { tag: 'section', classes: ['illustrated-map-backdrop'], id: null },
];
const headerCloseChain = [
  { tag: 'button', classes: [], id: null },
  { tag: 'header', classes: ['illustrated-map-header'], id: null },
  { tag: 'section', classes: ['illustrated-map-backdrop'], id: null },
];
const targets = [
  { name: 'map zoom-out control (지도 축소 −)', chain: controlChain, compact: { width: 40, height: 42 } },
  { name: 'map zoom-in control (지도 확대 +)', chain: controlChain, compact: { width: 40, height: 42 } },
  { name: 'map reset control (현재 위치)', chain: controlChain, compact: { height: 42 } },
  { name: 'map header close (지역 지도 닫기)', chain: headerCloseChain, compact: null },
];

// 2. Resolve the real CSS cascade for the stylesheets main.tsx/App load.
const stylesheets = ['src/styles.css', 'src/ui/observer-shell.css',
  'src/ui/resident-needs.css', 'src/ui/region-map-preview.css'];
const viewports = {
  phone: { width: 390, height: 844, coarse: true, reducedMotion: false },
  tablet: { width: 900, height: 1000, coarse: true, reducedMotion: false },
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
      for (let step = anchor + 1; step < chain.length; step += 1) {
        if (compoundMatches(compound, chain[step])) { anchor = step; found = true; break; }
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
  for (let index = 0; index < chain.length; index += 1) {
    const px = lengthPx(bestDeclaration(chain.slice(index), viewport, 'font-size')?.value);
    if (px !== null) return px;
  }
  return 16;
}
function measured(target, viewport) {
  const { chain } = target;
  const declared = property => bestDeclaration(chain, viewport, property);
  const minHeight = declared('min-height');
  const minWidth = declared('min-width');
  const height = declared('height');
  const width = declared('width');
  // Horizontal padding is irrelevant to a min-width check; vertical padding and
  // the normal line box bound the natural button height below min-height.
  const padding = declared('padding')?.value;
  const paddingBlock = lengthPx(padding?.split(/\s+/)[0]);
  const paddingBlockExplicit = lengthPx(declared('padding-block')?.value);
  const verticalPadding = paddingBlockExplicit ?? paddingBlock ?? 0;
  const lineHeight = fontPx(chain, viewport) * 1.2;
  const naturalHeight = verticalPadding * 2 + lineHeight;
  const minHeightPx = lengthPx(minHeight?.value) ?? 0;
  const minWidthPx = lengthPx(minWidth?.value) ?? 0;
  return {
    width: Math.max(minWidthPx, lengthPx(width?.value) ?? 0),
    height: Math.max(minHeightPx, lengthPx(height?.value) ?? 0, naturalHeight),
    minWidth, minHeight, naturalHeight,
  };
}
const round = value => Math.round(value * 10) / 10;
const failures = [];
for (const target of targets) {
  const phone = measured(target, viewports.phone);
  const tablet = measured(target, viewports.tablet);
  const desktop = measured(target, viewports.desktop);
  console.log(`${target.name}: phone 390x844 coarse width ${round(phone.width)}px `
    + `(min-width ${phone.minWidth?.value ?? 'auto'} from ${phone.minWidth?.file ?? 'none'}), `
    + `height ${round(phone.height)}px (min-height ${phone.minHeight?.value ?? 'auto'} from `
    + `${phone.minHeight?.file ?? 'none'}, natural ${round(phone.naturalHeight)}px); `
    + `tablet 900x1000 coarse ${round(tablet.width)}x${round(tablet.height)}px; `
    + `desktop 1280x800 fine ${round(desktop.width)}x${round(desktop.height)}px`);
  if (target.compact) {
    if (target.compact.width !== undefined && phone.width < 48) {
      failures.push(`${target.name} must keep a 48px mobile touch width, got ${round(phone.width)}px `
        + `(min-width ${phone.minWidth?.value ?? 'auto'} from ${phone.minWidth?.file ?? 'none'})`);
    }
    if (phone.height < 48) {
      failures.push(`${target.name} must keep a 48px mobile touch height, got ${round(phone.height)}px `
        + `(min-height ${phone.minHeight?.value ?? 'auto'} from ${phone.minHeight?.file ?? 'none'})`);
    }
    if (target.compact.width !== undefined && tablet.width < 48) {
      failures.push(`${target.name} must keep a 48px coarse-tablet touch width, got ${round(tablet.width)}px`);
    }
    if (tablet.height < 48) {
      failures.push(`${target.name} must keep a 48px coarse-tablet touch height, got ${round(tablet.height)}px`);
    }
    if (target.compact.width !== undefined) {
      assert.equal(round(desktop.width), target.compact.width,
        `${target.name} desktop layout must keep its compact ${target.compact.width}px width, got ${round(desktop.width)}px`);
    }
    assert.equal(round(desktop.height), target.compact.height,
      `${target.name} desktop layout must keep its compact ${target.compact.height}px height, got ${round(desktop.height)}px`);
  } else {
    // Sanity: the shared mobile `button` rule already gives the header close
    // button 48px; only the map controls' higher-specificity rule defeats it.
    assert(phone.height >= 48,
      `${target.name} must keep the shared 48px mobile height, got ${round(phone.height)}px`);
  }
}
assert.deepEqual(failures, [], failures.join('; '));

console.log('PASS mobile 390x844 region map controls keep the 48px touch floor');
