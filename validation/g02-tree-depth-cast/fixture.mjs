import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
globalThis.window=globalThis;globalThis.document={currentScript:null};
const coreCommit=fs.readFileSync('runtime/RUNTIME_COMMIT.txt','utf8').trim();
assert.equal(coreCommit,'bd272a4021204c6e47f418e84a9fd26f5c252342');
const {default:factory}=await import('data:text/javascript;base64,'+fs.readFileSync('runtime/lifelens_core.js').toString('base64'));
const wasm=await factory({wasmBinary:fs.readFileSync('runtime/lifelens_core.wasm'),locateFile:x=>x});

const label=process.env.SOAK_SCENE;
assert(/^(ridge|valley)[12]$/.test(label));
const kind=label.slice(0,-1);
const list=JSON.parse(fs.readFileSync('profiles/strong-profiles.json','utf8')).filter(o=>o.kind===kind);
// This guarded experiment cannot paint within a chunk of water. Use a naturally
// dry neighborhood to exercise the scene, not to broaden its protection mask.
const worlds=new Map();
function allDry(q){
 let c=worlds.get(q.seed);
 if(!c){c=new wasm.LifeLensWebClient();assert(c.newGame(q.seed,'',4));c.runMinutes(510-JSON.parse(c.worldOverviewJson()).minute);worlds.set(q.seed,c);}
 const a=JSON.parse(c.terrainWindowJson(q.x,q.y,2));
 return a.chunks.length===25&&a.chunks.every(c=>c.waterKind==='None'&&!(c.waterFootprintRadiusCells>0));
}
const selected=list.find(q=>q.forest>.1&&allDry(q))??list.find(allDry);
for(const c of worlds.values())c.delete();
assert(selected,'real independent landform not located');
const {seed:worldSeed,x,y,u,v}=selected;
const c=new wasm.LifeLensWebClient();assert(c.newGame(worldSeed,'',4));
const minute=510;c.runMinutes(minute-JSON.parse(c.worldOverviewJson()).minute);
const actual=JSON.parse(c.terrainWindowJson(x,y,1));
assert(actual.chunks.some(q=>q.x===x&&q.y===y&&q.waterKind==='None'&&q.elevationSamples?.length===289));
const snapshotBase64=c.saveSnapshotBase64();
const digest=createHash('sha256').update(Buffer.from(snapshotBase64,'base64')).digest('hex');
const here=actual.chunks.find(o=>o.x===x&&o.y===y);
const exactHeight=here.elevationSamples[Math.round(v*16)*17+Math.round(u*16)];
assert(Number.isFinite(exactHeight));
const proof={...selected,label,worldSeed,x,y,u,v,minute,digest,coreCommit,exactHeight,dryNeighborhood:true};
fs.writeFileSync('results/core-landscape-saves.json',JSON.stringify([{...proof,key:'active-world',schemaVersion:1,savedAtWallMs:1,earthOrigin:null,snapshotBase64}]));
fs.writeFileSync('results/core-landscape-proof.json',JSON.stringify(proof,null,2));
console.log('G02_HELD_OUT_FIXTURE '+JSON.stringify(proof));
c.delete();