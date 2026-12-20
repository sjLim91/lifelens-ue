#!/usr/bin/env node
// Exact public e79 normal-world evidence; no ingested save.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
const [loader,wasmPath,out]=process.argv.slice(2);
const h=b=>createHash('sha256').update(b).digest('hex');
const wasm=readFileSync(wasmPath);
assert.equal(h(wasm),'5a21656c426345d0fb33a432672470a3a385989d6c6ef88f309446bf4418f2a7');
assert.equal(h(readFileSync(loader)),'d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642');
const {default:init}=await import(pathToFileURL(resolve(loader)).href), M=await init({wasmBinary:wasm});
const targets=[
 ['solo',846,'4','하윤',[-556,-1039],true,null,118970,'595a23844d2037f1c69817054ab870c5a832398f4e2036b419ec9b3bd4bf223c'],
 ['adjacent',879,'1','준',[-560,-1043],true,{id:'3',grid:[-559,-1043],name:'유나'},120474,'2cb65480f938faa6e7b15a0852c5281ace527732a8ce56312ed88db067289b91'],
 ['wake',1022,'4','하윤',[-556,-1039],false,null,130214,'fd012eb314e245c8099030d5221b20e888e1a5114be86959ea6c9f059c3e818c'],
];
const c=new M.LifeLensWebClient(),res=new M.LifeLensWebClient();
const now=m=>JSON.parse(m.worldOverviewJson()).minute;
const bytes=m=>Buffer.from(m.saveSnapshotBase64(),'base64');
const actors=m=>JSON.parse(m.residentRuntimeJson()).residents;
const sleep=r=>r.presentation?.active===true&&r.presentation?.physicalGoal==='Sleep'&&r.presentation?.phase==='Interacting';
function witness(m,id,coord,asleep,neighbor){
 const all=actors(m),r=all.find(x=>x.id===id);
 assert.ok(r&&r.alive&&r.hasPosition&&r.lifeStage==='Adult');
 assert.deepEqual([r.gridX,r.gridY],coord);
 assert.equal(sleep(r),asleep);
 if(neighbor){
  const next=all.find(x=>x.id===neighbor.id);
  assert.ok(next?.alive&&next.hasPosition&&!sleep(next));
  assert.deepEqual([next.gridX,next.gridY],neighbor.grid);
  assert.equal(Math.max(Math.abs(coord[0]-next.gridX),Math.abs(coord[1]-next.gridY)),1);
 }
 const other=all.filter(x=>x.id!==id&&x.alive&&x.hasPosition&&Math.max(Math.abs(coord[0]-x.gridX),Math.abs(coord[1]-x.gridY))<=1);
 if(!neighbor&&asleep)assert.equal(other.length,0);
 return {id,ageYears:r.ageYears,lifeStage:r.lifeStage,grid:coord,asleep,phase:r.presentation?.phase,
   duration:r.presentation?.durationTicks,nearby:other.map(x=>({id:x.id,grid:[x.gridX,x.gridY],asleep:sleep(x)}))};
}
const rows=[];
try{
 assert.ok(c.newGame('42','',4));assert.equal(now(c),480);
 for(const [tag,minute,actor,name,grid,asleep,neighbor,size,sha256] of targets){
  c.runMinutes(minute-now(c));assert.equal(now(c),minute);
  const actual=witness(c,actor,grid,asleep,neighbor),raw=bytes(c);
  assert.equal(raw.length,size);assert.equal(h(raw),sha256);
  assert.ok(res.restoreSnapshotBase64(raw.toString('base64')));assert.deepEqual(bytes(res),raw);
  assert.deepEqual(witness(res,actor,grid,asleep,neighbor),actual);
  rows.push({case:{tag,seed:'42',generation:4,minute,actor,name,grid,asleep,neighbor,bytes:size,
    sha256,file:tag+'.llsave',proof:actual},raw});
 }
 mkdirSync(out,{mode:0o700});
 for(const {case:s,raw} of rows)writeFileSync(join(out,s.file),raw,{mode:0o600,flag:'wx'});
 const manifest={format:'D05-public-e79-1536',source:'fresh official public seed only, isolated inputs',cases:rows.map(r=>r.case)};
 writeFileSync(join(out,'manifest.json'),JSON.stringify(manifest,null,2)+'\n',{mode:0o600,flag:'wx'});
 console.log(JSON.stringify(manifest,null,2));
}finally{res.delete();c.delete();}
