import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { mkdtempSync, rmSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

// D17: Core's observeResidentPresentation keeps a completed Civilization activity
// as `r.civilizationActive` — active:true, kind:Civilization, phase:Interacting,
// durationTicks:0 and the default contextActionToken '0' (Simulation.cpp).
// A live pending Civilization command always carries a positive token, so a
// token-less Interacting Civilization record is a settled receipt, never work in
// progress. ResidentMindPanel's "현재 실행 계획" section used only
// `active && phase !== 'Idle'`, so after gather/craft/store/hunt settled it kept
// announcing "현장에서 행동 중 · 목적지 …" (and a stale 진행 중 cue for craft)
// even though the record is finished. Render the real component and check the
// exact section markup for settled receipts and live controls.

const temporary = mkdtempSync(resolve(import.meta.dirname, 'review-'));
try {
  const output = join(temporary, 'mind-panel.mjs');
  await build({
    entryPoints: [resolve(import.meta.dirname, '../../src/ui/resident-mind-panel.tsx')],
    outfile: output, bundle: true, platform: 'node', format: 'esm', jsx: 'automatic',
    external: ['react', 'react-dom'],
  });
  const { ResidentMindPanel } = await import(pathToFileURL(output));

  // Exact shape emitted by appendResidentPresentationJson (WebClientBridge.cpp).
  const basePresentation = {
    active: false, kind: 'None', phase: 'Idle', physicalGoal: 'Idle', socialIntent: 'None',
    civilizationIntent: 'None', civilizationMaterial: 'Unknown', civilizationItem: 'RawMaterial',
    civilizationTechnique: 'None', civilizationQuantity: 0, civilizationResourceNode: '0',
    civilizationStorage: '0', facilityAction: 'None', facilityId: '0', facilityKind: 'None',
    parentingAction: 'None', knowledgeTeachingTechnique: 'None', issuedMinute: -1,
    targetResidentId: '0', hasTargetGrid: false, targetGridX: 0, targetGridY: 0,
    hasObjectTarget: false, objectId: '0', objectKind: 'None', sleepContext: 'None',
    emergencyFallback: false, directNaturalWaterSource: false, designatedSanitationSite: false,
    sanitationSiteId: '0', contextActionToken: '0', durationTicks: 0,
  };
  const renderPlan = (presentation, extra = {}) => {
    const resident = { id: '4', name: 'Minjun', alive: true, hasPosition: true, gridX: 5, gridY: 6,
      activityLabel: 'Idle', presentation: { ...basePresentation, ...presentation }, memories: [], ...extra };
    const html = renderToStaticMarkup(createElement(ResidentMindPanel, {
      resident, residents: [resident, { id: '2', name: 'Soyeon', alive: true }],
    }));
    const section = html.match(/<section aria-label="현재 실행 계획">[\s\S]*?<\/section>/);
    assert.ok(section, 'the resident detail panel renders the 현재 실행 계획 section');
    return section[0];
  };
  const noPlan = /<b>현재 발행된 실행 계획 없음<\/b>/u;

  // 1. Settled Gather receipt: Core keeps active:true, phase:Interacting, token '0'.
  // The observer card already reports "나무 채집 완료"; this section must not
  // claim the resident is still acting at the old destination.
  const gathered = renderPlan({ active: true, kind: 'Civilization', phase: 'Interacting',
    civilizationIntent: 'Gather', civilizationMaterial: 'Wood', civilizationQuantity: 2,
    civilizationResourceNode: '123', issuedMinute: 1000, hasTargetGrid: true, targetGridX: 5, targetGridY: 6 });
  assert.match(gathered, noPlan);
  assert.doesNotMatch(gathered, /현장에서 행동 중|목적지로 이동 중|목적지 5, 6/u);

  // 2. Settled Craft receipt: the same token-less Interacting shape. It must not
  // read as ongoing fabrication or as a live plan.
  const crafted = renderPlan({ active: true, kind: 'Civilization', phase: 'Interacting',
    civilizationIntent: 'Craft', civilizationTechnique: 'DiggingStick', civilizationItem: 'DiggingStick',
    civilizationMaterial: 'Wood', civilizationQuantity: 1, issuedMinute: 1000 });
  assert.match(crafted, noPlan);
  assert.doesNotMatch(crafted, /제작|진행 중|현장에서 행동 중/u);

  // 3. Other settled Civilization records: Store / Hunt / Experiment receipts
  // with a spatial target keep hasTargetGrid true; the old destination is not
  // a current goal either.
  for (const settled of [
    { civilizationIntent: 'Store', civilizationMaterial: 'Wood', civilizationStorage: '5' },
    { civilizationIntent: 'Hunt', civilizationMaterial: 'Hide', civilizationResourceNode: '7' },
    { civilizationIntent: 'Experiment', civilizationTechnique: 'FireMaking', civilizationMaterial: 'Wood' },
    { civilizationIntent: 'Explore', issuedMinute: 1000 },
  ]) {
    const receipt = renderPlan({ active: true, kind: 'Civilization', phase: 'Interacting',
      issuedMinute: 1000, hasTargetGrid: true, targetGridX: 1, targetGridY: 2, ...settled });
    assert.match(receipt, noPlan, settled.civilizationIntent);
    assert.doesNotMatch(receipt, /현장에서 행동 중|목적지로 이동 중|목적지 1, 2/u, settled.civilizationIntent);
  }

  // 4. Positive control: a live pending Civilization command carries a positive
  // token and stays an ongoing plan (both Interacting and Moving phases).
  const pendingGather = renderPlan({ active: true, kind: 'Civilization', phase: 'Interacting',
    civilizationIntent: 'Gather', civilizationMaterial: 'Wood', civilizationQuantity: 2,
    civilizationResourceNode: '123', issuedMinute: 1000, hasTargetGrid: true, targetGridX: 7, targetGridY: 8,
    contextActionToken: '42', durationTicks: 20 });
  assert.match(pendingGather, /<b>나무 채집 중<\/b>/u);
  assert.match(pendingGather, /현장에서 행동 중 · 목적지 7, 8 · 행동 #42/u);
  const movingGather = renderPlan({ active: true, kind: 'Civilization', phase: 'Moving',
    civilizationIntent: 'Gather', civilizationMaterial: 'Stone', civilizationQuantity: 1,
    civilizationResourceNode: '99', issuedMinute: 1000, hasTargetGrid: true, targetGridX: 3, targetGridY: 4,
    contextActionToken: '77', durationTicks: 30 });
  assert.match(movingGather, /목적지로 이동 중 · 목적지 3, 4 · 행동 #77/u);

  // 5. Positive control: live Physical and live Social/Parenting directives also
  // use contextActionToken '0' in Core. Only the Civilization record is a receipt.
  const eating = renderPlan({ active: true, kind: 'Physical', phase: 'Moving', physicalGoal: 'Eat',
    hasTargetGrid: true, targetGridX: 9, targetGridY: 10, durationTicks: 12 });
  assert.match(eating, /<b>식사 · 이동 중<\/b>/u);
  assert.match(eating, /목적지로 이동 중 · 목적지 9, 10/u);
  const social = renderPlan({ active: true, kind: 'Social', phase: 'Interacting', socialIntent: 'Comfort',
    targetResidentId: '2', hasTargetGrid: true, targetGridX: 5, targetGridY: 6, durationTicks: 8 });
  assert.match(social, /현장에서 행동 중 · 상대 소연/u);
  const parenting = renderPlan({ active: true, kind: 'Parenting', phase: 'Interacting', parentingAction: 'Feed',
    targetResidentId: '2', hasTargetGrid: true, targetGridX: 5, targetGridY: 6, contextActionToken: '55', durationTicks: 4 });
  assert.match(parenting, /현장에서 행동 중 · 상대 소연 · 목적지 5, 6 · 행동 #55/u);

  // 6. Older/partial observations without a token field stay on the existing
  // active/phase fallback (the receipt is only recognised by an explicit '0').
  const legacy = renderPlan({ active: true, kind: 'Civilization', phase: 'Interacting',
    civilizationIntent: 'Gather', civilizationMaterial: 'Stone', civilizationQuantity: 1,
    civilizationResourceNode: '99', issuedMinute: 1000, hasTargetGrid: true, targetGridX: 3, targetGridY: 4,
    contextActionToken: undefined, durationTicks: 10 });
  assert.match(legacy, /현장에서 행동 중 · 목적지 3, 4/u);

  // 7. A dead resident's receipt is never an active plan.
  const dead = renderPlan({ active: true, kind: 'Civilization', phase: 'Interacting',
    civilizationIntent: 'Gather', civilizationMaterial: 'Wood', civilizationQuantity: 1,
    civilizationResourceNode: '123', issuedMinute: 1000, hasTargetGrid: true, targetGridX: 5, targetGridY: 6 },
  { alive: false, hasPosition: false });
  assert.match(dead, noPlan);

  console.log('PASS settled Core civilization receipts do not read as an ongoing execution plan');
} finally {
  rmSync(temporary, { recursive: true, force: true });
}
