import fs from 'node:fs';
import assert from 'node:assert/strict';
globalThis.window=globalThis;globalThis.document={currentScript:null};
assert.equal(fs.readFileSync('runtime/RUNTIME_COMMIT.txt','utf8').trim(),'bd272a4021204c6e47f418e84a9fd26f5c252342');
const {default:make}=await import('data:text/javascript;base64,'+fs.readFileSync('runtime/lifelens_core.js').toString('base64'));
const core=await make({wasmBinary:fs.readFileSync('runtime/lifelens_core.wasm'),locateFile:x=>x});
const species=process.env.QA_SPECIES;
const focus={Tiger:['12',-30,-1],Wolf:['8',-14,-13],Deer:['2',17,35]}[species];
assert(focus);
const requested=Number(process.env.QA_TIGER_DIRECTION);
assert([0,3,5,7].includes(requested));
const [worldSeed,cx,cy]=focus,wanted={Tiger:'Flee',Wolf:'Hunt',Deer:null}[species];
const c=new core.LifeLensWebClient();
assert(c.newGame(worldSeed,'',4));
c.runMinutes(400);
const near=()=>JSON.parse(c.terrainWindowJson(cx,cy,4));
const match=t=>new Map((t.wildlife?.animals??[]).filter(a=>a.species===species&&a.ageDays>=120).map(a=>[a.id,a]));
let before=match(near()),tested=0,short=0,selected;
for(let i=0;i<1150;i++){
 const minute=JSON.parse(c.worldOverviewJson()).minute;
 const snapshotBase64=c.saveSnapshotBase64();
 c.runMinutes(1);
 const t=near(),after=match(t);
 for(const r of after.values()){
  const a=before.get(r.id);if(!a)continue;tested++;
  const dx=r.gridX-a.gridX,dy=r.gridY-a.gridY;
  if(Math.hypot(dx,dy)<=0||Math.hypot(dx,dy)>3)continue;short++;
  if(wanted&&r.behavior!==wanted)continue;
  const direction=(Math.round(Math.atan2(-dx,dy)*4/Math.PI)+8)%8;
  if(direction!==requested)continue;
  const X=Math.floor(r.gridX/32),Y=Math.floor(r.gridY/32),u=r.gridX/32-X,v=r.gridY/32-Y;
  const tile=t.chunks.find(b=>b.x===X&&b.y===Y);
  if(!tile||!Number.isFinite(tile.elevation01))continue;
  const elev=tile.elevationSamples?.[Math.round(v*16)*17+Math.round(u*16)]??tile.elevation01;
  selected={before:a,after:r,delta:[dx,dy],cx:X,cy:Y,u,v,elev,record:{key:'active-world',schemaVersion:1,savedAtWallMs:1,earthOrigin:null,worldSeed,minute,snapshotBase64}};break;
 }
 if(selected)break;before=after;
}
console.log('G04_WILDLIFE_REAL_STEP_SEARCH '+JSON.stringify({species,tested,short,chosen:selected&&[selected.record.minute,selected.delta,selected.after.behavior]}));
assert(selected,'no exact short move with requested real behavior');
fs.writeFileSync('results/wildlife-move-case.json',JSON.stringify(selected));c.delete();
