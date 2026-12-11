import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
const require=createRequire(import.meta.url);
const compiled=await build({entryPoints:['src/ui/world-activity.tsx'],bundle:true,write:false,
  format:'cjs',platform:'node',packages:'external',jsx:'automatic'});
const module={exports:{}};
new Function('require','module','exports',compiled.outputFiles[0].text)(require,module,module.exports);
const {WorldActivityPanel}=module.exports;
const {createElement}=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
const residents=[{id:'4',name:'계획자'},{id:'3',name:'작업자'}];
const row=(facility)=>renderToStaticMarkup(createElement(WorldActivityPanel,{
  civilization:{available:true,facilities:[{id:'2',kind:'SleepingPlace',state:'Planned',gridX:-375,gridY:1135,
    initiatedBy:'4',lastWorkedBy:'4',constructionWork:0,workProgress:0,requiredMaterialUnits:6,deliveredMaterialUnits:0,...facility}]},
  worldObjects:{available:false},residents,onFocusGrid(){},
}));
for (const facility of [{},{state:'UnderConstruction',deliveredMaterialUnits:1},{lastWorkedBy:'0'}]) {
  const ui=row(facility);
  assert.match(ui,/계획한 주민 계획자/);
  assert.doesNotMatch(ui,/최근 작업/);
  assert.match(ui,/위치 보기/);
}
const worked={state:'UnderConstruction',constructionWork:5,workProgress:0.413301,lastWorkedBy:'3',deliveredMaterialUnits:6};
assert.match(row(worked),/최근 작업 작업자/);
assert.match(row(worked),/재료 6\/6/);
assert.doesNotMatch(row({...worked,lastWorkedBy:'0'}),/최근 작업|계획한 주민/);
for(const constructionWork of [undefined,NaN,Infinity,-1]) {
  assert.doesNotMatch(row({constructionWork}),/최근 작업|계획한 주민/);
}
assert.doesNotMatch(row({state:'Operational',constructionWork:0}),/최근 작업|계획한 주민/);
console.log('PASS facility card distinguishes actual construction labor, confirmed planner and unknown evidence');
