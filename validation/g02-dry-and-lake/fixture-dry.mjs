import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
globalThis.window=globalThis;globalThis.document={currentScript:null};
const coreCommit=fs.readFileSync('runtime/RUNTIME_COMMIT.txt','utf8').trim();
assert.equal(coreCommit,'bd272a4021204c6e47f418e84a9fd26f5c252342');
const {default:factory}=await import('data:text/javascript;base64,'+fs.readFileSync('runtime/lifelens_core.js').toString('base64'));
const wasm=await factory({wasmBinary:fs.readFileSync('runtime/lifelens_core.wasm'),locateFile:x=>x});

const label=process.env.SOAK_SCENE??'dryvalley';
assert.equal(label,'dryvalley');
const cases=JSON.parse(fs.readFileSync('profiles/strong-profiles.json','utf8')).filter(o=>o.kind==='valley');
const windows=new Map(),bySeed=new Map(),minute=510,rank=[];
const isDry=c=>Boolean(c&&c.waterKind==='None'&&!c.waterFootprintLinear&&!(Number(c.waterFootprintRadiusCells)>0)&&c.elevationSamples?.length===289);
for(const spot of cases){
  let core=bySeed.get(spot.seed);
  if(!core){core=new wasm.LifeLensWebClient();assert(core.newGame(spot.seed,'',4));core.runMinutes(minute-JSON.parse(core.worldOverviewJson()).minute);bySeed.set(spot.seed,core);}
  const nearby=JSON.parse(core.terrainWindowJson(spot.x,spot.y,5));
  for(const c of nearby.chunks)windows.set(spot.seed+':'+c.x+':'+c.y,c);
}
for(const [key,c] of windows){
  if(!isDry(c)||c.forestCoverage01>.68)continue;
  const seed=key.split(':')[0],z=c.elevationSamples;
  let dry3=0,dry5=0;for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++)
    if(isDry(windows.get(seed+':'+(c.x+i)+':'+(c.y+j)))){dry5++;if(Math.max(Math.abs(i),Math.abs(j))<=1)dry3++;}
  if(dry3!==9)continue;
  let best;
  for(let j=4;j<=12;j++)for(let i=4;i<=12;i++){
    const mean=b=>(z[b*17+i-1]+z[b*17+i]+z[b*17+i+1])/3;
    const center=mean(j),prev=mean(j-4),next=mean(j+4);
    const relief=Math.min(prev,next)-center,score=relief*Math.sqrt(1-(c.forestCoverage01??0));
    if(relief>=.014&&(!best||score>best.score))best={seed,x:c.x,y:c.y,u:i/16,v:j/16,relief,span:[prev,center,next],score,dry3,dry5,biome:c.biome};
  }
  if(best)rank.push(best);
}
rank.sort((a,b)=>b.score-a.score);
console.log('G02_DRY_VALLEY_SELECTION '+JSON.stringify({scanned:windows.size,count:rank.length,best:rank.slice(0,6)}));
const selected=rank[0];assert(selected,'no real dry valley in independently observed adjacent profiles');
const {seed:worldSeed,x,y,u,v}=selected;
const c=bySeed.get(worldSeed);
const actual=JSON.parse(c.terrainWindowJson(x,y,1));
assert.equal(actual.chunks.length,9);assert(actual.chunks.every(isDry));
const snapshotBase64=c.saveSnapshotBase64(),digest=createHash('sha256').update(Buffer.from(snapshotBase64,'base64')).digest('hex');
const here=actual.chunks.find(q=>q.x===x&&q.y===y);
const exactHeight=here.elevationSamples[Math.round(v*16)*17+Math.round(u*16)];
assert(Number.isFinite(exactHeight));
const proof={...selected,label,worldSeed,x,y,u,v,minute,digest,coreCommit,exactHeight};
fs.writeFileSync('results/core-landscape-saves.json',JSON.stringify([{...proof,key:'active-world',schemaVersion:1,savedAtWallMs:1,earthOrigin:null,snapshotBase64}]));
fs.writeFileSync('results/core-landscape-proof.json',JSON.stringify(proof,null,2));
console.log('G02_HELD_OUT_DRY_VALLEY '+JSON.stringify(proof));
for(const core of bySeed.values())core.delete();
