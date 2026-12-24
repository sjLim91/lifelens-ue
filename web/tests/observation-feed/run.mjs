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

const {
  deriveObservationEvents,
  mergeObservationEvents,
} = load(resolve(
  import.meta.dirname,
  '../../src/state/observation-feed.ts',
));

const { formatLocationText } = load(resolve(
  import.meta.dirname,
  '../../src/localization/korean.ts',
));

const world = (minute, majorLifeEvents = 0, worldSeed = '42') => ({
  worldSeed,
  minute,
  majorLifeEvents,
});

const resident = (extra = {}) => ({
  id: 'a',
  name: '민재',
  activityKind: 'Idle',
  activityLabel: '쉬는 중',
  relationships: [],
  memories: [],
  family: {
    hasActivePartner: false,
    expectingChild: false,
    children: [],
  },
  ...extra,
});

let passed = 0;
function testCase(name, run) {
  run();
  passed += 1;
  console.log('PASS ' + name);
}

testCase('first frame and world switch never fabricate observations', () => {
  assert.deepEqual(
    deriveObservationEvents({}, [], world(10), [resident()]),
    [],
  );
  assert.deepEqual(
    deriveObservationEvents(
      world(10, 0, 'one'),
      [resident()],
      world(11, 0, 'two'),
      [resident({ activityKind: 'Social', activityLabel: '대화' })],
    ),
    [],
  );
});

testCase('real activity transition with a target becomes an observation', () => {
  const events = deriveObservationEvents(
    world(10),
    [resident()],
    world(11),
    [resident({
      activityKind: 'Social',
      activityLabel: '대화',
      activityTargetId: 'b',
      activityTargetName: '하린',
    })],
  );
  assert.equal(events.length, 1);
  assert.equal(events[0].kind, 'activity');
  assert.match(events[0].summary, /민재.*대화.*하린/);
});

testCase('need-driven physical milestones expose cause, travel and interaction', () => {
  const moving = deriveObservationEvents(
    world(20),
    [resident({
      activityKind: 'Physical',
      activityLabel: 'Drink',
      physicalGoal: 'Drink',
      needs: { thirst: 0.88 },
      presentation: {
        active: false,
      },
    })],
    world(21),
    [resident({
      activityKind: 'Physical',
      activityLabel: 'Drink',
      physicalGoal: 'Drink',
      needs: { thirst: 0.89 },
      presentation: {
        active: true,
        kind: 'Physical',
        phase: 'Moving',
        physicalGoal: 'Drink',
        directNaturalWaterSource: true,
        hasTargetGrid: true,
        targetGridX: 12,
        targetGridY: 8,
      },
    })],
  );

  assert.equal(moving.length, 1);
  assert.match(moving[0].summary, /민재.*갈증.*물가.*이동/);
  assert.match(moving[0].detail, /갈증 89%/);
  assert.match(moving[0].detail, /자연수 직접 사용/);
  assert.equal(moving[0].focusGridX, 12);
  assert.equal(moving[0].focusGridY, 8);
  assert.equal(moving[0].importance, 'high');

  const interacting = deriveObservationEvents(
    world(21),
    [resident({
      activityKind: 'Physical',
      activityLabel: 'Drink',
      physicalGoal: 'Drink',
      needs: { thirst: 0.89 },
      presentation: {
        active: true,
        kind: 'Physical',
        phase: 'Moving',
        physicalGoal: 'Drink',
        directNaturalWaterSource: true,
        hasTargetGrid: true,
        targetGridX: 12,
        targetGridY: 8,
      },
    })],
    world(22),
    [resident({
      activityKind: 'Physical',
      activityLabel: 'Drink',
      physicalGoal: 'Drink',
      needs: { thirst: 0.89 },
      presentation: {
        active: true,
        kind: 'Physical',
        phase: 'Interacting',
        physicalGoal: 'Drink',
        directNaturalWaterSource: true,
        hasTargetGrid: true,
        targetGridX: 12,
        targetGridY: 8,
      },
    })],
  );

  assert.equal(interacting.length, 1);
  assert.match(interacting[0].summary, /물가에 도착.*마시기 시작/);
});

testCase('sleep and sanitation milestones stay factual to authoritative target context', () => {
  const sleep = deriveObservationEvents(
    world(30),
    [resident({ presentation: { active: false } })],
    world(31),
    [resident({
      activityKind: 'Physical',
      activityLabel: 'Sleep',
      physicalGoal: 'Sleep',
      needs: { sleep: 0.78 },
      presentation: {
        active: true,
        kind: 'Physical',
        phase: 'Moving',
        physicalGoal: 'Sleep',
        hasTargetGrid: true,
        targetGridX: 4,
        targetGridY: 5,
      },
    })],
  );
  assert.ok(sleep.some(event => /잠자리로 이동/.test(event.summary)));
  assert.ok(sleep.some(event => /피로 78%/.test(event.detail ?? '')));

  const startSleepAt = (sleepContext) => {
    const awake = resident({ presentation: { active: false } });
    const sleeping = resident({
      activityKind: 'Physical', activityLabel: 'Sleep', physicalGoal: 'Sleep',
      gridX: 2, gridY: 3, needs: { sleep: 0.83 },
      presentation: {
        active: true, kind: 'Physical', phase: 'Interacting', physicalGoal: 'Sleep',
        sleepContext, hasTargetGrid: true, targetGridX: 2, targetGridY: 3,
      },
    });
    const event = deriveObservationEvents(world(31), [awake], world(32), [sleeping])
      .find(entry => entry.id.startsWith('physical:'));
    assert.ok(event);
    assert.deepEqual(
      deriveObservationEvents(world(32), [sleeping], world(32), [sleeping]), [],
    );
    return event.summary;
  };
  for (const [context, expected] of [
    ['ExposedEmergency', '민재: 악천후 속 야외에서 임시 취침을 시작함'],
    ['Exposed', '민재: 야외에서 수면을 시작함'],
    ['Protected', '민재: 잠자리에 도착해 수면을 시작함'],
    [undefined, '민재: 수면을 시작함'],
  ]) assert.equal(startSleepAt(context), expected);

  const toilet = deriveObservationEvents(
    world(40),
    [resident({ presentation: { active: false } })],
    world(41),
    [resident({
      activityKind: 'Physical',
      activityLabel: 'UseToilet',
      physicalGoal: 'UseToilet',
      needs: { bladder: 0.71 },
      presentation: {
        active: true,
        kind: 'Physical',
        phase: 'Interacting',
        physicalGoal: 'UseToilet',
        designatedSanitationSite: true,
        sanitationSiteId: '7',
      },
    })],
  );
  assert.ok(toilet.some(event => /위생 장소 이용/.test(event.summary)));
  assert.ok(toilet.some(event => /배뇨 욕구 71%/.test(event.detail ?? '')));
});

