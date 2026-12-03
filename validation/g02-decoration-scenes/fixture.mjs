import fs from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
globalThis.window=globalThis;globalThis.document={currentScript:null};
const {default:make}=await import('data:text/javascript;base64,'+fs.readFileSync('runtime/lifelens_core.js').toString('base64'));
const wasm=await make({wasmBinary:fs.readFileSync('runtime/lifelens_core.wasm'),locateFile:p=>p});
const c=new wasm.LifeLensWebClient(),worldSeed='12345',minute=510;
assert(c.newGame(worldSeed,'',4));c.runMinutes(minute-JSON.parse(c.worldOverviewJson()).minute);
let site;
const offsets=[0,7,-7,14,-14,21,-21,28,-28,35,-35,42,-42,49,-49];
search:for(const x0 of offsets)for(const y0 of offsets){
 const chunks=JSON.parse(c.terrainWindowJson(x0,y0,4)).chunks;
 const map=new Map(chunks.map(q=>[q.x+':'+q.y,q]));
 const wet=chunks.find(q=>['River','Lake','Ocean'].includes(q.waterKind)&&[[0,1],[0,-1],[1,0],[-1,0]].some(([dx,dy])=>map.get((q.x+dx)+':'+(q.y+dy))?.waterKind==='None'));
 if(wet){site=wet;break search;}
}
assert(site,'seed 12345 water with shore in scan');
const snapshotBase64=c.saveSnapshotBase64();const {x,y,waterKind}=site;
fs.writeFileSync('results/g02-memo-water-save.json',JSON.stringify({key:'active-world',schemaVersion:1,minute,savedAtWallMs:1,snapshotBase64,earthOrigin:null,label:'water',worldSeed,x,y,u:.5,v:.5,waterKind}));
console.log(JSON.stringify({worldSeed,minute,x,y,waterKind,sha:createHash('sha256').update(Buffer.from(snapshotBase64,'base64')).digest('hex')}));
c.delete();
