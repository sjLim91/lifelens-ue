import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// D17: the civilization era dialog (시대 배지 → 판정 근거 / 필요 조건) marks each
// requirement with a ✓ or ✕ glyph and an aria-label of 충족 / 미충족. The label
// currently sits on a plain <b> element. <b> maps to the ARIA `generic` role,
// where naming is prohibited, so assistive technology drops the label and only
// the bare symbol is left: a screen-reader user cannot tell a satisfied
// requirement from an unmet one. Render the real CivilizationEraBadge and check
// that the status text is carried by an element whose role allows a name.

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
    const base = resolve(dirname(path), p).slice(resolve('.').length + 1);
    const absolute = existsSync(resolve(root, 'src', base + '.ts')) ? base + '.ts' : base + '.tsx';
    compile(absolute);
    return a + p + '.mjs' + b;
  });
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, code);
  return target;
}
const source = async path => import(pathToFileURL(compile(path)));

const { CivilizationEraBadge, formatCivilizationEra, formatEraEvidence } = await source('ui/civilization-era.tsx');
assert.equal(formatCivilizationEra('UnknownFutureEra'), '문명 단계 확인 중');
assert.equal(formatEraEvidence('UnknownFutureEvidence'), '새로운 운영 근거');

// Control: an unbound era keeps the neutral badge text.
assert.equal(renderToStaticMarkup(React.createElement(CivilizationEraBadge, {})), '<span>시대 · 관찰 준비 중</span>');

const evidence = [
  { id: 'OperationalSleep', satisfied: true },
  { id: 'SettlementInfrastructure', satisfied: false },
];
const html = renderToStaticMarkup(React.createElement(CivilizationEraBadge, {
  era: {
    currentEra: { id: 'EarlySettlement', ordinal: 1 },
    evidence,
    nextEra: 'AgrarianSettlement',
    nextEraRequirements: [
      { id: 'OperationalPlot', satisfied: false },
      { id: 'CultivatedFood', satisfied: true },
    ],
  },
}));

// Control: the dialog, its accessible name and the Korean evidence text stay.
assert(html.includes('aria-haspopup="dialog"'));
assert(html.includes('role="dialog"') || html.includes('<dialog'));
assert(html.includes('aria-labelledby="'));
assert(html.includes('판정 근거') && html.includes('필요 조건'));
assert(html.includes(formatCivilizationEra('EarlySettlement')));
assert(html.includes(formatEraEvidence('OperationalSleep')));
assert(html.includes('✓') && html.includes('✕'));

// Every satisfied/unmet marker must carry its 충족 / 미충족 label on an element
// with a role that permits an accessible name (for example role="img").
const markers = [...html.matchAll(/<([a-z][a-z0-9]*)([^>]*?)aria-label="(충족|미충족)"([^>]*)>/g)];
assert.equal(markers.length, 4, 'expected one labelled marker per evidence row in both lists');
for (const [, tag, before, label, after] of markers) {
  const attributes = `${before} ${after}`;
  const role = /\brole="([^"]+)"/.exec(attributes)?.[1];
  assert(role && role !== 'generic' && role !== 'presentation' && role !== 'none',
    `the ${label} marker on <${tag}> has no role that supports an accessible name (aria-label is ignored on the generic role)`);
}
assert.deepEqual(
  markers.map(([, , , label]) => label).sort(),
  ['미충족', '미충족', '충족', '충족'],
);

console.log('PASS civilization era 충족/미충족 evidence status exposes an accessible name through a valid role');
