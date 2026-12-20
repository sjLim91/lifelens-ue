#!/usr/bin/env node
// LifeLens #1570: fresh public seed, fixed Core. No external or existing save inputs.
import assert from 'node:assert/strict';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const pins = {
  pages:'c676967ea61969510ea760b4db4200d8b528c646',
  core:'e79ea98dc8fe2aeced74cd89995a214d728b18d9',
  reference:'6f300312120c8f3d5b8250558bb81cc679d9abe5',
  candidate:'eec0e9b2992c4590d3229c0c1fc758d4e938672e',
  referencePagesEntrySha256:'4bebb208f5277529530cd96e925e12cccae9d2a790c651f0e016a825ef6bd1c0',
  loader:'d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642',
  wasm:'5a21656c426345d0fb33a432672470a3a385989d6c6ef88f309446bf4418f2a7',
};
const [loader, wasmFile, out] = process.argv.slice(2);
assert.equal(process.argv.length, 5, 'pass exact-loader.mjs exact-wasm and a new disposable output directory');
const hash = b => createHash('sha256').update(b).digest('hex');
const wasm = readFileSync(wasmFile);
assert.equal(hash(readFileSync(loader)), pins.loader);
assert.equal(hash(wasm), pins.wasm);
const {default:init}=await import(pathToFileURL(resolve(loader)).href);
const M=await init({wasmBinary:wasm});
const c=new M.LifeLensWebClient(), restored=new M.LifeLensWebClient();
const seed='874213954', generation=4, actor='2', site='1';
const targets = [
  ['plan-before',580,55938,'889d0f129dd9eb4078ad093d118073dbbead4a200f1a7ebc40ab6ead119f07e3'],
  ['ordinary-plan',581,57254,'b3b11b1c249cdf38eec858eed05afcc30e5ccdd56756a2f82e648088f6049769'],
  ['delivery-pending',841,98318,'b4066b21310197a3919bd3080ee20bb988e7fe8ccd93c41e27d40ed8856d3d85'],
  ['delivery-paid',842,99114,'52be1dbca2c609fa1673b6174d44309d032012b6a4d1402016caf5c581d5a61f'],
];
const raw=m=>Buffer.from(m.saveSnapshotBase64(),'base64');
const actualMinute=m=>JSON.parse(m.worldOverviewJson()).minute;
const actualResident=m=>JSON.parse(m.residentsJson()).residents.find(x=>x.id===actor);
function inspect(m) {
  const r=actualResident(m);
  assert.equal(r.name,'Minseok'); assert.equal(r.sex,'Male');
  const p=r.presentation;
  const memories=r.memories.filter(w=>w.who===actor&&w.sourceCharacter===actor&&
    w.witnessed&&w.source==='DirectWitness'&&w.minute===p.issuedMinute&&
    w.tags?.[0]==='action_experience'&&w.tags[1]?.startsWith('Civilization:Craft:PrimitiveStorage:')&&w.tags[2]==='success');
  assert.ok(memories.length<=1);
  const facility=JSON.parse(m.civilizationWorldWindowJson(0,30,-36,1)).facilities.find(x=>x.id===site);
  return {
    technique:p.civilizationTechnique, intent:p.civilizationIntent, material:p.civilizationMaterial,
    phase:p.phase, active:p.active, action:p.facilityAction, facilityId:p.facilityId,
    target:[p.targetGridX,p.targetGridY], actorGrid:[r.gridX,r.gridY],
    issued:p.issuedMinute, token:p.contextActionToken, duration:p.durationTicks,
    quantity:p.civilizationQuantity,
    directOp:memories[0]?.tags[1] ?? null, directActor:memories[0]?.who ?? null,
    wood:r.civilization.inventory.filter(x=>x.material==='Wood').reduce((n,v)=>n+v.quantity,0),
    siteWood:facility?.requirements.find(x=>x.material==='Wood').delivered ?? null,
    siteState:facility?.state ?? null,
  };
}
const manifest={pins,scope:'fresh public seed; exact WASM-generated fixtures in runner temp; no existing save input',
  database:'LifeLensContinuingWorld',version:1,store:'checkpoints',key:'active-world',cases:[]};
const generated=new Map();
try {
  assert.ok(c.newGame(seed,'',generation)); assert.equal(actualMinute(c),480);
  for(const [tag,minute,bytes,sha256] of targets) {
    c.runMinutes(minute-actualMinute(c)); assert.equal(actualMinute(c),minute);
    const data=raw(c), p=inspect(c);
    assert.equal(data.byteLength,bytes); assert.equal(hash(data),sha256);
    assert.equal(p.technique,'PrimitiveStorage'); assert.equal(p.intent,'Craft');
    const row={tag,seed,generation,minute,actor,sex:'Male',file:tag+'.llsave',bytes,sha256,naturalProof:p};
    manifest.cases.push(row);
    generated.set(tag,{row,data});
  }
  const {row:{naturalProof:plan}}=generated.get('ordinary-plan');
  const {row:{naturalProof:pre}}=generated.get('plan-before');
  const {row:{naturalProof:pending}}=generated.get('delivery-pending');
  const {row:{naturalProof:paid}}=generated.get('delivery-paid');
  assert.equal(pre.phase,'Moving'); assert.equal(pre.token,'19');
  assert.equal(plan.phase,'Interacting'); assert.equal(plan.quantity,0); assert.equal(plan.issued,580);
  assert.equal(plan.directOp,'Civilization:Craft:PrimitiveStorage:Plan'); assert.equal(plan.directActor,actor);
  assert.equal(pending.action,'DeliverMaterial'); assert.equal(pending.facilityId,site); assert.equal(pending.token,'36');
  assert.equal(pending.phase,'Interacting'); assert.equal(pending.quantity,1); assert.equal(pending.wood,1); assert.equal(pending.siteWood,2);
  assert.equal(paid.action,'None'); assert.equal(paid.token,'0'); assert.equal(paid.duration,0);
  assert.equal(paid.material,'Wood'); assert.equal(paid.quantity,1); assert.equal(paid.issued,841);
  assert.equal(paid.directOp,'Civilization:Craft:PrimitiveStorage:DeliverMaterial'); assert.equal(paid.directActor,actor);
  assert.equal(paid.wood,0); assert.equal(paid.siteWood,3);
  for (const [input,live] of [['plan-before','ordinary-plan'],['delivery-pending','delivery-paid']]) {
    const a=generated.get(input), b=generated.get(live);
    assert.ok(restored.restoreSnapshotBase64(a.data.toString('base64')));
    assert.deepEqual(raw(restored),a.data);
    restored.runMinutes(1); assert.equal(actualMinute(restored),b.row.minute);
    assert.deepEqual(raw(restored),b.data);
    assert.deepEqual(inspect(restored),b.row.naturalProof);
    assert.ok(restored.restoreSnapshotBase64(b.data.toString('base64')));
    assert.deepEqual(raw(restored),b.data);
    assert.equal(actualResident(restored).presentation.active,false,'transient presentation is not persisted');
  }
  mkdirSync(out,{mode:0o700});
  for(const {row,data} of generated.values())writeFileSync(join(out,row.file),data,{mode:0o600,flag:'wx'});
  writeFileSync(join(out,'manifest.json'),JSON.stringify(manifest,null,2)+'\n',{mode:0o600,flag:'wx'});
  console.log(JSON.stringify(manifest,null,2)); // metadata/operations only: never emit save bytes.
} finally { restored.delete(); c.delete(); }
