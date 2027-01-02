import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const modules = new Map();

function load(path) {
  if (modules.has(path)) return modules.get(path).exports;
  const module = { exports: {} };
  modules.set(path, module);
  const code = ts.transpileModule(readFileSync(path, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText;
  new Function('require', 'module', 'exports', code)(
    id => id.startsWith('.')
      ? load(resolve(dirname(path), id + '.ts'))
      : require(id),
    module,
    module.exports,
  );
  return module.exports;
}

const { residentActionCue } = load(resolve(
  import.meta.dirname,
  '../../src/render/resident-action-context.ts',
));
const {
  residentSleepPostureActive,
  resolveResidentSemanticMotion,
} = load(resolve(
  import.meta.dirname,
  '../../src/render/resident-semantic-motion.ts',
));
const { residentStatusText } = load(resolve(
  import.meta.dirname,
  '../../src/ui/resident-status.ts',
));
const { residentSocialCuePairs } = load(resolve(
  import.meta.dirname,
  '../../src/render/resident-social-cues.ts',
));

const resident = (extra = {}) => ({
  id: 'a',
  name: '민재',
  presentation: {
    active: true,
    kind: 'Physical',
    phase: 'Moving',
    physicalGoal: 'Drink',
  },
  ...extra,
});

const residents = [
  resident(),
  {
    id: 'b',
    name: '하린',
  },
];

let passed = 0;
function testCase(name, run) {
  run();
  passed += 1;
  console.log('PASS ' + name);
}


testCase('live firepit operation cues identify the job without announcing settlement', () => {
  const firepit = { active: true, kind: 'Civilization', phase: 'Moving', civilizationIntent: 'Craft',
    facilityKind: 'FirePit', facilityId: '11', civilizationTechnique: 'FireMaking',
    contextActionToken: '439', durationTicks: 4, hasTargetGrid: true, targetGridX: -583, targetGridY: -1043 };
  const cue = (presentation, visiblyMoving = false, residentExtra = {}) =>
    residentActionCue(resident({ alive: true, hasPosition: true, presentation, ...residentExtra }), [], visiblyMoving)?.text;
  const cases = [
    ['Fuel', 'Wood', '화덕에 땔감을 넣으러 이동 중', '화덕에 땔감을 넣을 준비 중'],
    ['Ignite', 'Unknown', '화덕에 불을 붙이러 이동 중', '화덕에 불을 붙일 준비 중'],
    ['CollectCharcoal', 'Charcoal', '화덕에서 숯을 거두러 이동 중', '화덕에서 숯을 거둘 준비 중'],
  ];
  for (const [facilityAction, civilizationMaterial, moving, near] of cases) {
    const live = { ...firepit, facilityAction, civilizationMaterial };
    assert.equal(cue(live), moving);
    assert.equal(cue({ ...live, phase: 'Interacting' }), near);
    assert.equal(cue({ ...live, phase: 'Interacting' }, true), moving);
  }
  const ignite = { ...firepit, facilityAction: 'Ignite', phase: 'Interacting' };
  for (const invalid of [
    { facilityKind: 'Smelter' }, { civilizationTechnique: 'None' },
    { facilityId: '0' }, { contextActionToken: '0' },
    { contextActionToken: '18446744073709551616' },
    { hasTargetGrid: false }, { targetGridX: 1.5 }, { durationTicks: 0 },
  ]) {
    assert.equal(cue({ ...ignite, ...invalid }), '제작 · 진행 중');
  }
  assert.equal(cue(ignite, false, { hasPosition: false }), '제작 · 진행 중');
  assert.notEqual(cue(ignite, false, { alive: false }), '화덕에 불을 붙일 준비 중');
  assert.equal(cue({ ...ignite, facilityAction: 'Work' }), '화덕 건설 작업 중');
});

testCase('sanitation digging distinguishes a live attempt from a settled work contribution', () => {
  // #1489: the resident stands between #1 and #2. Neither proximity nor a
  // nonzero command token proves that any work was charged to the target.
  const live = { active: true, kind: 'Civilization', phase: 'Interacting',
    civilizationIntent: 'Craft', civilizationTechnique: 'DugSanitationPit',
    facilityAction: 'None', facilityId: '0', issuedMinute: 480,
    hasTargetGrid: true, targetGridX: 208, targetGridY: -369,
    sanitationSiteId: '2', contextActionToken: '1', durationTicks: 8 };
  const paid = { ...live, sanitationSiteId: '0', contextActionToken: '0', durationTicks: 0 };
  const model = (presentation, extra = {}) => resident({
    alive: true, hasPosition: true, gridX: 207, gridY: -369, presentation, ...extra,
  });
  const settled = '위생 구역에서 땅을 팜';
  assert.equal(residentStatusText(model(paid), []), settled);
  assert.equal(residentActionCue(model(paid), [], true), null);
  assert.equal(residentStatusText(model(live), []), '위생 구역 굴착 시도 중');
  assert.equal(residentStatusText(model({ ...live, phase: 'Moving' }), []), '위생 구역을 파러 이동 중');
  assert.equal(residentActionCue(model(live), [], true)?.text, '위생 구역을 파러 이동 중');
  const objects = { available: true, sanitationSites: [
    { id: '1', kind: 'DesignatedArea', active: true, gridX: 206, gridY: -369, improvementWork: 0 },
    { id: '2', kind: 'DugPit', active: true, gridX: 208, gridY: -369, improvementWork: 4.5 },
  ] };
  assert.equal(residentStatusText(model(live), [], objects), '위생 구역 굴착 시도 중');
  assert.equal(residentActionCue(model({ ...live, active: false }), []), null);
  for (const change of [
    { contextActionToken: undefined }, { contextActionToken: '1' }, { durationTicks: 8 },
    { sanitationSiteId: '2' }, { sanitationSiteId: undefined }, { phase: 'Moving' },
    { issuedMinute: -1 }, { hasTargetGrid: false }, { targetGridX: 0.5 }, { targetGridY: undefined },
    { civilizationTechnique: 'DesignatedSanitationArea' }, { civilizationIntent: 'Experiment' },
    { facilityAction: 'Work' }, { facilityId: '1' },
  ]) assert.notEqual(residentStatusText(model({ ...paid, ...change }), []), settled);
  assert.notEqual(residentStatusText(model(paid, { alive: false }), []), settled);
  assert.notEqual(residentStatusText(model(paid, { hasPosition: false }), []), settled);
});

testCase('settled copper furnace charge does not read as ongoing fabrication', () => {
  // Exact paid shape from the Core's LoadSmeltCharge receipt at m499 (token 1 -> 0).
  const result = { active: true, kind: 'Civilization', phase: 'Interacting',
    civilizationIntent: 'Craft', civilizationTechnique: 'CopperSmelting',
    civilizationMaterial: 'CopperOre', civilizationItem: 'RawMaterial', civilizationQuantity: 2,
    facilityAction: 'None', facilityId: '0', facilityKind: 'PrimitiveStorage',
    contextActionToken: '0', durationTicks: 0, issuedMinute: 498,
    hasTargetGrid: true, targetGridX: -954, targetGridY: -157 };
  const model = (presentation, extra = {}) => resident({
    alive: true, hasPosition: true, gridX: -953, gridY: -156, presentation, ...extra,
  });
  const cue = (presentation, moving = false, extra = {}) =>
    residentActionCue(model(presentation, extra), [], moving)?.text;
  assert.equal(cue(result), '구리 광석을 제련로에 넣음');
  assert.equal(residentStatusText(model(result), []), '구리 광석을 제련로에 넣음');
  assert.equal(cue(result, true), undefined);
  const approach = {...result, contextActionToken: '1', durationTicks: 5, phase: 'Moving',
    facilityKind: 'Furnace', facilityId: '2', facilityAction: 'LoadSmeltCharge'};
  assert.equal(cue(approach), '제작 · 구리 광석 · 이동 중');
  assert.equal(cue({...approach, phase: 'Interacting'}), '제작 · 구리 광석 · 진행 중');
  const complete = '구리 광석을 제련로에 넣음';
  for (const invalid of [
    {contextActionToken: undefined}, {contextActionToken: '2'}, {durationTicks: 2},
    {hasTargetGrid: false}, {targetGridX: 1.5}, {issuedMinute: -1},
    {civilizationQuantity: 0}, {civilizationQuantity: 1.4}, {civilizationQuantity: undefined},
    {facilityAction: 'Ignite'}, {facilityId: '2'}, {civilizationItem: 'CraftedTool'},
    {civilizationMaterial: 'CopperMetal'}, {civilizationMaterial: 'TinOre'},
    {civilizationTechnique: 'FireMaking'}, {civilizationIntent: 'Experiment'},
    {phase: 'Moving'}, {phase: 'Idle'},
  ]) assert.notEqual(cue({...result, ...invalid}), complete);
  assert.notEqual(cue(result, false, {alive: false}), complete);
  assert.notEqual(cue(result, false, {hasPosition: false}), complete);
});

testCase('settled foundation delivery distinguishes payment from a pending or generic Craft', () => {
  // Actual seed4242001 #53, m971: sleeping-place wood was paid at m970.
  const result = { active: true, kind: 'Civilization', phase: 'Interacting',
    civilizationIntent: 'Craft', civilizationTechnique: 'None',
    civilizationMaterial: 'Wood', civilizationItem: 'RawMaterial', civilizationQuantity: 2,
    civilizationResourceNode: '0', civilizationStorage: '0',
    facilityAction: 'None', facilityId: '0', facilityKind: 'PrimitiveStorage',
    contextActionToken: '0', durationTicks: 0, issuedMinute: 970,
    hasTargetGrid: true, targetGridX: 1106, targetGridY: 248, sanitationSiteId: '0' };
  const model = (presentation, extra = {}) => resident({
    alive: true, hasPosition: true, gridX: 1107, gridY: 247,
    activityLabel: presentation.active ? 'Craft' : 'Idle', presentation, ...extra,
  });
  const cue = (presentation, moving = false, extra = {}) =>
    residentActionCue(model(presentation, extra), [], moving)?.text;
  const settled = '건설 자재 납품 완료 · 나무 2개';
  const isDelivery = text => /건설 자재 납품 완료/u.test(text ?? '');
  assert.equal(cue(result), settled);
  assert.equal(residentStatusText(model(result), []), settled);
  assert.equal(cue(result, true), undefined);
  const transport = { ...result, phase: 'Moving', facilityAction: 'DeliverMaterial',
    facilityId: '2', facilityKind: 'SleepingPlace', contextActionToken: '53', durationTicks: 4 };
  assert.match(cue(transport), /나무 자재를 .*운반 중/u);
  const onSite = { ...transport, phase: 'Interacting' };
  assert.match(cue(onSite), /납품 지점 근처 · 나무 자재/u);
  assert.match(residentStatusText(model(onSite), []), /납품 지점 근처 · 나무 자재/u);
  assert.match(cue(onSite, true), /나무 자재를 .*운반 중/u);
  for (const input of [
    { targetGridX: 1105 },
    { hasTargetGrid: false },
    { targetGridX: undefined },
    { targetGridY: 248.5 },
  ]) assert.match(cue({ ...onSite, ...input }), /자재 납품 시도 중/u);
  assert.match(cue(onSite, false, { hasPosition: false }), /자재 납품 시도 중/u);
  assert.equal(cue({ ...onSite, active: false, phase: 'Idle', contextActionToken: '0' }), undefined);
  for (const input of [
    // Expired/restored Idle has no receipt; an artifact trial with otherwise
    // identical fields (including spatial target) still owns its design ID.
    { active: false }, { phase: 'Idle' },
    { civilizationQuantity: 1, civilizationResourceNode: '8759165338751549465' },
    { civilizationQuantity: 1, civilizationResourceNode: undefined },
    { civilizationQuantity: 1, civilizationResourceNode: '1' },
    { civilizationTechnique: 'FireMaking' }, { civilizationTechnique: 'PrimitiveStorage' },
    { civilizationTechnique: 'SimpleContainer', civilizationItem: 'Container' },
    { civilizationTechnique: undefined }, { civilizationQuantity: 0 },
    { civilizationQuantity: -1 }, { civilizationQuantity: 2.5 },
    { civilizationQuantity: undefined }, { civilizationQuantity: Infinity },
    { civilizationMaterial: 'Unknown' }, { civilizationStorage: '1' },
    { civilizationStorage: undefined }, { facilityAction: 'Work' }, { facilityId: '2' },
    { contextActionToken: '57' }, { contextActionToken: undefined }, { durationTicks: 4 },
    { issuedMinute: -1 }, { issuedMinute: NaN }, { sanitationSiteId: '1' },
    { hasTargetGrid: false }, { targetGridY: Number.MAX_SAFE_INTEGER + 1 },
  ]) assert.equal(isDelivery(cue({ ...result, ...input })), false, JSON.stringify(input));
  assert.equal(isDelivery(cue(result, false, { alive: false })), false);
  assert.equal(isDelivery(cue(result, false, { hasPosition: false })), false);
  assert.equal(residentStatusText(model({ ...result, active: false }), []), '대기');
});

testCase('live actual field tending uses the farm action rather than generic manufacturing', () => {
  const live = { active: true, kind: 'Civilization', phase: 'Moving', civilizationIntent: 'Craft',
    facilityAction: 'Tend', facilityKind: 'CultivatedPlot', facilityId: '8', civilizationTechnique: 'Cultivation',
    contextActionToken: '579', durationTicks: 8,
    hasTargetGrid: true, targetGridX: -577, targetGridY: -1023 };
  const cue = (presentation) => residentActionCue(resident({ alive: true, hasPosition: true, presentation }), [])?.text;
  assert.equal(cue(live), '밭을 돌보러 이동 중');
  assert.equal(cue({ ...live, phase: 'Interacting' }), '밭 돌보기 작업 중');
  assert.equal(cue({ ...live, phase: 'Interacting', facilityAction: 'None', contextActionToken: '0', durationTicks: 0 }), '제작 · 진행 중');
  assert.equal(cue({ ...live, facilityKind: 'FirePit' }), '제작 · 이동 중');
  assert.equal(cue({ ...live, facilityId: '0' }), '제작 · 이동 중');
  assert.equal(cue({ ...live, hasTargetGrid: false }), '제작 · 이동 중');
});

testCase('live natural deer hunt distinguishes approach and preparation, without the default PlantFood label', () => {
  const hunt = { active: true, kind: 'Civilization', phase: 'Interacting',
    civilizationIntent: 'Hunt', civilizationMaterial: 'PlantFood', civilizationItem: 'RawMaterial',
    civilizationResourceNode: '1140612553538273287', contextActionToken: '169', durationTicks: 20,
    hasTargetGrid: true, targetGridX: -1104, targetGridY: -397 };
  const cue = (directive, visiblyMoving = false) => residentActionCue(resident({ alive: true, hasPosition: true, presentation: directive }), [], visiblyMoving)?.text;
  assert.equal(cue(hunt), '사냥 준비 중');
  assert.equal(cue({ ...hunt, phase: 'Moving' }), '사냥 대상에게 다가가는 중');
  assert.equal(cue(hunt, true), '사냥 대상에게 다가가는 중');
  assert.equal(cue({ ...hunt, contextActionToken: '0', civilizationMaterial: 'Unknown' }), '사냥·현장 식사 · 진행 중');
  assert.notEqual(cue({ ...hunt, civilizationResourceNode: '0' }), '사냥 준비 중');
  assert.notEqual(cue({ ...hunt, hasTargetGrid: false }), '사냥 준비 중');
  assert.notEqual(cue({ ...hunt, civilizationResourceNode: '18446744073709551616' }), '사냥 준비 중');
  assert.equal(cue({ ...hunt, civilizationIntent: 'Gather' }), '식물성 먹거리 채집 중');
  assert.equal(cue({ ...hunt, kind: 'Physical', physicalGoal: 'Eat' }), '식사 · 진행 중');
});

testCase('resident list status trusts presentation over legacy activityLabel', () => {
  const directWater = resident({
    activityLabel: 'Drink',
    presentation: {
      active: true,
      kind: 'Physical',
      phase: 'Moving',
      physicalGoal: 'Drink',
      directNaturalWaterSource: true,
    },
  });
  assert.equal(
    residentStatusText(directWater, [directWater]),
    '물가로 마시러 이동 중',
  );

  const resourceSearch = resident({
    activityLabel: 'Idle',
    presentation: {
      active: true,
      kind: 'Civilization',
      phase: 'Moving',
      civilizationIntent: 'Explore',
      civilizationMaterial: 'PlantFood',
      hasTargetGrid: true,
    },
  });
  assert.equal(
    residentStatusText(resourceSearch, [resourceSearch]),
    '식물성 먹거리 탐색 지역으로 이동 중',
  );
});

testCase('a tokenless owned repair settlement is not an ongoing craft', () => {
  // Both exact public e79 and #1527 seed1/gen2: #2, paid m487, observed m488.
  const id = '16209946516319129142';
  const designId = '6205408369013382118';
  const after = {
    active: true, kind: 'Civilization', phase: 'Interacting', civilizationIntent: 'Craft',
    civilizationTechnique: 'None', civilizationItem: 'RawMaterial', civilizationMaterial: 'Stone',
    civilizationQuantity: 0, civilizationResourceNode: id, civilizationStorage: '0',
    facilityAction: 'None', facilityId: '0', contextActionToken: '0', durationTicks: 0,
    issuedMinute: 487, hasTargetGrid: false, hasObjectTarget: false,
  };
  const paid = { kind: 4, artifactId: id, designId, otherId: '0',
    minute: 487, rawUnits: 1, work: 8, effect: .45 };
  const owned = { id, designId, createdMinute: 479, repairs: 1 };
  const view = (presentation = after, events = [paid], artifacts = [owned], extra = {}) => resident({
    id: '2', alive: true, hasPosition: true, activityLabel: 'Idle',
    presentation, civilization: { invention: { events, artifacts } }, ...extra,
  });
  assert.equal(residentActionCue(view(), []), null);
  assert.equal(residentActionCue(view(), [], true), null);
  const settledLabel = '수리 작업 종료';
  // The detail endpoint returns Idle, but the mobile's spread of runtime
  // data overwrites it with Craft for the exact same actor and receipt.
  const full = view();
  const runtime = { id: full.id, activityLabel: 'Craft', presentation: full.presentation };
  const merged = { ...full, ...runtime };
  for (const projection of [full, merged]) {
    assert.equal(residentStatusText(projection, []), settledLabel);
    assert.equal(residentActionCue(projection, []), null);
  }
  assert.equal(residentStatusText({ ...full, activityLabel: 'Drink' }, []), '물 마시기');
  // Old Core's material label is unreliable. The owned payment still stops
  // the false running cue; do not convert that label into evidence of debit.
  assert.equal(residentStatusText({ ...merged, presentation: { ...after, civilizationMaterial: 'Flint' } }, []), settledLabel);
  const unrelated = [
    view(after, []), view(after, [paid, paid]), view(after, [{ ...paid, rawUnits: 0 }]),
    view(after, [{ ...paid, kind: 7 }]), view(after, [{ ...paid, otherId: '3' }]),
    view(after, [{ ...paid, minute: 486 }]), view(after, [{ ...paid, artifactId: '42' }]),
    view(after, [{ ...paid, designId: '42' }]), view(after, [{ ...paid, work: 0 }]),
    view(after, [{ ...paid, effect: Infinity }]), view(after, [paid], []),
    view(after, [paid], [{ ...owned, repairs: 0 }]),
    view(after, [paid], [{ ...owned, createdMinute: 488 }]),
    view({ ...after, contextActionToken: undefined }),
    view({ ...after, contextActionToken: '2', durationTicks: 7 }),
    view({ ...after, hasObjectTarget: true, objectKind: 'Shelter' }),
    view({ ...after, hasTargetGrid: true, targetGridX: 1, targetGridY: 2 }),
    view({ ...after, facilityId: '2' }), view({ ...after, civilizationStorage: '3' }),
  ];
  for (const subject of unrelated) {
    assert.notEqual(residentActionCue(subject, []), null);
    assert.notEqual(residentStatusText({ ...subject, activityLabel: 'Craft' }, []), settledLabel);
  }
  const live = { ...after, civilizationIntent: 'Experiment', civilizationExperiment: 'RepairArtifact',
    issuedMinute: 488, contextActionToken: '3', durationTicks: 7 };
  assert.equal(residentActionCue(view(live), [])?.text, '제작품 수리 시도 · 준비 중');
});

testCase('real technique-bearing storage deliveries require their own same-minute positive Core witness', () => {
  // Exact public e79 seed874213954 #2: m841 live #36 with wood still
  // held, m842 settled with 1 wood actually charged to facility #1.
  const after = {
    active: true, kind: 'Civilization', phase: 'Interacting', civilizationIntent: 'Craft',
    civilizationTechnique: 'PrimitiveStorage', civilizationItem: 'RawMaterial',
    civilizationMaterial: 'Wood', civilizationQuantity: 1,
    civilizationResourceNode: '0', civilizationStorage: '0', facilityAction: 'None',
    facilityId: '0', facilityKind: 'PrimitiveStorage', contextActionToken: '0', durationTicks: 0,
    issuedMinute: 841, hasTargetGrid: true, targetGridX: 976, targetGridY: -1139, sanitationSiteId: '0',
  };
  const witness = {
    who: '2', sourceCharacter: '2', source: 'DirectWitness', witnessed: true, minute: 841,
    tags: ['action_experience', 'Civilization:Craft:PrimitiveStorage:DeliverMaterial', 'success'],
  };
  const actor = (presentation = after, memories = [witness], extra = {}) => resident({
    id: '2', alive: true, hasPosition: true, gridX: 977, gridY: -1140, activityLabel: 'Craft',
    presentation, memories, ...extra,
  });
  const paid = '건설 자재 납품 완료 · 나무 1개';
  assert.equal(residentStatusText(actor(), []), paid);
  assert.equal(residentActionCue(actor(), [], true), null, 'no settled caption for an interpolating actor');
  const notPaid = x => assert.doesNotMatch(residentStatusText(x, []), /건설 자재 납품 완료/);
  notPaid(actor({ ...after, facilityAction: 'DeliverMaterial', facilityId: '1', contextActionToken: '36', durationTicks: 4, issuedMinute: 840 },
    [{ ...witness, minute: 830 }]));
  notPaid(actor(after, []));
  notPaid(actor(after, [{ ...witness, minute: 830 }]));
  notPaid(actor(after, [{ ...witness, tags: ['action_experience','Civilization:Craft:PrimitiveStorage:Work','success'] }]));
  notPaid(actor(after, [{ ...witness, tags: ['action_experience','Civilization:Craft:PrimitiveStorage:DeliverMaterial','failure'] }]));
  notPaid(actor(after, [{ ...witness, sourceCharacter: '3' }]));
  notPaid(actor(after, [{ ...witness, who: '3' }]));
  notPaid(actor(after, [{ ...witness, source: 'ToldByOther' }]));
  notPaid(actor(after, [{ ...witness, witnessed: false }]));
  notPaid(actor({ ...after, civilizationQuantity: 0 }));
  notPaid(actor({ ...after, contextActionToken: '37' }));
  notPaid(actor({ ...after, active: false, kind: 'None', phase: 'Idle' }));
  notPaid(actor(after, [witness], { gridX: 981 }));
});

testCase('resident list status falls back to legacy activity only when presentation is inactive', () => {
  const waiting = resident({
    activityLabel: 'Idle',
    presentation: { active: false },
  });
  assert.equal(residentStatusText(waiting, [waiting]), '대기');
});

testCase('designated care text requires observed offsite transport, preserves true site and legacy', () => {
  const caregiver = resident({ id: '1', alive: true, hasPosition: true, gridX: -46, gridY: -1105,
    presentation: { active: true, kind: 'Parenting', parentingAction: 'ToiletAssist',
      targetResidentId: '2', sanitationSiteId: '7001', phase: 'Interacting',
      hasTargetGrid: true, targetGridX: -46, targetGridY: -1105 } });
  const child = resident({ id: '2', name: '하린', alive: true, hasPosition: true, gridX: -46, gridY: -1105 });
  const site = { id: '7001', active: true, kind: 'DesignatedArea', gridX: -45, gridY: -1105 };
  const status = (r = caregiver, target = child, siteFact = site) =>
    residentStatusText(r, [r, target], { available: true, sanitationSites: [siteFact] });
  const legacy = residentStatusText(caregiver, [caregiver, child]);
  assert.equal(legacy, '하린의 용변을 돕는 중');
  assert.equal(status(), '위생 장소 동행 중');
  assert.equal(residentActionCue(caregiver, [caregiver, child], true, site)?.text, '위생 장소 동행 중');
  assert.equal(status(caregiver, child, { ...site, gridX: -46 }), legacy);
  assert.equal(status(caregiver, child, { ...site, id: 'other' }), legacy);
  assert.equal(status(caregiver, child, { ...site, active: false }), legacy);
  assert.equal(status(caregiver, child, { ...site, gridX: NaN }), legacy);
  assert.equal(status(caregiver, { ...child, gridX: -47 }), legacy);
  assert.equal(status({ ...caregiver, presentation: { ...caregiver.presentation, sanitationSiteId: '0' } }), legacy);
});

testCase('authoritative sanitation return is transport with or without a currently active site', () => {
  const caregiver = resident({ id: 'a', alive: true, hasPosition: true, gridX: -45, gridY: -1105,
    presentation: { active: true, kind: 'Parenting', parentingAction: 'ToiletAssist',
      targetResidentId: 'b', sanitationSiteId: '7001', phase: 'Moving',
      hasTargetGrid: true, targetGridX: -46, targetGridY: -1105, dependentEscortReturning: true } });
  const site = { id: '7001', active: true, kind: 'DesignatedArea', gridX: -45, gridY: -1105 };
  assert.equal(residentActionCue(caregiver, [caregiver, residents[1]], false, site)?.text,
    '아이와 함께 돌아가는 중');
  assert.equal(residentStatusText(caregiver, [caregiver, residents[1]]), '아이와 함께 돌아가는 중');
  assert.equal(resolveResidentSemanticMotion(caregiver.presentation, { moving: false,
    nearbyResident: true }), 'walk');
  assert.equal(residentSocialCuePairs([caregiver, residents[1]]).length, 0);
  const { dependentEscortReturning, ...legacy } = caregiver.presentation;
  assert.notEqual(residentStatusText({ ...caregiver, presentation: legacy }, [caregiver, residents[1]]),
    '아이와 함께 돌아가는 중');
});

testCase('inactive or idle presentation stays visually silent', () => {
  assert.equal(
    residentActionCue(
      resident({ presentation: { active: false } }),
      residents,
    ),
    null,
  );
  assert.equal(
    residentActionCue(
      resident({
        presentation: {
          active: true,
          kind: 'Physical',
          phase: 'Idle',
          physicalGoal: 'Drink',
        },
      }),
      residents,
    ),
    null,
  );
});

testCase('physical movement uses only authoritative goal and phase', () => {
  const cue = residentActionCue(resident(), residents);
  assert.ok(cue);
  assert.equal(cue.phase, 'Moving');
  assert.equal(cue.text, '소지한 물을 마시러 이동 중');
});

testCase('visual interpolation cannot claim water interaction before visible arrival', () => {
  const cue = residentActionCue(
    resident({
      presentation: {
        active: true,
        kind: 'Physical',
        phase: 'Interacting',
        physicalGoal: 'Drink',
        directNaturalWaterSource: true,
      },
    }),
    residents,
    true,
  );
  assert.ok(cue);
  assert.equal(cue.phase, 'Moving');
  assert.equal(cue.text, '물가로 마시러 이동 중');
});

testCase('washing visibly states that carried water is being used', () => {
  const moving = residentActionCue(
    resident({
      presentation: {
        active: true,
        kind: 'Physical',
        phase: 'Moving',
        physicalGoal: 'Wash',
      },
    }),
    residents,
  );
  assert.equal(moving?.text, '소지한 물로 씻으러 이동 중');

  const washing = residentActionCue(
    resident({
      presentation: {
        active: true,
        kind: 'Physical',
        phase: 'Interacting',
        physicalGoal: 'Wash',
      },
    }),
    residents,
  );
  assert.equal(washing?.text, '소지한 물로 씻는 중');
});

testCase('direct natural-water use names the water source in motion and interaction', () => {
  const washMoving = residentActionCue(
    resident({
      presentation: {
        active: true,
        kind: 'Physical',
        phase: 'Moving',
        physicalGoal: 'Wash',
        directNaturalWaterSource: true,
      },
    }),
    residents,
  );
  assert.equal(washMoving?.text, '물가로 씻으러 이동 중');

  const washUsing = residentActionCue(
    resident({
      presentation: {
        active: true,
        kind: 'Physical',
        phase: 'Interacting',
        physicalGoal: 'Wash',
        directNaturalWaterSource: true,
      },
    }),
    residents,
  );
  assert.equal(washUsing?.text, '물가에서 씻는 중');

  const drinkMoving = residentActionCue(
    resident({
      presentation: {
        active: true,
        kind: 'Physical',
        phase: 'Moving',
        physicalGoal: 'Drink',
        directNaturalWaterSource: true,
      },
    }),
    residents,
  );
  assert.equal(drinkMoving?.text, '물가로 마시러 이동 중');

  const drinkUsing = residentActionCue(
    resident({
      presentation: {
        active: true,
        kind: 'Physical',
        phase: 'Interacting',
        physicalGoal: 'Drink',
        directNaturalWaterSource: true,
      },
    }),
    residents,
  );
  assert.equal(drinkUsing?.text, '물가에서 마시는 중');
});

testCase('known resident target is named without inventing a relationship', () => {
  const cue = residentActionCue(
    resident({
      presentation: {
        active: true,
        kind: 'Social',
        phase: 'Moving',
        socialIntent: 'Approach',
        targetResidentId: 'b',
      },
    }),
    residents,
  );
  assert.ok(cue);
  assert.equal(cue.text, '하린에게 다가가는 중');
});

testCase('unknown resident id is not shown as a fabricated target label', () => {
  const cue = residentActionCue(
    resident({
      presentation: {
        active: true,
        kind: 'Social',
        phase: 'Interacting',
        socialIntent: 'Comfort',
        targetResidentId: 'missing',
      },
    }),
    residents,
  );
  assert.ok(cue);
  assert.equal(cue.text, '위로하는 중');
  assert.ok(!cue.text.includes('missing'));
});

testCase('live social cues distinguish approach comfort repair and avoid', () => {
  const cases = [
    ['Approach', 'Moving', '하린에게 다가가는 중'],
    ['Approach', 'Interacting', '하린과 교류를 시도하는 중'],
    ['Comfort', 'Moving', '하린을 위로하러 이동 중'],
    ['Comfort', 'Interacting', '하린을 위로하는 중'],
    ['Repair', 'Moving', '하린과 관계를 회복하러 이동 중'],
    ['Repair', 'Interacting', '하린과 관계 회복을 시도하는 중'],
    ['Avoid', 'Moving', '하린과 거리를 두는 중'],
  ];

  for (const [socialIntent, phase, expected] of cases) {
    const cue = residentActionCue(
      resident({
        presentation: {
          active: true,
          kind: 'Social',
          phase,
          socialIntent,
          targetResidentId: 'b',
        },
      }),
      residents,
    );
    assert.equal(cue?.text, expected);
  }
});

testCase('knowledge teaching names the real technique and target', () => {
  const moving = residentActionCue(
    resident({
      presentation: {
        active: true,
        kind: 'KnowledgeTeaching',
        phase: 'Moving',
        targetResidentId: 'b',
        knowledgeTeachingTechnique: 'FireMaking',
      },
    }),
    residents,
  );
  assert.equal(moving?.text, '하린에게 불 피우기 지식을 가르치러 이동 중');

  const teaching = residentActionCue(
    resident({
      presentation: {
        active: true,
        kind: 'KnowledgeTeaching',
        phase: 'Interacting',
        targetResidentId: 'b',
        knowledgeTeachingTechnique: 'FireMaking',
      },
    }),
    residents,
  );
  assert.equal(teaching?.text, '하린에게 불 피우기 지식을 가르치는 중');
});

testCase('parenting cue states the concrete authoritative care action', () => {
  const actions = [
    ['Feed', '하린 돌봄 시도 중'],
    ['PutToSleep', '하린을 재우는 중'],
    ['Bathe', '하린을 씻겨주는 중'],
    ['ToiletAssist', '하린의 용변을 돕는 중'],
    ['Hold', '하린을 안아주는 중'],
    ['Play', '하린과 함께 노는 중'],
    ['Educate', '하린을 가르치는 중'],
    ['Discipline', '하린을 훈육하는 중'],
    ['Comfort', '하린을 달래는 중'],
    ['HealthCare', '하린을 돌보는 중'],
  ];

  for (const [parentingAction, expected] of actions) {
    const cue = residentActionCue(
      resident({
        presentation: {
          active: true,
          kind: 'Parenting',
          phase: 'Interacting',
          parentingAction,
          targetResidentId: 'b',
        },
      }),
      residents,
    );
    assert.equal(cue?.text, expected);
  }
});

testCase('validated object target can describe the object context', () => {
  const cue = residentActionCue(
    resident({
      presentation: {
        active: true,
        kind: 'Physical',
        phase: 'Interacting',
        physicalGoal: 'Sleep',
        hasObjectTarget: true,
        objectKind: 'Bed',
      },
    }),
    residents,
  );
  assert.ok(cue);
  assert.equal(cue.text, '잠자기 · 잠자리 · 진행 중');
});

testCase('civilization and parenting cues remain factual and compact', () => {
  const gather = residentActionCue(
    resident({
      presentation: {
        active: true,
        kind: 'Civilization',
        phase: 'Moving',
        civilizationIntent: 'Gather',
        civilizationMaterial: 'Water',
        hasTargetGrid: true,
      },
    }),
    residents,
  );
  assert.equal(gather?.text, '물 있는 곳으로 이동 중');

  const gathering = residentActionCue(
    resident({
      presentation: {
        active: true,
        kind: 'Civilization',
        phase: 'Interacting',
        civilizationIntent: 'Gather',
        civilizationMaterial: 'Water',
        hasTargetGrid: true,
      },
    }),
    residents,
  );
  assert.equal(gathering?.text, '물 채집 중');

  const drink = residentActionCue(
    resident({
      presentation: {
        active: true,
        kind: 'Physical',
        phase: 'Interacting',
        physicalGoal: 'Drink',
      },
    }),
    residents,
  );
  assert.equal(drink?.text, '소지한 물을 마시는 중');

  const exploration = residentActionCue(
    resident({
      presentation: {
        active: true,
        kind: 'Civilization',
        phase: 'Moving',
        civilizationIntent: 'Explore',
        civilizationMaterial: 'Water',
        hasTargetGrid: true,
      },
    }),
    residents,
  );
  assert.equal(exploration?.text, '물 탐색 지역으로 이동 중');

  const parenting = residentActionCue(
    resident({
      presentation: {
        active: true,
        kind: 'Parenting',
        phase: 'Interacting',
        parentingAction: 'Comfort',
        targetResidentId: 'b',
      },
    }),
    residents,
  );
  assert.equal(parenting?.text, '하린을 달래는 중');
});

testCase('sanitation wording distinguishes real sites from outdoor fallback', () => {
  const designated = residentActionCue(
    resident({
      presentation: {
        active: true,
        kind: 'Physical',
        phase: 'Moving',
        physicalGoal: 'UseToilet',
        designatedSanitationSite: true,
        sanitationSiteId: '7',
      },
    }),
    residents,
  );
  assert.equal(designated?.text, '위생 장소로 이동 중');

  const designatedUse = residentActionCue(
    resident({
      presentation: {
        active: true,
        kind: 'Physical',
        phase: 'Interacting',
        physicalGoal: 'UseToilet',
        designatedSanitationSite: true,
        sanitationSiteId: '7',
      },
    }),
    residents,
  );
  assert.equal(designatedUse?.text, '위생 장소 이용 중');

  const outdoors = residentActionCue(
    resident({
      presentation: {
        active: true,
        kind: 'Physical',
        phase: 'Moving',
        physicalGoal: 'UseToilet',
        emergencyFallback: true,
      },
    }),
    residents,
  );
  assert.equal(outdoors?.text, '야외 용변 장소로 이동 중');
});

testCase('semantic motion maps only authoritative safe interactions', () => {
  assert.equal(resolveResidentSemanticMotion({
    active: true,
    kind: 'Civilization',
    phase: 'Interacting',
    civilizationIntent: 'Craft',
    hasTargetGrid: true,
  }, { moving: false, nearbyResident: false }), 'craft');

  assert.equal(resolveResidentSemanticMotion({
    active: true,
    kind: 'Physical',
    phase: 'Interacting',
    physicalGoal: 'UseToilet',
    designatedSanitationSite: true,
  }, { moving: false, nearbyResident: false }), 'crouch');

  assert.equal(resolveResidentSemanticMotion({
    active: true,
    kind: 'Physical',
    phase: 'Interacting',
    physicalGoal: 'Wash',
    hasObjectTarget: true,
    objectKind: 'Sink',
  }, { moving: false, nearbyResident: false }), 'interact');

  assert.equal(resolveResidentSemanticMotion({
    active: true,
    kind: 'Social',
    phase: 'Interacting',
  }, { moving: false, nearbyResident: true }), 'talk');
});

testCase('sleep posture activates only after authoritative visible arrival', () => {
  const sleeping = {
    active: true,
    kind: 'Physical',
    phase: 'Interacting',
    physicalGoal: 'Sleep',
    hasTargetGrid: true,
  };

  assert.equal(residentSleepPostureActive(sleeping, false), true);
  assert.equal(residentSleepPostureActive(sleeping, true), false);
  assert.equal(residentSleepPostureActive({
    ...sleeping,
    phase: 'Moving',
  }, false), false);
  assert.equal(residentSleepPostureActive({
    ...sleeping,
    physicalGoal: 'Drink',
  }, false), false);
  assert.equal(residentSleepPostureActive({
    ...sleeping,
    active: false,
  }, false), false);
});

testCase('UAL2 consumption is used only for real eat and drink actions', () => {
  for (const physicalGoal of ['Eat', 'Drink']) {
    assert.equal(resolveResidentSemanticMotion({
      active: true,
      kind: 'Physical',
      phase: 'Interacting',
      physicalGoal,
      hasTargetGrid: true,
    }, { moving: false, nearbyResident: false }), 'consume');
  }

  assert.equal(resolveResidentSemanticMotion({
    active: true,
    kind: 'Physical',
    phase: 'Interacting',
    physicalGoal: 'Sleep',
    hasTargetGrid: true,
  }, { moving: false, nearbyResident: false }), 'sleep');
});

testCase('UAL2 harvest and carry require authoritative civilization facts', () => {
  assert.equal(resolveResidentSemanticMotion({
    active: true,
    kind: 'Civilization',
    phase: 'Interacting',
    civilizationIntent: 'Gather',
    civilizationMaterial: 'PlantFood',
    hasTargetGrid: true,
  }, { moving: false, nearbyResident: false }), 'harvest');

  assert.equal(resolveResidentSemanticMotion({
    active: true,
    kind: 'Civilization',
    phase: 'Moving',
    civilizationIntent: 'Craft',
    facilityAction: 'DeliverMaterial',
    hasTargetGrid: true,
  }, { moving: true, nearbyResident: false, hasCarriedLoad: true }), 'carry');

  assert.equal(resolveResidentSemanticMotion({
    active: true,
    kind: 'Civilization',
    phase: 'Moving',
    civilizationIntent: 'Gather',
    civilizationMaterial: 'Wood',
    hasTargetGrid: true,
  }, { moving: true, nearbyResident: false }), 'walk');
});

testCase('unsupported or unvalidated actions still fail closed', () => {
  assert.equal(resolveResidentSemanticMotion({
    active: true,
    kind: 'Physical',
    phase: 'Interacting',
    physicalGoal: 'UseToilet',
  }, { moving: false, nearbyResident: false }), 'idle');

  assert.equal(resolveResidentSemanticMotion({
    active: true,
    kind: 'Civilization',
    phase: 'Interacting',
    civilizationIntent: 'Craft',
    hasTargetGrid: false,
  }, { moving: false, nearbyResident: false }), 'idle');

  assert.equal(resolveResidentSemanticMotion({
    active: true,
    kind: 'Civilization',
    phase: 'Interacting',
    civilizationIntent: 'Gather',
    civilizationMaterial: 'Wood',
    hasTargetGrid: true,
  }, { moving: false, nearbyResident: false }), 'gatherWood');
});

testCase('movement always keeps locomotion ownership', () => {
  assert.equal(resolveResidentSemanticMotion({
    active: true,
    kind: 'Physical',
    phase: 'Moving',
    physicalGoal: 'UseToilet',
    designatedSanitationSite: true,
  }, { moving: true, nearbyResident: false }), 'walk');
});



testCase('social cues require an authoritative interacting resident target', () => {
  const pairs = residentSocialCuePairs([
    resident({
      id: 'a',
      presentation: {
        active: true,
        kind: 'Social',
        phase: 'Interacting',
        socialIntent: 'Comfort',
        targetResidentId: 'b',
      },
    }),
    { id: 'b', name: '하린' },
  ]);

  assert.equal(pairs.length, 1);
  assert.deepEqual(pairs[0], {
    key: 'a<>b',
    sourceId: 'a',
    targetId: 'b',
    kind: 'Comfort',
  });
});

testCase('social connector kind exposes live interaction intent', () => {
  const intents = ['Approach', 'Comfort', 'Repair'];
  for (const socialIntent of intents) {
    const pairs = residentSocialCuePairs([
      resident({
        id: 'a',
        presentation: {
          active: true,
          kind: 'Social',
          phase: 'Interacting',
          socialIntent,
          targetResidentId: 'b',
        },
      }),
      { id: 'b', name: '하린' },
    ]);
    assert.equal(pairs.length, 1);
    assert.equal(pairs[0].kind, socialIntent);
  }
});

testCase('moving, avoiding and missing-target residents do not draw social links', () => {
  const baseTarget = { id: 'b', name: '하린' };

  assert.equal(residentSocialCuePairs([
    resident({
      presentation: {
        active: true,
        kind: 'Social',
        phase: 'Moving',
        socialIntent: 'Approach',
        targetResidentId: 'b',
      },
    }),
    baseTarget,
  ]).length, 0);

  assert.equal(residentSocialCuePairs([
    resident({
      presentation: {
        active: true,
        kind: 'Social',
        phase: 'Interacting',
        socialIntent: 'Avoid',
        targetResidentId: 'b',
      },
    }),
    baseTarget,
  ]).length, 0);

  assert.equal(residentSocialCuePairs([
    resident({
      presentation: {
        active: true,
        kind: 'Social',
        phase: 'Interacting',
        socialIntent: 'Comfort',
        targetResidentId: 'missing',
      },
    }),
    baseTarget,
  ]).length, 0);
});

testCase('teaching and parenting interactions are factual social cue sources', () => {
  const pairs = residentSocialCuePairs([
    resident({
      id: 'a',
      presentation: {
        active: true,
        kind: 'KnowledgeTeaching',
        phase: 'Interacting',
        targetResidentId: 'b',
      },
    }),
    {
      id: 'b',
      name: '하린',
      presentation: {
        active: true,
        kind: 'Parenting',
        phase: 'Interacting',
        parentingAction: 'Educate',
        targetResidentId: 'c',
      },
    },
    { id: 'c', name: '서윤' },
  ]);

  assert.deepEqual(
    pairs.map((pair) => pair.kind),
    ['KnowledgeTeaching', 'Parenting'],
  );
});

testCase('reciprocal interactions render one bounded connector per pair', () => {
  const pairs = residentSocialCuePairs([
    resident({
      id: 'a',
      presentation: {
        active: true,
        kind: 'Social',
        phase: 'Interacting',
        socialIntent: 'Repair',
        targetResidentId: 'b',
      },
    }),
    resident({
      id: 'b',
      name: '하린',
      presentation: {
        active: true,
        kind: 'Social',
        phase: 'Interacting',
        socialIntent: 'Comfort',
        targetResidentId: 'a',
      },
    }),
  ], 12);

  assert.equal(pairs.length, 1);
  assert.equal(pairs[0].key, 'a<>b');
});

testCase('social cue count is capped for future larger populations', () => {
  const many = [];
  for (let index = 0; index < 20; index += 1) {
    many.push({
      id: 's' + index,
      name: 'S' + index,
      presentation: {
        active: true,
        kind: 'Social',
        phase: 'Interacting',
        socialIntent: 'Approach',
        targetResidentId: 't' + index,
      },
    });
    many.push({ id: 't' + index, name: 'T' + index });
  }

  assert.equal(residentSocialCuePairs(many, 5).length, 5);
});

testCase('only the zero-token Core read receipt labels completed record learning', () => {
  const text='제작 기록 학습 완료';
  const presentation={active:true,kind:'Civilization',phase:'Interacting',civilizationIntent:'Experiment',
    civilizationExperiment:'ReadArtifactRecord',contextActionToken:'0',hasTargetGrid:false,civilizationTechnique:'None'};
  const actor=resident({presentation});
  assert.equal(residentStatusText(actor,[actor]),text);
  assert.equal(residentActionCue(actor,[actor],true)?.text,text);
  for(const delta of [{contextActionToken:'31'},{contextActionToken:undefined},
    {civilizationExperiment:undefined},{civilizationExperiment:'RepairArtifact'},
    {active:false},{phase:'Moving'},{kind:'Physical'},{civilizationIntent:'Craft'}]){
    assert.notEqual(residentActionCue({...actor,presentation:{...presentation,...delta}},[actor])?.text,text);
  }
  assert.equal(resolveResidentSemanticMotion(presentation,{moving:false,nearbyResident:false}),'idle');
  assert.equal(resolveResidentSemanticMotion(presentation,{moving:true,nearbyResident:false}),'walk');
});

console.log(passed + ' action-context regression checks passed');



testCase('cultivation and trade use explicit action and target facts', () => {
  const directive={active:true,kind:'Civilization',phase:'Interacting',hasTargetGrid:true,facilityKind:'CultivatedPlot'};
  for (const [facilityAction,motion] of [['Plant','plant'],['Water','water'],['Tend','tend'],['Harvest','harvest']]) {
    assert.equal(resolveResidentSemanticMotion({...directive,facilityAction},{moving:false,nearbyResident:false,hasWaterContainer:true}),motion);
    assert.equal(resolveResidentSemanticMotion({...directive,facilityAction,hasTargetGrid:false},{moving:false,nearbyResident:false}),'idle');
  }
  for(const nearbyResident of [true,false]) assert.equal(resolveResidentSemanticMotion({active:true,kind:'Trade',phase:'Interacting'},{moving:false,nearbyResident}),nearbyResident?'interact':'idle');
  assert.equal(resolveResidentSemanticMotion({active:true,kind:'Physical',phase:'Interacting',physicalGoal:'UseToilet',emergencyFallback:true,hasTargetGrid:true},{moving:false,nearbyResident:false}),'crouch');
});


testCase('trade status distinguishes approach and return without asserting an exchange', () => {
  const target = { id: '2', name: '서윤' };
  const directive = { active: true, kind: 'Trade', phase: 'Moving', hasTargetGrid: true, targetResidentId: '2' };
  const actor = resident({ activityLabel: 'Trade', presentation: directive });
  assert.equal(residentStatusText(actor, [actor, target]), '서윤에게 교역하러 이동 중');
  assert.equal(residentStatusText(actor, [actor]), '교역 상대에게 이동 중');
  assert.equal(residentStatusText({ ...actor, presentation: { ...directive, targetResidentId: '0' } }, [actor]), '교역 여정에서 돌아가는 중');
  const contacting = { ...actor, presentation: { ...directive, phase: 'Interacting' } };
  assert.equal(residentStatusText(contacting, [actor, target]), '서윤 근처 · 교역');
  assert.equal(residentActionCue(contacting, [actor, target], true)?.text, '서윤에게 교역하러 이동 중');
  assert.equal(residentActionCue({ ...actor, presentation: { ...directive, active: false } }, [actor]), null);
});

testCase('missing inventory cannot produce an empty-handed carry or watering pose', () => {
  assert.equal(resolveResidentSemanticMotion({active:true,kind:'Civilization',phase:'Moving',facilityAction:'DeliverMaterial'},{moving:true,nearbyResident:false,hasCarriedLoad:false}),'walk');
  assert.equal(resolveResidentSemanticMotion({active:true,kind:'Civilization',phase:'Interacting',hasTargetGrid:true,facilityKind:'CultivatedPlot',facilityAction:'Water'},{moving:false,nearbyResident:false,hasWaterContainer:false}),'interact');
});

testCase('live artifact experiment subtype labels require a pending Core token and never imply success', () => {
  for (const [civilizationExperiment, activity] of [
    ['ComposeMaterials', '재료 조합 실험'],
    ['RepairArtifact', '제작품 수리 시도'],
    ['RecordArtifact', '제작 기록 남기기'],
    ['ReadArtifactRecord', '제작 기록 살펴보기'],
  ]) {
    const directive = {
      active: true, kind: 'Civilization', phase: 'Moving',
      civilizationIntent: 'Experiment', civilizationExperiment, contextActionToken: '31',
    };
    const cue = (changes = {}, visuallyMoving = false) => residentActionCue(
      resident({ presentation: { ...directive, ...changes } }), residents, visuallyMoving,
    );
    assert.deepEqual(cue(), { text: activity + ' · 이동 중', phase: 'Moving' });
    assert.deepEqual(cue({ phase: 'Interacting' }), {
      text: activity + ' · 준비 중', phase: 'Interacting',
    });
    assert.deepEqual(cue({ phase: 'Interacting' }, true), {
      text: activity + ' · 이동 중', phase: 'Moving',
    });
    assert.equal(cue({ contextActionToken: undefined })?.text, '실험 · 이동 중');
    assert.equal(cue({ contextActionToken: '0' })?.text, '실험 · 이동 중');
    assert.equal(cue({ civilizationExperiment: undefined })?.text, '실험 · 이동 중');
    assert.equal(cue({ active: false }), null);
  }
  const completed = resident({ presentation: {
    active: true, kind: 'Civilization', phase: 'Interacting',
    civilizationIntent: 'Experiment', civilizationExperiment: 'ReadArtifactRecord',
    contextActionToken: '0',
  } });
  assert.equal(residentActionCue(completed, residents)?.text, '제작 기록 학습 완료');
});

testCase('settled storage transfers name paid quantities without replaying an active job', () => {
  for (const [intent, paid, pending] of [
    ['Store', '공동 저장소에 식물성 먹거리 1개 보관함', '공동 저장소에 식물성 먹거리 보관 시도 중'],
    ['Retrieve', '공동 저장소에서 식물성 먹거리 1개 꺼냄', '공동 저장소에서 식물성 먹거리 꺼내는 중'],
  ]) {
    const receipt = { active: true, kind: 'Civilization', phase: 'Interacting',
      civilizationIntent: intent, civilizationMaterial: 'PlantFood', civilizationItem: 'RawMaterial',
      civilizationQuantity: 1, civilizationStorage: '2', contextActionToken: '0', durationTicks: 0,
      issuedMinute: 7642, hasTargetGrid: true, targetGridX: 1128, targetGridY: 512 };
    const actor = (changes = {}) => resident({ alive: true, hasPosition: true, presentation: { ...receipt, ...changes } });
    assert.equal(residentStatusText(actor(), residents), paid);
    assert.equal(residentActionCue(actor(), residents, true), null);
    assert.equal(residentStatusText(actor({ contextActionToken: '294', durationTicks: 3 }), residents), pending);
    if (intent === 'Store') {
      const live = { contextActionToken: '202', durationTicks: 3 };
      const moving = { text: '공동 저장소에 식물성 먹거리 보관하러 이동 중', phase: 'Moving' };
      assert.deepEqual(residentActionCue(actor({ ...live, phase: 'Moving' }), residents), moving);
      assert.deepEqual(residentActionCue(actor(live), residents, true), moving);
      for (const unknown of [{ contextActionToken: undefined }, { contextActionToken: 'invalid' },
        { durationTicks: 0 }]) {
        assert.equal(residentActionCue(actor({ ...live, ...unknown }), residents)?.text,
          '공동 저장소에 식물성 먹거리 보관하는 중');
      }
    }
    for (const changes of [
      { civilizationQuantity: 0 }, { civilizationQuantity: -1 }, { civilizationQuantity: 0.5 },
      { civilizationStorage: '0' }, { durationTicks: 3 }, { hasTargetGrid: false },
      { civilizationMaterial: 'Unknown' }, { phase: 'Moving' }, { active: false },
    ]) assert.equal(residentActionCue(actor(changes), residents), null);
  }
});

testCase('Feed labels show an attempt, not a food, water or nursing result', () => {
  const directive = {
    active: true, kind: 'Parenting', phase: 'Interacting', parentingAction: 'Feed',
    targetResidentId: 'b', contextActionToken: '14879',
  };
  const actor = changes => resident({ activityLabel: 'Idle', presentation: { ...directive, ...changes } });
  assert.equal(residentStatusText(actor(), residents), '하린 돌봄 시도 중');
  assert.equal(residentStatusText(actor({ contextActionToken: '25535' }), residents), '하린 돌봄 시도 중');
  assert.equal(residentStatusText(actor({ phase: 'Moving' }), residents), '하린을 돌보러 이동 중');
  assert.equal(residentActionCue(actor(), residents, true)?.text, '하린을 돌보러 이동 중');
  assert.equal(residentStatusText(actor({ targetResidentId: '30' }), residents), '아이 돌봄 시도 중');
  assert.equal(residentStatusText(actor({ phase: 'Moving', targetResidentId: '30' }), residents), '아이를 돌보러 이동 중');
  assert.equal(residentActionCue(actor({ active: false, contextActionToken: '0' }), residents), null);
  assert.equal(residentActionCue(actor({ phase: 'Idle', contextActionToken: '0' }), residents), null);
});

testCase('settled technique craft receipts do not read as ongoing fabrication', () => {
  // Exact post-execution receipt from Core's civilizationActive read model
  // (Simulation.cpp) for a technique recipe (Civilization.h reproduceTechnique).
  const digging = { active: true, kind: 'Civilization', phase: 'Interacting',
    civilizationIntent: 'Craft', civilizationTechnique: 'DiggingStick',
    civilizationItem: 'DiggingStick', civilizationMaterial: 'Wood', civilizationQuantity: 1,
    civilizationStorage: '0', civilizationResourceNode: '0',
    contextActionToken: '0', durationTicks: 0, issuedMinute: 1918,
    hasTargetGrid: false, targetGridX: 0, targetGridY: 0, sanitationSiteId: '0' };
  const actor = (presentation, extra = {}) => resident({ id: '4', alive: true, hasPosition: true,
    gridX: 1, gridY: 2, activityLabel: 'Craft', presentation, ...extra });
  const cue = (presentation, visuallyMoving = false, extra = {}) =>
    residentActionCue(actor(presentation, extra), [], visuallyMoving);
  assert.equal(cue(digging), null);
  assert.equal(cue(digging, true), null);
  assert.equal(residentStatusText(actor(digging), []), '굴착 막대 1개 제작 완료');
  assert.doesNotMatch(residentStatusText(actor(digging), []), /진행 중|이동 중/u);

  // A settled facility craft carries a technique without a produced item.
  const fuel = { ...digging, civilizationTechnique: 'FireMaking', civilizationItem: 'RawMaterial',
    civilizationMaterial: 'Wood', civilizationQuantity: 2, facilityAction: 'Fuel',
    facilityId: '11', facilityKind: 'FirePit', hasTargetGrid: true, targetGridX: 10, targetGridY: 20 };
  assert.equal(cue(fuel), null);
  assert.equal(residentStatusText(actor(fuel), []), '제작 완료');
  const work = { ...digging, civilizationTechnique: 'Cultivation', civilizationItem: 'RawMaterial',
    civilizationMaterial: 'Unknown', civilizationQuantity: 0, facilityAction: 'Work',
    facilityId: '8', facilityKind: 'CultivatedPlot', hasTargetGrid: true, targetGridX: -577, targetGridY: -1023 };
  assert.equal(cue(work), null);
  assert.equal(residentStatusText(actor(work), []), '제작 완료');
  // A zero count is never turned into a produced quantity.
  const emptyCount = { ...digging, civilizationQuantity: 0 };
  assert.equal(cue(emptyCount), null);
  assert.equal(residentStatusText(actor(emptyCount), []), '제작 완료');
  const bronze = { ...digging, civilizationTechnique: 'BronzeAlloying', civilizationItem: 'RawMaterial',
    civilizationMaterial: 'Bronze', civilizationQuantity: 3 };
  assert.equal(cue(bronze), null);
  assert.equal(residentStatusText(actor(bronze), []), '제작 완료');

  // A receipt needs the Core-issued minute; shapes without one keep their
  // existing pending treatment.
  for (const issuedMinute of [-1, NaN, 1.5, undefined]) {
    assert.equal(cue({ ...digging, issuedMinute })?.text, '제작 · 나무 · 진행 중');
    assert.equal(residentStatusText(actor({ ...digging, issuedMinute }), []), '제작 · 나무 · 진행 중');
  }
  // Technique-less and pending shapes are not settled receipts.
  for (const civilizationTechnique of ['None', 'Unknown', '', undefined]) {
    assert.equal(cue({ ...digging, civilizationTechnique })?.text, '제작 · 나무 · 진행 중');
  }
  assert.equal(cue({ ...digging, contextActionToken: '57', durationTicks: 4 })?.text, '제작 · 나무 · 진행 중');
  assert.equal(cue({ ...digging, contextActionToken: '57', durationTicks: 4, phase: 'Moving' })?.text,
    '제작 · 나무 · 이동 중');
  assert.equal(cue({ ...digging, durationTicks: 4 })?.text, '제작 · 나무 · 진행 중');
  assert.equal(cue(digging, false, { alive: false })?.text, '제작 · 나무 · 진행 중');
  assert.equal(residentStatusText(actor(digging, { alive: false }), []), '제작 · 나무 · 진행 중');
  const resting = actor({ ...digging, active: false, phase: 'Idle' }, { activityLabel: 'Idle' });
  assert.equal(residentActionCue(resting, []), null);
  assert.equal(residentStatusText(resting, []), '대기');
});
