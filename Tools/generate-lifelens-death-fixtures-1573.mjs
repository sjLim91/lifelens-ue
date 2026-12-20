#!/usr/bin/env node
// Official Pages Core only. Source-generated QA worlds; no user save, no forced death.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {resolve, join} from 'node:path';
import {pathToFileURL} from 'node:url';

const [runtimePath, outputPath] = process.argv.slice(2);
assert(runtimePath && outputPath, 'Usage: node generate-lifelens-death-fixtures-1573.mjs PAGES_RUNTIME NEW_OUTPUT_DIR');
const pins = {
  pages: '46f4c9e4aca2749edf385b7a79624e2304e113bd',
  core: 'e79ea98dc8fe2aeced74cd89995a214d728b18d9',
  reference: '3930e399ba382917799cf55b2709518bb4694708',
  referenceTree: '28251029e74abfd68740d2de55135525a85cdff8',
  candidate: '986dac26281c8deeb3a5e9862970dbcda0bbb599',
  candidateTree: '526b73239f370b1ddfe9ad12c1f9349e64797022',
  referencePagesEntrySha256: '82cfa61f6c548510d4d5b15051f78d2d65fe76a8711b3aaa9b87c652809d6d18',
  loader: 'd2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642',
  wasm: '5a21656c426345d0fb33a432672470a3a385989d6c6ef88f309446bf4418f2a7',
};
const pinned = [
  {seed:'2', actor:'2', name:'Hyunwoo', koName:'현우', activity:'Drink', death:22320,
   predecessor:'67942693403ebc1b28eba16dcbb8280208cc8dbead3055765b07f49ab4b49080',
   step:'aa31b9992e61ca4cce6e0a9578797b97b21d6d7a5772b475cee91ce195b82b41',
   three:'60d60064b07bdae4b12d103dbe6724dee41e6eb882eb667815c18a49d33bd11a'},
  {seed:'874213955', actor:'3', name:'Jia', koName:'지아', activity:'UseToilet', death:81360,
   predecessor:'4eb3b02a9089f8cbf7e5d56213b245deea17e4b146fb8804d9f4648bbfce6413',
   step:'bcd3e73dfeb67b02ad02ecb3f9e56eef5f16d26ba5000ddb1c4bd25bf9e30351',
   three:'e7f104d457e3e913ce1211fca087931d7e174e966611b22d1eadd5e7ffe1c11e'},
];
const runtime = resolve(runtimePath), output = resolve(outputPath);
const hash = (x) => createHash('sha256').update(x).digest('hex');
const [loader,wasm,stamp] = await Promise.all(['lifelens_core.js','lifelens_core.wasm','RUNTIME_COMMIT.txt'].map(f => readFile(join(runtime,f))));
assert.equal(hash(loader), pins.loader);
assert.equal(hash(wasm), pins.wasm);
assert.equal(stamp.toString().trim(), pins.core);
await mkdir(output, {recursive:false,mode:0o700});
const loaderPath = join(output,'self-contained-core-loader.mjs');
await writeFile(loaderPath,loader,{flag:'wx',mode:0o600});
const {default:init} = await import(pathToFileURL(loaderPath).href);
const core = await init({wasmBinary:wasm});
const world = x => JSON.parse(x.worldOverviewJson());
const runtimeDetail = x => JSON.parse(x.residentRuntimeJson()).residents;
const full = x => JSON.parse(x.residentsJson()).residents;
const save = x => Buffer.from(x.saveSnapshotBase64(),'base64');
const alive = x => runtimeDetail(x).filter(r=>r.alive===true).map(r=>String(r.id)).sort();
const dead = x => full(x).filter(r=>r.alive===false && Number.isInteger(Number(r.deathMinute))).map(r=>({
  actor:String(r.id), name:r.name, nameKo:r.name==='Hyunwoo' ? '현우' : r.name==='Jia' ? '지아' : null,
  minute:Number(r.deathMinute), hasDeathEvent:r.lifeHistory?.some(ev=>ev.type==='Death') ?? false,
})).sort((a,b)=>a.minute-b.minute || a.actor.localeCompare(b.actor));

