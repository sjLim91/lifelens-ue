import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { build } from 'esbuild';

const require = createRequire(import.meta.url);
const compiled = await build({
  entryPoints: ['src/ui/fast-forward-control.tsx'], bundle: true, write: false,
  format: 'cjs', platform: 'node', packages: 'external', jsx: 'automatic',
});
const module = { exports: {} };
new Function('require', 'module', 'exports', compiled.outputFiles[0].text)(require, module, module.exports);
const { FastForwardControl } = module.exports;
const checkRender = summary => renderToStaticMarkup(createElement(FastForwardControl, {
  disabled: false,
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
console.log('PASS D17 fast-forward name renderer preserves actual discoveries, identities, dates and fallbacks');
