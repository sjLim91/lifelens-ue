import assert from 'node:assert/strict';
import test from 'node:test';
import { isObservedSourceChange } from '../../src/ui/production-source-transition.ts';

const oldStep={token:'13',action:'Gather',material:'Stone',source:'6304995230397028296',
  attempted:true,result:2,reason:2,issuedMinute:535,finishedMinute:541};
const nextStep={token:'15',action:'Gather',material:'Stone',source:'7221490489840225612',
  attempted:false,result:0,reason:0,issuedMinute:541,finishedMinute:-1};
const plan=(a=oldStep,b=nextStep)=>({id:'13',steps:[a,b]});

test('reports an observed change after depletion without claiming harvest success',()=>{
 assert(!isObservedSourceChange(plan(),0));
 assert(isObservedSourceChange(plan(),1));
 assert(isObservedSourceChange(plan(oldStep,{...nextStep,attempted:true,result:1}),1));
 assert(isObservedSourceChange(plan(oldStep,{...nextStep,attempted:true,result:2}),1));
});

test('does not confuse unattempted/expired/removed/route work with actual depletion',()=>{
 for(const p of [
   {...oldStep,attempted:false},{...oldStep,result:0},{...oldStep,result:5},
   {...oldStep,reason:3},{...oldStep,reason:4},{...oldStep,reason:12},
   {...oldStep,finishedMinute:-1},{...oldStep,issuedMinute:542},
 ])assert(!isObservedSourceChange(plan(p),1));
});

test('requires adjacent steps in the same plan and distinct real source and token IDs',()=>{
 for(const p of [
   {...nextStep,source:oldStep.source},{...nextStep,token:oldStep.token},{...nextStep,source:'0'},
   {...nextStep,source:'18446744073709551616'},{...nextStep,source:8},
   {...nextStep,material:'Wood'},{...nextStep,action:'Craft'},{...nextStep,issuedMinute:540},
 ])assert(!isObservedSourceChange(plan(oldStep,p),1));
 assert(!isObservedSourceChange({...plan(),id:'0'},1));
 assert(!isObservedSourceChange({id:'13',steps:[oldStep,{...nextStep,action:'Craft'},nextStep]},2));
});

test('labels issuance and only an authoritative resolved result time', async () => {
 const { build } = await import('esbuild');
 const { createRequire } = await import('node:module');
 const require = createRequire(import.meta.url);
 const compiled = await build({entryPoints:['src/ui/resident-production-plan.tsx'],
   bundle:true,write:false,format:'cjs',platform:'node',packages:'external',jsx:'automatic'});
 const module = { exports: {} };
 new Function('require','module','exports',compiled.outputFiles[0].text)(require,module,module.exports);
 const { createElement } = require('react');
 const { renderToStaticMarkup } = require('react-dom/server');
 const row = (...steps) => renderToStaticMarkup(createElement(module.exports.ResidentProductionPanel,{
   resident:{civilization:{productionPlan:{...plan(),state:0,reason:0,target:'DiggingStick',
     targetStock:1,createdMinute:480,expiresMinute:600,steps}}},
 }));
 const interrupted = {...oldStep,result:6,reason:1,issuedMinute:480,finishedMinute:481};
 const success = {...nextStep,result:1,reason:0,issuedMinute:485,finishedMinute:488};
 const html = row(interrupted,success);
 assert.match(html,/생존을 위해 중단[^<]+지시 시각 1일차 · 08:00[^<]+결과 시각 1일차 · 08:01/);
 assert.match(html,/실제 성공[^<]+지시 시각 1일차 · 08:05[^<]+결과 시각 1일차 · 08:08/);
 // A same-minute terminal result is still a real result.
 assert.match(row({...success,finishedMinute:485}),/결과 시각 1일차 · 08:05/);
 for (const p of [{...nextStep,finishedMinute:545}, {...success,finishedMinute:-1},
   {...success,finishedMinute:484}, {...success,finishedMinute:Infinity},
   {...success,finishedMinute:NaN}, {...success,result:99}, {...success,issuedMinute:-1}]) {
   assert.match(row(p),/지시 시각/);
   assert.doesNotMatch(row(p),/결과 시각/);
 }
});
