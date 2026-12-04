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
const sleep=candidateSleep();
fs.writeFileSync('native-fixture.json',JSON.stringify({resident,terrain:view,centerX,centerY,sleep}));
c.delete();

function candidateSleep(){
 for(const seed of ['2']){
  const w=new wasm.LifeLensWebClient();
  try{
   assert(w.newGame(seed,'',4));
   let previous=JSON.parse(w.worldOverviewJson()).minute;
   for(let i=0;i<144;i++){
    const minute=previous+15; w.runMinutes(15); previous=minute;
    const a=JSON.parse(w.residentRuntimeJson()).residents;
    const r=a.find(r=>r.id===resident.id&&r.sex===resident.sex&&r.lifeStage==='Adult'&&r.hasPosition&&r.presentation?.physicalGoal==='Sleep'&&r.presentation.active&&r.presentation.phase==='Interacting');
    if(!r)continue;
    const x=Math.floor(r.gridX/32),y=Math.floor(r.gridY/32);
    const tr=JSON.parse(w.terrainWindowJson(x,y,2));
    assert.equal(tr.chunks.length,25);
    return {resident:r,terrain:tr,centerX:x,centerY:y,minute,seed};
   }
  }finally{w.delete();}
 }
 throw Error('same resident did not sleep within the declared 36-hour window');
}
