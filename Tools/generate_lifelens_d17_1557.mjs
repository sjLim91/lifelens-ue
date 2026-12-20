#!/usr/bin/env node
// Approved test-only fixture generator. No network requests, no user data, no upload.
// Run from the official runner after staging the *same* immutable Pages Core pair
// for BOTH browser arms. Writes only to the explicit, freshly created QA directory.
import assert from 'node:assert/strict';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';

const [loaderPath, wasmPath, output, livingControl, terminalControl] = process.argv.slice(2);
if (!loaderPath || !wasmPath || !output || Boolean(livingControl) !== Boolean(terminalControl))
  throw Error('usage: node generate-1557-fixtures.mjs core.mjs core.wasm NEW-QA-DIR [living_generated_fixture terminal_generated_fixture]');
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const pins = {
  pages: '2752aefe36da4dc6e332e9288717dbf73337d3b0',
  core: 'e79ea98dc8fe2aeced74cd89995a214d728b18d9',
  reference: '6b4faf5949f4298e1c22b488a7ccf01e284bbacd',
  candidate: 'f1e426a82e28c4eee1a51da3d789e0b1b908447d',
  loader: 'd2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642',
  wasm: '5a21656c426345d0fb33a432672470a3a385989d6c6ef88f309446bf4418f2a7',
};
const wasm = await readFile(wasmPath);
assert.equal(sha256(wasm), pins.wasm);
assert.equal(sha256(await readFile(loaderPath)), pins.loader);
const { default: init } = await import(pathToFileURL(resolve(loaderPath)).href);
const M = await init({ wasmBinary: wasm });
const raw = sim => Buffer.from(sim.saveSnapshotBase64(), 'base64');
const identity = sim => {
  const world = JSON.parse(sim.worldOverviewJson());
  return { seed: world.seed ?? world.worldSeed, generation: world.generationVersion, minute: world.minute };
};
const residents = sim => JSON.parse(sim.residentsJson()).residents;
const runtime = sim => JSON.parse(sim.residentRuntimeJson()).residents;
const amount = (inv, mat) => inv.filter(v => v.material === mat).reduce((n, v) => n + v.quantity, 0);
const state = (sim, id, mat) => {
  const actor = residents(sim).find(r => r.id === id);
  const record = runtime(sim).find(r => r.id === id);
  const civ = JSON.parse(sim.civilizationWorldWindowJson(0, 30, -36, 1));
  const storage = civ.storages.find(s => s.id === '1');
  const facility = civ.facilities.find(f => f.id === '1');
  assert.equal(actor.alive, true);
  assert.deepEqual([facility.gridX, facility.gridY], [976,-1139]);
  return {
    ...identity(sim), actor: id, name: actor.name, sex: actor.sex, actorGrid: [record.gridX, record.gridY],
    held: amount(actor.civilization.inventory, mat), stock: storage ? amount(storage.inventory, mat) : null,
    delivered: facility.requirements.find(req => req.material === 'Wood')?.delivered ?? null,
    facilityState: facility.state, linkedStorage: facility.linkedStorage, phase: record.presentation.phase,
    token: record.presentation.contextActionToken, facilityAction: record.presentation.facilityAction,
    intent: record.presentation.civilizationIntent, storage: record.presentation.civilizationStorage,
    item: record.presentation.civilizationItem, material: record.presentation.civilizationMaterial,
    quantity: record.presentation.civilizationQuantity, issued: record.presentation.issuedMinute,
    duration: record.presentation.durationTicks,
  };
};
const files=[];
function capture(sim, tag, record, expected) {
  const representation = raw(sim);
  const fresh = new M.LifeLensWebClient();
  try {
    assert.equal(fresh.restoreSnapshotBase64(representation.toString('base64')), true);
    assert.deepEqual(identity(sim), identity(fresh));
    assert.equal(Buffer.compare(raw(fresh), representation), 0, tag+' exact reload');
  } finally { fresh.delete(); }
  files.push({ bytes: representation, item: { tag, ...record, expected,
    file: tag+'.llsave', bytes: representation.length, sha256: sha256(representation) } });
}

