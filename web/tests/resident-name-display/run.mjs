import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { build } from 'esbuild';

const require = createRequire(import.meta.url);
const compiled = await build({
  stdin: {
    contents: `
      export * from './src/ui/world-activity.tsx';
      export * from './src/ui/human-traces.tsx';
      export * from './src/state/human-traces.ts';
      export * from './src/state/observation-feed.ts';
    `,
    resolveDir: new URL('../../', import.meta.url).pathname,
    loader: 'ts',
  },
  bundle: true, write: false, format: 'cjs', platform: 'node',
  packages: 'external', jsx: 'automatic',
});
const module = { exports: {} };
new Function('require', 'module', 'exports', compiled.outputFiles[0].text)(require, module, module.exports);
const { WorldActivityPanel } = module.exports;
const { HumanTraceDetail } = module.exports;
const { describeHumanTrace } = module.exports;
const { deriveObservationEvents } = module.exports;
const { createElement } = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

// Core stores founders and children under the romanized pools in
// InitialPopulation.h / Simulation.cpp. Every observer surface has to show the
// established Korean name, never the raw Core string.
const koreanName = { Minjun: '민준', Soyeon: '소연', Jaeho: '재호' };

// 1. Residue trace detail: the source resident is named by name, like the
// already-localized facility worker note.
const residue = {
  id: 'residue:1', kind: 'Residue', gridX: 20, gridY: 20, sourceResidentId: '1',
  amount: 1, intensity: 0.4, radiusTiles: 3,
};
const people = [{ id: '1', name: 'Minjun' }];
assert.equal(describeHumanTrace(residue, people).detail,
  `최근 이곳에 흔적을 남긴 주민 · ${koreanName.Minjun}`);
const residueDetail = renderToStaticMarkup(createElement(HumanTraceDetail, {
  trace: residue, residents: people, onClose() {},
}));
assert.match(residueDetail, new RegExp(koreanName.Minjun));
assert.doesNotMatch(residueDetail, /Minjun/);

// 2. World activity: facility worker/planner and society coordination
// directives also name real residents.
const residents = [
  { id: '1', name: 'Minjun', alive: true },
  { id: '2', name: 'Soyeon', alive: true },
  { id: '3', name: 'Jaeho', alive: true },
];
const workerFacility = {
  id: '1', kind: 'SleepingPlace', state: 'UnderConstruction', gridX: 1, gridY: 2,
  initiatedBy: '2', lastWorkedBy: '1', constructionWork: 5, workProgress: 0.4,
  requiredMaterialUnits: 6, deliveredMaterialUnits: 6,
};
const plannerFacility = {
  id: '2', kind: 'PrimitiveStorage', state: 'Planned', gridX: 3, gridY: 4,
  initiatedBy: '2', lastWorkedBy: '2', constructionWork: 0, workProgress: 0,
  requiredMaterialUnits: 6, deliveredMaterialUnits: 0,
};
const activity = renderToStaticMarkup(createElement(WorldActivityPanel, {
  civilization: {
    available: true,
    facilities: [workerFacility, plannerFacility],
    society: {
      livingResidentCount: 3, specializedResidentCount: 0, recentTeachingReceipts: 0,
      apprenticeshipCount: 0, exchangeFactCount: 0, tradePartnershipCount: 0,
      institutionMembershipCount: 0, activeInstitutionCount: 0, coordinatedResidentCount: 1,
      sharedContributionFactCount: 0, recordMediaUnits: 0, durableRecordFactCount: 0,
      recordStage: 'Ephemeral', residents: [], demands: [], institutions: [],
      coordination: [{
        residentId: '3', task: 'ProvisionFood', material: 'PlantFood', technique: 'None',
        priority01: 0.8, institutionBacked: false, resourceDisposition: 'PersonalReserve',
      }],
    },
  },
  worldObjects: { available: false }, residents, onFocusGrid() {},
}));
assert.ok(activity.includes(`최근 작업 ${koreanName.Minjun}`));
assert.ok(activity.includes(`계획한 주민 ${koreanName.Soyeon}`));
assert.ok(activity.includes(`${koreanName.Jaeho} · 식량 확보 · 개인 비축 우선`));
assert.doesNotMatch(activity, /Minjun|Soyeon|Jaeho/);

// 3. Legacy family-change events (snapshots without lifeHistory) must name
// partners with the same Korean display names as the rest of the observer.
const resident = (family) => ({
  id: 'a', name: '민재', activityKind: 'Idle', activityLabel: '쉬는 중',
  relationships: [], memories: [], family,
});
const previous = resident({ hasActivePartner: false, expectingChild: false, children: [] });
const next = resident({
  hasActivePartner: true, partnerId: 'b', partnerName: 'Soyeon', partnerStage: 'Dating',
  expectingChild: true, pregnancyPartnerName: 'Jaeho', children: [],
});
const events = deriveObservationEvents(
  { worldSeed: '42', minute: 20, majorLifeEvents: 0 }, [previous],
  { worldSeed: '42', minute: 21, majorLifeEvents: 0 }, [next],
);
const partner = events.find(event => event.id.startsWith('family:partner:'));
assert.ok(partner, 'partner change event should be produced');
assert.equal(partner.detail, `파트너: ${koreanName.Soyeon}`);
const pregnancy = events.find(event => event.id.startsWith('family:pregnancy:'));
assert.ok(pregnancy, 'pregnancy change event should be produced');
assert.equal(pregnancy.detail, `함께하는 사람: ${koreanName.Jaeho}`);
for (const event of [partner, pregnancy]) {
  assert.doesNotMatch(JSON.stringify(event), /Minjun|Soyeon|Jaeho/);
}

console.log('PASS resident names on trace, world activity and legacy family events use Korean display names');
