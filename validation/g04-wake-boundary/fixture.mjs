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

const original=save('sleep');let wakeMinute=null;
for(let i=0;i<180;i++){
 c.runMinutes(1);
 const r=target();
 if(r?.hasPosition&&!isSleeping(r)){
  wakeMinute=JSON.parse(c.worldOverviewJson()).minute;break;
 }
}
a(wakeMinute&&wakeMinute>asleep);
a(c.restoreSnapshotBase64(original.record.snapshotBase64));
if(wakeMinute-asleep-1>0)c.runMinutes(wakeMinute-asleep-1);
a(isSleeping(target()));
const scene=save('sleep');
a.equal(scene.minute,wakeMinute-1);
const terrain=JSON.parse(c.terrainWindowJson(scene.cx,scene.cy,1));
const restingSites=terrain.humanTraces?.entries?.filter(x=>x.kind==='Facility'&&x.facilityKind==='SleepingPlace')??[];
fs.writeFileSync('results/fixtures.json',JSON.stringify([{...scene,wakeMinute,restingSites}]));
console.log('G04_WAKING_CORE '+JSON.stringify({sex,id,wakeMinute,before:scene.minute,grid:[scene.gridX,scene.gridY],restingSites}));
c.delete();