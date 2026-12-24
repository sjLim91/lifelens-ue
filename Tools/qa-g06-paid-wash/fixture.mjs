// G06: exact synthetic natural and controlled Core checkpoints; never a user save.
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const [runtime,output]=process.argv.slice(2),hash=b=>createHash('sha256').update(b).digest('hex');
assert(runtime&&output);
const js=await readFile(resolve(runtime,'lifelens_core.js')),wasmBinary=await readFile(resolve(runtime,'lifelens_core.wasm'));
const jsSha=hash(js),wasmSha=hash(wasmBinary);assert.equal(jsSha,'d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642');assert.equal(wasmSha,'ceffc7cf849f92f05d99c2fefef4c68da40767265a0817616cf92552f7f811d9');
globalThis.window=globalThis;globalThis.document={currentScript:null};
const {default:init}=await import('data:text/javascript;base64,'+js.toString('base64'));
const M=await init({wasmBinary,locateFile:p=>p}),cases=[],timeline=[];
const natural={
 8360:['2831606cf3b94476158472843f93e0c50ad61dd86bbe8657594d5e5ba8b29bfc','Idle','Idle',0,1,.75588],
 8361:['68a16e4261ca0e640d7e1db3846d54d6291f3541bb45f0300913b7a72922ab7a','Wash','Interacting',3,0,.596609],
 8362:['33ad719fb937fc35f457bedb5de5bdf62e6dc0f6e747f9d621d904abf85cd765','Wash','Interacting',2,0,.437339],
 8363:['8fd98099d7d777528dae561eeb378693c318813c8aeb8d0557fe8146329b4ef6','Wash','Interacting',1,0,.278068],
 8364:['acc6148a17ef299bf25a225863d7efbabf16537ce95ba76440a656deb4631c6b','Idle','Idle',0,0,.118798],
};
const sink={
 483:['d37b9b93308eb80f3de467ea2601a9e29ccf882e077523737ae5ed5ef716bdee','Wash','Interacting',8,1,.942181],
 484:['e3326808855abafaec8b979b11c19cda79a2fae13312113827949f5e17161670','Wash','Interacting',7,0,.887908],
 490:['7412626742a225f8344b941dd5cf955919a4ca6ca700b953824e748b996d2658','Wash','Interacting',1,0,.56227],
 491:['51ff98392566fd6bae49a8985e604a954c46dc2ba9b098dc364059b52db2fc87','Wash','Idle',0,0,.507997],
};
function snapshot(c,minute,seed,id,type,entries,selected){
 const w=JSON.parse(c.worldOverviewJson()),people=JSON.parse(c.residentsJson()).residents,r=people.find(x=>x.id===id),p=r.presentation,bytes=c.saveSnapshotBase64();
 assert.equal(w.minute,minute);assert.equal(w.worldSeed,seed);assert.equal(w.livingResidents,4);
 const water=r.civilization.inventory.filter(x=>x.material==='Water').reduce((a,x)=>a+x.quantity,0),grid=[r.gridX,r.gridY],sha=hash(Buffer.from(bytes,'base64'));
 const expected=entries[minute];assert(expected);assert.deepEqual([sha,p.physicalGoal,p.phase,p.durationTicks,water,r.needs.hygiene],expected);
 let facility=null;
 if(type==='natural'){
   assert.deepEqual(grid,[-364,1130]);
   if(p.physicalGoal==='Wash')assert(p.emergencyFallback===true&&p.hasTargetGrid===false&&p.hasObjectTarget===false&&p.directNaturalWaterSource===false);
 }else{
  const obj=JSON.parse(c.worldObjectsJson()).smartObjects.find(o=>o.id==='500');assert(obj&&obj.kind==='Sink');
  facility={id:obj.id,kind:obj.kind,grid:[obj.gridX,obj.gridY],reservedById:obj.reservedById,useDurationTicks:obj.useDurationTicks};
  assert.deepEqual(facility,{id:'500',kind:'Sink',grid:[970,-1130],reservedById:'3',useDurationTicks:8});
  assert.deepEqual(grid,facility.grid);
 }
 const receipt={type,minute,seed,id,sha,grid,center:grid.map(x=>Math.floor(x/32)),goal:p.physicalGoal,phase:p.phase,ticks:p.durationTicks,water,hygiene:r.needs.hygiene,facility,
  people:people.map(x=>({id:x.id,grid:[x.gridX,x.gridY],goal:x.presentation.physicalGoal,phase:x.presentation.phase}))};
 timeline.push(receipt);
 if(selected){
  const r2=new M.LifeLensWebClient();try{assert(r2.restoreSnapshotBase64(bytes));assert.equal(r2.saveSnapshotBase64(),bytes);}finally{r2.delete();}
  cases.push({record:{key:'active-world',schemaVersion:1,worldSeed:seed,minute,savedAtWallMs:0,earthOrigin:null,snapshotBase64:bytes},receipt});
 }
}
const c=new M.LifeLensWebClient();try{
 assert(c.newGame('17','',4));c.runMinutes(8360-480);
 for(let m=8360;m<=8364;m++){snapshot(c,m,'17','4','natural',natural,[8360,8361,8364].includes(m));if(m<8364)c.runMinutes(1);}
}finally{c.delete();}
const synthetic=gunzipSync(Buffer.from((await readFile(new URL('synthetic-sink-480.gz.b64',import.meta.url),'utf8')).trim(),'base64'));
assert.equal(hash(synthetic),'3c997b2c88a4e0bcb8644f7908ce9ac4478387b1d19e8637fc8f1bdb2aa7c9fc');
const s=new M.LifeLensWebClient();try{
 assert(s.restoreSnapshotBase64(synthetic.toString('base64')));
 s.runMinutes(3);for(let m=483;m<=491;m++){
  if(sink[m])snapshot(s,m,'874213954','3','sink',sink,[483,484,491].includes(m));
  if(m<491)s.runMinutes(1);
 }
}finally{s.delete();}
assert.equal(cases.length,6);
await writeFile(output,JSON.stringify({jsSha,wasmSha,scope:'Synthetic natural seed17 and separately controlled Sink500; exact real paid resource progression and restore',timeline,cases},null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({jsSha,wasmSha,receipts:cases.map(f=>f.receipt),timeline},null,2));
