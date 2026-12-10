import assert from 'node:assert/strict';
import { source } from '../procedural-environment/compile.mjs';

const { formatBelief, KOREAN_MATERIAL_LABELS } = await source('localization/korean.ts');
const { CORE_MATERIAL_NAMES } = await source('runtime/generated-core-contract.ts');
const prefix = 'experienced-action-outcome:Civilization:Gather:';

const warnings = [];
const originalError = console.error;
console.error = message => warnings.push(message);
try {
  assert.equal(formatBelief(prefix + 'Clay'), '점토 채집 시도에서 얻은 경험');
  assert.equal(formatBelief(prefix + 'Wood'), '나무 채집 시도에서 얻은 경험');
  for (const material of Object.values(CORE_MATERIAL_NAMES).filter(name => name !== 'Unknown')) {
    const label = formatBelief(prefix + material);
    assert.equal(label, `${KOREAN_MATERIAL_LABELS[material]} 채집 시도에서 얻은 경험`);
    assert.doesNotMatch(label, /성공|완료|획득/);
  }
  assert.equal(formatBelief('experienced-action-outcome:Drink'), '물 마시기를 직접 시도한 결과');
  assert.equal(formatBelief('exchange:5:3'), '물자 교환: 점토 ↔ 나무');
  const delivery = formatBelief('experienced-action-outcome:Civilization:Craft:None:DeliverMaterial');
  assert.equal(delivery, '시설 자재 운반 시도에서 얻은 경험');
  assert.doesNotMatch(delivery, /도착|성공|완료|획득|건설|\d/);
  const work = formatBelief('experienced-action-outcome:Civilization:Craft:None:Work');
  const experiment = formatBelief('experienced-action-outcome:Civilization:Experiment:SimpleContainer');
  assert.equal(work, '시설 공사 시도에서 얻은 경험');
  assert.equal(experiment, '단순 용기 만들기 실험에서 얻은 경험');
  for (const label of [work, experiment]) {
    assert.doesNotMatch(label, /도착|완공|성공|완료|획득|발견|\d/);
  }
  assert.deepEqual(warnings, []);

  for (const token of [prefix + 'Unknown', prefix + 'Unobtainium', prefix + 'constructor',
    prefix + '__proto__', prefix + 'clay', prefix + 'Clay:3', prefix,
    'experienced_action_outcome:civilization:gather:clay',
    'experienced-action-outcome:Civilization:Unverified:Clay',
    'experienced-action-outcome:Civilization:Craft:None:Repair',
    'experienced-action-outcome:Civilization:Craft:None:Work:3',
    'experienced-action-outcome:Civilization:Craft:SimpleContainer',
    'experienced-action-outcome:Civilization:Experiment:SimpleContainer:Work',
    'experienced_action_outcome:civilization:experiment:simplecontainer',
    'experienced-action-outcome:Civilization:Craft:FireMaking:Ignite',
    'experienced-action-outcome:Civilization:Craft:None:DeliverMaterial:3',
    'experienced-action-outcome:Civilization:Craft:Unknown:DeliverMaterial',
    'experienced_action_outcome:civilization:craft:none:delivermaterial']) {
    assert.equal(formatBelief(token), `미등록 믿음(${token})`);
  }
  // Lowercase guessed key deliberately deduplicates with case-mismatched key
  // via the pre-existing diagnostic normalizer.
  assert.equal(warnings.length, 17);
} finally {
  console.error = originalError;
}
console.log('PASS Core gather, facility work, delivery, and experiment beliefs preserve action and attempt semantics');
