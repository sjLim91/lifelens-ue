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

const baseline=save('initial');let sleepMinute=null, previous=target(), observation;
for(let i=0;i<2000;i++){
 c.runMinutes(1);const r=target();
 if(r?.hasPosition&&previous?.hasPosition&&!isSleeping(previous)&&isSleeping(r)&&
    previous.gridX===r.gridX&&previous.gridY===r.gridY&&
    (previous.presentation?.physicalGoal==null||['Sleep','Idle'].includes(previous.presentation.physicalGoal))){
   sleepMinute=JSON.parse(c.worldOverviewJson()).minute;
   observation={before:previous.presentation,after:r.presentation,id:r.id};
   break;
 }
 previous=r;
}
a(sleepMinute&&sleepMinute>baseline.minute,'no actual stationary entry to sleep found in bounded scan');
a(c.restoreSnapshotBase64(baseline.record.snapshotBase64));
if(sleepMinute-baseline.minute-1>0)c.runMinutes(sleepMinute-baseline.minute-1);
a(!isSleeping(target()));
const scene=save('about-to-sleep');
a.equal(scene.minute,sleepMinute-1);
const terrain=JSON.parse(c.terrainWindowJson(scene.cx,scene.cy,1));
const restingSites=terrain.humanTraces?.entries?.filter(x=>x.kind==='Facility'&&x.facilityKind==='SleepingPlace')??[];
fs.writeFileSync('results/fixtures.json',JSON.stringify([{...scene,sleepMinute,restingSites,observation}]));
console.log('G04_REAL_SLEEP_ENTRY_CORE '+JSON.stringify({sex,id,sleepMinute,before:scene.minute,grid:[scene.gridX,scene.gridY],restingSites,observation}));
c.delete();