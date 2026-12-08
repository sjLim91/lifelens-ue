import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
const [runtime, out]=process.argv.slice(2);
const sha=b=>createHash('sha256').update(b).digest('hex');
const wasmBinary=fs.readFileSync(path.join(runtime,'lifelens_core.wasm'));
const glue=fs.readFileSync(path.join(runtime,'lifelens_core.js'));
assert.equal(sha(wasmBinary),'a9751f2f2cfb6d6e2c966d8d21240686710caf16183db4a4529eba7c27ce52df');
globalThis.window=globalThis;globalThis.document={currentScript:null};
const {default:create}=await import('data:text/javascript;base64,'+glue.toString('base64'));
const m=await create({wasmBinary,locateFile:p=>p}),c=new m.LifeLensWebClient();
assert.equal(c.newGame('2','',4),true);
fs.mkdirSync(out,{recursive:true});
const result={seed:'2',actor:'2',coreWasm:sha(wasmBinary),coreJs:sha(glue),cases:{}};
for(let minute=480;minute<=1803;minute++){
 if([1588,1589,1802,1803].includes(minute)){
  assert.equal(JSON.parse(c.worldOverviewJson()).minute,minute);
  const r=JSON.parse(c.residentRuntimeJson()).residents.find(p=>p.id==='2');
  assert(r.alive&&r.hasPosition);
  const snapshot=Buffer.from(c.saveSnapshotBase64(),'base64');
  result.cases[minute]={x:r.gridX,y:r.gridY,action:r.presentation,sha:sha(snapshot),version:snapshot.readUInt32LE(8)};
  fs.writeFileSync(path.join(out,minute+'.bin'),snapshot);
 }
 if(minute<1803)c.runMinutes(1);
}
assert.deepEqual([result.cases[1588].x,result.cases[1588].y,result.cases[1588].action.phase],[520,1133,'Moving']);
assert.deepEqual([result.cases[1589].x,result.cases[1589].y,result.cases[1589].action.phase],[520,1134,'Interacting']);
assert.deepEqual([result.cases[1802].x,result.cases[1802].y,result.cases[1802].action.phase],[520,1134,'Interacting']);
assert.deepEqual([result.cases[1803].x,result.cases[1803].y,result.cases[1803].action.active],[520,1134,false]);
assert.equal(result.cases[1588].sha,'d743b5aaad44362bb4fe5ab3e1388cc27d306d8c8af3277125dc23f5bcee8228');
assert.equal(result.cases[1589].sha,'9cbb50718109fcb2bfce35105bad7d3084bd665d8026656156b36991b30d7dee');
assert.equal(result.cases[1803].sha,'44c7b807c11aae8e491e740b185b1136593643d6d4d5bcf147f3f950a210d8c2');
fs.writeFileSync(path.join(out,'truth.json'),JSON.stringify(result,null,2));
console.log(JSON.stringify(result));
