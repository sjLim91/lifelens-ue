// Partial and forward-compatible DTO cases that the current Core does not emit.
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { build } from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const temporary = mkdtempSync(join(import.meta.dirname, 'history-review-'));
try {
  const outfile = join(temporary, 'history.mjs');
  await build({
    entryPoints: [join(import.meta.dirname, '../../src/ui/resident-life-history.tsx')],
    outfile, bundle: true, platform: 'node', format: 'esm', jsx: 'automatic', external: ['react'],
  });
  const { ResidentLifeHistory } = await import(pathToFileURL(outfile));
  const other = { id: '9007199254740993', name: '가람', lifeHistory: [{ type: 'Death' }] };
  const render = lifeHistory => renderToStaticMarkup(createElement(ResidentLifeHistory, {
    resident: { id: '2', lifeHistory }, residents: [other],
  }));
  assert.match(render(undefined), /기록을 확인할 수 없습니다/);
  assert.match(render([]), /기록된 생애 사건이 없습니다/);
  const events = Object.freeze([
    { type: 'NewEvent' },
    { type: 'Birth', minute: 0 },
    { type: 'LifeStageChanged', minute: 1440 },
    { type: 'Married', minute: 60, relatedCharacterIds: [other.id, '99'] },
  ]);
  const html = render(events);
  assert.match(html, /생애 단계 변화.*2일차 · 00:00.*결혼.*1일차 · 01:00.*가람 \(#9007199254740993\), 주민 #99.*출생.*1일차 · 00:00.*<details>.*이전 기록 1건.*유형 미확인.*시각 미확인/s);
  assert.doesNotMatch(html, /사망|NewEvent/);
  assert.equal(render(Array(20).fill(events[1])).match(/<li>/g).length, 16);
  console.log('PASS selected history, unavailable/empty/unknown, chronological order, precise IDs and bounded disclosure');
} finally {
  rmSync(temporary, { recursive: true, force: true });
}
