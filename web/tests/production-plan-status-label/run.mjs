import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { mkdtempSync, rmSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

// D17: Core keeps the resident's most recent ResidentProductionPlan after it
// ends so the observer can show its outcome. ProductionPlanState is
// { Active=0, Paused=1, Completed=2, Abandoned=3 } (ResidentProductionPlan.h,
// emitted as a numeric `state` by appendProductionPlanJson). Only Active and
// Paused are still continued goals (`open()`); Completed and Abandoned are
// settled records. ResidentProductionPanel used a fixed summary label
// "이어가는 제작 목표" regardless of state, so a finished goal read as
// "이어가는 제작 목표 목표 달성" / "이어가는 제작 목표 계획 종료".
// Render the real component and check the exact summary markup per state.

const temporary = mkdtempSync(resolve(import.meta.dirname, 'review-'));
try {
  const output = join(temporary, 'production-plan.mjs');
  await build({
    entryPoints: [resolve(import.meta.dirname, '../../src/ui/resident-production-plan.tsx')],
    outfile: output, bundle: true, platform: 'node', format: 'esm', jsx: 'automatic',
    external: ['react', 'react-dom'],
  });
  const { ResidentProductionPanel } = await import(pathToFileURL(output));

  const basePlan = (state, reason = 0) => ({
    id: '13', target: 'DiggingStick', createdMinute: 480, expiresMinute: 600,
    finishedMinute: state === 0 || state === 1 ? -1 : 541, targetStock: 1,
    cognitiveOrigin: false, state, reason,
    steps: [{
      token: '13', issuedMinute: 480, finishedMinute: state === 0 || state === 1 ? -1 : 541,
      action: 'Craft', technique: 'DiggingStick', material: 'Wood', source: '0',
      result: state === 0 || state === 1 ? 0 : state === 2 ? 1 : 3, reason: 0,
      stockBefore: 0, stockAfter: state === 2 ? 1 : 0,
      from: { x: 0, y: 0 }, to: { x: 0, y: 0 }, attempted: state === 2,
    }],
  });
  const summary = (plan) => {
    const resident = plan
      ? { id: '3', civilization: { productionPlan: plan } }
      : { id: '3', civilization: {} };
    const html = renderToStaticMarkup(createElement(ResidentProductionPanel, { resident }));
    const match = html.match(/<summary>([\s\S]*?)<\/summary>/);
    assert.ok(match, 'the production panel renders a summary heading');
    return match[1];
  };

  // Still-continuing goals (Core open(): Active / Paused) keep the ongoing label.
  const active = summary(basePlan(0));
  assert.match(active, /이어가는 제작 목표/u);
  assert.match(active, /진행 중/u);
  const paused = summary(basePlan(1, 1));
  assert.match(paused, /이어가는 제작 목표/u);
  assert.match(paused, /생존 행동으로 잠시 중단/u);

  // Completed goal: a settled record with its actual outcome, not an ongoing goal.
  const completed = summary(basePlan(2));
  assert.match(completed, /목표 달성/u);
  assert.doesNotMatch(completed, /이어가는 제작 목표/u);
  assert.match(completed, /지난 제작 목표/u);

  // Abandoned goal: likewise ended, with the Core reason surfaced below.
  const abandoned = summary(basePlan(3, 12));
  assert.match(abandoned, /계획 종료/u);
  assert.doesNotMatch(abandoned, /이어가는 제작 목표/u);
  assert.match(abandoned, /지난 제작 목표/u);

  // Unknown/forward-compatible state and no plan never claim an ongoing goal.
  const unknownState = summary(basePlan(99));
  assert.doesNotMatch(unknownState, /이어가는 제작 목표/u);
  assert.match(unknownState, /상태 미확인/u);
  const none = summary(null);
  assert.doesNotMatch(none, /이어가는 제작 목표/u);
  assert.match(none, /기록 없음/u);

  console.log('PASS production plan heading distinguishes continuing and settled Core plans');
} finally {
  rmSync(temporary, { recursive: true, force: true });
}
