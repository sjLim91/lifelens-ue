import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
globalThis.window=globalThis;globalThis.document={currentScript:null};
const coreCommit=fs.readFileSync('runtime/RUNTIME_COMMIT.txt','utf8').trim();
assert.equal(coreCommit,'bd272a4021204c6e47f418e84a9fd26f5c252342');
const {default:factory}=await import('data:text/javascript;base64,'+fs.readFileSync('runtime/lifelens_core.js').toString('base64'));
const wasm=await factory({wasmBinary:fs.readFileSync('runtime/lifelens_core.wasm'),locateFile:x=>x});


const seed=process.env.SLEEP_SEED;
assert(['2','8'].includes(seed));
const c=new wasm.LifeLensWebClient();assert(c.newGame(seed,'',4));
const minute=seed==='2'?840:690;
c.runMinutes(minute-JSON.parse(c.worldOverviewJson()).minute);
const residents=JSON.parse(c.residentRuntimeJson()).residents;
const resident=residents.find(r=>r.sex==='Female'&&r.lifeStage==='Adult'&&r.hasPosition&&r.presentation?.physicalGoal==='Sleep'&&r.presentation.active&&r.presentation.phase==='Interacting');
assert(resident);
const centerX=Math.floor(resident.gridX/32),centerY=Math.floor(resident.gridY/32);
const terrain=JSON.parse(c.terrainWindowJson(centerX,centerY,2));
assert.equal(terrain.chunks.length,25);
fs.writeFileSync('native-fixture.json',JSON.stringify({seed,minute,resident,terrain,centerX,centerY}));
console.log('G04_ACTUAL_SLEEP_FIXTURE',JSON.stringify({seed,minute,grid:[resident.gridX,resident.gridY],center:[centerX,centerY],physical:resident.presentation.physicalGoal,wardrobe:resident.civilization?.wornGarment??null}));
c.delete();
