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
const {deriveResidentExperienceHighlights,recentResidentGatherAndMealOutcome}=await import(moduleUrl(experience));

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
  const render = health => {
    const resident = { id: '3', name: '가람', alive: true, lifeStage: 'Baby', needs: { thirst: 1 }, health };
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
