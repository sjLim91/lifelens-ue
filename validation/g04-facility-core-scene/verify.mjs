import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
globalThis.window=globalThis;globalThis.document={currentScript:null};
assert.equal(fs.readFileSync('runtime/RUNTIME_COMMIT.txt','utf8').trim(),'bd272a4021204c6e47f418e84a9fd26f5c252342');
const {default:factory}=await import('data:text/javascript;base64,'+fs.readFileSync('runtime/lifelens_core.js').toString('base64'));
const m=await factory({wasmBinary:fs.readFileSync('runtime/lifelens_core.wasm'),locateFile:x=>x});
const c=new m.LifeLensWebClient();
const native=JSON.parse(fs.readFileSync('results/core-native-fixture.json','utf8'));
const bytes=fs.readFileSync('results/core-facility.lls'), saved=bytes.toString('base64');
assert(c.restoreSnapshotBase64(saved),'same-source Web WASM cannot load native fixture');
const world=JSON.parse(c.worldOverviewJson());assert.equal(world.worldSeed,native.seed);assert.equal(world.minute,native.minute);
const rows=[];
for(const gold of native.facilities){
 // Sample possible public chunk spans without guessing the contract value;
 // only the candidate window containing the original exact trace is accepted.
 const matches=[];
 for(const cells of [8,16,32,64]){
  const cx=Math.floor(gold.x/cells),cy=Math.floor(gold.y/cells);
  const terrain=JSON.parse(c.terrainWindowJson(cx,cy,5));
  const {humanTraces}=JSON.parse(c.humanTracesWindowJson(cx,cy,5));
  const t=humanTraces.entries.find(x=>x.kind==='Facility'&&x.facilityKind===gold.kind&&x.gridX===gold.x&&x.gridY===gold.y);
  if(t)matches.push({cells,cx,cy,trace:t,terrain:terrain.chunks.length});
 }
 assert(matches.length>0,JSON.stringify(gold));
 const q=matches[0];const t=q.trace;
 assert(gold.kind==='Shelter'?t.state==='UnderConstruction'&&t.deliveredMaterialUnits>0:t.state==='Operational');
 rows.push({...gold,matches});
}
fs.writeFileSync('results/core-web-scene-proof.json',JSON.stringify({seed:world.worldSeed,minute:world.minute,sha256:createHash('sha256').update(bytes).digest('hex'),rows},null,2)+'\n');
console.log('CORE_WEB_SCENE '+JSON.stringify(rows));
c.delete();
