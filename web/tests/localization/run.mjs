import assert from 'node:assert/strict';
import { source } from '../procedural-environment/compile.mjs';

const { KOREAN_MATERIAL_LABELS, formatBelief, formatLocationText, formatMemoryTag, formatMemoryText } = await source('localization/korean.ts');
const { CORE_MATERIAL_NAMES } = await source('runtime/generated-core-contract.ts');
const { summarizeResidentMemories } = await source('ui/resident-memory.ts');
assert.deepEqual(Object.keys(KOREAN_MATERIAL_LABELS), Object.values(CORE_MATERIAL_NAMES),
  'Korean exchange material order must match the generated Core ordinal contract');

const missing = [];
const originalError = console.error;
console.error = message => missing.push(message);
try {
  // Death.h emitted this memory for a surviving resident, not the deceased.
  assert.equal(formatMemoryText('death'), '사망');
  for (const [tag, label] of [['death', '사망'], ['loss', '상실'], ['family', '가족']]) {
    assert.equal(formatMemoryTag(tag), label);
  }

  // Existing actual CoreContext caregiver receipt retains its child ID and only confirms care.
  const careReceipt = id => `실제 행동 CoreContext:Parenting 대상 ${id} 결과: parenting-performed`;
  for (const id of ['99', '18446744073709551615']) {
    assert.equal(formatMemoryText(careReceipt(id)), `실제 돌봄 행동 · 대상 #${id} · 수행 완료`);
  }
  for (const text of [careReceipt('0'), careReceipt('099'), careReceipt('18446744073709551616'),
    careReceipt('99').replace('parenting-performed', 'parenting-core-rejected')]) {
    assert.equal(formatMemoryText(text), text, 'unknown or malformed receipt must not become success');
  }
  assert.equal(formatMemoryTag('CoreContext:Parenting'), '돌봄');

  // Core SocietyEconomy.h uses two MaterialKind ordinals, not resident IDs.
  for (const [token, label] of [
    ['exchange:2:3', '물자 교환: 부싯돌 ↔ 나무'],
    ['exchange:5:3', '물자 교환: 점토 ↔ 나무'],
    [' exchange:15:16 ', '물자 교환: 주석 ↔ 청동'],
  ]) {
    assert.equal(formatMemoryText(token), label);
    assert.equal(formatBelief(token), label);
  }

  const exchangeMemory = what => ({ what, who: '1', where: 'settlement-exchange', source: 'DirectWitness' });
  assert.deepEqual(summarizeResidentMemories([
    exchangeMemory('exchange:2:3'), exchangeMemory('exchange:5:3'), exchangeMemory('exchange:2:3'),
  ]).map(({ memory, repeatCount }) => [memory.what, repeatCount]),
  [['exchange:2:3', 2], ['exchange:5:3', 1]], 'different exchanged materials cannot collapse into one memory');

  assert.equal(formatLocationText('settlement-exchange'), '정착지 물자 교환');
  assert.equal(formatLocationText('simulation'), '시뮬레이션');
  assert.equal(formatLocationText(' personal social experience '), '직접 겪은 사회적 경험');
  assert.equal(formatLocationText('grid:-21,5'), '좌표 -21, 5');
  assert.equal(formatLocationText('거주지'), '거주지');
  assert.deepEqual(missing, [], 'known Core metadata must not produce an unregistered-token diagnostic');

  for (const [token, label] of [
    ['mind_perception_v1', '주변 감지'],
    ['resource_observation_v1', '과거 자원 관찰'],
    ['person', '사람'],
    ['resource', '자원'],
    ['subject:2', '관찰 대상 #2'],
    ['subject:0', '관찰 대상 미확인'],
    ['node:5628752304010069145', '자원 지점 #5628752304010069145'],
    ['node:18446744073709551615', '자원 지점 #18446744073709551615'],
    ['observations:1', '관찰 1회'],
    ['material:3', '관찰 자원: 나무'],
    ['material:4', '관찰 자원: 섬유'],
    ['material:7', '관찰 자원: 식물성 먹거리'],
    ['quantity:104', '관찰 당시 수량 104'],
  ]) assert.equal(formatMemoryTag(token), label);
  for (const id of ['9501691001160544780', '9501691001160544781']) {
    assert.equal(formatBelief(`experienced-action-outcome:Civilization:Experiment:Artifact:21:${id}`),
      '제작 기록 읽기 시도에서 얻은 경험');
  }
  const perception = tags => ({ what: '주변의 실제 대상을 관찰했다.', who: '1', tags });
  assert.deepEqual(summarizeResidentMemories([
    perception(['mind_perception_v1', 'subject:2']),
    perception(['subject:2', 'mind_perception_v1']),
    perception(['mind_perception_v1', 'subject:3']),
  ]).map(({ repeatCount }) => repeatCount), [2, 1], 'tag order must not change grouping or hide distinct subjects');
  assert.deepEqual(missing, []);

  // Actual Comfort receipts use precisely these distinct gift and direction tags.
  for (const [tag, label] of [
    ['injury_care_provision', '부상 주민 물품 지원'],
    ['PlantFood', '식물성 먹거리'],
    ['PortableWater', '휴대한 물'],
    ['given', '전달함'],
    ['received', '받음'],
  ]) assert.equal(formatMemoryTag(tag), label);
  const give = {
    who: '1', sourceCharacter: '1', source: 'DirectWitness', witnessed: true, minute: 433,
    what: '다친 주민에게 실제 보유한 생존 물품을 직접 전달했다',
    tags: ['injury_care_provision', 'PlantFood', 'given'],
  };
  const receive = {
    ...give, who: '2', sourceCharacter: '2',
    what: '다른 주민이 실제 보유한 생존 물품을 나에게 전달했다',
    tags: ['injury_care_provision', 'PlantFood', 'received'],
  };
  for (const [memory, direction] of [[give, '전달함'], [receive, '받음']]) {
    const [visible] = summarizeResidentMemories([memory], 3);
    assert.deepEqual(visible.memory, memory, 'display must not rewrite the stored firsthand receipt');
    assert.deepEqual(new Set(visible.tags), new Set(['부상 주민 물품 지원', '식물성 먹거리', direction]));
    assert.equal(formatMemoryText(visible.memory.what), memory.what);
  }
  assert.deepEqual(missing, [], 'actual aid tag codes must not produce unregistered-token diagnostics');

  // Do not silently treat malformed payloads or a different event as an exchange.
  for (const token of ['exchange:0:3', 'exchange:2:2', 'exchange:02:3', 'exchange:17:3',
    'exchange:2:3:1', 'exchange:2:', 'exchange:9007199254740993:3', 'intersettlement-exchange:2:3']) {
    assert.equal(formatMemoryText(token), `미등록 기억(${token})`);
    assert.equal(formatBelief(token), `미등록 믿음(${token})`);
  }
  assert.equal(formatLocationText('simulation:3'), '장소 정보 확인 중');
  for (const token of ['node:0', 'subject:01', 'node:18446744073709551616',
    'quantity:2147483648', 'observations:4097', 'material:0', 'material:17', 'material:04']) {
    assert.equal(formatMemoryTag(token), `미등록 태그(${token})`);
  }
  for (const token of [
    'experienced-action-outcome:Civilization:Experiment:Artifact:21:0',
    'experienced-action-outcome:Civilization:Experiment:Artifact:21:18446744073709551616',
    'experienced-action-outcome:Civilization:Experiment:Artifact:20:1',
    'experienced-action-outcome:civilization:experiment:artifact:21:1',
  ]) assert.equal(formatBelief(token), `미등록 믿음(${token})`);
  assert.equal(missing.length, 29);
} finally {
  console.error = originalError;
}
console.log('PASS official Core exchange and social provenance render in Korean without exposing ordinal pairs');
// The exact public Core m488 personal belief was produced by an actual
// repair at m487. It records an attempt, not a separate receipt or success.
const actualRepairBelief = 'experienced-action-outcome:Civilization:Experiment:Artifact:18:16209946516319129142';
const expectedRepairBelief = '발명품 수리 시도에서 얻은 경험';
const repairBeliefWarnings = [];
console.error = (...args) => repairBeliefWarnings.push(args.join(' '));
try {
  assert.equal(formatBelief(actualRepairBelief), expectedRepairBelief);
  const repairPrefix = 'experienced-action-outcome:Civilization:Experiment:Artifact:18:';
  const belief = id => repairPrefix + id;
  for (const id of ['1', '18446744073709551615']) {
    assert.equal(formatBelief(belief(id)), expectedRepairBelief);
  }
  assert.doesNotMatch(formatBelief(actualRepairBelief), /성공|완료|자재|내구도/);
  assert.deepEqual(repairBeliefWarnings, []);
  for (const [raw, display] of [
    [belief('0'), belief('0')],
    [belief('01'), belief('01')],
    [belief('18446744073709551616'), belief('18446744073709551616')],
    [belief('-1'), belief('-1')],
    [belief('1.5'), belief('1.5')],
    [belief('9e9'), belief('9e9')],
    [belief(''), belief('')],
    [belief('814:success'), belief('814:success')],
    [' ' + belief('815'), belief('815')],
    [belief('816') + '\n', belief('816')],
    [belief('817').replace('Artifact:18', 'Artifact:018'), belief('817').replace('Artifact:18', 'Artifact:018')],
    [belief('818').replace('Artifact:18', 'Artifact:20'), belief('818').replace('Artifact:18', 'Artifact:20')],
    [belief('819').toLowerCase(), belief('819').toLowerCase()],
  ]) {
    const before = repairBeliefWarnings.length;
    assert.equal(formatBelief(raw), `미등록 믿음(${display})`);
    assert.equal(repairBeliefWarnings.length, before + 1, 'each unfamiliar repair token still produces a diagnostic');
    assert.match(repairBeliefWarnings.at(-1), /번역 등록 누락: 믿음:/);
  }
} finally {
  console.error = originalError;
}
console.log('PASS D17 exact Core repair-attempt belief localizes; noncanonical or neighboring tokens still warn');

