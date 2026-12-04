import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
globalThis.window=globalThis;globalThis.document={currentScript:null};
const coreCommit=fs.readFileSync('runtime/RUNTIME_COMMIT.txt','utf8').trim();
assert.equal(coreCommit,'bd272a4021204c6e47f418e84a9fd26f5c252342');
const {default:factory}=await import('data:text/javascript;base64,'+fs.readFileSync('runtime/lifelens_core.js').toString('base64'));
const wasm=await factory({wasmBinary:fs.readFileSync('runtime/lifelens_core.wasm'),locateFile:x=>x});

const sites=[['ridge','2',-33,26],['valley','12345',-35,-31]];
for(const [name,seed,x,y] of sites){
 const c=new wasm.LifeLensWebClient();assert(c.newGame(seed,'',4));
 c.runMinutes(510-JSON.parse(c.worldOverviewJson()).minute);
 const w=JSON.parse(c.terrainWindowJson(x,y,4));
 const chunks=w.chunks.filter(r=>r.elevationSamples?.length===289);
 assert.equal(chunks.length,81); 
 fs.writeFileSync(name+'.json',JSON.stringify({name,x,y,seed,chunks}));
 c.delete();
}
