import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
export const pin={source:'e79ea98dc8fe2aeced74cd89995a214d728b18d9',
 loader:'d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642',
 wasm:'5a21656c426345d0fb33a432672470a3a385989d6c6ef88f309446bf4418f2a7'};
export const sha=b=>createHash('sha256').update(b).digest('hex');
export const specs=[
 {label:'partial-materials',minute:43709,id:'15',kind:'Shelter',grid:[-560,-1057],amount:2,need:13,work:0},
 {label:'fully-paid-no-work',minute:44057,id:'15',kind:'Shelter',grid:[-560,-1057],amount:13,need:13,work:0},
 {label:'first-actual-work',minute:44072,id:'15',kind:'Shelter',grid:[-560,-1057],amount:13,need:13,work:2.21975},
 {label:'operational',minute:44147,id:'15',kind:'Shelter',grid:[-560,-1057],amount:13,need:13,work:14},
 {label:'storage-fully-paid',minute:43183,id:'14',kind:'PrimitiveStorage',grid:[-581,-1045],amount:6,need:6,work:0},
];
const canonical = ["a7c12f97b93cc3fdd308b3c7c7c77772f070b1ca1815d0695884b651a4eefdd4","8c4e5b40d16a68a4b159c1f3f07f4eb7d2dfa7860c84ffe9deac992ed4e2d136","a37248cd7c38bcc8f42aab129678dde6b6bd23605f26cd3c4ea4de33491eeef3","b1b6257f7ebb684001a7c9b2bb1ae6e30de4225cda2b703a5ada5851474ed187","a78ba04759838fd6c596e0aa948f252bb4dd9b1b198516542b561c7bebb4b978"];
const canonicalStart='163e9a1a886ba6ab5e14ab8d1cc8d180805bd91f434690ddfa28c26b10f199b1';
const world=c=>JSON.parse(c.worldOverviewJson());
const facilities=c=>JSON.parse(c.civilizationWorldJson(0)).facilities;
const snapshot=c=>Buffer.from(c.saveSnapshotBase64(),'base64');
export const workStatus=(a,variant)=>
 a.label==='operational'?'사용 가능':a.work>0?'건설 16%':
 a.amount===a.need&&variant==='candidate'?'자재 납품 완료 · 시공 전':'자재 모으는 중';
