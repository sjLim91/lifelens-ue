import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { build } from 'esbuild';

const require = createRequire(import.meta.url);
const root = resolve(import.meta.dirname, '../..');
const compiled = await build({
  entryPoints: [resolve(root, 'src/ui/settlement-detail.tsx')],
  bundle: true, write: false, format: 'cjs', platform: 'node',
  packages: 'external', jsx: 'automatic',
});
const module = { exports: {} };
new Function('require', 'module', 'exports', compiled.outputFiles[0].text)(require, module, module.exports);
const { SettlementDetail } = module.exports;
const { createElement } = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

// The popup is a bounded summary (world-presentation-config: 12 stock groups,
// 6 trade partners, 3 recent changes). A bounded list must say that it is
// bounded: otherwise "총 15개" over 12 visible rows, or 6 of 8 trade partners,
// reads as the complete stock/relationship of the settlement. Show how many
// items are hidden, and say nothing when nothing is hidden.
const RAW = ['Stone', 'Flint', 'Wood', 'Fiber', 'Clay', 'Water', 'PlantFood', 'Bone', 'Hide',
  'CopperOre', 'TinOre', 'IronOre', 'Charcoal', 'CopperMetal', 'TinMetal'];

const settlement = (id, x) => ({
  id, gridX: x, gridY: 11, residentCount: 4, facilityCount: 1,
  operationalFacilityCount: 1, plannedFacilityCount: 0, storageSiteCount: 1,
  active: true, established: true,
});
const route = (index, second, x) => ({
  id: `route-${index}`, firstSettlement: '3', secondSettlement: second,
  firstGridX: 9, firstGridY: 11, secondGridX: x, secondGridY: 40,
  distanceGrid: 5, partnerCount: 1, exchangeCount: index + 1, active: true,
});
const change = (minute) => ({
  id: `settlement:formation:3:${minute}`, kind: 'civilization', minute,
  settlementId: '3', summary: `정착지 3 변화 ${minute}`, importance: 'medium',
});

function panel({ materials = 15, routes = 0, changes = 0, totalUnits = null } = {}) {
  const inventory = RAW.slice(0, materials)
    .map(material => ({ item: 'RawMaterial', material, quantity: 1, quality: .5 }));
  const storage = { id: '1', gridX: 9, gridY: 11, totalUnits: totalUnits ?? materials, inventory };
  // settlement id 3 is storage 1's encoded node key: (1 << 1) | 1 === 3.
  const partners = Array.from({ length: routes }, (_, index) => settlement(String(5 + index * 2), 20 + index));
  const civilization = {
    available: true, minute: 100, settlements: [settlement('3', 9), ...partners],
    storages: [storage], facilities: [],
    tradeRoutes: partners.map((partner, index) => route(index, partner.id, partner.gridX)),
  };
  const observations = Array.from({ length: changes }, (_, index) => change(10 + index * 10));
  return renderToStaticMarkup(createElement(SettlementDetail, {
    snapshot: { selectedSettlementId: '3', civilization, observations },
  }));
}

// 1. Every bounded list is disclosed with its actual hidden remainder.
const truncated = panel({ materials: 15, routes: 8, changes: 5 });
assert.match(truncated, /총 15개/);
assert.equal((truncated.match(/<b>1개<\/b>/g) || []).length, 12,
  'the storage summary still shows the configured 12 grouped rows');
assert.match(truncated, /보관 품목 15종 중 12종만 표시합니다\./);
assert.equal((truncated.match(/거래 파트너 1쌍/g) || []).length, 6,
  'the popup still shows the configured 6 trade partners');
assert.match(truncated, /교역 상대 8곳 중 6곳만 표시합니다\./);
assert.match(truncated, /정착지 관련 변화 5건 중 3건만 표시합니다\./);
assert.doesNotMatch(truncated, /undefined|NaN/);

// 2. Nothing hidden: no disclosure noise, and each complete list stays intact.
const complete = panel({ materials: 3, routes: 2, changes: 2 });
assert.doesNotMatch(complete, /만 표시합니다\./);
assert.match(complete, /돌 <b>1개<\/b>/);
assert.equal((complete.match(/거래 파트너 1쌍/g) || []).length, 2);
assert.equal((complete.match(/정착지 3 변화/g) || []).length, 2);

// 3. A bounded empty/partial case must not invent rows or a remainder.
const empty = panel({ materials: 0, routes: 0, changes: 0, totalUnits: 0 });
assert.match(empty, /총 0개/);
assert.doesNotMatch(empty, /만 표시합니다\./);
assert.doesNotMatch(empty, /<b>\d+개<\/b>/);

console.log('PASS settlement popup discloses how many stock groups, trade partners and changes it hides');