testCase('unchanged physical phase does not spam the observation feed', () => {
  const presentation = {
    active: true,
    kind: 'Physical',
    phase: 'Interacting',
    physicalGoal: 'Wash',
    directNaturalWaterSource: false,
  };
  const events = deriveObservationEvents(
    world(50),
    [resident({
      activityKind: 'Physical',
      activityLabel: 'Wash',
      physicalGoal: 'Wash',
      needs: { hygiene: 0.7 },
      presentation,
    })],
    world(51),
    [resident({
      activityKind: 'Physical',
      activityLabel: 'Wash',
      physicalGoal: 'Wash',
      needs: { hygiene: 0.68 },
      presentation: { ...presentation },
    })],
  );
  assert.equal(events.length, 0);
});

testCase('social action milestones expose approach and interaction phases', () => {
  const target = resident({ id: 'b', name: '하린' });
  const moving = deriveObservationEvents(
    world(20),
    [resident({ presentation: { active: false } }), target],
    world(21),
    [resident({
      activityKind: 'Social',
      activityLabel: 'Comfort',
      socialIntent: 'Comfort',
      activityTargetId: 'b',
      activityTargetName: '하린',
      presentation: {
        active: true,
        kind: 'Social',
        phase: 'Moving',
        socialIntent: 'Comfort',
        targetResidentId: 'b',
        contextActionToken: '501',
      },
    }), target],
  );

  assert.equal(moving.length, 1);
  assert.match(moving[0].summary, /민재.*하린.*위로하러 이동/);
  assert.equal(moving[0].targetResidentId, 'b');

  const interacting = deriveObservationEvents(
    world(21),
    [resident({
      activityKind: 'Social',
      activityLabel: 'Comfort',
      socialIntent: 'Comfort',
      activityTargetId: 'b',
      activityTargetName: '하린',
      presentation: {
        active: true,
        kind: 'Social',
        phase: 'Moving',
        socialIntent: 'Comfort',
        targetResidentId: 'b',
        contextActionToken: '501',
      },
    }), target],
    world(22),
    [resident({
      activityKind: 'Social',
      activityLabel: 'Comfort',
      socialIntent: 'Comfort',
      activityTargetId: 'b',
      activityTargetName: '하린',
      presentation: {
        active: true,
        kind: 'Social',
        phase: 'Interacting',
        socialIntent: 'Comfort',
        targetResidentId: 'b',
        contextActionToken: '501',
      },
    }), target],
  );

  assert.equal(interacting.length, 1);
  assert.match(interacting[0].summary, /민재.*하린.*위로하는 중/);
});

testCase('teaching and parenting milestones name the real target and action', () => {
  const target = resident({ id: 'b', name: '하린' });
  const teaching = deriveObservationEvents(
    world(30),
    [resident({ presentation: { active: false } }), target],
    world(31),
    [resident({
      presentation: {
        active: true,
        kind: 'KnowledgeTeaching',
        phase: 'Interacting',
        targetResidentId: 'b',
        knowledgeTeachingTechnique: 'FireMaking',
        contextActionToken: '601',
      },
    }), target],
  );
  assert.ok(teaching.some(event => /하린.*불 피우기.*가르치는 중/.test(event.summary)));

  const parenting = deriveObservationEvents(
    world(40),
    [resident({ presentation: { active: false } }), target],
    world(41),
    [resident({
      presentation: {
        active: true,
        kind: 'Parenting',
        phase: 'Interacting',
        targetResidentId: 'b',
        parentingAction: 'Comfort',
        contextActionToken: '602',
      },
    }), target],
  );
  assert.ok(parenting.some(event => /하린.*달래기.*진행 중/.test(event.summary)));
});

testCase('pending approach is an attempt and only a Core event reports the outcome', () => {
  const target = resident({ id: 'b', name: '하린' });
  const idle = resident({ presentation: { active: false } });
  const pending = resident({ presentation: { active: true, kind: 'Social',
    phase: 'Interacting', socialIntent: 'Approach', targetResidentId: 'b', contextActionToken: '13' } });
  const empty = { available: true, events: [] };
  const before = deriveObservationEvents(world(535), [idle, target], world(536), [pending, target], empty, empty);
  assert.deepEqual(before.filter(event => event.id.startsWith('social-action')).map(event => event.summary),
    ['민재: 하린과 교류를 시도하는 중']);
  assert.ok(!before.some(event => /좋은 상호작용을 나눔/.test(event.summary)));
  const receipt = { available: true, events: [{
    sequence: '2', actorId: 'a', targetId: 'b', type: 'PositiveInteraction',
    intensity: 0.42, importance: 0.42, minute: 536, where: 'simulation',
    presentationLevel: 'Everyday', successful: true,
  }] };
  const after = deriveObservationEvents(world(536), [pending, target], world(537), [idle, target], empty, receipt);
  assert.equal(after.filter(event => /좋은 상호작용을 나눔/.test(event.summary)).length, 1);
  assert.ok(!after.some(event => event.id.startsWith('social-action')));
});

testCase('a real sanitation return is not a new care or site use in the feed', () => {
  const target = resident({ id: 'b', name: '하린' });
  const assisted = { active: true, kind: 'Parenting', phase: 'Interacting',
    parentingAction: 'ToiletAssist', targetResidentId: 'b', contextActionToken: '602',
    hasTargetGrid: true, targetGridX: 15, targetGridY: 7 };
  const returning = { ...assisted, phase: 'Moving', dependentEscortReturning: true, targetGridX: 11 };
  const kept = () => [resident({ presentation: returning }), target];
  const result = deriveObservationEvents(world(40), [resident({ presentation: assisted }), target],
    world(41), kept()).filter(event => event.id.startsWith('social-action'));
  assert.equal(result.length, 1);
  assert.match(result[0].summary, /하린과 함께 돌아가는 중/);
  assert.doesNotMatch(result[0].summary, /용변|돌보러/);
  assert.equal(deriveObservationEvents(world(41), kept(), world(42), kept())
    .filter(event => event.id.startsWith('social-action')).length, 0);
});