// A targeted Sink can enter Interacting before debit and remain active after debit.
const { residentStatusText } = await source('ui/resident-status.ts');
const sinkWash = {
  active: true, kind: 'Physical', physicalGoal: 'Wash', phase: 'Interacting',
  hasObjectTarget: true, objectId: '500', objectKind: 'Sink', directNaturalWaterSource: false,
};
const observeWash = (presentation, inventory = []) => residentStatusText({
  id: '3', activityLabel: presentation.active ? 'Wash' : 'Idle', presentation,
  civilization: { inventory },
}, []);
assert.equal(observeWash(sinkWash), '세면대에서 씻기 시도 중');
assert.equal(observeWash(sinkWash, [{ material: 'Water', quantity: 1 }]), '세면대에서 씻기 시도 중',
  'availability cannot prove that water has been paid');
assert.equal(observeWash({ ...sinkWash, phase: 'Moving' }), '세면대로 씻으러 이동 중');
assert.equal(observeWash({ ...sinkWash, objectId: '0' }), '소지한 물로 씻는 중');
assert.equal(observeWash({ ...sinkWash, hasObjectTarget: false }), '소지한 물로 씻는 중');
assert.equal(observeWash({ ...sinkWash, objectKind: 'Chair' }), '소지한 물로 씻는 중');
assert.equal(observeWash({ ...sinkWash, hasObjectTarget: false, directNaturalWaterSource: true }), '물가에서 씻는 중');
assert.equal(observeWash({ ...sinkWash, active: false, phase: 'Idle' }), '대기');

