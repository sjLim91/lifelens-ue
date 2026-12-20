import assert from 'node:assert/strict';
import {readFile,writeFile,realpath} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
assert.equal(process.argv.length,4,'two isolated runner directory arguments required');
const runtime=await realpath(process.argv[2]), fixture=await realpath(process.argv[3]);
const sha=b=>createHash('sha256').update(b).digest('hex');
const [source,wasmBinary,nativeInput]=await Promise.all([
 readFile(join(runtime,'lifelens_core.js')),readFile(join(runtime,'lifelens_core.wasm')),
 readFile(join(fixture,'dating-before.bin'))
]);
assert.equal(sha(source),'d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642');
assert.equal(sha(wasmBinary),'5a21656c426345d0fb33a432672470a3a385989d6c6ef88f309446bf4418f2a7');
function inspect(b){
 assert(b.length>=28 && b.subarray(0,8).toString()==='LLSNAP01');
 return {version:b.readUInt32LE(8),minute:b.readInt32LE(16),seed:b.readBigUInt64LE(20).toString(),bytes:b.length,sha256:sha(b)};
}
const native=inspect(nativeInput);
assert.deepEqual(native,{version:8,minute:58319,seed:'27',bytes:16224,
 sha256:'7624c900c8512eb260bb1ff3ef9c9811b81c79d7c2920db67e2b2e6dcf5261ae'},'native setup reproduction changed; STOP before browser');
globalThis.window=globalThis;globalThis.document={currentScript:null};
const {default:factory}=await import('data:text/javascript;base64,'+source.toString('base64'));
const m=await factory({wasmBinary,locateFile:p=>p});
const first=new m.LifeLensWebClient(),fresh=new m.LifeLensWebClient();
const encoded=c=>Buffer.from(c.saveSnapshotBase64(),'base64');
const overview=c=>JSON.parse(c.worldOverviewJson());
try {
 assert.equal(first.restoreSnapshotBase64(nativeInput.toString('base64')),true,'public product WASM must read the generated native v8 precursor');
 const normalized=encoded(first), before=inspect(normalized);
 assert.deepEqual(before,{version:8,minute:58319,seed:'27',bytes:16220,
  sha256:'1b46715efa3ca3d4fe82dfbfa2cd71ffc923adc8c3f24481f7c2b2a124024472'},'normalized Core v8 reproduction changed; STOP before browser');
 first.runMinutes(1);
 const pending=encoded(first),after=inspect(pending);
 assert.deepEqual(after,{version:9,minute:58320,seed:'27',bytes:19577,
  sha256:'16e8ed3808a319c79a8bcc3797cb7865215cef8c9d41c6db86dc755a24295667'},'actual encoder output changed; STOP before browser');
 assert.equal(fresh.restoreSnapshotBase64(pending.toString('base64')),true);
 assert(encoded(fresh).equals(pending),'fresh Core round-trip bytes changed, raw input suppressed');
 const control=new m.LifeLensWebClient();
 try {
  assert.equal(control.restoreSnapshotBase64(normalized.toString('base64')),true);
  assert(encoded(control).equals(normalized),'normalized v8 re-open bytes changed');
 } finally {control.delete();}
 await writeFile(join(fixture,'generated-normalized-v8.bin'),normalized,{flag:'wx',mode:0o600});
 await writeFile(join(fixture,'generated-synthetic-v9.bin'),pending,{flag:'wx',mode:0o600});
 const w=overview(fresh);
 assert.equal(w.worldSeed,after.seed); assert.equal(w.minute,after.minute);
 console.log(JSON.stringify({scope:'isolated synthetic Dating setup, official existing source and exact product e79 WASM, no browser/no observed natural family event',
  core:'e79ea98dc8fe2aeced74cd89995a214d728b18d9',wasm:sha(wasmBinary),officialSetupBlob:'bbd16f1683efa4cc3dc7d14a51e51eb9fb29941c',nativePrecursor:native,
  wasmNormalizedPrecursor:before,actualWasmV9:after,restoredV9:inspect(encoded(fresh)),restoredV9BytesEqual:true,activePregnancies:w.activePregnancies,browser:false,olderApprovedFixtureSubstitution:false}));
}finally{fresh.delete();first.delete();}
