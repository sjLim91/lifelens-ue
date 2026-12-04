import fs from 'node:fs';
import a from 'node:assert/strict';
import {createHash} from 'node:crypto';
globalThis.window=globalThis;globalThis.document={currentScript:null};
const commit=fs.readFileSync('runtime/RUNTIME_COMMIT.txt','utf8').trim();
a.equal(commit,'bd272a4021204c6e47f418e84a9fd26f5c252342');
const {default:make}=await import('data:text/javascript;base64,'+fs.readFileSync('runtime/lifelens_core.js').toString('base64'));
const core=await make({wasmBinary:fs.readFileSync('runtime/lifelens_core.wasm'),locateFile:x=>x});

const rooms=[], seen=new Set(), sexes=new Set();
for(const seed of ['2','8','12345','193']){
 const c=new core.LifeLensWebClient();
 a(c.newGame(seed,'',4));
 const limit=7*1440;
 for(let i=0;i<limit;i+=20){
  const minute=JSON.parse(c.worldOverviewJson()).minute;
  const residents=JSON.parse(c.residentRuntimeJson()).residents;
  const sleepers=residents.filter(r=>r.hasPosition&&r.lifeStage==='Adult'&&r.presentation?.physicalGoal==='Sleep'&&r.presentation.active&&r.presentation.phase==='Interacting');
  for(const r of sleepers){
   const key=r.sex+':'+seed;
   if(seen.has(key))continue;
   const cx=Math.floor(r.gridX/32),cy=Math.floor(r.gridY/32);
   const notes=JSON.parse(c.humanTracesWindowJson(cx,cy,1));
   const beds=notes.humanTraces?.entries?.filter(q=>q.kind==='Facility'&&q.state==='Operational'&&q.active&&q.facilityKind==='SleepingPlace')??[];
   const exact=beds.find(q=>q.gridX===r.gridX&&q.gridY===r.gridY);
   // Near and merely planned beds never count as a real equipped sleep fixture.
   if(!exact)continue;
   const snapshotBase64=c.saveSnapshotBase64(),sha=createHash('sha256').update(Buffer.from(snapshotBase64,'base64')).digest('hex');
   rooms.push({seed,minute,sex:r.sex,id:r.id,grid:[r.gridX,r.gridY],cx,cy,bedId:exact.id,bed:exact,sha,snapshotBase64});
   seen.add(key);sexes.add(r.sex);
  }
  if(rooms.length>=3&&sexes.size===2)break;
  c.runMinutes(20);
 }
 c.delete();
 if(rooms.length>=3&&sexes.size===2)break;
}
fs.writeFileSync('results/operational-sleep-scenes.json',JSON.stringify(rooms));
console.log('G04_OBSERVED_OPERATIONAL_SLEEP '+JSON.stringify({count:rooms.length,sexes:[...sexes],locations:rooms.map(({snapshotBase64,...small})=>small)}));
