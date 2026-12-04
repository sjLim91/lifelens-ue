import fs from 'node:fs';
import a from 'node:assert/strict';
import {createHash} from 'node:crypto';
globalThis.window=globalThis;globalThis.document={currentScript:null};
const commit=fs.readFileSync('runtime/RUNTIME_COMMIT.txt','utf8').trim();
a.equal(commit,'bd272a4021204c6e47f418e84a9fd26f5c252342');
const {default:make}=await import('data:text/javascript;base64,'+fs.readFileSync('runtime/lifelens_core.js').toString('base64'));
const core=await make({wasmBinary:fs.readFileSync('runtime/lifelens_core.wasm'),locateFile:x=>x});
const c=new core.LifeLensWebClient(),worldSeed='2',sex=process.env.PACK_SEX;
a(c.newGame(worldSeed,'',4));
const id=sex==='Male'?'1':'3', target=()=>JSON.parse(c.residentRuntimeJson()).residents.find(x=>x.id===id);
const isSleeping=r=>r?.presentation?.physicalGoal==='Sleep'&&r.presentation.active&&r.presentation.phase==='Interacting';
const save=label=>{
 const resident=target();a(resident&&resident.sex===sex&&resident.hasPosition&&resident.lifeStage==='Adult');
 const {gridX,gridY}=resident, minute=JSON.parse(c.worldOverviewJson()).minute;
 const snapshotBase64=c.saveSnapshotBase64(),sha=createHash('sha256').update(Buffer.from(snapshotBase64,'base64')).digest('hex');
 return {label,gridX,gridY,id,sex,minute,cx:Math.floor(gridX/32),cy:Math.floor(gridY/32),goal:resident.presentation?.physicalGoal??null,sha,record:{key:'active-world',schemaVersion:1,savedAtWallMs:1,earthOrigin:null,worldSeed,minute,snapshotBase64}};
};
const asleep=sex==='Male'?975:840;
c.runMinutes(asleep-JSON.parse(c.worldOverviewJson()).minute);
a(isSleeping(target()));
const scenes=[save('sleep')];
for(let i=0;i<144;i++){
 c.runMinutes(15);
 const r=target();
 if(r?.hasPosition&&r?.presentation?.physicalGoal&&r.presentation.physicalGoal!=='Sleep'){
  scenes.push(save('awake'));break;
 }
}
a.equal(scenes.length,2);
fs.writeFileSync('results/fixtures.json',JSON.stringify(scenes));
console.log('G04_LIVE_ATLAS_CORE '+JSON.stringify(scenes.map(({record,...r})=>r)));
c.delete();