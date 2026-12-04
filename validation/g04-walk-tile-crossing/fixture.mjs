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
const baseline=save('baseline');let prior=target(),candidate;
for(let n=0;n<7200;n++){
 c.runMinutes(1);
 const r=target();
 const dd=Math.hypot(r?.gridX-prior?.gridX,r?.gridY-prior?.gridY);
 if(r?.hasPosition&&prior?.hasPosition&&r.lifeStage==='Adult'&&r.presentation?.active&&r.presentation.phase==='Moving'&&dd>=.09&&dd<=2.9){
  const x=r.gridX,y=r.gridY, cx=Math.floor(x/32),cy=Math.floor(y/32);
  if(cx===Math.floor(prior.gridX/32)&&cy===Math.floor(prior.gridY/32)){prior=r;continue;}
  const vicinity=JSON.parse(c.terrainWindowJson(cx,cy,2));
  const dry=vicinity.chunks.filter(t=>Math.abs(t.x-cx)<=1&&Math.abs(t.y-cy)<=1);
  if(dry.length!==9||!dry.every(t=>t.waterKind==='None'&&!t.waterFootprintLinear&&!(Number(t.waterFootprintRadiusCells)>0)&&t.elevationSamples?.length===289)){prior=r;continue;}
  const after=save('walking-crossing');
  const to=after.minute-baseline.minute-1;
  a(c.restoreSnapshotBase64(baseline.record.snapshotBase64));if(to>0)c.runMinutes(to);
  const before=save('before-step');a(c.restoreSnapshotBase64(before.record.snapshotBase64));c.runMinutes(1);const again=target();
  if(again?.gridX===x&&again.gridY===y&&again.presentation?.phase==='Moving'){
    const terrain=JSON.parse(c.terrainWindowJson(after.cx,after.cy,1));
    const tile=terrain.chunks.find(x=>x.x===after.cx&&x.y===after.cy);
    const ei=Math.round((x/32-after.cx)*16),ej=Math.round((y/32-after.cy)*16);
    const elevation=tile?.elevationSamples?.[ej*17+ei];a(Number.isFinite(elevation));
    candidate={after,before,delta:[x-before.gridX,y-before.gridY],elevation,source:r.presentation};break;
  }
 }
 prior=target();
}
a(candidate,'real short Core movement across eligible dry tile boundary not found');
a(candidate.before.cx!==candidate.after.cx||candidate.before.cy!==candidate.after.cy);
fs.writeFileSync('results/fixtures.json',JSON.stringify(candidate));
console.log('G04_WALK_CORE_REPLAY '+JSON.stringify({id,sex,minutes:[candidate.before.minute,candidate.after.minute],delta:candidate.delta}));
c.delete();
