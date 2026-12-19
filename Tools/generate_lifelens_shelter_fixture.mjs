import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
const [runtime,destination]=process.argv.slice(2);
assert(runtime&&destination,'usage: node generate-shelter-fixtures.mjs <exact runtime directory> <new output directory>');
const sha=x=>createHash('sha256').update(x).digest('hex');
const root=resolve(runtime),out=resolve(destination);
const loader=await readFile(join(root,'lifelens_core.js')), wasm=await readFile(join(root,'lifelens_core.wasm'));
const pin={
 source:'e06f573cb96dead3933f35f837320498b9898cfd',
 loader:'d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642',
 wasm:'9e8f092ee492ce66b5a76f6afad1af9b2237589a9c86afce49f6cce06a314c79',
};
assert.equal((await readFile(join(root,'RUNTIME_COMMIT.txt'),'utf8')).trim(),pin.source);
assert.equal(sha(loader),pin.loader);assert.equal(sha(wasm),pin.wasm);
const factory=(await import(pathToFileURL(join(root,'lifelens_core.js')).href)).default;
const mod=await factory({wasmBinary:wasm}), c=new mod.LifeLensWebClient();
const overview=()=>JSON.parse(c.worldOverviewJson());
const snapshot=client=>Buffer.from(client.saveSnapshotBase64(),'base64');
const expectFacility=(client,m,work)=>{
 const o=JSON.parse(client.worldOverviewJson());
 assert.deepEqual([o.worldSeed,o.populationSeed,o.generationVersion,o.minute],
  ['42','17597271409816581024',4,m]);
 const facilities=JSON.parse(client.civilizationWorldJson(0)).facilities;
 const site=facilities.find(x=>x.id==='15');
 const sameListLabel=facilities.filter(x=>x.kind==='Shelter'&&x.state==='UnderConstruction'&&
  x.deliveredMaterialUnits===13&&x.requiredMaterialUnits===13&&Math.round(100*x.workProgress)===Math.round(100*site.workProgress));
 assert.deepEqual(sameListLabel.map(x=>x.id),['15'],'shelter list label must identify facility #15 uniquely');
 assert.deepEqual([site.kind,site.state,site.active,site.gridX,site.gridY,
   site.deliveredMaterialUnits,site.requiredMaterialUnits,site.constructionWork,site.requiredWork],
   ['Shelter','UnderConstruction',false,-560,-1057,13,13,work,14]);
 const trace=JSON.parse(client.humanTracesWindowJson(-18,-34,0)).humanTraces.entries.find(t=>t.id==='facility:15');
 assert.deepEqual([trace.kind,trace.facilityKind,trace.active,trace.gridX,trace.gridY,
   trace.deliveredMaterialUnits,trace.requiredMaterialUnits],
  ['Facility','Shelter',false,-560,-1057,13,13]);
 assert.equal(trace.progress01,site.workProgress);
 return {trace,work,progress:site.workProgress};
};
try{
 assert(c.newGame('42','',4));
 const starting=overview();
 assert.deepEqual([starting.minute,starting.worldSeed,starting.populationSeed,starting.generationVersion],
  [480,'42','17597271409816581024',4]);
 assert.equal(JSON.parse(c.civilizationWorldJson(0)).facilities.length,0);
 const initial=snapshot(c);
 assert.equal(sha(initial),'163e9a1a886ba6ab5e14ab8d1cc8d180805bd91f434690ddfa28c26b10f199b1');
 assert(c.restoreSnapshotBase64(initial.toString('base64')));
 while(overview().minute<43700)c.runMinutes(Math.min(6000,43700-overview().minute));
 const controls=new Map([
  [44057,{label:'fully-paid-no-work',work:0,sha256:'8c4e5b40d16a68a4b159c1f3f07f4eb7d2dfa7860c84ffe9deac992ed4e2d136'}],
  [44072,{label:'first-actual-work',work:2.21975,sha256:'a37248cd7c38bcc8f42aab129678dde6b6bd23605f26cd3c4ea4de33491eeef3'}],
 ]);
 const arms=[];let liveBoundary=null;
 for(let minute=43700;minute<=44072;minute++){
  if(minute===44071){
   expectFacility(c,minute,0);
   const r=JSON.parse(c.residentRuntimeJson()).residents.find(q=>q.id==='4');
   assert.deepEqual([r.presentation.facilityAction,r.presentation.facilityId,r.presentation.contextActionToken,r.presentation.phase],
    ['Work','15','1432','Interacting']);
   liveBoundary={minute,resident:r.id,token:r.presentation.contextActionToken,paidWorkBefore:0};
  }
  const arm=controls.get(minute);
  if(arm){
   const view=expectFacility(c,minute,arm.work),bytes=snapshot(c);
   assert.equal(sha(bytes),arm.sha256);
   const restored=new mod.LifeLensWebClient();
   try{
    assert(restored.restoreSnapshotBase64(bytes.toString('base64')));
    assert.deepEqual(expectFacility(restored,minute,arm.work),view);
    assert.deepEqual(snapshot(restored),bytes);
   } finally{restored.delete();}
   arms.push({...arm,minute,view,bytes});
  }
  if(minute<44072)c.runMinutes(1);
 }
 assert.equal(arms.length,2);assert(liveBoundary);
 await mkdir(out);
 for(const {label,bytes} of arms)await writeFile(join(out,label+'.bin'),bytes,{flag:'wx'});
 const manifest={scenario:'D17/G08 actual natural seed for 1553 visual browser; no browser claim',pin,
  world:{seed:'42',population:'17597271409816581024',generation:4,initialSha:sha(initial)},liveBoundary,
  arms:arms.map(({bytes,...a})=>({...a,size:bytes.length,file:a.label+'.bin'}))};
 await writeFile(join(out,'fixtures.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
 console.log(JSON.stringify(manifest));
}finally{c.delete();}
