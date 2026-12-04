import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
globalThis.window=globalThis;globalThis.document={currentScript:null};
const coreCommit=fs.readFileSync('runtime/RUNTIME_COMMIT.txt','utf8').trim();
assert.equal(coreCommit,'bd272a4021204c6e47f418e84a9fd26f5c252342');
const {default:factory}=await import('data:text/javascript;base64,'+fs.readFileSync('runtime/lifelens_core.js').toString('base64'));
const wasm=await factory({wasmBinary:fs.readFileSync('runtime/lifelens_core.wasm'),locateFile:x=>x});


const c=new wasm.LifeLensWebClient();assert(c.newGame('2','',4));
const residents=JSON.parse(c.residentsJson()).residents;
const resident=residents.find(r=>r.sex===process.env.G04_PACK_SEX&&r.lifeStage==='Adult'&&r.hasPosition);
assert(resident&&resident.id);
const centerX=Math.floor(resident.gridX/32),centerY=Math.floor(resident.gridY/32);
const view=JSON.parse(c.terrainWindowJson(centerX,centerY,3));
assert(view.chunks.length>=9);

const asleep=resident.sex==='Male'?1026:902;
c.runMinutes(asleep-JSON.parse(c.worldOverviewJson()).minute);
const observed=()=>JSON.parse(c.residentRuntimeJson()).residents.find(x=>x.id===resident.id);
const resting=observed();
assert(resting?.presentation?.physicalGoal==='Sleep'&&resting.presentation.active&&resting.presentation.phase==='Interacting');
const rx=Math.floor(resting.gridX/32),ry=Math.floor(resting.gridY/32),rt=JSON.parse(c.terrainWindowJson(rx,ry,2));
c.runMinutes(1);
const awake=observed();
assert(awake?.presentation?.physicalGoal==='Idle'&&awake.gridX===resting.gridX&&awake.gridY===resting.gridY);
const sleep={resident:resting,awake,centerX:rx,centerY:ry,terrain:rt,seed:'2',minute:asleep,wakeMinute:asleep+1};
fs.writeFileSync('native-fixture.json',JSON.stringify({resident,terrain:view,centerX,centerY,sleep}));
c.delete();
