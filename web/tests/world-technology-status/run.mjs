import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { build } from 'esbuild';

const require = createRequire(import.meta.url);
const compiled = await build({ entryPoints: ['src/ui/world-activity.tsx'], bundle: true, write: false,
  format: 'cjs', platform: 'node', packages: 'external', jsx: 'automatic' });
const module = { exports: {} };
new Function('require', 'module', 'exports', compiled.outputFiles[0].text)(require, module, module.exports);
const { WorldActivityPanel } = module.exports;
const { createElement } = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

// Existing seed-606060 Core observer fixture, m480 SharpFlake. Native
// snapshots retained this same historical fact with 2/1/0 living knowers,
// and the actual public WASM produced the corresponding observation rows.
const fact = { factId: '14472009556832480091', technique: 'SharpFlake', discovererId: '1',
  discovererName: 'Junho', minute: 480, rediscovery: false, discoveryOrdinal: 1, recipientCount: 2 };
const residents = ['1', '2', '3', '4'].map(id => ({ id, name: '주민 ' + id, alive: true }));
const row = recentDiscoveries => renderToStaticMarkup(createElement(WorldActivityPanel, {
  civilization: { available: true, recentDiscoveries }, worldObjects: { available: false },
  residents, onFocusGrid() {},
}));
const known = livingKnowerCount => ({ ...fact, livingKnowerCount });
const noKnowers = row([known(0)]);
assert.match(noKnowers, /현재 보유 0\/4명 · 생존 보유자 없음/);
assert.doesNotMatch(noKnowers, /개인 지식|전체 전파 완료/);
assert.match(row([known(1)]), /현재 보유 1\/4명 · 개인 지식/);
assert.match(row([known(2)]), /현재 보유 2\/4명 · 전파 중/);
assert.match(row([known(4)]), /현재 보유 4\/4명 · 전체 전파 완료/);
for (const record of [fact, known(null), known(-1), known('0'), known(NaN), known(1.5)]) {
  const unknown = row([record]);
  assert.match(unknown, /현재 보유 미확인 · 전파 상태 미확인/);
  assert.doesNotMatch(unknown, /생존 보유자 없음|개인 지식|현재 보유 0/);
}
const second = { ...fact, factId: '14472009556832480092', minute: 481, rediscovery: true, discoveryOrdinal: 2 };
assert.match(row([fact, { ...second, livingKnowerCount: 0 }]), /현재 보유 0\/4명 · 생존 보유자 없음/);
assert.match(row([known(2), second]), /현재 보유 2\/4명 · 전파 중/);
console.log('PASS D18 distinguishes confirmed zero living technique holders from an unknown count');

// The same real Core-origin SharpFlake record is selected in World Activity.
// Use its recorded name when present; the current resident-by-ID name is only a fallback.
for (const count of [0, 1, 2]) {
  const matched = row([known(count)]);
  assert.match(matched, new RegExp(`최초 발견 준호 · 현재 보유 ${count}/4명`));
  assert.doesNotMatch(matched, /Junho|미등록 이름\(Junho\)/);
}
assert.match(row([{ ...known(2), discovererName: '준호' }]), /최초 발견 준호/);
assert.match(row([{ ...known(2), discovererName: 'Alex' }]), /최초 발견 미등록 이름\(Alex\)/);
assert.match(row([{ ...known(2), discovererName: '' }]), /최초 발견 주민 1/);
assert.match(row([{ ...known(2), discovererId: '99', discovererName: '' }]), /최초 발견 알 수 없음/);
console.log('PASS D18 localizes the actual discoverer name; separate raw identities, counts and fallback still apply');
