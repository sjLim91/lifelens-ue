import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
globalThis.window=globalThis;globalThis.document={currentScript:null};
const coreCommit=fs.readFileSync('runtime/RUNTIME_COMMIT.txt','utf8').trim();
assert.equal(coreCommit,'bd272a4021204c6e47f418e84a9fd26f5c252342');
const {default:factory}=await import('data:text/javascript;base64,'+fs.readFileSync('runtime/lifelens_core.js').toString('base64'));
const wasm=await factory({wasmBinary:fs.readFileSync('runtime/lifelens_core.wasm'),locateFile:x=>x});
const samples=[],saves=new Map();
const tags=['wooded-ridge','wooded-gentle'];
for(const worldSeed of ['2','8','12345']){
 const c=new wasm.LifeLensWebClient();assert(c.newGame(worldSeed,'',4));
 const minute=510;c.runMinutes(minute-JSON.parse(c.worldOverviewJson()).minute);
 const snapshotBase64=c.saveSnapshotBase64();
 saves.set(worldSeed,{snapshotBase64,digest:createHash('sha256').update(Buffer.from(snapshotBase64,'base64')).digest('hex')});
 const visited=new Set();
 for(let y0=-45;y0<=45;y0+=9)for(let x0=-45;x0<=45;x0+=9){
  const terrain=JSON.parse(c.terrainWindowJson(x0,y0,4));
  for(const x of terrain.chunks){
   const k=x.x+':'+x.y;if(visited.has(k))continue;visited.add(k);
   if(x.waterKind!=='None'||(x.waterFootprintRadiusCells??0)>0||x.elevationSamples?.length!==289)continue;
   const rock=x.rockCoverage01??0, grass=x.grassCoverage01??0, forest=x.forestCoverage01??0;
   const hs=x.elevationSamples;const span=Math.max(...hs)-Math.min(...hs);
   const rough=Math.abs(hs[144]-.25*(hs[136]+hs[152]+hs[8]+hs[280]));
   samples.push({worldSeed,x:x.x,y:x.y,minute,rock,grass,forest,span,rough,biome:x.biome});
  }
 }
 c.delete();
}
const rocky=samples.filter(r=>r.forest>.35&&r.span>.03).sort((a,b)=>(b.forest*b.span)-(a.forest*a.span))[0];
const grassy=samples.filter(r=>r.forest>.35&&r.span<.11&&(r.worldSeed!==rocky?.worldSeed||Math.hypot(r.x-rocky.x,r.y-rocky.y)>8)).sort((a,b)=>b.forest-a.forest)[0];
assert(rocky&&grassy,'positive controls derived from the actual Core terrain');
const records=[rocky,grassy].map((r,i)=>({...r,label:tags[i],u:.5,v:.5,key:'active-world',schemaVersion:1,savedAtWallMs:1,earthOrigin:null,...saves.get(r.worldSeed)}));
fs.writeFileSync('results/core-landscape-saves.json',JSON.stringify(records));
const proof={coreCommit,dryChunksInspected:samples.length,maximumObserved:{rock:Math.max(...samples.map(x=>x.rock)),grass:Math.max(...samples.map(x=>x.grass)),span:Math.max(...samples.map(x=>x.span))},sites:records.map(({snapshotBase64,...x})=>x)};
fs.writeFileSync('results/core-landscape-proof.json',JSON.stringify(proof,null,2));
console.log(JSON.stringify(proof,null,2));
