import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
const src=readFileSync(new URL('../../src/render/field-g02-worker-priority.ts',import.meta.url),'utf8');
const {eligible,early}=new Function(stripTypeScriptTypes(src).replace(/^export /gm,'')
  +'\nreturn {eligible:fieldDenseRasterMayStart,early:fieldRasterMayBypassQuiet}')();
assert(eligible(384,400,260,1830,704,725,215,1025,480));
assert(!eligible(383,400,260,1830,704,725,215,1025,480));
assert(!eligible(700,400,260,824,1710,320,650,600,1000));
assert(!eligible(700,1200,1100,1830,704,725,215,1025,480));
assert(!eligible(700,400,260,1830,704,0,0,300,500));
assert(!eligible(700,400,260,1830,704,700,0,900,130));
assert(!eligible(NaN,400,260,1830,704,725,215,1025,480));
for(let generation=0;generation<35;generation++){
 for(const wait of [-4,0,30,100])for(const flagged of [false,true])for(const busy of [false,true])
  for(const pending of [0,1,3])for(const used of [generation-1,generation]){
   const expected=flagged&&wait>0&&used!==generation&&!busy&&!pending;
   assert.equal(early(flagged,wait,generation,used,busy,pending),expected);
  }
}
console.log('복잡한 중심 지면만 먼저 요청: 워커 준비 상태 조합 3360건');
