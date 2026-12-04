import fs from 'node:fs';
import a from 'node:assert/strict';
import {createHash} from 'node:crypto';
globalThis.window=globalThis;globalThis.document={currentScript:null};
const commit=fs.readFileSync('runtime/RUNTIME_COMMIT.txt','utf8').trim();
a.equal(commit,'bd272a4021204c6e47f418e84a9fd26f5c252342');
const {default:make}=await import('data:text/javascript;base64,'+fs.readFileSync('runtime/lifelens_core.js').toString('base64'));
const core=await make({wasmBinary:fs.readFileSync('runtime/lifelens_core.wasm'),locateFile:x=>x});
const sex=process.env.PACK_SEX,id=sex==='Male'?'1':'3';
const seeds=['2','8','12345','12','29','54','89','122','337','509','991','3023',...Array.from({length:32},(_,i)=>String(5489+i*41))];
const digest=s=>createHash('sha256').update(Buffer.from(s,'base64')).digest('hex');
const target=c=>JSON.parse(c.residentRuntimeJson()).residents.find(x=>x.id===id);
const profile=[];
let candidate;
for(const worldSeed of seeds){
 const c=new core.LifeLensWebClient();
 const replay=new core.LifeLensWebClient();
 a(c.newGame(worldSeed,'',4));a(replay.newGame(worldSeed,'',4));
 const first=JSON.parse(c.worldOverviewJson()).minute;
 const checked=new Map();
 const baseline=c.saveSnapshotBase64();
 const found={seed:worldSeed,steps:0,crossings:0,dry:0,drySurround:0,replay:0,position:null};
 profile.push(found);
 const save=(client,label)=>{
  const r=target(client),minute=JSON.parse(client.worldOverviewJson()).minute;
  const {gridX,gridY}=r,snapshotBase64=client.saveSnapshotBase64();
  return {label,gridX,gridY,id,sex,minute,cx:Math.floor(gridX/32),cy:Math.floor(gridY/32),goal:r.presentation?.physicalGoal??null,sha:digest(snapshotBase64),record:{key:'active-world',schemaVersion:1,savedAtWallMs:1,earthOrigin:null,worldSeed,minute,snapshotBase64}};
 };
 let prior=target(c);
 for(let n=0;n<1800;n++){
  c.runMinutes(1);
  const r=target(c),p=prior;prior=r;
  if(!r?.hasPosition||!p?.hasPosition||r.lifeStage!=='Adult'||!r.presentation?.active||r.presentation.phase!=='Moving')continue;
  const x=r.gridX,y=r.gridY,dd=Math.hypot(x-p.gridX,y-p.gridY);
  if(dd<.09||dd>2.9)continue;
  const cx=Math.floor(x/32),cy=Math.floor(y/32);
  found.steps++;found.position=[x,y];

  found.crossings++;
  const key=cx+':'+cy;
  const dry=q=>q?.waterKind==='None'&&!q.waterFootprintLinear&&!(Number(q.waterFootprintRadiusCells)>0)&&q.elevationSamples?.length===289;
  let probe=checked.get(key);
  if(!probe){
    const w=JSON.parse(c.terrainWindowJson(cx,cy,2));
    const d=w.chunks.find(q=>q.x===cx&&q.y===cy);
    const local=w.chunks.filter(q=>Math.abs(q.x-cx)<=1&&Math.abs(q.y-cy)<=1);
    probe={insideDry:dry(d),isDry:local.length===9&&local.every(dry)};
    checked.set(key,probe);
  }
  if(!probe.insideDry)continue;
  found.dry++;
  if(!probe.isDry)continue;
  const terrain=JSON.parse(c.terrainWindowJson(cx,cy,2)),tile=terrain.chunks.find(q=>q.x===cx&&q.y===cy);
  const exactLocal=terrain.chunks.filter(q=>Math.abs(q.x-cx)<=1&&Math.abs(q.y-cy)<=1);
  const protectedEdge=!dry(tile)||exactLocal.length!==9||!exactLocal.every(dry);
  if(protectedEdge)continue;
  found.drySurround++;
  const after=save(c,'walking-dry-window');
  a(replay.restoreSnapshotBase64(baseline));const elapsed=after.minute-first-1;if(elapsed>0)replay.runMinutes(elapsed);
  const before=save(replay,'before-step');a(replay.restoreSnapshotBase64(before.record.snapshotBase64));replay.runMinutes(1);
  const check=target(replay);
  if(check?.gridX!==x||check.gridY!==y||check.presentation?.phase!=='Moving')continue;
  found.replay++;
  const ei=Math.round((x/32-cx)*16),ej=Math.round((y/32-cy)*16);
  const elevation=tile.elevationSamples[ej*17+ei];a(Number.isFinite(elevation));
  candidate={after,before,delta:[x-before.gridX,y-before.gridY],elevation,source:r.presentation,protectedEdge};break;
 }
 c.delete();replay.delete();
 if(candidate)break;
}
console.log('G04_WALK_CROSSING_SEARCH '+JSON.stringify(profile));
a(candidate,'no actual walking adult was found in an entirely dry three-by-three terrain window');
a(candidate.protectedEdge===false);
fs.writeFileSync('results/fixtures.json',JSON.stringify(candidate));
console.log('G04_WALK_CORE_REPLAY '+JSON.stringify({id,sex,seed:candidate.before.record.worldSeed,minutes:[candidate.before.minute,candidate.after.minute],delta:candidate.delta}));
