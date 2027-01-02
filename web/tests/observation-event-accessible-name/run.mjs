import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { build } from 'esbuild';

// D17: every 관찰 포착 (observation feed) event button names itself with
// `aria-label={`${event.summary} 사건 현장 보기`}` while the visible button also
// carries the event kind (기억/시설/문명…), the observed day/time and the detail
// line. An aria-label replaces the whole descendant text as the accessible
// name, so assistive technology drops all of that visible text and speech
// input cannot match the visible label (WCAG 2.5.3 Label in Name). The
// accessible name has to contain the visible text, keep the action purpose,
// and stay free of detail text that is not rendered in compact mode.

const require = createRequire(import.meta.url);
const compiled = await build({
  entryPoints: ['src/ui/observation-feed.tsx'],
  bundle: true, write: false, format: 'cjs', platform: 'node',
  packages: 'external', jsx: 'automatic',
});
const module = { exports: {} };
new Function('require', 'module', 'exports', compiled.outputFiles[0].text)(
  require, module, module.exports,
);
const { ObservationFeedPanel } = module.exports;
const { createElement } = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

const events = [
  {
    id: 'memory:1:12', kind: 'memory', minute: 60, residentId: '1',
    residentName: '도윤', summary: '도윤에게 중요한 기억이 남음',
    detail: '처음 만든 도구를 실제로 써 봄', importance: 'medium',
  },
  {
    id: 'facility:state:2:Operational:300', kind: 'facility', minute: 1455,
    focusGridX: 8, focusGridY: 9, summary: '잠자리가 완성되어 가동을 시작함',
    detail: '가동 중', importance: 'high',
  },
];

const markup = renderToStaticMarkup(createElement(ObservationFeedPanel, {
  observations: events, onFocus() {},
}));

function visibleText(html) {
  // The button content has no aria-hidden helpers; strip tags and normalize.
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

const buttons = [...markup.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)];
assert.equal(buttons.length, events.length, 'each focusable observation renders one button');

const expected = [
  ['기억', '1일차 · 01:00', '도윤에게 중요한 기억이 남음', '처음 만든 도구를 실제로 써 봄'],
  ['시설', '2일차 · 00:15', '잠자리가 완성되어 가동을 시작함', '가동 중'],
];
for (let i = 0; i < events.length; i++) {
  const attributes = buttons[i][1];
  const visible = visibleText(buttons[i][2]);
  const label = attributes.match(/aria-label="([^"]*)"/)?.[1];
  assert.ok(label, `observation button ${i} must keep an explicit accessible name`);
  for (const text of expected[i]) {
    assert.ok(visible.includes(text), `visible label text must include ${text}`);
    assert.ok(label.includes(text),
      `accessible name "${label}" must contain visible text "${text}" (WCAG 2.5.3)`);
  }
  assert.ok(label.endsWith('사건 현장 보기'),
    `accessible name "${label}" must keep the 사건 현장 보기 action purpose`);
}
const names = buttons.map((button) => button[1].match(/aria-label="([^"]*)"/)?.[1]);
assert.notEqual(names[0], names[1], 'different events must not share one generic accessible name');

// Compact field rows render no detail line, so the accessible name must not
// announce a detail sentence that is not on screen.
const { ObservationFeedOverlay } = module.exports;
const overlay = renderToStaticMarkup(createElement(ObservationFeedOverlay, {
  observations: events, compactOnMobile: true, onFocus() {},
}));
const compactButtons = [...overlay.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)]
  .filter((button) => button[1].includes('observation-event-button'));
assert.equal(compactButtons.length, events.length, 'compact overlay renders one button per event');
for (let i = 0; i < events.length; i++) {
  const label = compactButtons[i][1].match(/aria-label="([^"]*)"/)?.[1];
  assert.ok(label && label.includes(expected[i][0]) && label.includes(expected[i][2]),
    `compact accessible name "${label}" must keep the visible kind and summary`);
  assert.ok(label.endsWith('사건 현장 보기'), 'compact accessible name keeps the action purpose');
  assert.ok(!label.includes(expected[i][3]),
    `compact accessible name "${label}" must not include the unrendered detail line`);
}

console.log('PASS observation event buttons expose their visible kind, time, summary and detail in the accessible name');
