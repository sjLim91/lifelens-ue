import fs from 'node:fs';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
const old=process.cwd()+'/runtime/';
const dir=process.argv[2]||old;
const js=fs.readFileSync(dir+'lifelens_core.js'),wasmBinary=fs.readFileSync(dir+'lifelens_core.wasm');
const sha=b=>createHash('sha256').update(b).digest('hex');
globalThis.window=globalThis;globalThis.document={currentScript:null};
const M=await (await import('data:text/javascript;base64,'+js.toString('base64'))).default({wasmBinary,locateFile:x=>x});
const c=new M.LifeLensWebClient();
console.log('runtime',sha(wasmBinary),'new',c.newGame('77','',4));
const out=JSON.parse(fs.readFileSync('boundaries.json'));
let curr=JSON.parse(c.civilizationWorldWindowJson(0,25,32,0)).minute;
console.log('initial minute',curr);
for(const row of out){
  const until=row.root;
  while(curr<until){
    c.runMinutes(Math.min(60,until-curr));
    curr=JSON.parse(c.civilizationWorldWindowJson(0,25,32,0)).minute;
  }
  const civ=JSON.parse(c.civilizationWorldWindowJson(0,25,32,0));
  const node=civ.resources.find(x=>x.id===row.node), t=node?.trees[0];
  const snapshotBase64=c.saveSnapshotBase64(), digest=sha(Buffer.from(snapshotBase64,'base64'));
  const stateMatch=node?.quantity===row.stock&&[...Object.keys(row.tree)].every(k=>t?.[k]===row.tree[k]);
  console.log(JSON.stringify({until,curr,stateMatch,digest,expected:row.sha256,node:node?.quantity,t}));
  if(!stateMatch||curr!==until||![10079,10080].includes(until))continue;
  const restored=new M.LifeLensWebClient();
  assert(restored.restoreSnapshotBase64(snapshotBase64));
  assert.equal(restored.saveSnapshotBase64(),snapshotBase64);
  fs.writeFileSync('snap-'+until+'.json',JSON.stringify({key:'active-world',schemaVersion:1,worldSeed:'77',minute:until,snapshotBase64,earthOrigin:null,sha256:digest,expectedSha256:row.sha256,canonicalRoundtrip:true,wasmSha256:sha(wasmBinary)}));
  restored.delete();
}

