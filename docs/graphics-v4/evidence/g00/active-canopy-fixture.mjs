import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
globalThis.window=globalThis;globalThis.document={currentScript:null};
const read=x=>fs.readFileSync('runtime/'+x);
assert.equal(read('RUNTIME_COMMIT.txt').toString().trim(),'bd272a4021204c6e47f418e84a9fd26f5c252342');
const {default:make}=await import('data:text/javascript;base64,'+read('lifelens_core.js').toString('base64'));
const w=await make({wasmBinary:read('lifelens_core.wasm'),locateFile:x=>x});
const list=[['2',18,35,498,'a475797ff7ffaecabfa064d4207c7aff1997f5e688743b793074cd40cad7481f'],['12345',-26,-18,488,'85503d78af44ba8b3848ddf1bee01cb0c9a9d441db33877e0a4d449f9da1f990']];
for(const [seed,x,y,minute,sha] of list){
 const c=new w.LifeLensWebClient();assert(c.newGame(seed,'',4));c.runMinutes(minute-JSON.parse(c.worldOverviewJson()).minute);
 const saved=c.saveSnapshotBase64();
 assert.equal(createHash('sha256').update(Buffer.from(saved,'base64')).digest('hex'),sha);
 const windows=[[x,y],[x+2,y],[x+2,y+2]].map(([a,b])=>{
  const terrain=JSON.parse(c.terrainWindowJson(a,b,16));
  assert(terrain.available&&terrain.chunks.length===1089);
  return {x:a,y:b,terrain,environment:JSON.parse(c.dynamicEnvironmentJson(a,b))};
 });
 const residents=JSON.parse(c.residentsJson()).residents,civilization=JSON.parse(c.civilizationWorldJson(64));
 assert.equal(c.saveSnapshotBase64(),saved);c.delete();
 fs.writeFileSync('site/seed-'+seed+'.json',JSON.stringify({seed,minute,sha,windows,residents,civilization}));
}
