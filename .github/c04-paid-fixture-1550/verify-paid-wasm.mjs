import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';

const [newPath,nativeLog,runtimeDir]=process.argv.slice(2);
assert(newPath&&nativeLog&&runtimeDir,'verify-paid-wasm.mjs raw.bin native.log exact-runtime-dir');
const core='e06f573cb96dead3933f35f837320498b9898cfd';
const old='43c086591288410493ab460684c8f74209a3e0d7113d1597f487fd0b7d7fda76';
const oldCanonical='4aaaca2d393ed5215d009cdec4f028cd2c8101bb71d13215aaa4fcc357681371';
const ps=[
 ['lifelens_core.js','d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642','fb0954eb00575ffa7a63f574eac3495aeecee626'],
 ['lifelens_core.wasm','9e8f092ee492ce66b5a76f6afad1af9b2237589a9c86afce49f6cce06a314c79','11c5749ce2ed09a5b1748dc3c0ac1239b4c15460'],
];
const sha=(b,t='sha256')=>createHash(t).update(b).digest('hex');
assert.equal(readFileSync(join(runtimeDir,'RUNTIME_COMMIT.txt'),'utf8').trim(),core);
const [js,wasm]=ps.map(([f,hash,blob])=>{
 const b=readFileSync(join(runtimeDir,f));assert.equal(sha(b),hash);
 assert.equal(sha(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b]),'sha1'),blob);return b;
});
const native=JSON.parse(readFileSync(nativeLog,'utf8').split(/\r?\n/).find(l=>l.startsWith('{"status":"NATIVE_STOCK_CONTROLLED_FIXTURE"')));
assert.deepEqual([native.seed,native.minute,native.facility,native.actor,native.x,native.y,native.grade,native.step,native.capacity,native.woodBefore,native.woodAfter,native.next,native.nextUnits],['820042',480,'1','1',432,-552,1,2,5,2,0,'Fiber',1]);
const raw=readFileSync(newPath);assert.equal(raw.length,native.bytes);
function info(b) {
 const at=b.indexOf(Buffer.from('LLCIV001'));assert(at>=32&&b.indexOf(Buffer.from('LLCIV001'),at+8)===-1);
 assert.equal(b.toString('ascii',0,8),'LLSNAP01');
 const result={sha256:sha(b),bytes:b.length,seed:b.readBigUInt64LE(20).toString(),minute:b.readInt32LE(16),outer:b.readUInt32LE(8),civ:b.readUInt32LE(at+8)};
 assert.deepEqual([result.seed,result.minute,result.outer,result.civ],['820042',480,8,9]);return result;
}
const rawInfo=info(raw);
const Factory=(await import('data:text/javascript;base64,'+js.toString('base64'))).default;
const mod=await Factory({wasmBinary:wasm,locateFile:x=>x});
const clients=[];
function open(b) {
 const c=new mod.LifeLensWebClient();clients.push(c);
 assert.equal(c.restoreSnapshotBase64(b.toString('base64')),true);return c;
}
function observe(c) {
 const overview=JSON.parse(c.worldOverviewJson()),civ=JSON.parse(c.civilizationWorldJson(0)),rs=JSON.parse(c.residentsJson());
 assert.equal(overview.worldSeed,'820042');assert.equal(overview.minute,480);
 assert(civ.available&&rs.available);assert.equal(civ.facilities.length,1);
 const f=civ.facilities[0],w=rs.residents.find(x=>x.id==='1');assert(w);
 assert.deepEqual([f.id,f.kind,f.state,f.active,f.gridX,f.gridY,f.initiatedBy,f.lastWorkedBy,f.buildingGrade,f.improvementStep,f.shelterCapacity,f.nextComponentMaterial,f.nextComponentUnits],['1','Shelter','Operational',true,432,-552,'1','1',1,2,5,'Fiber',1]);
 assert.equal(f.durability,Number(native.durability.toFixed(6)));
 const wood=w.civilization.inventory.filter(x=>x.item==='RawMaterial'&&x.material==='Wood').reduce((sum,i)=>sum+i.quantity,0);
 assert.equal(wood,0);
 return {overview,civ,rs};
}
try {
 const first=open(raw),one=observe(first);
 const canon=Buffer.from(first.saveSnapshotBase64(),'base64'),canonInfo=info(canon);
 const replay=open(canon);assert.deepEqual(observe(replay),one);
 assert.deepEqual(Buffer.from(replay.saveSnapshotBase64(),'base64'),canon);
 assert.deepEqual(readFileSync(newPath),raw);
 if(rawInfo.sha256===old)assert.equal(canonInfo.sha256,oldCanonical,'old raw hash but different canonical');
 console.log(JSON.stringify({status:'PASS_EQUIVALENT_GENERATOR_IF_EXECUTED',C04:'separate synthetic arm',core,pages:'d10bf008bf4da73caff749f5f76521e04496abbe',publishedRuntimePins:ps,native,raw:rawInfo,canonical:canonInfo,previousRawByteEqual:rawInfo.sha256===old,previousCanonicalEqual:canonInfo.sha256===oldCanonical,reloadBytesAndDTOEqual:true,browser:false,rawInputUnchanged:true}));
}finally{clients.forEach(c=>c.delete());}
