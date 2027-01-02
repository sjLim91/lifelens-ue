import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

// The active resident detail renders the SAME Core AutonomousGoalPreview
// (autonomousGoalCandidatesJson, actor/Reflection) in two sibling panels:
// ResidentMindPanel "다음 목표 후보" and CognitiveShadowPanel
// "Core 자율 목표 미리보기". The advanced panel also renders the resident's
// current needs with formatCognitiveContext ("배고픔 0.42"). The goal preview
// must not rename the same Core need (허기/피로/배뇨) or show its 0..1
// threshold as a bare decimal while every other need/goal readout in the same
// resident detail uses the shared Korean condition formatter and percent.
const outputDir = mkdtempSync(resolve(import.meta.dirname, 'condition-review-'));
try {
  const output = join(outputDir, 'panel.mjs');
  await build({
    entryPoints: [resolve(import.meta.dirname, '../../src/ui/cognitive-shadow-panel.tsx')],
    outfile: output,
    bundle: true,
    platform: 'node',
    format: 'esm',
    jsx: 'automatic',
    external: ['react', 'react-dom'],
    loader: { '.css': 'empty' },
  });
  const { formatAutonomousCondition } = await import(pathToFileURL(output));
  assert.equal(typeof formatAutonomousCondition, 'function', 'shadow panel exports its condition formatter');

  // Romanized Core founder names, resolved to the established Korean names.
  const residents = [{ id: '1', name: 'Minjun' }, { id: '2', name: 'Soyeon' }];
  const condition = (changes) => ({
    metric: 'ActorNeed', need: 'Hunger', materialCode: 0,
    targetResident: '0', operator: 'AtMost', threshold: 0.2, ...changes,
  });

  // 1. Every Core ActorNeed goal: the same need names as ResidentNeeds and the
  //    resident mind panel (배고픔/갈증/수면 필요/용변 필요/위생 필요), as percent.
  const needs = [
    ['Hunger', '배고픔 20% 이하'], ['Thirst', '갈증 20% 이하'],
    ['Sleep', '수면 필요 20% 이하'], ['Bladder', '용변 필요 20% 이하'],
    ['Hygiene', '위생 필요 20% 이하'],
  ];
  for (const [need, expected] of needs) {
    assert.equal(formatAutonomousCondition(condition({ need }), residents), expected, need);
  }
  assert.equal(formatAutonomousCondition(condition({ need: 'Sleep', operator: 'AtLeast', threshold: 0.35 }), residents),
    '수면 필요 35% 이상');
  assert.equal(formatAutonomousCondition(condition({ threshold: 0.1 }), residents), '배고픔 10% 이하');

  // 2. Relationship trust uses the same wording and percent as the mind panel.
  assert.equal(formatAutonomousCondition(condition({
    metric: 'RelationshipTrust', targetResident: '2', operator: 'AtLeast', threshold: 0.55,
  }), residents), '소연에 대한 신뢰 55% 이상');
  // 3. Living-resident goal names the Korean resident, unchanged by the metric.
  assert.equal(formatAutonomousCondition(condition({
    metric: 'KnownResidentAlive', targetResident: '2', operator: 'AtLeast', threshold: 1,
  }), residents), '소연의 생존');
  // 4. Observed local material goal keeps the count (not a percentage).
  assert.equal(formatAutonomousCondition(condition({
    metric: 'ActorRawMaterialCount', materialCode: 3, operator: 'AtLeast', threshold: 1,
  }), residents), '나무 1개 이상');

  console.log('PASS shadow panel autonomous goal conditions use the shared Korean need names and percent units');
} finally {
  rmSync(outputDir, { recursive: true, force: true });
}