testCase('unchanged social phase does not spam and exact social outcome wins', () => {
  const target = resident({ id: 'b', name: '하린' });
  const presentation = {
    active: true,
    kind: 'Social',
    phase: 'Interacting',
    socialIntent: 'Repair',
    targetResidentId: 'b',
    contextActionToken: '701',
  };
  const unchanged = deriveObservationEvents(
    world(50),
    [resident({
      activityKind: 'Social',
      activityLabel: 'Repair',
      presentation,
    }), target],
    world(51),
    [resident({
      activityKind: 'Social',
      activityLabel: 'Repair',
      presentation: { ...presentation },
    }), target],
  );
  assert.equal(unchanged.length, 0);

  const exact = deriveObservationEvents(
    world(51),
    [resident({ presentation: { active: false } }), target],
    world(52),
    [resident({
      activityKind: 'Social',
      activityLabel: 'Comfort',
      presentation: {
        active: true,
        kind: 'Social',
        phase: 'Interacting',
        socialIntent: 'Comfort',
        targetResidentId: 'b',
        contextActionToken: '702',
      },
    }), target],
    { available: true, events: [] },
    {
      available: true,
      events: [{
        sequence: '100',
        actorId: 'a',
        targetId: 'b',
        type: 'Comfort',
        intensity: 0.8,
        importance: 0.7,
        minute: 52,
        where: '',
        presentationLevel: 'Meaningful',
        successful: true,
      }],
    },
  );
  assert.equal(exact.filter(event => event.kind === 'social').length, 1);
  assert.equal(exact.filter(event => event.id.startsWith('social-action:')).length, 0);
});

testCase('authoritative resource exploration start becomes an observation', () => {
  const events = deriveObservationEvents(
    world(11),
    [resident({
      presentation: {
        active: false,
      },
    })],
    world(12),
    [resident({
      presentation: {
        active: true,
        kind: 'Civilization',
        phase: 'Moving',
        civilizationIntent: 'Explore',
        civilizationMaterial: 'Water',
        issuedMinute: 12,
        contextActionToken: '91',
        hasTargetGrid: true,
        targetGridX: 32,
        targetGridY: -16,
      },
    })],
  );

  const exploration = events.find(event => event.id === 'civilization:explore:a:91');
  assert.ok(exploration);
  assert.equal(exploration.kind, 'civilization');
  assert.equal(exploration.summary, '민재: 물 자원 탐색 시작');
  assert.equal(exploration.detail, '탐색 목표 좌표 32, -16');
  assert.equal(exploration.importance, 'medium');
});

testCase('Core Explore receipt is not a second start; new and legacy starts remain observable', () => {
  const moving = {
    active: true,
    kind: 'Civilization',
    phase: 'Moving',
    civilizationIntent: 'Explore',
    civilizationMaterial: 'Flint',
    issuedMinute: 480,
    contextActionToken: '1',
    hasTargetGrid: true,
    targetGridX: 254,
    targetGridY: 254,
  };
  const receipt = {
    ...moving,
    phase: 'Interacting',
    issuedMinute: 544,
    contextActionToken: '0',
  };
  const at = minute => world(minute, 0, '4242442');
  const actor = presentation => resident({ id: '1', presentation });
  const exploreIds = (minute, before, nextMinute, next) => deriveObservationEvents(
    at(minute), [actor(before)], at(nextMinute), [actor(next)],
  ).filter(event => event.id.startsWith('civilization:explore:')).map(event => event.id);

  // Exact Core fixture: a successful receipt follows arrival by the same resident.
  assert.deepEqual(exploreIds(544, moving, 545, receipt), []);
  assert.deepEqual(exploreIds(544, { active: false }, 545, receipt), []);
  assert.deepEqual(exploreIds(544, moving, 545, { ...moving, phase: 'Interacting' }), []);
  assert.deepEqual(
    exploreIds(545, receipt, 546, { ...moving, issuedMinute: 546, contextActionToken: '2' }),
    ['civilization:explore:1:2'],
  );
  assert.deepEqual(
    exploreIds(544, { active: false }, 545, { ...receipt, contextActionToken: undefined }),
    ['civilization:explore:1:544'],
  );
});

testCase('unchanged exploration context does not spam the observation feed', () => {
  const presentation = {
    active: true,
    kind: 'Civilization',
    phase: 'Moving',
    civilizationIntent: 'Explore',
    civilizationMaterial: 'Wood',
    issuedMinute: 14,
    contextActionToken: '92',
    hasTargetGrid: true,
    targetGridX: 64,
    targetGridY: 0,
  };
  const events = deriveObservationEvents(
    world(14),
    [resident({ presentation })],
    world(15),
    [resident({ presentation: { ...presentation } })],
  );
  assert.equal(events.filter(event => event.id.startsWith('civilization:explore:')).length, 0);
});

testCase('settlement logistics milestones expose retrieve and material delivery', () => {
  const retrieve = deriveObservationEvents(
    world(20),
    [resident({ presentation: { active: false } })],
    world(21),
    [resident({
      presentation: {
        active: true,
        kind: 'Civilization',
        phase: 'Moving',
        civilizationIntent: 'Retrieve',
        civilizationMaterial: 'Wood',
        civilizationQuantity: 2,
        civilizationStorage: '11',
        contextActionToken: '801',
        hasTargetGrid: true,
        targetGridX: 4,
        targetGridY: 2,
      },
    })],
  );
  const retrieveEvent = retrieve.find(
    event => event.id.startsWith('civilization-logistics:'),
  );
  assert.ok(retrieveEvent);
  assert.match(retrieveEvent.summary, /공동 저장소.*나무를.*가져오러/);
  assert.match(retrieveEvent.detail, /수량 2/);
  assert.equal(retrieveEvent.focusGridX, 4);
  assert.equal(retrieveEvent.focusGridY, 2);

  const delivery = deriveObservationEvents(
    world(21),
    [resident({ presentation: { active: false } })],
    world(22),
    [resident({
      presentation: {
        active: true,
        kind: 'Civilization',
        phase: 'Moving',
        civilizationIntent: 'Craft',
        civilizationMaterial: 'Wood',
        civilizationQuantity: 1,
        facilityAction: 'DeliverMaterial',
        facilityId: '91',
        facilityKind: 'SleepingPlace',
        contextActionToken: '802',
        hasTargetGrid: true,
        targetGridX: 8,
        targetGridY: 3,
      },
    })],
  );
  const deliveryEvent = delivery.find(
    event => event.id.startsWith('civilization-logistics:'),
  );
  assert.ok(deliveryEvent);
  assert.match(deliveryEvent.summary, /나무 자재.*잠자리.*운반 중/);
  assert.equal(deliveryEvent.importance, 'medium');
});

