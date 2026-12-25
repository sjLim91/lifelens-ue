import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { build } from 'esbuild';

const require = createRequire(import.meta.url);
const compiled = await build({
  stdin: {
    contents: `export { FastForwardControl } from './src/ui/fast-forward-control.tsx';
      export { observerStore } from './src/state/observer-store.ts';`,
    resolveDir: process.cwd(),
  },
  bundle: true, write: false,
  format: 'cjs', platform: 'node', packages: 'external', jsx: 'automatic',
});
const module = { exports: {} };
new Function('require', 'module', 'exports', compiled.outputFiles[0].text)(require, module, module.exports);
const { FastForwardControl, observerStore } = module.exports;
const checkRender = (summary, showStorageNotice = true) => renderToStaticMarkup(createElement(FastForwardControl, {
  disabled: false,
  showStorageNotice,
  state: { status: 'complete', requestedDays: 1, completedMinutes: 1440, totalMinutes: 1440,
    progress01: 1, summary, errorMessage: null },
}));

// Natural world seed 874213954, population seed 5901341880753099292:
// Core-issued first day in the actual product (m480->1920), not display-invented discoveries.
const observed = [
  ['1296400244968613355','FiberCordage','Seojun',1741],
  ['6137712496357090404','DesignatedSanitationArea','Seojun',1730],
  ['15478273012244290490','DesignatedSanitationArea','Jia',1726],
  ['11507029070661398992','FiberCordage','Jia',631],
  ['651579328148966012','SimpleContainer','Eunji',586],
  ['15509318306672943264','SimpleContainer','Seojun',571],
  ['17076018323575070776','SimpleContainer','Jia',556],
  ['4589029355662863519','PrimitiveStorage','Minseok',556],
].map(([factId, technique, discovererName, minute]) => ({factId, technique, discovererName, minute}));
const common = {
  requestedDays: 1, startMinute: 480, endMinute: 1920,
  totalResidentsBefore: 4, totalResidentsAfter: 4, livingResidentsBefore: 4, livingResidentsAfter: 4,
  deceasedResidentsBefore: 0, deceasedResidentsAfter: 0, householdsBefore: 0, householdsAfter: 0,
  couplesBefore: 0, couplesAfter: 0, pregnanciesBefore: 0, pregnanciesAfter: 0,
  majorLifeEventsBefore: 0, majorLifeEventsAfter: 0, storedUnitsBefore: 0, storedUnitsAfter: 0,
  facilitiesBefore: 0, facilitiesAfter: 0, techniqueFactsBefore: 0, techniqueFactsAfter: observed.length,
  newResidents: [], newlyDeceased: [], facilityChanges: [], newDiscoveries: observed,
  lifeEvents: [], resourceChanges: [], sanitationSitesBefore: 0, sanitationSitesAfter: 0,
};
const html = checkRender(common);
assert.doesNotMatch(html, /Seojun|Jia|Eunji|Minseok/);
for (const [name, timestamp] of [['서준','05:01'],['지아','04:46'],['은지','09:46'],['민석','09:16']]) {
  assert.match(html, new RegExp(name + ' · \\d일차 · ' + timestamp));
}
assert.equal((html.match(/fast-forward-change-row/g) ?? []).length, 8);
assert.match(html, /1일차 · 08:00 → 2일차 · 08:00/);

// Aggregates can change without a corresponding item in the recent event lists.
const unchanged = { ...common, techniqueFactsAfter: 0, newDiscoveries: [] };
const noChanges = /주요 변화가 없었습니다/;
assert.match(checkRender(unchanged), noChanges);
const partial = checkRender({ ...unchanged, resourceCoverageChanged: true, naturalResourceTotal: { before: 3515, after: 3443 } });
assert.match(partial, /세계 자연 자원 총량/);
assert.match(partial, /3515 → 3443 \(-72\)/);
assert.match(partial, /한 시점에만 보인 지점은 종류별 증감에서 제외/);
assert.doesNotMatch(partial, noChanges);
assert.doesNotMatch(checkRender(unchanged), /세계 자연 자원 총량/);

for (const metric of [
  'totalResidents', 'livingResidents', 'deceasedResidents', 'households', 'couples',
  'pregnancies', 'facilities', 'techniqueFacts', 'storedUnits', 'majorLifeEvents', 'sanitationSites',
]) {
  const changed = checkRender({ ...unchanged, [metric + 'Before']: 2, [metric + 'After']: 1 });
  assert.match(changed, /2 → 1 \(-1\)/, metric);
  assert.doesNotMatch(changed, noChanges, metric);
}
assert.doesNotMatch(checkRender({ ...unchanged, newDiscoveries: observed }), noChanges);

// Display-only fallback cases. No birth or death in the natural one-day case.
const more = checkRender({ ...common,
  newDiscoveries: [{ ...observed[0], discovererName: undefined }],
  newResidents: [{ id:'5', name:'Harin' }, { id:'6', name:'가람' }],
  newlyDeceased: [{ id:'2', name:'Minseok' }],
  lifeEvents: [{ residentId:'5', residentName:'Harin', type:'Birth', minute:1480 },
    { residentId:'7', residentName:'Alex', type:'Death', minute:1481 }],
});
assert.match(more, /하린/);
assert.match(more, /가람/);
assert.match(more, /민석/);
assert.match(more, /미등록 이름\(Alex\)/);
assert.match(more, /주민 · 2일차 · 05:01/);
assert.doesNotMatch(more, /Harin|Minseok/);
// Completed calculation does not imply a durable IndexedDB commit. Render
// the ordered storage notice from the real store inside the settings panel.
assert.doesNotMatch(html, /저장 실패|저장 완료/);
const saveMessage = '월드 저장 실패: 저장 공간이 부족합니다.';
observerStore.setWorldStorageNotice(saveMessage);
const withSaveFailure = checkRender(common);
assert.match(withSaveFailure, /1일 진행 완료/);
assert.match(withSaveFailure, /class="field-error fast-forward-storage-notice" role="status">월드 저장 실패: 저장 공간이 부족합니다[.]<\/p>/);
assert.doesNotMatch(checkRender(common, false), /fast-forward-storage-notice/, 'desktop uses existing map notice');
observerStore.setWorldStorageNotice(null);
assert.doesNotMatch(checkRender(common), /저장 실패|저장 완료/);
console.log('PASS D17/C04 fast-forward shows actual discoveries and ordered storage failure separately from calculation completion');
