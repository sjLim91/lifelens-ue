import fs from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
globalThis.window=globalThis;globalThis.document={currentScript:null};
const dir='runtime/';
const read=x=>fs.readFileSync(dir+x);
const coreCommit=read('RUNTIME_COMMIT.txt').toString().trim();
assert.equal(coreCommit,'bd272a4021204c6e47f418e84a9fd26f5c252342');
const {default:make}=await import('data:text/javascript;base64,'+read('lifelens_core.js').toString('base64'));
const wasm=await make({wasmBinary:read('lifelens_core.wasm'),locateFile:p=>p});


const w=new wasm.LifeLensWebClient(),worldSeed='12345',minute=510;
assert(w.newGame(worldSeed,'',4));
w.runMinutes(minute-JSON.parse(w.worldOverviewJson()).minute);
const t=JSON.parse(w.terrainWindowJson(0,0,4));
const chunk=t.chunks.filter(c=>c.waterFootprintRadiusCells>0&&c.waterKind!=='Ocean').sort((a,b)=>Math.hypot(a.x,a.y)-Math.hypot(b.x,b.y))[0];
assert(chunk);
const {x,y,waterKind,waterFootprintRadiusCells,waterFootprintLinear}=chunk;
const snapshotBase64=w.saveSnapshotBase64();
const save={label:'water',worldSeed,minute,savedAtWallMs:1,snapshotBase64,earthOrigin:null,schemaVersion:1,key:'active-world',x,y,u:.5,v:.5,waterKind,waterFootprintRadiusCells,waterFootprintLinear};
fs.writeFileSync('results/core-landscape-saves.json',JSON.stringify([save]));
fs.writeFileSync('results/core-landscape-proof.json',JSON.stringify({worldSeed,minute,x,y,waterKind,waterFootprintRadiusCells,waterFootprintLinear}));
console.log({x,y,waterKind,waterFootprintRadiusCells,waterFootprintLinear});w.delete();