testCase('actual settled common storage receipt is not narrated as a live action', () => {
  // Public natural Core seed 12345: actor #2, m15336->15337 stores 4 PlantFood,
  // positive action #601 becomes actual tokenless last result, stock 0->4.
  const sample = presentation => resident({id:'2',name:'건우',presentation});
  const moving = {active:true,kind:'Civilization',phase:'Moving',civilizationIntent:'Store',
    civilizationMaterial:'PlantFood',civilizationQuantity:4,civilizationStorage:'1',
    contextActionToken:'601',durationTicks:3,issuedMinute:15285,
    hasTargetGrid:true,targetGridX:-768,targetGridY:-549};
  const receipt = {...moving,phase:'Interacting',contextActionToken:'0',durationTicks:0,issuedMinute:15336};
  const flow = (a,b,start=15336,finish=15337) => deriveObservationEvents(
    world(start,0,'12345'),[sample(a)],world(finish,0,'12345'),[sample(b)],
  ).filter(event => event.id.startsWith('civilization-logistics:'));
  const completed = flow(moving,receipt);
  assert.equal(completed.length,1);
  assert.equal(completed[0].minute,15336);
  assert.match(completed[0].summary,/식물성 먹거리를 보관함$/);
  assert.equal(completed[0].focusGridX,-768);
  assert.equal(completed[0].focusGridY,-549);
  assert.deepEqual(flow(receipt,receipt,15337,15338),[]);
  const later = flow(receipt,{...receipt,issuedMinute:15338},15338,15339);
  assert.equal(later.length,1,'distinct Core receipt survives when intermediate rows were not seen');
  assert.equal(later[0].minute,15338);
  assert.notEqual(later[0].id,completed[0].id);
  const parallel = flow({active:false},receipt,15338,15339);
  assert.equal(mergeObservationEvents(parallel,completed).length,1,'same Core receipt remains the same event');
  assert.match(flow({active:false},moving,15285,15286)[0].summary,/보관하러 이동 중$/);
  assert.match(flow(moving,{...receipt,contextActionToken:undefined})[0].summary,/보관하는 중$/);
  assert.deepEqual(flow(moving,{active:false}),[]);
  for (const invalid of [{phase:'Moving'}, {durationTicks:1}, {civilizationQuantity:0},
    {civilizationMaterial:'Unknown'}, {civilizationMaterial:'Unobtanium'},
    {civilizationStorage:'0'}, {civilizationStorage:'invalid'},
    {civilizationStorage:'18446744073709551616'}, {issuedMinute:15338}]) {
    assert.deepEqual(flow(moving,{...receipt,...invalid}),[]);
  }
});

testCase('settlement repair milestone is factual and unchanged phase does not spam', () => {
  const presentation = {
    active: true,
    kind: 'Civilization',
    phase: 'Interacting',
    civilizationIntent: 'Craft',
    civilizationMaterial: 'Wood',
    civilizationQuantity: 1,
    facilityAction: 'Repair',
    facilityId: '92',
    facilityKind: 'WorkSurface',
    contextActionToken: '803',
    hasTargetGrid: true,
    targetGridX: 10,
    targetGridY: 7,
  };
  const first = deriveObservationEvents(
    world(30),
    [resident({ presentation: { active: false } })],
    world(31),
    [resident({ presentation })],
  );
  const repair = first.find(
    event => event.id.startsWith('civilization-logistics:'),
  );
  assert.ok(repair);
  assert.match(repair.summary, /작업대.*수리·복구 작업 중/);

  const unchanged = deriveObservationEvents(
    world(31),
    [resident({ presentation })],
    world(32),
    [resident({ presentation: { ...presentation } })],
  );
  assert.equal(
    unchanged.filter(
      event => event.id.startsWith('civilization-logistics:'),
    ).length,
    0,
  );
});

testCase('resource-node memory location preserves valid uint64 IDs without translation errors', () => {
  const errors = [];
  const originalError = console.error;
  console.error = (...args) => errors.push(args.join(' '));
  try {
    const event = deriveObservationEvents(
      world(1433), [resident()],
      world(1434), [resident({ memories: [{
        minute: 1433, source: 'DirectWitness', importance: 0.65,
        who: '1', sourceCharacter: '2', what: '자원 가용성 [v1] 98002 / 목재',
        where: 'resource-node:98002',
      }] })],
    ).find(candidate => candidate.kind === 'memory');
    assert.ok(event);
    assert.equal(event.detail, '자원 가용성 [v1] 98002 / 목재 · 자원 지점 #98002');
    assert.equal(formatLocationText('resource-node:1'), '자원 지점 #1');
    assert.equal(formatLocationText('resource-node:18446744073709551615'), '자원 지점 #18446744073709551615');
    assert.deepEqual(errors, []);
  } finally {
    console.error = originalError;
  }
});

testCase('resource-node locations do not reclassify invalid IDs or existing location schemes', () => {
  const errors = [];
  const originalError = console.error;
  console.error = (...args) => errors.push(args.join(' '));
  try {
    const invalid = [
      'resource-node:0', 'resource-node:-7', 'resource-node:018', 'resource-node:',
      'resource-node:18446744073709551616', 'resource-node:1.5', 'resource-node:1x',
    ];
    for (const label of invalid) {
      assert.equal(formatLocationText(label), '장소 정보 확인 중');
    }
    assert.deepEqual(errors, invalid.map(label => '[LifeLens 한글 UI] 번역 등록 누락: 장소:' + label));
    assert.equal(formatLocationText('personal-goal-token:5'), '실제 행동 #5');
    assert.equal(formatLocationText('grid(-18,4)'), '좌표 -18, 4');
    assert.equal(formatLocationText('home'), '거주지');
    assert.equal(formatLocationText('시냇가'), '시냇가');
    assert.equal(formatLocationText(undefined), '');
  } finally {
    console.error = originalError;
  }
});

testCase('important newly reported memory becomes an observation', () => {
  const events = deriveObservationEvents(
    world(10),
    [resident()],
    world(12),
    [resident({
      memories: [{
        minute: 12,
        what: '하린이 물을 찾는 모습을 봄',
        where: '강가',
        importance: 0.8,
        source: 'DirectWitness',
        emotionIntensity: 0.5,
      }],
    })],
  );
  assert.equal(events[0].kind, 'memory');
  assert.match(events[0].detail, /강가/);
});

testCase('relationship feed ignores noise and reports meaningful deltas', () => {
  const baseRelation = {
    targetId: 'b',
    targetName: '하린',
    trust: 0.4,
    socialBond: 0.3,
    conflict: 0.1,
    romancePotential: 0.1,
  };
  const quiet = deriveObservationEvents(
    world(10),
    [resident({ relationships: [baseRelation] })],
    world(11),
    [resident({ relationships: [{ ...baseRelation, trust: 0.47 }] })],
  );
  assert.equal(
    quiet.filter(event => event.kind === 'relationship').length,
    0,
  );

  const meaningful = deriveObservationEvents(
    world(10),
    [resident({ relationships: [baseRelation] })],
    world(12),
    [resident({ relationships: [{ ...baseRelation, trust: 0.61 }] })],
  );
  const relation = meaningful.find(event => event.kind === 'relationship');
  assert.ok(relation);
  assert.match(relation.summary, /신뢰/);
  assert.equal(relation.detail, '40% → 61%');
});

