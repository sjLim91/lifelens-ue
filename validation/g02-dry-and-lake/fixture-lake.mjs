import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
globalThis.window=globalThis;globalThis.document={currentScript:null};
const coreCommit=fs.readFileSync('runtime/RUNTIME_COMMIT.txt','utf8').trim();
assert.equal(coreCommit,'bd272a4021204c6e47f418e84a9fd26f5c252342');
const {default:factory}=await import('data:text/javascript;base64,'+fs.readFileSync('runtime/lifelens_core.js').toString('base64'));
const wasm=await factory({wasmBinary:fs.readFileSync('runtime/lifelens_core.wasm'),locateFile:x=>x});

const worldSeed='2',minute=840;
const c=new wasm.LifeLensWebClient();assert(c.newGame(worldSeed,'',4));
c.runMinutes(minute-JSON.parse(c.worldOverviewJson()).minute);
const chunks=JSON.parse(c.terrainWindowJson(16,35,4)).chunks, map=new Map(chunks.map(o=>[o.x+':'+o.y,o]));
const pairs=[];
for(const w of chunks.filter(o=>['Ocean','Coast','Lake'].includes(o.waterKind)&&o.elevationSamples?.length===289)){
 for(const [dx,dy] of [[0,-1],[0,1],[-1,0],[1,0]]){
  const land=map.get((w.x+dx)+':'+(w.y+dy));
  if(land&&land.waterKind==='None'&&land.elevationSamples?.length===289)
    pairs.push({w,dx,dy,dist:Math.hypot(w.x-16,w.y-35)});
 }
}
pairs.sort((a,b)=>a.dist-b.dist);
assert(pairs.length,'real wet-to-dry shared edge required');
const {w,dx,dy}=pairs[0],{x,y}=w,u=.5+dx*.3125,v=.5+dy*.3125;
const exactHeight=w.elevationSamples[Math.round(v*16)*17+Math.round(u*16)];
assert(Number.isFinite(exactHeight));
const snapshotBase64=c.saveSnapshotBase64(),digest=createHash('sha256').update(Buffer.from(snapshotBase64,'base64')).digest('hex');
const proof={label:'coast',x,y,u,v,worldSeed,minute,digest,exactHeight,kind:w.waterKind,edge:[dx,dy]};
fs.writeFileSync('results/core-landscape-saves.json',JSON.stringify([{...proof,key:'active-world',schemaVersion:1,savedAtWallMs:1,earthOrigin:null,snapshotBase64}]));
fs.writeFileSync('results/core-landscape-proof.json',JSON.stringify(proof,null,2));
console.log('G02_WET_COAST_EDGE '+JSON.stringify(proof));
c.delete();
