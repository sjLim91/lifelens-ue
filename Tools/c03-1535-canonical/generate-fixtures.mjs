import assert from 'node:assert/strict';
import {readFileSync as read,mkdirSync as mkdir,writeFileSync as write} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {performance} from 'node:perf_hooks';
const [runtime,out]=process.argv.slice(2);
const sha=b=>createHash('sha256').update(b).digest('hex');
const js=read(join(runtime,'lifelens_core.js')),wasm=read(join(runtime,'lifelens_core.wasm'));
assert.equal(sha(js),'d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642');
assert.equal(sha(wasm),'2fc52dd8d4c88ecc64a3dc2b2f19d538bfcb1064ae259104b94a8a05674c259c');
globalThis.window=globalThis;globalThis.document={currentScript:null};
globalThis.fetch=async()=>{throw Error('external network unexpected')};
const {default:create}=await import('data:text/javascript;base64,'+js.toString('base64'));
const M=await create({wasmBinary:wasm,locateFile:n=>n});
const cases=[['small','77',0],['natural-365d-874213954','874213954',525600],['natural-365d-4242001','4242001',525600]];
const rows=[];mkdir(out,{recursive:true,mode:0o700});
for(const [label,seed,advance] of cases){
 const c=new M.LifeLensWebClient(),restored=new M.LifeLensWebClient();const t=performance.now();
 const saved=()=>Buffer.from(c.saveSnapshotBase64(),'base64');
 const snapshot=(phase,bytes)=>({file:label+'-'+phase+'.bin',minute:bytes.readInt32LE(16),seed:bytes.readBigUInt64LE(20).toString(),format:bytes.readUInt32LE(8),bytes:bytes.length,sha256:sha(bytes)});
 try{
  assert(c.newGame(seed,'',4));
  for(let left=advance;left>0;){const n=Math.min(360,left);c.runMinutes(n);left-=n;}
  const a=saved();c.runMinutes(1);const b=saved();
  assert(restored.restoreSnapshotBase64(a.toString('base64')));restored.runMinutes(1);
  assert.deepEqual(Buffer.from(restored.saveSnapshotBase64(),'base64'),b);
  const files=[['A',a],['B',b]];
  if(label==='small'){c.runMinutes(1);const x=saved();assert.equal(x.length,b.length);assert.notDeepEqual(x,b);files.push(['C',x]);}
  const pins=files.map(([phase,bytes])=>{assert.equal(bytes.subarray(0,8).toString(),'LLSNAP01');const pin=snapshot(phase,bytes);assert.equal(pin.seed,seed);assert([8,9].includes(pin.format));write(join(out,pin.file),bytes,{mode:0o600});return pin;});
  const row={label,seed,advance,elapsedMs:performance.now()-t,restoreReplayEqual:true,pins};rows.push(row);console.log(JSON.stringify(row));
 }finally{c.delete();restored.delete()}
}
write(join(out,'fixtures.json'),JSON.stringify(rows,null,2)+'\n');
