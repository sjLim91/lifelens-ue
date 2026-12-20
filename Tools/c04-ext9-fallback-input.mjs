import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {stripTypeScriptTypes} from 'node:module';

assert.equal(process.argv.length,7,'three pinned public runtime files, exact staging source and a temp directory are required');
const stagingSource=await readFile(process.argv[5]);
const fixtureDirectory=process.argv[6];
const sha=b=>createHash('sha256').update(b).digest('hex');
const expected={
  loader:'d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642',
  floor:'93b1c937c80754d5a60c0f353f218ac9d78d1075c47d57b3726cead81e89250e',
  current:'5a21656c426345d0fb33a432672470a3a385989d6c6ef88f309446bf4418f2a7',
};
const [loader,floor,current]=await Promise.all(process.argv.slice(2,5).map(p=>readFile(p)));
assert.equal(sha(loader),expected.loader);
assert.equal(sha(floor),expected.floor);
assert.equal(sha(current),expected.current);
assert.notEqual(sha(floor),sha(current));
globalThis.window=globalThis;
globalThis.document={currentScript:null};
const {default:instantiate}=await import('data:text/javascript;base64,'+loader.toString('base64'));
const [old,newest]=await Promise.all([floor,current].map(wasmBinary=>instantiate({wasmBinary,locateFile:p=>p})));
const l='81249227', pop='81249228';
const tag=Buffer.from('LLCIV001');
function save(client) {
  const value=client.saveSnapshotBase64();
  assert(typeof value==='string'&&value.length>36);
  const bytes=Buffer.from(value,'base64');
  assert.equal(bytes.toString('base64')===value,true,'encoder output must be canonical');
  return bytes;
}
function describe(bytes) {
  assert.equal(bytes.subarray(0,8).toString(),'LLSNAP01');
  const tagAt=bytes.indexOf(tag);
  assert(tagAt>=28&&tagAt+12<bytes.length&&tagAt===bytes.lastIndexOf(tag),'expected one writer-emitted civilization marker');
  return {outer:bytes.readUInt32LE(8),civilizationExtension:bytes.readUInt32LE(tagAt+8),
          minute:bytes.readInt32LE(16),seed:bytes.readBigUInt64LE(20).toString(),
          byteLength:bytes.length,sha256:sha(bytes)};
}
function scope(client) {
  const o=JSON.parse(client.worldOverviewJson());
  return {minute:o.minute,seed:o.worldSeed,livingResidents:o.livingResidents};
}
const restore=(client, raw)=>client.restoreSnapshotBase64(raw.toString('base64'));
function check(description,outer,extension,minute){
  assert(description.outer===outer && description.civilizationExtension===extension
         &&description.minute===minute&&description.seed===l,'unexpected product encoder data');
}
const oldWriter=new old.LifeLensWebClient(),oldWitness=new old.LifeLensWebClient();
const latestWriter=new newest.LifeLensWebClient(),latestWitness=new newest.LifeLensWebClient();
try {
  assert.equal(oldWriter.newGame(l,pop,4),true);
  const expectedA=scope(oldWriter);
  assert.deepEqual(expectedA,{minute:480,seed:l,livingResidents:4});
  const A=save(oldWriter),a=describe(A);
  check(a,8,8,480);

  assert.equal(restore(oldWitness,A),true,'floor must be able to read its own A');
  assert(save(oldWitness).equals(A),'floor restored A not byte identical');
  assert.deepEqual(scope(oldWitness),expectedA);

  const acceptsA=restore(latestWriter,A);
  assert.equal(acceptsA,true,'current runtime must read old durable A');
  assert.deepEqual(scope(latestWriter),expectedA);
  const recoded=describe(save(latestWriter));
  check(recoded,8,9,480);

  latestWriter.runMinutes(1);
  const B=save(latestWriter),b=describe(B);
  check(b,8,9,481);
  const expectedB=scope(latestWriter);
  assert.deepEqual(expectedB,{minute:481,seed:l,livingResidents:4});
  assert.equal(restore(latestWitness,B),true,'current runtime must read its own B');
  assert(save(latestWitness).equals(B),'current restored B not byte identical');
  assert.deepEqual(scope(latestWitness),expectedB);

  const floorAcceptsB=restore(oldWitness,B);
  assert.equal(floorAcceptsB,false,'floor unexpectedly supported ext9; hypothesis refuted for this case');
  const floorAfter=describe(save(oldWitness)), floorStillA=save(oldWitness).equals(A);
  assert(floorStillA,'floor restore reject did not preserve its original A');
  assert.deepEqual(scope(oldWitness),expectedA);
  assert.equal(a.sha256,'ae17f39ce9a2d7babac769b125ba90e29dde0c1fdc70c8325a772a45ee120b7e');
  assert.equal(b.sha256,'2de12c86385b1c5f59ab6f280922eec07db919c77a35d1ea3da728925c61045f');
  const stageBlob=createHash('sha1').update(Buffer.from('blob '+stagingSource.length+'\0')).update(stagingSource).digest('hex');
  assert.equal(stageBlob,'871e48abd8cdf9b13b7934037f9f1620c23f8072');
  const stageModule=stripTypeScriptTypes(stagingSource.toString('utf8'),{mode:'transform'});
  assert(stageModule.includes('export function stageTabExitCheckpoint('));
  // All three files are temporary controlled inputs, never workflow artifacts.
  for(const [name,v] of [['A.sim',A],['B.sim',B],['ordinary-exit-stage.js',stageModule]]){
    await writeFile(join(fixtureDirectory,name),v,{flag:'wx',mode:0o600});
  }
  console.log(JSON.stringify({scenario:'controlled local codec-only, genuine public WASM; one native product tick',
    pages:'53cc1484aa649c374b4f729d0d416c1bd241bc2e',
    floorCore:'4543e71b3aad26444b0b3567ebfe2b60e49ee177',
    currentCore:'e79ea98dc8fe2aeced74cd89995a214d728b18d9',runtimeSha256:expected,
    A:a,e79NormalizesA:recoded,B:b,floorAfterRejectedB:floorAfter,
    floorAcceptsA:true,floorAImmediateBytesEqual:true,currentAcceptsA:acceptsA,currentAcceptsB:true,
    currentBImmediateBytesEqual:true,floorAcceptsB,floorStillA,noPrivateInputs:true,
    browser:false,indexedDB:false,tabStorage:false,temporarySyntheticInputsOnly:true,irreversibleLossProven:false}));
} finally {
  latestWitness.delete(); latestWriter.delete(); oldWitness.delete(); oldWriter.delete();
}
