import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
globalThis.window=globalThis;globalThis.document={currentScript:null};
assert.equal(fs.readFileSync('runtime/RUNTIME_COMMIT.txt','utf8').trim(),'bd272a4021204c6e47f418e84a9fd26f5c252342');
const {default:make}=await import('data:text/javascript;base64,'+fs.readFileSync('runtime/lifelens_core.js').toString('base64'));
const core=await make({wasmBinary:fs.readFileSync('runtime/lifelens_core.wasm'),locateFile:x=>x});
const species=process.env.QA_SPECIES;
assert(['Tiger','Deer','Wolf'].includes(species));
let candidate;
const diagnostic=[];
for(const worldSeed of ['2','8','12345','12','29','54','89','122','337','509','991','3023']){
 const c=new core.LifeLensWebClient();
 assert(c.newGame(worldSeed,'',4));
 c.runMinutes(480);
 const minute=JSON.parse(c.worldOverviewJson()).minute;
 const inspected={worldSeed,minute,chunks:0,total:0,species:{}};
 diagnostic.push(inspected);
 for(let y=-41;y<=41&&!candidate;y+=7)for(let x=-41;x<=41&&!candidate;x+=7){
  const win=JSON.parse(c.terrainWindowJson(x,y,4));
  const animals=win.wildlife?.animals??[];
  inspected.chunks+=win.chunks?.length??0;
  inspected.total+=animals.length;
  for(const a of animals)inspected.species[a.species]=(inspected.species[a.species]??0)+1;
  const animal=animals.filter(a=>a.species===species&&Number.isFinite(a.gridX+a.gridY)&&a.ageDays>=120).sort((a,b)=>b.ageDays-a.ageDays)[0];
  if(!animal)continue;
  const cx=Math.floor(animal.gridX/32),cy=Math.floor(animal.gridY/32),u=animal.gridX/32-cx,v=animal.gridY/32-cy;
  const terrain=JSON.parse(c.terrainWindowJson(cx,cy,2)),chunk=terrain.chunks.find(q=>q.x===cx&&q.y===cy);
  if(!chunk||!Number.isFinite(chunk.elevation01)||!terrain.wildlife?.animals?.some(a=>a.id===animal.id))continue;
  const elev=chunk.elevationSamples?.[Math.round(v*16)*17+Math.round(u*16)]??chunk.elevation01;
  const snapshotBase64=c.saveSnapshotBase64();
  candidate={animal,cx,cy,u,v,elev,key:'active-world',schemaVersion:1,savedAtWallMs:1,earthOrigin:null,worldSeed,minute,snapshotBase64,
    digest:createHash('sha256').update(Buffer.from(snapshotBase64,'base64')).digest('hex')};
 }
 c.delete();if(candidate)break;
}
console.log('G04_WILDLIFE_WINDOW_SEARCH '+JSON.stringify(diagnostic));
assert(candidate,'no actual selected species appeared in sampled Core windows');
const {snapshotBase64,...meta}=candidate;
console.log('G04_NATIVE_WILDLIFE_FIELD '+JSON.stringify(meta));
fs.writeFileSync('results/wildlife-case.json',JSON.stringify(candidate));