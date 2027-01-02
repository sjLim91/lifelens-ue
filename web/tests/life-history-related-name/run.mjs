import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

// Core keeps a dead spouse/child/parent/sibling in the living resident's
// family projection (name + alive:false) after removing the dead resident from
// the observed living list. A bereavement/widow event in that survivor's life
// history must still name the related person in Korean, never a raw numeric ID.
const outputDir = mkdtempSync(resolve(import.meta.dirname, 'history-review-'));
try {
  const output = join(outputDir, 'life-history.mjs');
  await build({
    entryPoints: [resolve(import.meta.dirname, '../../src/ui/resident-life-history.tsx')],
    outfile: output, bundle: true, platform: 'node', format: 'esm', jsx: 'automatic',
    external: ['react', 'react-dom'], loader: { '.css': 'empty' },
  });
  const { ResidentLifeHistory } = await import(pathToFileURL(output));
  const { createElement } = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');

  const render = (resident, residents) => renderToStaticMarkup(
    createElement(ResidentLifeHistory, { resident, residents }));

  // 1. Deceased child (Bereavement): Core still exposes the child's name in
  //    family.children with alive:false, but the living residents list does
  //    not contain them.
  const deceasedChildId = '9007199254740993';
  const survivor = {
    id: '1', name: 'Minjun', alive: true,
    lifeHistory: Object.freeze([
      { type: 'Bereavement', minute: 1440, relatedCharacterIds: [deceasedChildId] },
    ]),
    family: {
      subjectId: '1',
      children: [{ id: deceasedChildId, name: 'Soyeon', alive: false, kinship: 'Child' }],
    },
  };
  const childHtml = render(survivor, [{ id: '1', name: 'Minjun', alive: true }]);
  assert.match(childHtml, /상실/);
  assert.match(childHtml, /관련 주민 · 소연 \(#9007199254740993\)/,
    'deceased child is named from the Core family projection, not 주민 #9007199254740993');
  assert.doesNotMatch(childHtml, /주민 #9007199254740993/);
  assert.doesNotMatch(childHtml, /Soyeon/, 'romanized Core name is localized');

  // 2. Widowed spouse (PartnerWidowed): Core keeps partnerId/partnerName.
  const widowed = {
    id: '5', name: 'Soyeon', alive: true,
    lifeHistory: [{ type: 'PartnerWidowed', minute: 2880, relatedCharacterIds: ['6'] }],
    family: { subjectId: '5', partnerId: '6', partnerName: 'Jaeho', partnerStage: 'Widowed' },
  };
  const widowHtml = render(widowed, [{ id: '5', name: 'Soyeon', alive: true }]);
  assert.match(widowHtml, /배우자 사별/);
  assert.match(widowHtml, /관련 주민 · 재호 \(#6\)/);
  assert.doesNotMatch(widowHtml, /주민 #6\b/);

  // 3. Deceased parent stays in family.parents with their name.
  const orphan = {
    id: '7', name: 'Jaeho', alive: true,
    lifeHistory: [{ type: 'Bereavement', minute: 3000, relatedCharacterIds: ['8'] }],
    family: { subjectId: '7', parents: [{ id: '8', name: 'Minjun', alive: false, kinship: 'Parent' }] },
  };
  assert.match(render(orphan, [{ id: '7', name: 'Jaeho', alive: true }]),
    /관련 주민 · 민준 \(#8\)/);

  // 4. A related person who is still not identified anywhere keeps the honest
  //    numeric fallback, and a living resident list name is unchanged.
  const mixed = {
    id: '9', name: 'Soyeon', alive: true,
    lifeHistory: [{
      type: 'Bereavement', minute: 3100,
      relatedCharacterIds: ['2', deceasedChildId, '99'],
    }],
    family: {
      subjectId: '9',
      children: [{ id: deceasedChildId, name: 'Soyeon', alive: false, kinship: 'Child' }],
    },
  };
  const mixedHtml = render(mixed, [
    { id: '9', name: 'Soyeon', alive: true },
    { id: '2', name: 'Minjun', alive: true },
  ]);
  assert.match(mixedHtml, /관련 주민 · 민준 \(#2\), 소연 \(#9007199254740993\), 주민 #99/);

  // 5. The living-resident entry wins when the same id appears in both lists.
  const both = render({
    id: '1', name: 'Minjun', alive: true,
    lifeHistory: [{ type: 'Married', minute: 100, relatedCharacterIds: ['2'] }],
    family: { partnerId: '2', partnerName: 'Minjun' },
  }, [{ id: '2', name: 'Soyeon', alive: true }]);
  assert.match(both, /관련 주민 · 소연 \(#2\)/);

  console.log('PASS life history names deceased family members in Korean instead of raw resident IDs');
} finally {
  rmSync(outputDir, { recursive: true, force: true });
}