const clock=m=>String(1+Math.floor(m/1440))+'일차 · '+String(Math.floor(m%1440/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const statusKey=a=>a.state==='Operational'?'operational':a.workProgress>0?'pct:'+Math.round(a.workProgress*100):
 a.deliveredMaterialUnits===a.requiredMaterialUnits?'waiting':'partial';
const worldRowKey=a=>JSON.stringify([a.kind,a.state,
 a.state==='Operational'?[a.buildingGrade,a.shelterCapacity,a.improvementStep]:
 [a.deliveredMaterialUnits,a.requiredMaterialUnits,Math.round(a.workProgress*100)]]);
export function check(c,a,minute) {
 const o=world(c);
 assert.deepEqual([String(o.worldSeed),String(o.populationSeed),o.generationVersion,o.minute],
  ['42','17597271409816581024',4,minute],'different Core/world/time');
 const fs=facilities(c), f=fs.find(x=>String(x.id)===a.id);
 assert(f,'actual facility '+a.id+' absent at m'+minute);
 const operational=a.label==='operational';
 assert.deepEqual([f.kind,f.state,f.active,f.deliveredMaterialUnits,f.requiredMaterialUnits,f.constructionWork],
  [a.kind,operational?'Operational':'UnderConstruction',operational,a.amount,a.need,a.work],
  'actual facility work or payment differs; do not substitute another world/facility');
 const grid=[f.gridX,f.gridY];assert(grid.every(Number.isSafeInteger));
 if(a.grid)assert.deepEqual(grid,a.grid);
 assert(Number.isFinite(f.workProgress));
 if(operational)
  assert.deepEqual([f.workProgress,f.buildingGrade,f.shelterCapacity,f.improvementStep],[1,0,4,0]);
 const pos=grid.map(v=>Math.floor(v/32));
 const win=JSON.parse(c.humanTracesWindowJson(...pos,1)).humanTraces.entries;
 const t=win.find(t=>t.id==='facility:'+a.id);
 assert(t&&t.kind==='Facility');
 assert.deepEqual([t.facilityKind,t.state,t.active,t.gridX,t.gridY,
  t.deliveredMaterialUnits,t.requiredMaterialUnits,t.progress01],
  [a.kind,f.state,f.active,...grid,a.amount,a.need,f.workProgress]);
 assert.deepEqual(fs.filter(x=>worldRowKey(x)===worldRowKey(f)).map(x=>String(x.id)),[a.id],
   'activity row identity ambiguous');
 const traceKey = x=>statusKey({state:x.state,workProgress:x.progress01,deliveredMaterialUnits:x.deliveredMaterialUnits,
  requiredMaterialUnits:x.requiredMaterialUnits});
 const family=win.filter(x=>x.kind==='Facility'&&x.facilityKind===a.kind&&
  Number.isFinite(x.progress01)&&x.requiredMaterialUnits>0&&(x.deliveredMaterialUnits>0||x.progress01>0));
 const candidate=family.filter(x=>traceKey(x)===traceKey(t));
 // An unchanged baseline label collapses partial/fully paid: refuse a duplicate rather than choose by DOM order.
 const stockKey=x=>['partial','waiting'].includes(traceKey(x))?'waiting':traceKey(x);
 const baseline=family.filter(x=>stockKey(x)===stockKey(t));
 assert.deepEqual(candidate.map(x=>x.id),[t.id],'candidate visible label is ambiguous');
 assert.deepEqual(baseline.map(x=>x.id),[t.id],'baseline visible label is ambiguous');
 return {id:t.id,grid,site:f,trace:t,window:pos,selection:'unique actual Core row by kind/state/stage/material; never by row order'};
}
function inputShape(manifest){
 assert.deepEqual(manifest.pin,pin);
 assert.equal(manifest.world.seed,'42');assert.equal(manifest.world.generation,4);assert.equal(manifest.world.initialSha,canonicalStart);
 assert.deepEqual(manifest.arms.map(a=>a.label),specs.map(a=>a.label));
 for(const [i,a] of manifest.arms.entries()){
  const s=specs[i];assert(Number.isSafeInteger(a.minute));
  assert.equal(a.minute,s.minute);
  assert.equal(a.file,s.label+'.bin');assert.equal(a.sha,canonical[i]);assert(a.size>0);
  assert.equal(a.view.id,'facility:'+s.id);assert.equal(a.clock,clock(a.minute));
 }
}
export async function runRuntime(runtime){
 const root=resolve(runtime);
 const loader=await readFile(join(root,'lifelens_core.js')), wasm=await readFile(join(root,'lifelens_core.wasm'));
 assert.equal((await readFile(join(root,'RUNTIME_COMMIT.txt'),'utf8')).trim(),pin.source);
 assert.equal(sha(loader),pin.loader);assert.equal(sha(wasm),pin.wasm);
 const factory=(await import(pathToFileURL(join(root,'lifelens_core.js')).href)).default;
 return factory({wasmBinary:wasm});
}
export async function verifyFixtures(runtime,dir,manifest){
 inputShape(manifest);
 const M=await runRuntime(runtime);
 for(const [i,a] of manifest.arms.entries()){
  const bytes=await readFile(join(dir,a.file));assert.equal(bytes.length,a.size);assert.equal(sha(bytes),a.sha);
  const c=new M.LifeLensWebClient();
  try{
   assert(c.restoreSnapshotBase64(bytes.toString('base64')),'Core restore refused');
   assert.deepEqual(check(c,specs[i],a.minute),a.view,'manifest/state mismatch');
   assert.deepEqual(snapshot(c),bytes,'noncanonical e79 save');
  }finally{c.delete();}
 }
 return manifest;
}
async function generate(runtime,destination) {
 const M=await runRuntime(runtime), c=new M.LifeLensWebClient(), picked=new Map(), out=resolve(destination);
 
 try{
  assert(c.newGame('42','',4));const first=world(c);
  assert.deepEqual([first.minute,first.worldSeed,first.populationSeed,first.generationVersion],
    [480,'42','17597271409816581024',4]);
  assert.equal(facilities(c).length,0);
  const initialSha=sha(snapshot(c));assert.equal(initialSha,canonicalStart);
  const fixed=[...specs].sort((a,b)=>a.minute-b.minute);
  const capture=(s,m)=>{
   const view=check(c,s,m),b=snapshot(c), probe=new M.LifeLensWebClient();
   try{assert(probe.restoreSnapshotBase64(b.toString('base64')));
    assert.deepEqual(check(probe,s,m),view);assert.deepEqual(snapshot(probe),b);}
   finally{probe.delete();}
   const {label}=s;
   picked.set(label,{label,minute:m,clock:clock(m),file:label+'.bin',sha:sha(b),size:b.length,view,b});
  };
  while(world(c).minute<40500)c.runMinutes(Math.min(6000,40500-world(c).minute));
  const byTime=new Map(fixed.map(s=>[s.minute,s]));
  for(let m=40500;m<=44147;m++){
   assert.equal(world(c).minute,m);if(byTime.has(m))capture(byTime.get(m),m);
   if(m<44147)c.runMinutes(1);
  }
  assert.equal(picked.size,specs.length,'untouched public seed did not supply all rows; retain existing limits, no fabricated replacement');
  const manifest={pin,world:{seed:'42',generation:4,population:first.populationSeed,initialSha},
    provenance:'fresh public e79 seed 42; deterministic natural production; no environment/world writes beyond the actual sim ticks; save exported only to local test temp',
    arms:specs.map(s=>{const {b,...row}=picked.get(s.label);return row;})};
  inputShape(manifest);await mkdir(out,{mode:0o700});
  for(const a of manifest.arms)await writeFile(join(out,a.file),picked.get(a.label).b,{flag:'wx',mode:0o600});
  await writeFile(join(out,'fixtures.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
  console.log(JSON.stringify(manifest));
 }finally{c.delete();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 if(process.argv[2]==='--self-test'){
  assert.equal(clock(44057),'31일차 · 14:17');assert.equal(clock(44072),'31일차 · 14:32');
  assert.equal(workStatus(specs[1],'baseline'),'자재 모으는 중');
  assert.equal(workStatus(specs[1],'candidate'),'자재 납품 완료 · 시공 전');
  assert.equal(workStatus(specs[4],'candidate'),'자재 납품 완료 · 시공 전');
  assert.equal(workStatus(specs[0],'candidate'),'자재 모으는 중');
  assert.equal(workStatus(specs[2],'candidate'),'건설 16%');assert.equal(workStatus(specs[3],'candidate'),'사용 가능');
  console.log('Core input guard and five label assertions: PASS (no WASM/Chrome execution)');
 }else{
  const [runtime,dir]=process.argv.slice(2);assert(runtime&&dir,'usage: node generate.mjs <exact Pages runtime dir> <new temporary dir>');
  await generate(runtime,dir);
 }
}

