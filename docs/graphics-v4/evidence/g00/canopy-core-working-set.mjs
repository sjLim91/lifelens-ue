import fs from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
globalThis.window=globalThis;globalThis.document={currentScript:null};
const r='pages/runtime/';
const {default:make}=await import('data:text/javascript;base64,'+fs.readFileSync(r+'lifelens_core.js').toString('base64'));
const w=await make({wasmBinary:fs.readFileSync(r+'lifelens_core.wasm'),locateFile:f=>f});
const saves=[['2',18,35,498,'a475797ff7ffaecabfa064d4207c7aff1997f5e688743b793074cd40cad7481f'],['12345',-26,-18,488,'85503d78af44ba8b3848ddf1bee01cb0c9a9d441db33877e0a4d449f9da1f990']];
const rows=[];
for(const [seed,x,y,minute,sha256] of saves){
 const c=new w.LifeLensWebClient();assert(c.newGame(seed,'',4));c.runMinutes(minute-JSON.parse(c.worldOverviewJson()).minute);
 const save=c.saveSnapshotBase64();assert.equal(createHash('sha256').update(Buffer.from(save,'base64')).digest('hex'),sha256);
 for(const rad of [10,12,16])for(const [a,b] of [[x,y],[x+2,y],[x+2,y+2]]){
  const t=JSON.parse(c.terrainWindowJson(a,b,rad));assert(t.available);
  const keys=t.chunks.filter(q=>q.waterKind!=='Ocean'&&q.waterKind!=='Lake'&&Number(q.forestCoverage01)>=.18).map(q=>q.x+':'+q.y);
  rows.push({seed,minute,x:a,y:b,rad,chunks:t.chunks.length,eligible:keys.length,unique:new Set(keys).size});
 }
 assert.equal(c.saveSnapshotBase64(),save);c.delete();
}
fs.writeFileSync('profile-results/move-offline-working-set.json',JSON.stringify(rows,null,2)+'\n');
console.table(rows);