const seed = '874213954';
const sim = new M.LifeLensWebClient();
try {
  assert.equal(sim.newGame(seed, '', 4), true);
  assert.deepEqual(identity(sim), {seed,generation:4,minute:480});
  sim.runMinutes(361);
  const pending = state(sim,'2','Wood');
  assert.deepEqual([pending.minute,pending.phase,pending.token,pending.issued,pending.facilityAction,
    pending.material,pending.duration,pending.quantity,pending.actorGrid],
    [841,'Interacting','36',840,'DeliverMaterial','Wood',4,1,[977,-1140]]);
  capture(sim,'delivery-pending',pending,{ reference: '원시 저장소에 나무 자재 전달 중', candidate: '원시 저장소 납품 지점 근처 · 나무 자재', forbids: '건설 자재 납품 완료' });
  sim.runMinutes(1);
  const paid = state(sim,'2','Wood');
  assert.deepEqual([paid.minute,paid.token,paid.delivered-pending.delivered,paid.held-pending.held],[842,'0',1,-1]);
  capture(sim,'delivery-paid',paid,{ both: '건설 자재 납품 완료 · 나무 1개' });
  sim.runMinutes(6031-842);
  const slot = state(sim,'1','PlantFood');
  assert.deepEqual([slot.minute,slot.phase,slot.intent,slot.token,slot.issued,slot.storage,
    slot.facilityState,slot.linkedStorage,slot.material,slot.duration,slot.held,slot.stock,slot.actorGrid],
    [6031,'Interacting','Store','232',6030,'1','Operational','1','PlantFood',3,3,2,[977,-1138]]);
  capture(sim,'store-pending',slot,{ reference:'공동 저장소에 식물성 먹거리 보관하는 중',
    candidate:'공동 저장소에 식물성 먹거리 보관 시도 중', forbids:'보관함' });
  sim.runMinutes(1);
  const stocked = state(sim,'1','PlantFood');
  assert.deepEqual([stocked.minute,stocked.token,stocked.held,stocked.stock,stocked.quantity],[6032,'0',2,3,1]);
  capture(sim,'store-paid',stocked,{ both:'공동 저장소에 식물성 먹거리 1개 보관함' });
} finally { sim.delete(); }

let deathControl = 'NOT_RUN_EXISTING_GENERATED_FIXTURES_NOT_PROVIDED';
if (livingControl) {
  const entries = [
    ['alive-sleeping',livingControl,'c574c4d263bedccc59711212f8f4f6448ce3c8440ba4e3c030a9a41607448060',971280,true,
      { both:'야외 취침 중', historyDeath:false }],
    ['deceased',terminalControl,'a153931e5a2703b4260d05dea12a8b1028c62b4cba861ae299d80606084146b1',972720,false,
      { reference:'대기', candidate:'사망', historyDeath:true }],
  ];
  for (const [tag,file,digest,minute,alive,expected] of entries) {
    const old=await readFile(file);
    assert.equal(sha256(old),digest,tag+' original QA fixture');
    const control=new M.LifeLensWebClient();
    try {
      assert.equal(control.restoreSnapshotBase64(old.toString('base64')),true);
      assert.deepEqual(identity(control),{seed,generation:4,minute});
      const a=residents(control).find(r=>r.id==='5');
      const p=runtime(control).find(r=>r.id==='5')?.presentation;
      assert.equal(a.alive,alive);
      if (alive) assert.equal(p?.physicalGoal,'Sleep');
      capture(control,tag,{...identity(control),actor:'5', name:a.name, sex:a.sex, alive, phase:p?.phase, originalSha256:digest},expected);
    } finally {control.delete();}
  }
  deathControl='EXISTING_GENERATED_FIXTURES_NORMALIZED';
}

await mkdir(output);
for (const { bytes, item } of files) await writeFile(join(output,item.file),bytes,{flag:'wx'});
const manifest={pins, scope:'same-Core source fixture generation or read-only normalization; no browser execution',
  deathControl, database:'LifeLensContinuingWorld', version:1, store:'checkpoints', key:'active-world',
  cases:files.map(f=>f.item)};
await writeFile(join(output,'manifest.json'), JSON.stringify(manifest,null,2)+'\n', {flag:'wx'});
console.log(JSON.stringify(manifest,null,2));
