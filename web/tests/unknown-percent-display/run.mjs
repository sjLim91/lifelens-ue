import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// D17: Core observation DTO metric fields are optional in the typed contract
// (ResidentHealth, ResidentRelationship, ResidentPregnancy, ResidentMemory...),
// and older/incomplete snapshots omit them. The focused resident readout must
// keep an absent measurement unknown, the same way it already shows
// "질병·부상 단계 미확인" / "이동 압력 —" / "나이 —". formatPercent instead
// coerced undefined/NaN/Infinity to 0% (or 100%), so an unmeasured health
// value was shown as a real "면역 0%" / "활동 능력 0%" reading.
const outputDir = mkdtempSync(resolve(import.meta.dirname, 'percent-review-'));
try {
  const output = join(outputDir, 'readout.mjs');
  await build({
    stdin: {
      contents: `
        export { SelectedResidentReadout } from './src/ui/observer-readout.tsx';
        export { formatPercent } from './src/ui/observer-format.ts';
      `,
      resolveDir: resolve(import.meta.dirname, '../..'),
      loader: 'ts',
    },
    outfile: output,
    bundle: true,
    platform: 'node',
    format: 'esm',
    jsx: 'automatic',
    external: ['react', 'react-dom'],
    loader: { '.css': 'empty' },
  });
  const { SelectedResidentReadout, formatPercent } = await import(pathToFileURL(output));

  // Numeric values keep the established percentage formatting, including 0%.
  assert.equal(formatPercent(0), '0%');
  assert.equal(formatPercent(0.4), '40%');
  assert.equal(formatPercent(0.995333), '100%');
  assert.equal(formatPercent(1), '100%');

  // A missing or non-finite measurement is unknown, never zero or full.
  for (const unknown of [undefined, null, NaN, Infinity, -Infinity]) {
    assert.equal(formatPercent(unknown), '—', `unknown percent value ${String(unknown)}`);
  }

  const render = (resident) => renderToStaticMarkup(createElement(SelectedResidentReadout, {
    resident, residents: [resident], minute: 1920, onClear() {},
  }));

  // Older/incomplete health payload already used by the existing readout test:
  // only the stage is present. Every absent metric must stay unknown instead
  // of reading as seven measured 0% values.
  const partialHealth = render({
    id: '3', name: '가람', alive: true, lifeStage: 'Adult', health: { stage: 'Well' },
  });
  assert.match(partialHealth, /질병·부상 단계 <b>일반<\/b>/);
  for (const label of ['활동 능력', '병원체 부담', '질병 심각도', '면역', '부상', '환경 스트레스', '돌봄 지식']) {
    assert.ok(partialHealth.includes(`${label} <b>—</b>`), `${label} should stay unknown`);
    assert.ok(!partialHealth.includes(`${label} <b>0%</b>`), `${label} must not fabricate 0%`);
  }

  // A measured numeric zero remains a real 0% reading next to unknown fields.
  const measuredZero = render({
    id: '3', name: '가람', alive: true, lifeStage: 'Adult',
    health: { stage: 'Injured', functionalCapacity: 0, immunity: 0 },
  });
  assert.match(measuredZero, /질병·부상 단계 <b>부상<\/b>/);
  assert.match(measuredZero, /활동 능력 <b>0%<\/b>/);
  assert.match(measuredZero, /면역 <b>0%<\/b>/);
  assert.match(measuredZero, /병원체 부담 <b>—<\/b>/);

  // Empty health object: no metric is known yet.
  const emptyHealth = render({
    id: '3', name: '가람', alive: true, lifeStage: 'Adult', health: {},
  });
  assert.match(emptyHealth, /질병·부상 단계 <b>미확인<\/b>/);
  assert.ok(!/활동 능력 <b>0%<\/b>|면역 <b>0%<\/b>/.test(emptyHealth));

  // Optional relationship metrics: an entry with only identity is not enmity
  // or distrust at 0%.
  const partialRelationship = render({
    id: '3', name: '가람', alive: true, lifeStage: 'Adult',
    relationships: [{ targetId: '8', targetName: '민석' }],
  });
  assert.match(partialRelationship, /<strong>민석<\/strong>/);
  assert.ok(partialRelationship.includes('<span>유대 —</span>'));
  assert.ok(partialRelationship.includes('<span>신뢰 —</span>'));
  assert.ok(!partialRelationship.includes('<span>유대 0%</span>'));
  assert.ok(!partialRelationship.includes('<span>신뢰 0%</span>'));

  // Optional pregnancy metrics: unknown measurements stay unknown while the
  // observed stage and due time keep rendering.
  const partialPregnancy = render({
    id: '3', name: '가람', alive: true, lifeStage: 'Adult',
    pregnancy: { role: 'GestationalParent', stage: 'SecondTrimester', dueMinute: 2880 },
  });
  assert.ok(partialPregnancy.includes('임신 단계 <b>임신 2기</b>'));
  assert.ok(partialPregnancy.includes('출산 예정 <b>3일차 · 00:00</b>'));
  for (const label of ['임신 건강', '영양', '피로', '스트레스']) {
    assert.ok(partialPregnancy.includes(`${label} <b>—</b>`), `${label} should stay unknown`);
    assert.ok(!partialPregnancy.includes(`${label} <b>0%</b>`), `${label} must not fabricate 0%`);
  }

  console.log('PASS unknown percentage measurements stay unknown instead of 0% in the resident readout');
} finally {
  rmSync(outputDir, { recursive: true, force: true });
}
