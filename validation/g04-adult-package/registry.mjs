import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const root='repo/web/public/field';
const expected=new Map([['walk',[1248,896,'png']],['gather',[768,896,'webp']],['action',[3456,896,'webp']],['sleep',[96,896,'webp']]]);
const sexNames={Male:'male',Female:'female'};
const clothes=['basic','woven'];
const allParts=[...expected.keys()];
const pathFor=(sex,cloth,family)=>{
 const stem=sex+(cloth==='woven'?'-wrap':'');
 if(family==='walk')return 'walk-rig-adult-'+stem+'.png';
 return family+'-rig-adult-'+stem+'.webp';
};
function dimensions(data,ext){
 if(ext==='png'){
  assert.equal(data.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(data.toString('ascii',12,16),'IHDR');
  return [data.readUInt32BE(16),data.readUInt32BE(20)];
 }
 assert.equal(data.toString('ascii',0,4),'RIFF');assert.equal(data.toString('ascii',8,12),'WEBP');
 for(let p=12;p+8<=data.length;){
  const t=data.toString('ascii',p,p+4),n=data.readUInt32LE(p+4),q=p+8;
  assert(q+n<=data.length);
  if(t==='VP8X')return [data.readUIntLE(q+4,3)+1,data.readUIntLE(q+7,3)+1];
  if(t==='VP8L'){
   assert.equal(data[q],0x2f);
   const v=data.readUInt32LE(q+1);return [(v&0x3fff)+1,((v>>>14)&0x3fff)+1];
  }
  if(t==='VP8 '){
   assert.equal(data.subarray(q+3,q+6).toString('hex'),'9d012a');
   return [data.readUInt16LE(q+6)&0x3fff,data.readUInt16LE(q+8)&0x3fff];
  }
  p=q+n+(n&1);
 }
 throw Error('Asset has no recognizable WebP header');
}
function slot(world,id,sex){
 const v=createHash('sha256').update(JSON.stringify([String(world),String(id),sex,'field-resident-art-v4'])).digest();
 return v.readUInt32LE(0)%2;
}
function status(r,ready){
 if(!r?.id||!Number.isFinite(r.ageYears)||r.ageYears<18||r.lifeStage!=='Adult'||!sexNames[r.sex])return false;
 const checks=clothes.flatMap(cloth=>allParts.map(part=>ready.get(r.sex+'/'+cloth+'/'+part)));
 return checks.every(x=>x?.reviewState==='verified-package-art'&&x?.geometryContract===r.sex+'-adult-96x112-8');
}
const existing=new Map();
for(const [sex,key] of Object.entries(sexNames))for(const cloth of clothes)for(const [part,[w,h,ext]] of expected){
 const file=pathFor(key,cloth,part),data=fs.readFileSync(root+'/'+file);
 assert.deepEqual(dimensions(data,ext),[w,h],file);
 existing.set(sex+'/'+cloth+'/'+part,{file,width:w,height:h,directions:8,pivot:sex==='Female'?[48,95.4]:[48,95],
   hash:createHash('sha256').update(data).digest('hex'),geometryContract:sex+'-adult-96x112-8',
   reviewState:'existing-product-control'});
}
globalThis.window=globalThis;globalThis.document={currentScript:null};
assert.equal(fs.readFileSync('runtime/RUNTIME_COMMIT.txt','utf8').trim(),'bd272a4021204c6e47f418e84a9fd26f5c252342');
const {default:makeWasm}=await import('data:text/javascript;base64,'+fs.readFileSync('runtime/lifelens_core.js').toString('base64'));
const api=await makeWasm({wasmBinary:fs.readFileSync('runtime/lifelens_core.wasm'),locateFile:x=>x});
const observed=[];
for(const seed of ['2','8','12345']){
 const c=new api.LifeLensWebClient();assert(c.newGame(seed,'',4));
 const snapshot=JSON.parse(c.residentsJson()).residents;
 const before=JSON.stringify(snapshot);
 for(const r of snapshot){
  if(r.lifeStage!=='Adult'||!sexNames[r.sex])continue;
  const a=slot(seed,r.id,r.sex);
  assert.equal(slot(seed,r.id,r.sex),a);
  assert.equal(slot(seed,r.id,r.sex),slot(seed,{...r}.id,r.sex));
  assert.equal(status(r,existing),false,'existing art cannot masquerade as an approved new variant');
  // These are real, decoded-header original files while testing the registry
  // contract only. This test label grants no actual visual approval.
  const ready=new Map([...existing].map(([k,x])=>[k,{...x,reviewState:'verified-package-art'}]));
  assert(status(r,ready));
  for(const cloth of clothes)for(const part of allParts){
   const miss=new Map(ready);miss.delete(r.sex+'/'+cloth+'/'+part);
   assert(!status(r,miss),'partial atlas package appeared eligible');
  }
  const ageGate={...r,lifeStage:'Teen',ageYears:16};assert(!status(ageGate,ready));
  observed.push({world:seed,id:r.id,sex:r.sex,visualSlot:a});
 }
 assert.equal(JSON.stringify(snapshot),before,'observations mutated');c.delete();
}
assert.equal(existing.size,16);assert.equal(observed.length,12);
const outcome={assetHeaders:existing.size,realResidents:observed.length,missingFamilyCases:observed.length*8,defaultStillOriginal:true,observationUnchanged:true,assets:Object.fromEntries(existing),observed};
fs.writeFileSync('results/registry-evidence.json',JSON.stringify(outcome,null,2));
console.log('G04_ADULT_PACKAGE '+JSON.stringify({...outcome,assets:undefined,observed:undefined}));
