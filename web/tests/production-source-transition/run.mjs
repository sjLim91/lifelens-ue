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
