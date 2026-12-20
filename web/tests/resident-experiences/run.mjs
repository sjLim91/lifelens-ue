import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Buffer } from 'node:buffer';
import ts from 'typescript';

const moduleUrl = source => `data:text/javascript;base64,${Buffer.from(ts.transpileModule(source,{
  compilerOptions:{module:ts.ModuleKind.ES2022,target:ts.ScriptTarget.ES2022},
}).outputText).toString('base64')}`;
const read = path => fs.readFileSync(new URL('../../src/'+path,import.meta.url),'utf8');
const localization = moduleUrl(read('localization/korean.ts'));
const experience = read('ui/resident-experiences.ts').replace('../localization/korean',localization);
const {deriveResidentExperienceHighlights,recentResidentGatherAndMealOutcome,recentResidentArtifactRepairOutcome}=await import(moduleUrl(experience));

const direct=(minute,tags,where='personal experience')=>({
  minute,tags,where,source:'DirectWitness',witnessed:true,
});
const records=[
  direct(200,['action_experience','Sleep','failure']),
  direct(300,['action_experience','Sleep','failure']),
  direct(310,['action_experience','Drink','success']),
  direct(350,['environment','contamination','avoidance'],'grid:10,20'),
  {...direct(400,['environment','contamination'],'grid:20,30'),
    source:'Inferred'},
  direct(500,['unrelated']),
];
const highlights=deriveResidentExperienceHighlights(records,3);
assert.equal(highlights.length,3);
assert.deepEqual(highlights.map(v=>v.minute),[350,310,300]);
assert.equal(highlights[0].location,'grid:10,20');
assert.equal(highlights[2].title,'수면 경험');
assert.equal(highlights[2].detail,'직접 시도에 실패함');
assert.deepEqual(deriveResidentExperienceHighlights(records,1).map(v=>v.minute),[350]);
assert.deepEqual(deriveResidentExperienceHighlights(undefined,3),[]);
assert.deepEqual(deriveResidentExperienceHighlights(records,0),[]);
assert.deepEqual(deriveResidentExperienceHighlights([
  {...direct(900,['action_experience','Eat','success']),witnessed:false},
  {...direct(910,['action_experience','Wash','success']),source:'ToldByOther'},
  direct(930,['action_experience','unknown','success']),
],3),[]);
const gather=(minute,result,id='3')=>({
  ...direct(minute,['action_experience','Civilization:Gather:PlantFood',result]),
  who:id,sourceCharacter:id,
});
const selected=memories=>({id:'3',memories});
assert.equal(recentResidentGatherAndMealOutcome(selected([gather(90,'success'),gather(99,'failure')]),100),'식물성 먹거리 채집 실패');
assert.equal(recentResidentGatherAndMealOutcome(selected([gather(99,'success'),gather(90,'failure')]),100),'식물성 먹거리 채집 완료');
assert.equal(recentResidentGatherAndMealOutcome(selected([gather(99,'success'),gather(99,'failure')]),100),'식물성 먹거리 채집 실패');
assert.equal(recentResidentGatherAndMealOutcome(selected([gather(99,'success','4'),gather(70,'success')]),100),'');
assert.equal(recentResidentGatherAndMealOutcome(selected([]),100),'');
const stone={...gather(99,'success'),tags:['action_experience','Civilization:Gather:Stone','success'],gatheredQuantity:2};
assert.equal(recentResidentGatherAndMealOutcome(selected([stone]),100),'돌 2개 획득');
assert.equal(recentResidentGatherAndMealOutcome(selected([{...stone,gatheredQuantity:-1}]),100),'돌 채집 완료');
assert.equal(recentResidentGatherAndMealOutcome(selected([{...stone,tags:['action_experience','Civilization:Gather:Stone','failure']}]),100),'돌 채집 실패');
// Natural public Core, seed 874213954 and population seed 5901341880753099292:
// resident 4 obtained one PlantFood at minute 518. The observed outcome at
// m519 retains an Interacting-shaped Gather but has no live action token.
const plantGatherPresentation = {
  active: true, kind: 'Civilization', civilizationIntent: 'Gather',
  civilizationMaterial: 'PlantFood', gatherHungerAtSelection: .139696,
};
const plantReceipt = {
  ...gather(518, 'success', '4'), where: 'resource-node:9047969529381477487',
  gatheredQuantity: 1, what: '실제 문명 행동 Civilization:Gather:PlantFood 수행에 성공했다',
};
const completedPlantGather = {
  id: '4', name: '현우', alive: true, lifeStage: 'Adult', activityLabel: 'Idle',
  presentation: { ...plantGatherPresentation, phase: 'Interacting', contextActionToken: '0' },
  memories: [plantReceipt],
};
assert.equal(recentResidentGatherAndMealOutcome(completedPlantGather, 519), '식물성 먹거리 1개 획득');
assert.equal(recentResidentGatherAndMealOutcome({ ...completedPlantGather, memories: [] }, 519), '');
const completedClay = {
  ...completedPlantGather,
  presentation: { ...completedPlantGather.presentation, civilizationMaterial: 'Clay' },
  memories: [{ ...plantReceipt, minute: 492, gatheredQuantity: 3,
    tags: ['action_experience', 'Civilization:Gather:Clay', 'success'] }],
};
assert.equal(recentResidentGatherAndMealOutcome(completedClay, 493), '점토 3개 획득');
const activePlantGather = {
  ...completedPlantGather,
  presentation: { ...plantGatherPresentation, phase: 'Moving', contextActionToken: '8' },
};
const legacyPlantGather = {
  ...activePlantGather, presentation: { ...plantGatherPresentation, phase: 'Moving' },
};
assert.equal(recentResidentGatherAndMealOutcome(activePlantGather, 519), '');
assert.equal(recentResidentGatherAndMealOutcome(legacyPlantGather, 519), '');