testCase('family and major life changes are high-priority factual cues', () => {
  const next = resident({
    family: {
      hasActivePartner: false,
      expectingChild: true,
      pregnancyPartnerName: '하린',
      children: [],
    },
  });
  const events = deriveObservationEvents(
    world(20, 2),
    [resident()],
    world(21, 3),
    [next],
  );
  assert.ok(events.some(event => event.kind === 'life'));
  assert.ok(events.some(event => event.kind === 'family'));
  assert.ok(events.every(event => event.importance === 'high'));
});

testCase('merge de-duplicates repeated snapshots and bounds history', () => {
  const incoming = Array.from({ length: 8 }, (_, index) => ({
    id: 'event-' + index,
    kind: 'activity',
    minute: index,
    summary: 'event ' + index,
    importance: 'low',
  }));
  const existing = [
    incoming[0],
    {
      id: 'old',
      kind: 'life',
      minute: 0,
      summary: 'old',
      importance: 'high',
    },
  ];
  const merged = mergeObservationEvents(incoming, existing, 5);
  assert.equal(merged.length, 5);
  assert.equal(new Set(merged.map(event => event.id)).size, 5);
  assert.equal(merged[0].id, 'event-0');
});

testCase('exact social outcome shows the Core directional relationship delta', () => {
  const actorBefore = resident({
    id: 'a',
    name: '민재',
    relationships: [{
      targetId: 'b',
      targetName: '하린',
      trust: 0.2,
      affection: 0.25,
      comfort: 0.2,
      socialBond: 0.18,
    }],
  });
  const recipientBefore = resident({
    id: 'b',
    name: '하린',
    relationships: [{
      targetId: 'a',
      targetName: '민재',
      trust: 0.4,
      affection: 0.3,
      comfort: 0.25,
      socialBond: 0.31,
      conflict: 0.05,
    }],
  });
  const actorAfter = structuredClone(actorBefore);
  const recipientAfter = resident({
    id: 'b',
    name: '하린',
    hasPosition: true,
    gridX: 33,
    gridY: -2,
    relationships: [{
      targetId: 'a',
      targetName: '민재',
      trust: 0.45,
      affection: 0.36,
      comfort: 0.32,
      socialBond: 0.38,
      conflict: 0.05,
    }],
  });

  const events = deriveObservationEvents(
    world(60),
    [actorBefore, recipientBefore],
    world(61),
    [actorAfter, recipientAfter],
    { available: true, events: [] },
    {
      available: true,
      events: [{
        sequence: '200',
        actorId: 'a',
        targetId: 'b',
        type: 'Comfort',
        intensity: 0.8,
        importance: 0.7,
        minute: 61,
        where: '잠자리 옆',
        presentationLevel: 'Meaningful',
        successful: true,
      }],
    },
  );

  const social = events.find(event => event.id === 'social:sequence:200');
  assert.ok(social);
  assert.match(social.detail, /잠자리 옆/);
  assert.match(social.detail, /하린→민재/);
  assert.match(social.detail, /유대 \+7\.0%p/);
  assert.match(social.detail, /편안함 \+7\.0%p/);
  assert.match(social.detail, /애정 \+6\.0%p/);
  assert.equal(social.focusGridX, 33);
  assert.equal(social.focusGridY, -2);
  assert.doesNotMatch(social.detail, /민재→하린/);
});

testCase('multiple events for one directional pair do not invent per-event deltas', () => {
  const actor = resident({ id: 'a', name: '민재' });
  const beforeTarget = resident({
    id: 'b',
    name: '하린',
    relationships: [{
      targetId: 'a',
      targetName: '민재',
      trust: 0.4,
      affection: 0.3,
      comfort: 0.3,
      socialBond: 0.3,
    }],
  });
  const afterTarget = resident({
    id: 'b',
    name: '하린',
    relationships: [{
      targetId: 'a',
      targetName: '민재',
      trust: 0.5,
      affection: 0.4,
      comfort: 0.4,
      socialBond: 0.42,
    }],
  });
  const events = deriveObservationEvents(
    world(70),
    [actor, beforeTarget],
    world(72),
    [structuredClone(actor), afterTarget],
    { available: true, events: [] },
    {
      available: true,
      events: [{
        sequence: '201',
        actorId: 'a',
        targetId: 'b',
        type: 'Help',
        intensity: 0.7,
        importance: 0.6,
        minute: 71,
        where: '',
        presentationLevel: 'Meaningful',
        successful: true,
      }, {
        sequence: '202',
        actorId: 'a',
        targetId: 'b',
        type: 'Comfort',
        intensity: 0.7,
        importance: 0.6,
        minute: 72,
        where: '',
        presentationLevel: 'Meaningful',
        successful: true,
      }],
    },
  );

  const social = events.filter(event => event.kind === 'social');
  assert.equal(social.length, 2);
  assert.ok(social.every(event => !/하린→민재/.test(event.detail ?? '')));
});

testCase('exact Core social event outranks inferred relationship/activity noise', () => {
  const previous = resident({
    activityKind: 'Idle',
    relationships: [{
      targetId: 'b',
      targetName: '하린',
      trust: 0.4,
      socialBond: 0.3,
      conflict: 0.1,
      romancePotential: 0.1,
    }],
  });
  const next = resident({
    activityKind: 'Social',
    activityLabel: '갈등',
    activityTargetId: 'b',
    activityTargetName: '하린',
    relationships: [{
      targetId: 'b',
      targetName: '하린',
      trust: 0.2,
      socialBond: 0.15,
      conflict: 0.42,
      romancePotential: 0.08,
    }],
  });
  const events = deriveObservationEvents(
    world(30),
    [previous, resident({
      id: 'b',
      name: '하린',
      relationships: [{
        targetId: 'a',
        targetName: '민재',
        trust: 0.4,
        socialBond: 0.3,
        conflict: 0.1,
        romancePotential: 0.1,
      }],
    })],
    world(31),
    [next, resident({
      id: 'b',
      name: '하린',
      relationships: [{
        targetId: 'a',
        targetName: '민재',
        trust: 0.37,
        socialBond: 0.24,
        conflict: 0.18,
        romancePotential: 0.08,
      }],
    })],
    {
      available: true,
      events: [{
        sequence: '4',
        actorId: 'a',
        targetId: 'b',
        type: 'PositiveInteraction',
        intensity: 0.3,
        importance: 0.2,
        minute: 29,
        where: '',
        presentationLevel: 'Everyday',
        successful: true,
      }],
    },
    {
      available: true,
      events: [{
        sequence: '4',
        actorId: 'a',
        targetId: 'b',
        type: 'PositiveInteraction',
        intensity: 0.3,
        importance: 0.2,
        minute: 29,
        where: '',
        presentationLevel: 'Everyday',
        successful: true,
      }, {
        sequence: '5',
        actorId: 'a',
        targetId: 'b',
        type: 'Conflict',
        intensity: 0.8,
        importance: 0.9,
        minute: 31,
        where: '강가',
        presentationLevel: 'Important',
        successful: true,
      }],
    },
  );
  assert.equal(events.filter(event => event.kind === 'social').length, 1);
  assert.equal(events.filter(event => event.kind === 'relationship').length, 0);
  assert.equal(events.filter(event => event.kind === 'activity').length, 0);
  const social = events.find(event => event.kind === 'social');
  assert.match(social.summary, /민재.*하린.*갈등/);
  assert.match(social.detail, /강가/);
  assert.match(social.detail, /하린→민재/);
  assert.match(social.detail, /갈등 \+8\.0%p/);
  assert.equal(social.importance, 'high');
});