function capture(client, tag, actor, seed) {
  const worldRow = world(client);
  const person = runtimeDetail(client).find(r=>String(r.id)===actor);
  const data = save(client);
  return {data, proof:{tag,actor,seed,minute:worldRow.minute, bytes:data.length, sha256:hash(data),
    residentsLiving: worldRow.livingResidents, residentsDeceased: worldRow.deceasedResidents,
    livingIds:alive(client), deaths:dead(client), selectedActor:person==null ? null :
      {name:person.name, alive:person.alive, activity:person.activityLabel, active:person.presentation?.active ?? null,
        gridX:person.gridX ?? null, gridY:person.gridY ?? null}}};
}
function reopenTwice(fresh, bytes) {
  for(let times=0;times<2;times++) {
    assert(fresh.restoreSnapshotBase64(bytes.toString('base64')));
    assert.deepEqual(save(fresh), bytes, 'fresh-client initial restore changed bytes');
  }
}
function advance(x,n){ const old=world(x).minute; x.runMinutes(n); assert.equal(world(x).minute,old+n); }
const cases=[];
for (const item of pinned) {
  const endless = new core.LifeLensWebClient(), branch = new core.LifeLensWebClient(), second = new core.LifeLensWebClient();
  try {
    assert(endless.newGame(item.seed,'',4));
    assert.equal(world(endless).minute,480);
    assert.equal(world(endless).livingResidents,4);
    assert.equal(world(endless).deceasedResidents,0);
    const start=item.death-1;
    while(world(endless).minute<start) advance(endless,Math.min(start-world(endless).minute,1440));
    const p=capture(endless,'predecessor',item.actor,item.seed);
    assert.equal(p.proof.sha256,item.predecessor,'historical predecessor SHA mismatch');
    assert.equal(p.proof.selectedActor.name,item.name);
    assert.equal(p.proof.selectedActor.alive,true);
    assert.equal(p.proof.selectedActor.activity,item.activity);
    assert.equal(p.proof.deaths.some(x=>x.actor===item.actor),false);
    reopenTwice(branch,p.data);
    advance(branch,1);
    const s=capture(branch,'one-minute',item.actor,item.seed);
    assert.equal(s.proof.sha256,item.step,'historical actual death minute SHA mismatch');
    assert.equal(s.proof.livingIds.includes(item.actor),false);
    assert(s.proof.deaths.some(x=>x.actor===item.actor && x.name===item.name && x.minute===item.death));
    assert.deepEqual(s.proof.deaths.filter(x=>x.minute>start).map(x=>x.actor),[item.actor]);
    reopenTwice(second,s.data);
    advance(second,2);
    assert.equal(hash(save(second)),item.three,'three-minute continuation changed from preserved proof');
    reopenTwice(branch,p.data);
    for(let j=0;j<4;j++) advance(branch,360); // production FAST_FORWARD_CHUNK_MINUTES
    const d=capture(branch,'one-day',item.actor,item.seed);
    assert.equal(d.proof.minute,start+1440);
    assert(d.proof.deaths.some(x=>x.actor===item.actor && x.minute===item.death));
    assert.equal(d.proof.livingIds.includes(item.actor),false);
    reopenTwice(second,p.data); advance(second,1440);
    assert.deepEqual(save(second),d.data,'chunked real fast-forward versus continuous Core diverged');
    reopenTwice(second,d.data);
    const newlyDeceased=d.proof.deaths.filter(x=>x.minute>start);
    assert.deepEqual(newlyDeceased.map(x=>x.actor),[item.actor], 'unexpected natural death within supported window');
    const file=item.seed+'-predecessor.llsave';
    await writeFile(join(output,file),p.data,{flag:'wx',mode:0o600});
    // Only the predecessor is used to prime fresh loopback profile. No successor fixture
    // is allowed into IndexedDB: read actual product autosave/fast-forward writes instead.
    cases.push({seed:item.seed,actor:item.actor,name:item.name,nameKo:item.koName,deathMinute:item.death,
      activity:item.activity,predecessor:{file,...p.proof},step:s.proof,skip:d.proof,
      chunkedEqualsContinuous:true,doubleReopenBytes:true});
    console.log(JSON.stringify({seed:item.seed,knownInitial:480, checkpoints:[p.proof,s.proof,d.proof]}));
  } finally { second.delete();branch.delete();endless.delete(); }
}
const manifest={pins, database:'LifeLensContinuingWorld',store:'checkpoints',key:'active-world',version:1,scope:'fresh public Core natural cases, no user data',cases};
await writeFile(join(output,'manifest.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx',mode:0o600});