// A gather from depleted node A fails at 490. The fallback B paid at 494;
// the compact result arrives before the detailed memory list refreshes.
const depleted = { ...gather(490, 'failure'), where: 'resource-node:9908101' };
const paidB = { ...plantGatherPresentation, phase: 'Interacting', contextActionToken: '0',
  durationTicks: 0, issuedMinute: 494, civilizationResourceNode: '9908102', civilizationQuantity: 1 };
const observeB = (change = {}, memories = [depleted]) => recentResidentGatherAndMealOutcome({
  ...selected(memories), alive: true, presentation: { ...paidB, ...change },
}, 495);
assert.equal(observeB(), '식물성 먹거리 1개 획득');
assert.equal(observeB({ contextActionToken: '5', phase: 'Moving', durationTicks: 5 }), '');
assert.equal(observeB({ contextActionToken: '5' }), '');
assert.equal(observeB({ contextActionToken: undefined }), '');
for (const change of [{ durationTicks: 1 }, { civilizationResourceNode: '0' },
  { civilizationQuantity: 0 }, { civilizationMaterial: 'Unknown' }, { issuedMinute: 496 },
  { issuedMinute: undefined }, { issuedMinute: 465 }]) {
  assert.equal(observeB(change, []), '');
}
assert.equal(observeB({}, [depleted, gather(494, 'failure')]), '식물성 먹거리 채집 실패');
assert.equal(observeB({}, [gather(495, 'failure'), depleted]), '식물성 먹거리 채집 실패');
assert.equal(observeB({}, [gather(485, 'success'), depleted, gather(494, 'failure')]), '식물성 먹거리 채집 실패');

// Actual controlled Core repair receipt (Web #1415), targeting #64003.
const receipt = { kind: 4, artifactId: '64003', designId: '185180895884857141',
  otherId: '0', minute: 487, rawUnits: 1, work: 8, effect: .4 };
const ownedArtifact = { id: '64003', designId: receipt.designId, createdMinute: 480, durability: .31, repairs: 1 };
const withRepair = (events = [receipt], artifacts = [ownedArtifact]) =>
  ({ id: '1', alive: true, civilization: { invention: { events, artifacts } } });
