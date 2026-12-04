import fs from 'node:fs';
import a from 'node:assert/strict';
import {createHash} from 'node:crypto';
globalThis.window=globalThis;globalThis.document={currentScript:null};
const commit=fs.readFileSync('runtime/RUNTIME_COMMIT.txt','utf8').trim();
a.equal(commit,'bd272a4021204c6e47f418e84a9fd26f5c252342');
const {default:make}=await import('data:text/javascript;base64,'+fs.readFileSync('runtime/lifelens_core.js').toString('base64'));
const core=await make({wasmBinary:fs.readFileSync('runtime/lifelens_core.wasm'),locateFile:x=>x});
const c=new core.LifeLensWebClient(),worldSeed='2',sex=process.env.PACK_SEX;
const [begin]=JSON.parse(fs.readFileSync('results/fixtures.json','utf8'));
a(c.restoreSnapshotBase64(begin.record.snapshotBase64));
const id=sex==='Male'?'1':'3', target=()=>JSON.parse(c.residentRuntimeJson()).residents.find(x=>x.id===id);
const isSleeping=r=>r?.presentation?.physicalGoal==='Sleep'&&r.presentation.active&&r.presentation.phase==='Interacting';
const save=label=>{
 const resident=target();a(resident&&resident.sex===sex&&resident.hasPosition&&resident.lifeStage==='Adult');
 const {gridX,gridY}=resident, minute=JSON.parse(c.worldOverviewJson()).minute;
 const snapshotBase64=c.saveSnapshotBase64(),sha=createHash('sha256').update(Buffer.from(snapshotBase64,'base64')).digest('hex');
 return {label,gridX,gridY,id,sex,minute,cx:Math.floor(gridX/32),cy:Math.floor(gridY/32),goal:resident.presentation?.physicalGoal??null,sha,record:{key:'active-world',schemaVersion:1,savedAtWallMs:1,earthOrigin:null,worldSeed,minute,snapshotBase64}};
};

const hour=()=>JSON.parse(c.worldOverviewJson()).minute;
const observation=()=>{const r=target(); a(r?.hasPosition&&r.lifeStage==='Adult');return {minute:hour(),id:r.id,x:r.gridX,y:r.gridY, goal:r.presentation?.physicalGoal??null,phase:r.presentation?.phase??null,active:r.presentation?.active??false,site:r.presentation?.sleepSite??null,sleeping:isSleeping(r)};};
const before=observation();a.equal(before.minute,begin.minute);a(!before.sleeping);
const samples=[before];let wake=null,last=before, firstBreak=null, seenSleeping=false;
for(let i=0;i<240;i++){
 c.runMinutes(1);
 const current=observation();
 a.equal(current.minute,last.minute+1);
 samples.push(current);
 if(current.sleeping)seenSleeping=true;
 if(last.sleeping&&!current.sleeping){
   firstBreak??={before:last,after:current};
   if(current.x===last.x&&current.y===last.y&&[null,'Idle'].includes(current.goal)){
     wake={before:last,after:current};break;
   }
 }
 last=current;
}
a.equal(samples[1]?.minute,begin.sleepMinute);a(samples[1]?.sleeping);
a(seenSleeping);
a(wake,'No same-tile natural idle wake found in scope: '+JSON.stringify(firstBreak));
const interruption=wake.before.minute-begin.sleepMinute-samples.slice(1,-2).filter(x=>x.sleeping).length;
const sameBed=samples.slice(1,-1).every(e=>e.x===begin.gridX&&e.y===begin.gridY&&e.sleeping);
const proof={runtime:commit,label:'실제 Core 시간 연속 관찰',sex,id,seed:worldSeed,sleepMinute:begin.sleepMinute,
 wake, firstBreak, sameBed, interruption, samples};
fs.writeFileSync('results/continuous-observation.json',JSON.stringify(proof,null,2)+'\n');
console.log('G04_SAME_SESSION_SLEEP_BOUNDARY '+JSON.stringify({sex,id,sleep:begin.sleepMinute,wake:wake.after.minute,sameBed,interruption,firstBreak,wakeObservation:wake}));
c.delete();