// Official mobile #1557 exposed these in a natural same-Core memory/belief
// (seed 874213954, actor 2, m581/m841/m842). These label a plan,
// resource-gathering attempts, and personal evidence separately, not work or payment.
const gatherAssessment = {
  who: '2', sourceCharacter: '2', source: 'DirectWitness', witnessed: true, minute: 490,
  what: '자원 목표 재평가: local-competition', where: 'resource-node:5878014388788031927',
  tags: ['gather_assessment_v1', '2 2 5878014388788031927 5 600 114 0 1'],
};
const reported = [];
console.error = message => reported.push(message);
try {
  for (const [raw, tag, action] of [
    ['Civilization:Experiment:PrimitiveStorage', '원시 저장소 실험', '원시 저장소 실험'],
    ['Civilization:Craft:PrimitiveStorage:DeliverMaterial', '원시 저장소 자재 운반', '원시 저장소 자재 운반'],
    ['Civilization:Gather:Wood', '나무 채집', '나무 채집'],
    ['Civilization:Craft:PrimitiveStorage:Plan', '원시 저장소 제작 계획', '원시 저장소 제작 계획'],
    ['Civilization:Gather:Flint', '부싯돌 채집', '부싯돌 채집'],
    ['Civilization:Gather:Clay', '점토 채집', '점토 채집'],
  ]) {
    assert.equal(formatMemoryTag(raw), tag);
    assert.equal(formatMemoryText('실제 문명 행동 ' + raw + ' 수행에 성공했다'), action + ' · 성공');
    assert.equal(formatMemoryText('실제 문명 행동 ' + raw + ' 수행을 시도했지만 실패했다'), action + ' · 시도 실패');
  }
  const belief = 'experienced-action-outcome:Civilization:Experiment:PrimitiveStorage';
  assert.equal(formatBelief(belief), '원시 저장소 실험에서 얻은 경험');
  assert.equal(formatBelief('experienced-action-outcome:Civilization:Craft:PrimitiveStorage:DeliverMaterial'),
    '원시 저장소 자재 운반 시도에서 얻은 경험');
  assert.equal(formatBelief('experienced-action-outcome:Civilization:Craft:None:DeliverMaterial'),
    '시설 자재 운반 시도에서 얻은 경험');
  assert.equal(formatMemoryText(gatherAssessment.what), '자원 목표 재평가: 다른 주민과 자원 경쟁');
  assert.deepEqual(summarizeResidentMemories([gatherAssessment])[0].tags, ['채집 목표 재평가']);
  assert.deepEqual(summarizeResidentMemories([gatherAssessment, {
    ...gatherAssessment, tags: ['gather_assessment_v1', '2 3 5878014388788031927 5 600 114 0 1'],
  }, gatherAssessment]).map(row => row.repeatCount), [2, 1],
    'separate evidence records are not grouped just because their label is the same');
  assert.deepEqual(reported, [], 'only verified Core tags/what/belief are readable without warnings');

  for (const unsupported of ['Civilization:Craft:PrimitiveStorage:UnknownAction',
    'Civilization:Craft:PrimitiveStorage:Work', 'Civilization:Gather:Unknown']) {
    assert.equal(formatMemoryTag(unsupported), '미등록 태그(' + unsupported + ')');
    const rawMemory = '실제 문명 행동 ' + unsupported + ' 수행에 성공했다';
    assert.equal(formatMemoryText(rawMemory), rawMemory, 'unsupported action must not claim known semantics');
  }
  for (const unprovenBelief of ['experienced-action-outcome:Civilization:Craft:PrimitiveStorage:Work',
    'experienced-action-outcome:Civilization:Craft:PrimitiveStorage:DeliverMaterial:Other']) {
    assert.equal(formatBelief(unprovenBelief), '미등록 믿음(' + unprovenBelief + ')');
  }
  assert(reported.some(text => text.includes('civilization:craft:primitive_storage:work')));
  assert(reported.some(text => text.includes('experienced_action_outcome:civilization:craft:primitive_storage:deliver_material:other')));
  for (const tags of [
    [gatherAssessment.tags[0], '2 2 5878014388788031927 5 600 114 1 1'], // prediction is not a confirmed failure
    [gatherAssessment.tags[0], '2 2 18446744073709551616 5 600 114 0 1'], // beyond u64
    [gatherAssessment.tags[0], '2 2 5878014388788031927 4 600 114 0 1'], // note disagrees with reason code
  ]) {
    assert(summarizeResidentMemories([{ ...gatherAssessment, tags }])[0].tags.some(tag => tag.startsWith('미등록 태그(')));
  }
  for (const unproven of [
    { ...gatherAssessment, source: 'ToldByOther' },
    { ...gatherAssessment, where: 'resource-node:5878014388788031928' },
    { ...gatherAssessment, tags: ['action_experience', gatherAssessment.tags[1]] },
  ]) {
    assert(summarizeResidentMemories([unproven])[0].tags.includes('미등록 태그(' + gatherAssessment.tags[1] + ')'));
  }
  assert(reported.some(text => text.includes('2_2_5878014388788031927_5_600_114_0_1')));
} finally { console.error = originalError; }
console.log('PASS natural Core storage experiment, delivery, wood, and typed gather-assessment observation localization');

