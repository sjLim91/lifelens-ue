import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const dir='web/dist/runtime';
const js=readFileSync(dir+'/lifelens_core.js');
const wasmBinary=readFileSync(dir+'/lifelens_core.wasm');
globalThis.window=globalThis;
globalThis.document={ currentScript:null };
const {default:create}=await import('data:text/javascript;base64,'+js.toString('base64'));
const module=await create({wasmBinary,locateFile:p=>p});
const [seed='12345', minuteArg='488', x='-26', y='-18']=process.argv.slice(2);
const generationVersion=4, minute=Number(minuteArg), center=[Number(x),Number(y)], radius=2;
assert(Number.isSafeInteger(minute) && center.every(Number.isSafeInteger));
const digest=value=>createHash('sha256').update(value).digest('hex');
function replay(){
  const client=new module.LifeLensWebClient();
  try{
    assert(client.newGame(seed,'',generationVersion));
    const initial=JSON.parse(client.worldOverviewJson()).minute;
    client.runMinutes(minute-initial);
    const save=client.saveSnapshotBase64();
    const terrain=JSON.parse(client.terrainWindowJson(...center,radius));
    assert.equal(terrain.worldSeed,seed);
    assert.equal(JSON.parse(client.worldOverviewJson()).minute,minute);
    assert.equal(client.saveSnapshotBase64(),save);
    return {saveSha256:digest(Buffer.from(save,'base64')), terrain};
  }finally{
    client.delete();
  }
}
const a=replay();
assert.deepEqual(a,replay());
assert.equal(a.terrain.chunks.length,25);
const byCoordinate=new Map(a.terrain.chunks.map(chunk=>[`${chunk.x}:${chunk.y}`,chunk]));
const seams=[];
const water=kind=>kind==='Ocean'||kind==='Lake';
for(const first of a.terrain.chunks){
  assert.equal(first.elevationSamples.length,289);
  for(const [dx,dy] of [[1,0],[0,1]]){
    const second=byCoordinate.get(`${first.x+dx}:${first.y+dy}`);
    if(!second) continue;
    const values=Array.from({length:17},(_,i)=>[
      first.elevationSamples[dx?i*17+16:272+i],
      second.elevationSamples[dx?i*17:i]
    ]);
    seams.push({a:[first.x,first.y],b:[second.x,second.y],values,waterBoundary:water(first.waterKind)!==water(second.waterKind),
      maxHeightDelta:Math.max(...values.map(([left,right])=>Math.abs(left-right)))});
  }
}
const fixture={seed,generationVersion,minute,center,radius,wasmSha256:digest(wasmBinary),saveSha256:a.saveSha256,
  chunks:a.terrain.chunks.map(({x,y,elevation01,elevationSamples,waterKind,downstreamChunkX,downstreamChunkY,hasDownstream,biome})=>
    ({x,y,elevation01,elevationSamples,waterKind,downstreamChunkX,downstreamChunkY,hasDownstream,biome})),seams};
console.log(JSON.stringify(fixture,null,2));
