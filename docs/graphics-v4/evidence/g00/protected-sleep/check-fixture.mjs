import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const dir='web/dist/runtime';
const js=readFileSync(dir+'/lifelens_core.js');
const wasmBinary=readFileSync(dir+'/lifelens_core.wasm');
globalThis.window=globalThis;
globalThis.document={ currentScript:null };
const {default:create}=await import('data:text/javascript;base64,'+js.toString('base64'));
const module=await create({wasmBinary,locateFile:p=>p});
const snapshot=readFileSync(process.argv[2]).toString('base64');
const client=new module.LifeLensWebClient();
try{
  assert(client.restoreSnapshotBase64(snapshot),'WASM rejected native test snapshot');
  const {worldSeed,minute}=JSON.parse(client.worldOverviewJson());
  const {residents}=JSON.parse(client.residentsJson());
  const sleepers=residents.filter(r=>r.presentation?.sleepContext==='Protected'
    &&r.presentation?.physicalGoal==='Sleep'&&r.presentation?.phase==='Interacting');
  assert(sleepers.length>0);
  const snapshotBase64=client.saveSnapshotBase64();
  console.log(JSON.stringify({worldSeed,minute,protectedIds:sleepers.map(r=>r.id),
    saveSha256:createHash('sha256').update(Buffer.from(snapshotBase64,'base64')).digest('hex'),snapshotBase64}));
}finally{client.delete();}
