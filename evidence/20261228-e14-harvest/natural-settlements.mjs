import fs from 'node:fs';import crypto from 'node:crypto';import assert from 'node:assert/strict';const d=process.argv[2]+'/';const selections=fs.readFileSync(process.argv[3],'utf8').trim().split('\n').map(JSON.parse).filter(x=>x.elapsedDays===7&&x.tokens.length);
const fac=(await import('data:text/javascript;base64,'+fs.readFileSync(d+'lifelens_core.js').toString('base64'))).default,m=await fac({wasmBinary:fs.readFileSync(d+'lifelens_core.wasm'),locateFile:p=>d+p}),sha=x=>crypto.createHash('sha256').update(x).digest('hex');const results=[];
for(const {seed,tokens} of selections){const c=new m.LifeLensWebClient();assert(c.newGame(String(seed),'',4));let t=480;for(const q of tokens){
 c.runMinutes(q.lastMinute-t);t=q.lastMinute;const input=c.saveSnapshotBase64(),replay=new m.LifeLensWebClient();assert(replay.restoreSnapshotBase64(input));assert.equal(replay.saveSnapshotBase64(),input);
 let anchor;const read=()=>{
 const r=JSON.parse(c.residentsJson()).residents.find(x=>x.id===q.actor),w=JSON.parse(c.civilizationWorldJson(0)),p=r.presentation;
 if(!anchor)anchor=[Math.floor(p.targetGridX/32),Math.floor(p.targetGridY/32)];
 const animals=JSON.parse(c.terrainWindowJson(anchor[0],anchor[1],1)).wildlife.animals,prey=animals.filter(x=>x.id.endsWith(':'+q.target));
 return {m:w.minute,token:p.contextActionToken,intent:p.civilizationIntent,target:p.civilizationResourceNode,amount:p.civilizationQuantity,phase:p.phase,paypos:[r.gridX,r.gridY],prey:prey.map(x=>({id:x.id,species:x.species,xy:[x.gridX,x.gridY]})),hunger:r.needs.hunger,inventory:r.civilization.inventory,stored:w.totalStoredUnits,stock:w.totalResourceUnits,gathering:r.civilization.gatheringSkill};};
 const before=read();assert.equal(before.token,q.token);c.runMinutes(1);replay.runMinutes(1);t++;const after=read(),end=c.saveSnapshotBase64();assert.equal(end,replay.saveSnapshotBase64());
 results.push({seed,token:q.token,actor:q.actor,speciesId:q.target,chunkAnchor:anchor,startInputSHA:sha(Buffer.from(input,'base64')),nextSHA:sha(Buffer.from(end,'base64')),sameRestore:true,before,after});replay.delete();}c.delete();}
console.log(JSON.stringify(results,null,2));
