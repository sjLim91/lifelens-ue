import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const dir='web/public/runtime';
const js=readFileSync(dir+'/lifelens_core.js');
const wasmBinary=readFileSync(dir+'/lifelens_core.wasm');
globalThis.window=globalThis;
globalThis.document={ currentScript:null };
const {default:create}=await import('data:text/javascript;base64,'+js.toString('base64'));
const module=await create({wasmBinary,locateFile:p=>p});
const a=new module.LifeLensWebClient();
const b=new module.LifeLensWebClient();
try{
  for(const client of [a,b]) assert(client.newGame('12345','',4));
  const spawn=JSON.parse(a.residentsJson());
  const people=spawn.residents;
  const point=people.find(r=>Number.isFinite(r.gridX)&&Number.isFinite(r.gridY));
  assert(point,'no resident with observed grid coordinates');
  const center=[Math.floor(point.gridX/32),Math.floor(point.gridY/32)];
  const methods=Object.getOwnPropertyNames(Object.getPrototypeOf(a)).sort();
  const count=(items,key)=>items.reduce((out,item)=>{const k=item[key]??'unspecified';out[k]=(out[k]??0)+1;return out;},{});
  const proof=[];
  for(const target of [480,491,540,1200,1440]){
    for(const client of [a,b]){
      const now=JSON.parse(client.worldOverviewJson()).minute;
      if(target>now) client.runMinutes(target-now);
    }
    const before=a.saveSnapshotBase64();
    assert.equal(before,b.saveSnapshotBase64(),'independent same-seed replay diverged');
    const overview=JSON.parse(a.worldOverviewJson());
    const terrain=JSON.parse(a.terrainWindowJson(...center,3));
    const residents=JSON.parse(a.residentsJson()).residents.map(r=>({
      id:r.id,gridX:r.gridX,gridY:r.gridY,action:r.currentAction}));
    const civilization=JSON.parse(a.civilizationWorldJson(64));
    const environment=methods.includes('dynamicEnvironmentJson')?JSON.parse(a.dynamicEnvironmentJson(...center)):null;
    const h=terrain.chunks.map(c=>c.elevation01);
    assert.equal(a.saveSnapshotBase64(),before,'read-only observation changed checkpoint bytes');
    proof.push({minute:overview.minute,worldSeed:overview.worldSeed,center,
      chunks:terrain.chunks.length,water:count(terrain.chunks,'waterKind'),
      biomes:count(terrain.chunks,'biome'),minElevation:Math.min(...h),maxElevation:Math.max(...h),
      wildlife:count(terrain.wildlife?.animals??[],'species'),
      residents,facilityCount:civilization.facilities?.length,
      environment:environment&&{summary:environment.summary,calendar:environment.calendar},
      snapshotSha256:createHash('sha256').update(Buffer.from(before,'base64')).digest('hex')});
  }
  console.log(JSON.stringify({methods,proof},null,2));
}finally{ a.delete(); b.delete(); }