// Natural Core memories outside the predator sighting: a resident perceiving a
// burning fire pit or a residue (ResidentMind.cpp perceptionSubjectName returns
// "place"/"trace"), a 12-hour proximity resource hint
// (ResidentLocalResourceMemory), the actor's own mood after an executed
// Approach/Repair (AutonomousSocialOutcomeLearning), an actual predator attack
// (ResidentPredatorResponse) and a spouse's bereavement (Death.h). These tokens
// are emitted by the running Core, so the Korean panel must read them instead
// of the unregistered-tag fallback.
const naturalWarnings = [];
console.error = message => naturalWarnings.push(message);
try {
  const natural = over => ({
    who: '1', sourceCharacter: '1', source: 'DirectWitness', witnessed: true,
    minute: 15, what: '', where: '', tags: [], ...over,
  });
  const tagsOf = value => summarizeResidentMemories([value])[0].tags;
  const expectTags = (value, labels) => {
    const tags = tagsOf(value);
    assert.deepEqual([...tags].sort(), [...labels].sort(), JSON.stringify(tags));
    assert(!tags.some(tag => tag.startsWith('미등록 태그(')), JSON.stringify(tags));
  };

  // Vision of a lit FirePit: PerceptionSubject::Fire is recorded as "place".
  expectTags(natural({
    what: '주변의 실제 대상을 관찰했다. 이후 상태는 다시 확인해야 한다.',
    where: 'grid:3,-4', tags: ['mind_perception_v1', '시각', 'place', 'subject:17', 'observations:1'],
  }), ['주변 감지', '시각', '장소', '관찰 대상 #17', '관찰 1회']);
  // Hearing that fire (the same subject without a visible position).
  expectTags(natural({
    source: 'Inferred', witnessed: false, confidence: 0.45,
    what: '타는 불 소리를 들었다. 보이지 않는 대상의 정체와 정확한 위치는 알 수 없다.',
    where: '들린 소리·위치 미상',
    tags: ['mind_perception_v1', '청각', 'place', 'subject:0', 'observations:1'],
  }), ['주변 감지', '청각', '장소', '관찰 대상 미확인', '관찰 1회']);
  // Trace perception of a real residue: PerceptionSubject::Residue is "trace".
  expectTags(natural({
    what: '주변의 실제 대상을 관찰했다. 이후 상태는 다시 확인해야 한다.',
    where: 'grid:5,6', tags: ['mind_perception_v1', '흔적', 'trace', 'subject:44', 'observations:2'],
  }), ['주변 감지', '흔적', '관찰 대상 #44', '관찰 2회']);

  // Every 12 in-world hours: an inferred nearby resource signal, never a
  // confirmed stock or reachability promise.
  expectTags(natural({
    source: 'Inferred', witnessed: false, confidence: 0.6, minute: 720,
    what: '근처에서 자원 존재 신호를 감지했다. 현재도 남아 있거나 접근 가능한지는 알 수 없다.',
    where: 'grid:1,2', tags: ['proximity_resource_inference', 'node:42', 'material:3'],
  }), ['근처 자원 신호 감지', '자원 지점 #42', '관찰 자원: 나무']);

  // A completed Approach/Repair action changed the actor's own mood.
  expectTags(natural({
    who: '2', minute: 30, what: '이 사람과의 행동 후 내 기분이 실제로 나아졌다',
    where: 'personal social experience', tags: ['social_self_outcome', 'Approach', 'improved', 'direct'],
  }), ['사회 행동 후 내 기분', '다가가기', '좋아짐', '직접 경험']);
  expectTags(natural({
    who: '2', minute: 31, what: '이 사람과의 행동 후 내 기분이 실제로 나빠졌다',
    where: 'personal social experience', tags: ['social_self_outcome', 'Repair', 'worsened', 'direct'],
  }), ['사회 행동 후 내 기분', '관계 회복', '나빠짐', '직접 경험']);
  assert.equal(formatBelief('experienced-social-self-mood:Approach'),
    '다가가기 행동 후 내 기분 변화 경험');
  assert.equal(formatBelief('experienced-social-self-mood:Repair'),
    '관계 회복 행동 후 내 기분 변화 경험');

  // The victim of an actual predator attack keeps the specific animal ID.
  const attacked = natural({
    minute: 60, what: '야생 늑대와 실제 근접 접촉 중 공격을 받아 부상했다',
    where: 'Core 야생동물 실제 근접 접촉', tags: ['predator_contact_injury', '744900728178343944'],
  });
  expectTags(attacked, ['포식자 접촉 부상', '공격한 동물 #744900728178343944']);
  expectTags({ ...attacked, what: '야생 호랑이와 실제 근접 접촉 중 공격을 받아 부상했다' },
    ['포식자 접촉 부상', '공격한 동물 #744900728178343944']);

  // A surviving spouse's bereavement memory adds the "partner" tag.
  expectTags(natural({
    who: '3', minute: 90, what: 'death', where: '', tags: ['death', 'loss', 'family', 'partner'],
  }), ['사망', '상실', '가족', '배우자']);

  assert.deepEqual(naturalWarnings, [],
    'these Core tokens are registered Korean labels, not missing translations');

  // Same tags without the exact Core shape must not borrow the meaning.
  for (const unproven of [
    { ...attacked, source: 'ToldByOther' },
    { ...attacked, witnessed: false, source: 'Inferred' },
    { ...attacked, where: 'grid:1,1' },
    { ...attacked, what: '가까운 곳에서 야생 늑대를 직접 목격했다' },
    { ...attacked, who: '2' },
    { ...attacked, tags: ['predator_contact_injury', '0'] },
    { ...attacked, tags: ['predator_contact_injury', '744900728178343944', 'direct'] },
  ]) {
    const tags = tagsOf(unproven);
    assert(!tags.includes('공격한 동물 #744900728178343944'), JSON.stringify(tags));
    assert(tags.some(tag => tag.startsWith('미등록 태그(')), JSON.stringify(tags));
  }
  for (const unprovenBelief of [
    'experienced-social-self-mood:Avoid',
    'experienced-social-self-mood:FamilyPlanning',
    'experienced-social-self-mood:Approach:Other',
  ]) {
    assert.equal(formatBelief(unprovenBelief), `미등록 믿음(${unprovenBelief})`);
  }
} finally { console.error = originalError; }
console.log('PASS natural Core perception, proximity, social-mood, predator-injury and bereavement memory localization');