testCase('exact life history replaces generic major-life and family inference', () => {
  const previous = resident({
    lifeHistory: [{
      type: 'Birth',
      minute: 0,
      relatedCharacterIds: [],
      value: 0,
    }],
  });
  const next = resident({
    family: {
      hasActivePartner: true,
      partnerId: 'b',
      partnerName: '하린',
      expectingChild: false,
      children: [],
    },
    lifeHistory: [{
      type: 'Birth',
      minute: 0,
      relatedCharacterIds: [],
      value: 0,
    }, {
      type: 'DatingStarted',
      minute: 44,
      relatedCharacterIds: ['b'],
      value: 0,
    }],
  });
  const events = deriveObservationEvents(
    world(43, 1),
    [previous, { ...resident({ id: 'b', name: '하린', lifeHistory: [] }) }],
    world(44, 2),
    [next, { ...resident({ id: 'b', name: '하린', lifeHistory: [] }) }],
  );
  assert.equal(events.filter(event => event.kind === 'life').length, 1);
  assert.equal(events.filter(event => event.kind === 'family').length, 0);
  assert.match(events[0].summary, /민재.*연애/);
  assert.equal(events[0].targetResidentId, 'b');
});

testCase('first exact social payload does not replay old Core history', () => {
  const events = deriveObservationEvents(
    world(50),
    [resident()],
    world(51),
    [resident()],
    { available: false, events: [] },
    {
      available: true,
      events: [{
        sequence: '9',
        actorId: 'a',
        targetId: 'b',
        type: 'Comfort',
        intensity: 0.7,
        importance: 0.6,
        minute: 49,
        where: '',
        presentationLevel: 'Meaningful',
        successful: true,
      }],
    },
  );
  assert.equal(events.filter(event => event.kind === 'social').length, 0);
});

testCase('exact civilization changes become observation events', () => {
  const previousCivilization = {
    available: true,
    minute: 70,
    recentDiscoveries: [{
      factId: 'known',
      technique: 'FireMaking',
      discovererId: 'a',
      discovererName: '민재',
      minute: 65,
      livingKnowerCount: 1,
    }],
    facilities: [{
      id: 'shelter-1',
      kind: 'Shelter',
      state: 'UnderConstruction',
      initiatedBy: 'a',
      lastWorkedBy: 'a',
      startedMinute: 60,
      gridX: 9,
      gridY: 10,
    }],
    resources: [{
      id: 'wood-1',
      material: 'Wood',
      quantity: 3,
      gridX: 4,
      gridY: 8,
    }],
  };
  const nextCivilization = {
    available: true,
    minute: 71,
    recentDiscoveries: [
      ...previousCivilization.recentDiscoveries,
      {
        factId: 'new-tech',
        technique: 'SimpleContainer',
        discovererId: 'a',
        discovererName: '민재',
        minute: 71,
        livingKnowerCount: 2,
      },
    ],
    facilities: [{
      ...previousCivilization.facilities[0],
      state: 'Operational',
      completedMinute: 71,
    }],
    resources: [{
      ...previousCivilization.resources[0],
      quantity: 0,
    }],
  };

  const events = deriveObservationEvents(
    world(70),
    [resident()],
    world(71),
    [resident()],
    undefined,
    undefined,
    previousCivilization,
    nextCivilization,
  );

  assert.equal(events.filter(event => event.kind === 'civilization').length, 2);
  assert.equal(events.filter(event => event.kind === 'facility').length, 1);
  assert.ok(events.some(event => /단순 용기 만들기/.test(event.summary)));
  const facility = events.find(event => event.kind === 'facility');
  const depleted = events.find(event => /고갈/.test(event.summary));
  assert.ok(events.some(event => /완성/.test(event.summary)));
  assert.ok(depleted);
  assert.equal(facility.focusGridX, 9);
  assert.equal(facility.focusGridY, 10);
  assert.equal(depleted.focusGridX, 4);
  assert.equal(depleted.focusGridY, 8);
});

testCase('facility restoration and maintenance are distinct factual results', () => {
  const base = {
    id: 'bed-restore',
    kind: 'SleepingPlace',
    gridX: 12,
    gridY: 4,
    initiatedBy: 'a',
    lastWorkedBy: 'a',
    startedMinute: 20,
    completedMinute: 30,
    constructionWork: 10,
    requiredWork: 10,
    workProgress: 1,
    active: false,
    linkedStorage: '0',
    requiredMaterialUnits: 3,
    deliveredMaterialUnits: 3,
    fuelUnits: 0,
    charcoalUnits: 0,
    oreUnits: 0,
    metalUnits: 0,
    heatLevel: 0,
    lit: false,
    burnMinutesRemaining: 0,
    lastFireMinute: -1,
    cropPlanted: false,
    cropPlantedMinute: -1,
    cropGrowth01: 0,
    cropMoisture01: 0,
    cropCare01: 0,
    cropHarvestUnits: 0,
    lastCultivationMinute: -1,
    requirements: [],
  };

  const restored = deriveObservationEvents(
    world(90),
    [resident()],
    world(91),
    [resident()],
    undefined,
    undefined,
    {
      available: true,
      minute: 90,
      recentDiscoveries: [],
      resources: [],
      facilities: [{
        ...base,
        state: 'Ruined',
        durability: 0,
      }],
    },
    {
      available: true,
      minute: 91,
      recentDiscoveries: [],
      resources: [],
      facilities: [{
        ...base,
        state: 'Operational',
        active: true,
        durability: 0.62,
      }],
    },
  );

  const restoration = restored.find(event => event.kind === 'facility');
  assert.ok(restoration);
  assert.match(restoration.summary, /잠자리.*복구.*다시 사용/);
  assert.equal(restoration.detail, '내구도 0% → 62%');

  const repaired = deriveObservationEvents(
    world(91),
    [resident()],
    world(92),
    [resident()],
    undefined,
    undefined,
    {
      available: true,
      minute: 91,
      recentDiscoveries: [],
      resources: [],
      facilities: [{
        ...base,
        state: 'Operational',
        active: true,
        durability: 0.48,
      }],
    },
    {
      available: true,
      minute: 92,
      recentDiscoveries: [],
      resources: [],
      facilities: [{
        ...base,
        state: 'Operational',
        active: true,
        durability: 0.71,
      }],
    },
  );

  const maintenance = repaired.find(event => event.kind === 'facility');
  assert.ok(maintenance);
  assert.match(maintenance.summary, /잠자리 내구도가 회복됨/);
  assert.equal(maintenance.detail, '48% → 71%');
  assert.equal(maintenance.importance, 'medium');
});