const paidText = '최근 수리 완료 (세계 시간 7분 전) · 발명품 #64003 · 자재 1단위 사용 · 수리 직후 내구도 40%';
assert.equal(recentResidentArtifactRepairOutcome(withRepair(), 494), paidText);
assert.doesNotMatch(paidText, /섬유|31%/);
for (const events of [[], [{ ...receipt, kind: 2 }], [{ ...receipt, effect: undefined }],
  [{ ...receipt, rawUnits: 0 }], [{ ...receipt, work: 0 }], [{ ...receipt, minute: 495 }],
  [{ ...receipt, artifactId: '64004' }], [{ ...receipt, designId: '7' }]]) {
  assert.equal(recentResidentArtifactRepairOutcome(withRepair(events), 494), '');
}
assert.equal(recentResidentArtifactRepairOutcome(withRepair([receipt], [{ ...ownedArtifact, repairs: 0 }]), 494), '');
assert.equal(recentResidentArtifactRepairOutcome(withRepair(), 517), '');
assert.match(recentResidentArtifactRepairOutcome(withRepair([
  { ...receipt, minute: 491, effect: .51 }, receipt,
]), 494), /세계 시간 3분 전.*직후 내구도 51%/);
console.log('resident firsthand experience readout passed');

const { build } = await import('esbuild');
const { createElement } = await import('react');
const { renderToStaticMarkup } = await import('react-dom/server');
const readoutDir = fs.mkdtempSync(new URL('./readout-review-', import.meta.url));
try {
  const { pathToFileURL, fileURLToPath } = await import('node:url');
  const { join } = await import('node:path');
  const output = join(readoutDir, 'readout.mjs');
  await build({
    entryPoints: [fileURLToPath(new URL('../../src/ui/observer-readout.tsx', import.meta.url))],
    outfile: output,
    bundle: true,
    platform: 'node',
    format: 'esm',
    jsx: 'automatic',
    external: ['react', 'react-dom'],
    loader: { '.css': 'empty' },
  });
  const { SelectedResidentReadout } = await import(pathToFileURL(output));
  const renderGather = (resident) => renderToStaticMarkup(createElement(SelectedResidentReadout, {
    resident, residents: [resident], minute: 519, onClear() {},
  }));
  assert.match(renderGather(completedPlantGather), /resident-food-outcome[^>]*>식물성 먹거리 1개 획득/);
  assert.doesNotMatch(renderGather(completedPlantGather), /resident-gather-reason/);
  for (const pending of [activePlantGather, legacyPlantGather]) {
    assert.match(renderGather(pending), /resident-gather-reason[^>]*>선택할 때 배고픔 14%/);
    assert.doesNotMatch(renderGather(pending), /resident-food-outcome/);
  }
  const repairFixture = (events) => ({ id: '1', name: '서준', alive: true,
    lifeStage: 'Adult', civilization: { invention: { events, techniques: [], artifacts: [{ ...ownedArtifact,
      parts: [], uses: 12, cutting: 0, digging: 0, carrying: 0, heating: 0 }],
    } } });
  const renderRepair = (events) => {
    const subject = repairFixture(events);
    return renderToStaticMarkup(createElement(SelectedResidentReadout, {
      resident: subject, residents: [subject], minute: 494, onClear() {},
    }));
  };
  const repairMarkup = renderRepair([receipt]);
  assert.match(repairMarkup, /resident-repair-outcome[^>]*>최근 수리 완료.*수리 직후 내구도 40%/);
  assert.doesNotMatch(renderRepair([]), /resident-repair-outcome|최근 수리 완료/);
  const render = (health, lifeCondition) => {
    const resident = { id: '3', name: '가람', alive: true, lifeStage: 'Baby', needs: { thirst: 1 }, health, lifeCondition };
    return renderToStaticMarkup(createElement(SelectedResidentReadout, {
      resident, residents: [resident], minute: 912239, onClear: () => {},
    }));
  };
  const well = render({ stage: 'Well' });
  assert.match(well, /질병·부상 단계 <b>일반<\/b>/);
  assert.match(well, /aria-label="갈증"[^>]*aria-valuenow="100"/);
  assert.doesNotMatch(well, /상태 <b>양호<\/b>/);
  for (const incomplete of [undefined, {}, { stage: 'Unknown' }, { stage: 'constructor' }]) {
    assert.match(render(incomplete), /질병·부상 단계 <b>미확인<\/b>/);
  }
  assert.match(render({ stage: 'Injured' }), /질병·부상 단계 <b>부상<\/b>/);
  console.log('resident health readout preserves core phase and independent need facts');

  const movementNote = '이동 지표는 생애 상태를 나타내며, 실제 이동 속도가 아닙니다.';
  const independentlyMeasuredHealth = { stage: 'Well', functionalCapacity: .995333 };
  const withObservedLifeCondition = render(independentlyMeasuredHealth, { movementCapacity: .60, workCapacity: 0 });
  assert.match(withObservedLifeCondition, /이동 지표 <b>60%<\/b>/);
  assert.ok(withObservedLifeCondition.includes(`<p>${movementNote}</p>`));
  assert.doesNotMatch(withObservedLifeCondition, /이동 능력 <b>60%<\/b>/);
  assert.match(withObservedLifeCondition, /활동 능력 <b>100%<\/b>/);
  assert.match(withObservedLifeCondition, /작업 능력 <b>0%<\/b>/);
  assert.match(render(independentlyMeasuredHealth, { movementCapacity: 0 }), /이동 지표 <b>0%<\/b>/);
  for (const withoutMovement of [undefined, {}, { workCapacity: 0 }]) {
    const missingMovement = render(independentlyMeasuredHealth, withoutMovement);
    assert.doesNotMatch(missingMovement, /이동 지표/);
    assert.match(missingMovement, /활동 능력 <b>100%<\/b>/);
  }
  console.log('resident life-stage movement indicator remains distinct from actual speed and health');

  // Actual node: resident #3, seed 874213954 at minute 1920. Canonical
  // subject 0 is an impersonal experience, not an unrecognized resident.
  const belief = {
    subject: '0',
    proposition: 'experienced-action-outcome:Civilization:Craft:None:DeliverMaterial',
    confidence: .981684, supportCount: 3, contradictionCount: 1,
  };
  const resident = { id: '3', name: '지아', alive: true, lifeStage: 'Adult',
    needs: { thirst: 1 }, beliefs: [belief, {...belief, subject: '8'}, {...belief, subject: '31'}] };
  const markup = renderToStaticMarkup(createElement(SelectedResidentReadout, {
    resident, residents: [resident, {id: '8', name: '민석'}], minute: 1920, onClear: () => {},
  }));
  assert.match(markup, /<span>시설 자재 운반 시도에서 얻은 경험<\/span>/);
  assert.doesNotMatch(markup, /주민 #0|<b><\/b> · 시설 자재/);
  assert.match(markup, /<b>민석<\/b> · 시설 자재 운반 시도에서 얻은 경험/);
  assert.match(markup, /<b>주민 #31<\/b> · 시설 자재 운반 시도에서 얻은 경험/);
  assert.match(markup, /확신 98%[^<]* · 지지 3[^<]* · 반박 1/);
  console.log('D17 canonical zero is not rendered as a resident subject');

  // Natural seed 874213954: resident4 directly observed an anonymous
  // environmental exposure and, separately, their own failed physical action.
  const contextual = {
    ...resident, id: '4', name: '은지', beliefs: [], memories: [
      { who: '0', sourceCharacter: '4', where: 'grid:972,-1168',
        what: 'experienced unsanitary surroundings', minute: 800, witnessed: true,
        source: 'DirectWitness', tags: ['environment', 'contamination'] },
      { who: '4', sourceCharacter: '4', where: 'personal experience',
        what: '시도한 행동에 실패했다', minute: 1196, witnessed: true,
        source: 'DirectWitness', tags: ['action_experience', 'UseToilet', 'failure'] },
      { who: '31', sourceCharacter: '4', what: '별도 목격', minute: 1197, witnessed: true,
        source: 'DirectWitness', tags: [] },
    ],
  };
  const contextMarkup = renderToStaticMarkup(createElement(SelectedResidentReadout, {
    resident: contextual, residents: [contextual], minute: 1200, onClear: () => {},
  }));
  assert.match(contextMarkup, /<span>비위생적인 주변 환경을 경험함<\/span>/);
  assert.match(contextMarkup, /좌표 972, -1168/);
  assert.match(contextMarkup, /<b>은지<\/b> · 시도한 행동에 실패했다/);
  assert.match(contextMarkup, /<b>주민 #31<\/b> · 별도 목격/);
  assert.match(contextMarkup, /배변 경험<\/b> · 직접 시도에 실패함/);
  assert.doesNotMatch(contextMarkup, /주민 #0|배변 경험<\/b> · 직접 시도에 성공함/);
  console.log('D17 impersonal environmental memories do not invent an actor');



} finally {
  fs.rmSync(readoutDir, { recursive: true, force: true });
}
