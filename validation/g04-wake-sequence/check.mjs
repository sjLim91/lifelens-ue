import assert from 'node:assert/strict';
import {FieldWakeSequence} from './field-wake-sequence.ts';
const f=new FieldWakeSequence();
const sample=(override={})=>({id:'1',x:50,y:22,nowMs:0,pose:'sleep',adult:true,facing:'S',atlasReady:true,...override});
const s=sample();const before=JSON.stringify(s);
assert.equal(f.frame(s),null);
assert.equal(JSON.stringify(s),before,'no writes to observation');
const phases=[0,60,110,190,240,300,360,422].map(nowMs=>f.frame(sample({nowMs,pose:'idle'})));
assert(phases.every(x=>x&&x.row===1&&x.scale>=1));
assert(phases.every((x,i)=>!i||x.column>=phases[i-1].column&&x.scale>=phases[i-1].scale));
assert.equal(phases[0].column,0);assert.equal(phases.at(-1).column,8);
assert.equal(f.frame(sample({nowMs:430,pose:'idle'})),null);
for(const deny of [{atlasReady:false},{adult:false},{x:51},{pose:'other'},{nowMs:800}]){
 f.reset();f.frame(s);
 assert.equal(f.frame(sample({nowMs:50,pose:'idle',...deny})),null);
 assert.equal(f.frame(sample({nowMs:810,pose:'idle'})),null);
}
f.reset();f.frame(s);assert(f.frame(sample({nowMs:45,pose:'idle'})));
assert.equal(f.frame(sample({nowMs:82,pose:'other'})),null);
assert.equal(f.frame(sample({nowMs:100,pose:'idle'})),null);
f.reset();f.frame(s);assert(f.frame(sample({nowMs:50,pose:'idle'})));f.retain(new Set());
assert.equal(f.size,0);assert.equal(f.frame(sample({nowMs:70,pose:'idle'})),null);
console.log('G04_WAKE_PRESENTATION_CONTRACT '+JSON.stringify(phases.map(p=>({column:p.column,phase:+p.phase.toFixed(2),scale:+p.scale.toFixed(3)}))));