testCase('exact sanitation changes become observation events', () => {
  const previousObjects = {
    available: true,
    smartObjects: [],
    sanitationSites: [{
      id: 'san-1',
      kind: 'DesignatedArea',
      gridX: 2,
      gridY: 3,
      establishedBy: 'a',
      establishedMinute: 50,
      active: true,
      useCount: 2,
      improvementWork: 0,
      improvedBy: '',
      improvedMinute: 0,
    }],
  };
  const nextObjects = {
    available: true,
    smartObjects: [],
    sanitationSites: [{
      ...previousObjects.sanitationSites[0],
      useCount: 5,
      improvementWork: 1,
      improvedBy: 'a',
      improvedMinute: 72,
    }, {
      id: 'san-2',
      kind: 'DugPit',
      gridX: 6,
      gridY: 7,
      establishedBy: 'a',
      establishedMinute: 72,
      active: true,
      useCount: 0,
      improvementWork: 0,
      improvedBy: '',
      improvedMinute: 0,
    }],
  };

  const events = deriveObservationEvents(
    world(71),
    [resident()],
    world(72),
    [resident()],
    undefined,
    undefined,
    undefined,
    undefined,
    previousObjects,
    nextObjects,
  );

  assert.equal(events.filter(event => event.kind === 'sanitation').length, 2);
  const improved = events.find(event => /개선/.test(event.summary));
  const pit = events.find(event => /구덩이/.test(event.summary));
  assert.ok(improved);
  assert.ok(pit);
  assert.equal(improved.focusGridX, 2);
  assert.equal(improved.focusGridY, 3);
  assert.equal(pit.focusGridX, 6);
  assert.equal(pit.focusGridY, 7);
});

testCase('first heavy authority payload does not replay old world activity', () => {
  const events = deriveObservationEvents(
    world(80),
    [resident()],
    world(81),
    [resident()],
    undefined,
    undefined,
    { available: false, recentDiscoveries: [], facilities: [], resources: [] },
    {
      available: true,
      minute: 81,
      recentDiscoveries: [{
        factId: 'old-tech',
        technique: 'FireMaking',
        discovererId: 'a',
        discovererName: '민재',
        minute: 40,
        livingKnowerCount: 4,
      }],
      facilities: [{
        id: 'old-shelter',
        kind: 'Shelter',
        state: 'Operational',
        initiatedBy: 'a',
        lastWorkedBy: 'a',
        startedMinute: 20,
      }],
      resources: [],
    },
    { available: false, smartObjects: [], sanitationSites: [] },
    {
      available: true,
      smartObjects: [],
      sanitationSites: [{
        id: 'old-san',
        kind: 'DugPit',
        gridX: 1,
        gridY: 1,
        establishedBy: 'a',
        establishedMinute: 30,
        active: true,
        useCount: 3,
        improvementWork: 1,
        improvedBy: 'a',
        improvedMinute: 35,
      }],
    },
  );

  assert.equal(events.filter(event => (
    event.kind === 'civilization'
    || event.kind === 'facility'
    || event.kind === 'sanitation'
  )).length, 0);
});

testCase('record names and particles use Korean while Core identity and history stay exact', () => {
  const residents = [
    resident({id: '1', name: 'Doyun'}),
    resident({id: '2', name: 'Siwoo'}),
    resident({id: '3', name: 'Yerin'}),
    resident({id: '4', name: 'Jia2'}),
  ];
  const socialEvent = {
    sequence: '6', actorId: '1', targetId: '2', type: 'PositiveInteraction',
    minute: 501, intensity: 0.3, importance: 0.2, presentationLevel: 'Everyday', successful: true,
  };
  const discovery = {
    factId: 'recorded-vessel', discovererId: '3', discovererName: 'Yerin',
    minute: 501, technique: 'SimpleContainer', livingKnowerCount: 2,
  };
  const previousSocial = { available: true, events: [] };
  const social = { available: true, events: [socialEvent] };
  const previousWorld = { available: true, minute: 500, recentDiscoveries: [], facilities: [], resources: [] };
  const nextWorld = { ...previousWorld, minute: 501, recentDiscoveries: [discovery] };
  const originals = JSON.stringify([residents, social, nextWorld]);
  const events = deriveObservationEvents(world(500), residents, world(501), residents,
    previousSocial, social, previousWorld, nextWorld);
  const contact = events.find(event => event.id === 'social:sequence:6');
  const technology = events.find(event => event.id === 'civilization:discovery:recorded-vessel');
  assert.equal(contact.summary, '도윤과 시우가 좋은 상호작용을 나눔');
  assert.equal(contact.residentName, '도윤');
  assert.equal(contact.residentId, '1');
  assert.equal(contact.targetResidentId, '2');
  assert.equal(technology.summary, '예린이 단순 용기 만들기 지식을 발견함');
  assert.equal(technology.residentId, '3');
  assert.equal(technology.minute, 501);
  assert.equal(JSON.stringify([residents, social, nextWorld]), originals);
  assert.deepEqual(deriveObservationEvents(world(501), residents, world(502), residents,
    social, social, nextWorld, nextWorld), []);
});

testCase('ordinary record actions share the localized display name, not the stable ID', () => {
  const a=resident({ id: '1', name: 'Doyun2' });
  const b=resident({ id: '2', name: 'Jia' });
  const changed={ ...a, activityKind:'Social', activityLabel:'대화 중', activityTargetId:'2', activityTargetName:'Jia' };
  const events=deriveObservationEvents(world(500), [a,b], world(501), [changed,b]);
  assert.ok(events.some(e => e.residentName==='도윤2' && e.residentId==='1' &&
    e.summary.includes('지아') && !e.summary.includes('Jia')));
  assert.equal(a.name, 'Doyun2');
});

