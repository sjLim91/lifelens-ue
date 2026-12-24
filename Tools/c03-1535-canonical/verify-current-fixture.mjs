import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
const [runtime,pinsFile,frozenDir]=process.argv.slice(2);const fixtures=JSON.parse(read(pinsFile,'utf8'));const expected=fixtures.find(x=>x.label==='small').pins;
const sha=b=>createHash('sha256').update(b).digest('hex');
const js=read(join(runtime,'lifelens_core.js')),wasmBinary=read(join(runtime,'lifelens_core.wasm'));
assert.equal(sha(js),'d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642');
assert.equal(sha(wasmBinary),'448b47396aa8b354639f0983f05234a92dfe4de018c2abaf193b1132a4046377');
globalThis.window=globalThis;globalThis.document={currentScript:null};globalThis.fetch=async()=>{throw Error('external network unexpected')};
const {default:create}=await import('data:text/javascript;base64,'+js.toString('base64'));const M=await create({wasmBinary,locateFile:x=>x}),c=new M.LifeLensWebClient(),fresh=new M.LifeLensWebClient();
try{
 assert(c.newGame('77','',4));const rows=[];
 for(const pin of expected){
  const raw=Buffer.from(c.saveSnapshotBase64(),'base64');const record={minute:raw.readInt32LE(16),seed:raw.readBigUInt64LE(20).toString(),format:raw.readUInt32LE(8),bytes:raw.length,sha256:sha(raw)};
  assert.deepEqual(record,{minute:pin.minute,seed:pin.seed,format:pin.format,bytes:pin.bytes,sha256:pin.sha256});assert(fresh.restoreSnapshotBase64(raw.toString('base64')));assert.deepEqual(Buffer.from(fresh.saveSnapshotBase64(),'base64'),raw);rows.push(record);c.runMinutes(1);
 }
 const frozenChecks=[];
 if(frozenDir)for(const f of fixtures)if(f.label!=='small')for(const pin of f.pins){
  const input=read(join(frozenDir,pin.file));assert.equal(input.length,pin.bytes);assert.equal(sha(input),pin.sha256);
  assert(fresh.restoreSnapshotBase64(input.toString('base64')));const reopened=Buffer.from(fresh.saveSnapshotBase64(),'base64');assert.deepEqual(reopened,input);
  frozenChecks.push({file:pin.file,minute:pin.minute,bytes:pin.bytes,sha256:pin.sha256,actualCurrentRestoreByteEqual:true});
 }
 console.log(JSON.stringify({scope:'actual latest published d745 Core small fixture controls exact historical frozen adapter inputs; the actual current Core restores the immutable large benchmark d33 v8 inputs unchanged, without claiming unchanged post-restore policy trajectory',JS:sha(js),WASM:sha(wasmBinary),rows,frozenChecks}));
}finally{c.delete();fresh.delete()}
