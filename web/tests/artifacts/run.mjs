import assert from 'node:assert/strict';
import * as THREE from 'three';
import { source } from '../procedural-environment/compile.mjs';
const { activeArtifact, createArtifactProp } = await source('render/artifact-presentation.ts');
const { ResidentPropResources } = await source('render/resident-props.ts');
const { formatMemoryTag } = await source('localization/korean.ts');
for (let kind=17;kind<=21;++kind) {
  const translated=formatMemoryTag(`Civilization:Experiment:Artifact:${kind}:18446744073709551615`);
  assert(translated.includes('18446744073709551615'));
  assert(!translated.includes('미등록') && !translated.includes('Civilization'));
}

const artifact = { id: '18446744073709551615', designId: '12345678901234567890', durability: .6,
  parts: [{ material: 'Flint', shape: 1, joint: 0, size: 1 },
    { material: 'Wood', shape: 0, joint: 1, size: 2 },
    { material: 'Fiber', shape: 5, joint: 1, size: 1 }] };
const p = { active: true, kind: 'Civilization', phase: 'Interacting', civilizationIntent: 'Gather', contextActionToken: '999', artifactTool: artifact };
assert.equal(activeArtifact(p), artifact);
for (const bad of [{ active: false }, { phase: 'Moving' }, { phase: 'Idle' }, { kind: 'Social' },
  { civilizationIntent: 'Craft' }, { contextActionToken: '0' }, { contextActionToken: undefined },
  { artifactTool: { ...artifact, durability: 0 } }, { artifactTool: { ...artifact, parts: [] } },
  { artifactTool: { ...artifact, parts: [{ material: 'Flint', shape: 99, size: 1 }] } }])
  assert.equal(activeArtifact({ ...p, ...bad }), null);
const group = createArtifactProp(artifact);
assert.equal(group.children.length, artifact.parts.length);
assert(group.children.every(c => c instanceof THREE.Mesh));
for (const child of group.children) { child.geometry.dispose(); child.material.dispose(); }
const resources = new ResidentPropResources();
const before = resources.geometryCount;
const a = resources.getArtifact(artifact);
assert(a.getAttribute('position').count > 0);
assert.equal(resources.getArtifact(artifact), a);
assert.equal(resources.geometryCount, before + 1);
const variant = { ...artifact, parts: artifact.parts.map(p => ({ ...p, size: 3 })) };
const b = resources.getArtifact(variant);
assert.notEqual(a, b, 'same ID with different structure cannot reuse an unrelated geometry');
for (let i = 0; i < 100; ++i) resources.getArtifact({ ...artifact, designId: String(i) });
assert.equal(resources.geometryCount, before + 64, 'bounded observer geometry cache');
let disposed = 0;
a.addEventListener('dispose', () => disposed++); resources.dispose(); resources.dispose();
assert.equal(disposed, 1);
console.log('PASS artifact presentation: exact Core token, measured structure, distinct variants, bounded cache and disposal');

// Personal invention receipts distinguish a live demonstration from reading
// a record; the recorded author is not necessarily the person carrying it.
const { createRequire } = await import('node:module');
const { build } = await import('esbuild');
const require = createRequire(import.meta.url);
const compiled = await build({ entryPoints: ['src/ui/resident-invention.tsx'], bundle: true, write: false,
  format: 'cjs', platform: 'node', packages: 'external', jsx: 'automatic' });
const panelModule = { exports: {} };
new Function('require', 'module', 'exports', compiled.outputFiles[0].text)(require, panelModule, panelModule.exports);
const { createElement } = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const renderLearning = (techniques, events) => renderToStaticMarkup(createElement(panelModule.exports.ResidentInventionPanel,
  { resident: { id: '13', civilization: { invention: { artifacts: [], techniques, events, recordCount: 0 } } } }));
const lesson = { kind: 5, artifactId: '193', designId: '12', otherId: '11', minute: 510, rawUnits: 0, work: 4, effect: .2 };
const method = { designId: '12', originId: '99', sourceId: '11', source: 1, trials: 0, successes: 0,
  uses: 0, demonstrations: 1, reproducible: false, parts: [] };
const demonstration = renderLearning([method], [lesson]);
assert.match(demonstration,/현장 시범 · 시범자 #11/);
assert.match(demonstration,/제작법 시범 관찰 · 시범자 #11/);
assert.match(demonstration,/가설·학습 중/);
assert.doesNotMatch(demonstration, /재현 가능|기록 작성자|#99/);
const read = renderLearning([{ ...method, source: 2, sourceId: '18446744073709551615' }],
  [{ ...lesson, artifactId: '0', otherId: '18446744073709551615' }]);
assert.match(read,/물리 기록 · 기록 작성자 #18446744073709551615/);
assert.match(read,/제작 기록 읽기 · 기록 작성자 #18446744073709551615/);
assert.doesNotMatch(read,/시범자|직접 만남|#99/);
for (const bad of ['00', '', '18446744073709551616', undefined]) {
  const unknown = renderLearning([{ ...method, sourceId: bad }], [{ ...lesson, artifactId: bad }]);
  assert.doesNotMatch(unknown,/시범자 #|기록 작성자 #|제작 기록 읽기|제작법 시범 관찰/);
}
assert.doesNotMatch(renderLearning([{ ...method, source: 0 }], [{ ...lesson, kind: 6 }]), /시범자 #|기록 작성자 #/);
const selfRead = renderLearning([], [{ ...lesson, artifactId: '0', otherId: '13' }]);
assert.match(selfRead, /제작 기록 읽기 · 기록 작성자 #13/);
assert.doesNotMatch(renderLearning([], [{ ...lesson, otherId: '13' }]), /시범자 #13/);
console.log('PASS invention learning: distinguishes a recorded author from a demonstrator and an unknown acquisition');