const { firstLookCue, journalRows } = load(resolve(
  import.meta.dirname,
  '../../src/ui/first-look-cue.ts',
));
const recorded = (id, minute, summary = '실제 사건') => Object.freeze({id, minute, summary});
testCase('field preview uses only recent real observation IDs and deterministic time ordering', () => {
  const chosen = recorded('facility:state:a', 99);
  const inputs = Object.freeze([
    recorded('social:sequence:future', 101),
    recorded('family:construction', 100),
    recorded('facility:new:stale', -90),
    recorded('civilization:discovery:empty', 100, ''),
    recorded('social:sequence:b', 99),
    chosen,
  ]);
  assert.equal(firstLookCue(inputs, undefined), null);
  assert.equal(firstLookCue(inputs, 100), chosen);
  assert.equal(firstLookCue(inputs, 600), null);
});
testCase('tapped observation leads journal without duplication, stays after eviction, and does not reorder ordinary records', () => {
  const entries = Object.freeze(Array.from({length: 10}, (_, i) => recorded(String(i), i)));
  const selected = entries[9];
  assert.deepEqual(journalRows(entries), entries.slice(0, 8));
  assert.deepEqual(journalRows(entries, selected), [selected, ...entries.slice(0, 7)]);
  assert.deepEqual(journalRows(entries.slice(0, 9), selected), [selected, ...entries.slice(0, 7)]);
  assert.deepEqual(journalRows(entries, entries[2]), [
    entries[2], ...entries.slice(0, 8).filter((event) => event.id !== entries[2].id),
  ]);
});
testCase('a planned facility is shown as a plan, not construction', () => {
  const base = {available: true, minute: 50, recentDiscoveries: [], facilities: []};
  const events = deriveObservationEvents(
    world(50), [resident()], world(55), [resident()],
    undefined, undefined, base,
    {...base, minute: 55, facilities: [{
      id: 'storage', kind: 'PrimitiveStorage', state: 'Planned',
      initiatedBy: 'a', gridX: 8, gridY: 9, startedMinute: 54,
    }]},
  );
  const cue = firstLookCue(events, 55);
  assert.equal(cue?.id, 'facility:new:storage:54');
  assert.equal(cue?.summary, '원시 저장소 건설 계획이 생김');
  assert.equal(cue?.minute, 54);
  assert.equal(cue?.residentId, 'a');
});
testCase('visible facility transitions describe the exact state in natural Korean', () => {
  const planned = {
    id: 'rest', kind: 'SleepingPlace', state: 'Planned',
    initiatedBy: 'a', gridX: 8, gridY: 9, startedMinute: 54,
  };
  const payload = (minute, state) => ({
    available: true, minute, recentDiscoveries: [], facilities: [{...planned, state}],
  });
  const change = (minute, before, after) => firstLookCue(deriveObservationEvents(
    world(minute - 1), [resident()], world(minute), [resident()],
    undefined, undefined, payload(minute - 1, before), payload(minute, after),
  ), minute);
  const constructing = change(55, 'Planned', 'UnderConstruction');
  assert.equal(constructing?.id, 'facility:state:rest:UnderConstruction:55');
  assert.equal(constructing?.summary, '잠자리 건설이 진행 중임');
  assert.equal(change(56, 'UnderConstruction', 'Operational')?.summary, '잠자리가 완성되어 가동을 시작함');
});
testCase('heat-capable construction completion does not imply ignition', () => {
  const base = { id: 'heat', state: 'UnderConstruction', initiatedBy: 'a', lastWorkedBy: 'a',
    gridX: 8, gridY: 9, startedMinute: 54 };
  const lookup = (kind, next, prior = {}) => deriveObservationEvents(
    world(17936), [resident()], world(17937), [resident()], undefined, undefined,
    { available: true, minute: 17936, facilities: [{ ...base, kind, ...prior }] },
    { available: true, minute: 17937, facilities: [{ ...base, kind, state: 'Operational', ...next }] },
  ).find(event => event.id === 'facility:state:heat:Operational:17937');
  const cold = lookup('FirePit', { active: true, lit: false, heatLevel: 0, lastFireMinute: -1 });
  assert.equal(cold?.summary, '화덕이 완공됨');
  assert.equal(cold?.detail, '관측 당시 불이 붙어 있지 않음');
  assert.equal(cold?.focusGridX, 8);
  assert.equal(cold?.residentId, 'a');
  const hot = lookup('Furnace', { active: true, lit: true, lastFireMinute: 17936 });
  assert.match(hot?.summary ?? '', /완공됨$/);
  assert.equal(hot?.detail, '관측 당시 불이 붙어 있음');
  assert.equal(lookup('FirePit', { active: true })?.detail, undefined);
  assert.equal(lookup('FirePit', { active: false, lit: true })?.detail, undefined);
  const restored = lookup('Furnace', { active: true, lit: false, durability: .6 }, { state: 'Ruined', durability: .2 });
  assert.match(restored?.summary ?? '', /복구되어 다시 사용 가능해짐/);
});
testCase('render only confirmed recent Core death; absence or stale action does not establish death', () => {
  const actual = { ...resident(), id: '2', name: 'Hyunwoo', alive: false, deathMinute: 51,
    hasPosition: true, gridX: 542, gridY: 1134,
    presentation: {active: true, kind: 'Physical', physicalGoal: 'Drink', phase: 'Interacting'} };
  const next = [resident()];
  const previous = [resident(), { ...actual, alive: true, deathMinute: undefined }];
  const derive = (explicit, later=world(52)) => deriveObservationEvents(
    world(50), previous, later, next,
    undefined, undefined, undefined, undefined, undefined, undefined, explicit,
  ).filter(event => event.residentId === '2' && event.summary.includes('사망'));
  assert.equal(derive([]).length, 0);
  for (const bad of [{ ...actual, alive: undefined }, { ...actual, alive: true },
    { ...actual, deathMinute: undefined }, { ...actual, deathMinute: 50.5 },
    { ...actual, deathMinute: 53 }]) assert.equal(derive([bad]).length, 0);
  assert.equal(derive([actual], world(52, 0, 'different')).length, 0);
  const fresh = derive([actual]);
  assert.equal(fresh.length, 1);
  assert.equal(fresh[0].summary, '현우가 사망함');
  assert.equal(fresh[0].minute, 51);
  assert.deepEqual([fresh[0].focusGridX, fresh[0].focusGridY], [542, 1134]);
});
console.log(passed + ' observation-feed regression checks passed');
