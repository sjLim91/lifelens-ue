import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { adaptG01Scene } from './repo/web/src/render/g01-scene-draft-local';
const fixture=JSON.parse(fs.readFileSync('results/g01-scene-fixture-local.json','utf8'));
const cam={zoom:1.7,panX:3,panZ:-2};
const digest=(x:unknown)=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const rows=[];
for(const f of fixture){
  assert.equal(String(f.overview.worldSeed),f.seed);assert.equal(f.overview.minute,f.minute);
  const input={...f,centerX:f.x,centerY:f.y};
  const before=digest(input);
  const scene=adaptG01Scene(input,cam);
  assert(scene.available,JSON.stringify(scene));
  assert.equal(scene.worldSeed,f.seed);
  assert.equal(scene.minute,f.minute);
  assert.equal(scene.coordinate.cellSize,.25);
  assert.deepEqual(scene.terrain,input.terrain);
  assert.deepEqual(scene.civilization,input.civilization);
  assert.deepEqual(scene.environment,input.environment);
  assert.deepEqual(scene.worldObjects,input.worldObjects);
  assert.deepEqual(scene.residents.map(r=>r.observation),input.residents);
  assert.deepEqual(scene.wildlife.map(r=>r.observation),input.terrain.wildlife.animals);
  for(const obj of [...scene.residents,...scene.wildlife]){
    if(!obj.position)continue;
    assert.equal(obj.position.x, obj.position.gridX*.25);
    assert.equal(obj.position.z, obj.position.gridY*.25);
    assert.equal(obj.position.localX+scene.coordinate.originWorldX,obj.position.x);
    assert.equal(obj.position.localZ+scene.coordinate.originWorldZ,obj.position.z);
  }
  assert(Object.isFrozen(scene.terrain.chunks[0].elevationSamples));
  assert.notStrictEqual(scene.terrain.chunks[0],input.terrain.chunks[0]);
  assert.throws(()=>{(scene.terrain.chunks[0].elevationSamples as number[])[0]=-999;},TypeError);
  assert.throws(()=>{(scene.camera as any).zoom=-999;},TypeError);
  assert.equal(digest(input),before);
  assert.deepEqual(adaptG01Scene(input,{...cam,zoom:NaN}),{available:false,reason:'camera'});
  assert.deepEqual(adaptG01Scene({...input,centerX:f.x+1},cam),{available:false,reason:'terrain-window'});
  assert.deepEqual(adaptG01Scene({...input,terrain:{...input.terrain,chunks:[...input.terrain.chunks,input.terrain.chunks[0]]}},cam),{available:false,reason:'terrain-duplicate'});
  const noPos=adaptG01Scene({...input,residents:[{...input.residents[0],hasPosition:false}]},cam);
  assert(noPos.available);assert.equal(noPos.residents[0].position,null);
  rows.push({seed:f.seed,minute:f.minute,snapshotSha256:f.sha,coreCommit:f.coreCommit,coreInputSha256:before,unchanged:digest(input)===before,
    placedResidents:scene.residents.filter(x=>x.position).length,wildlife:scene.wildlife.length,chunks:scene.terrain.chunks.length,
    samples:scene.terrain.chunks.reduce((n,c)=>n+(c.elevationSamples?.length??0),0),sceneSha256:digest(scene)});
}
fs.writeFileSync('results/g01-scene-invariant-local.json',JSON.stringify({rows},null,2)+'\n');
console.log(rows);
