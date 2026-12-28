import fs from 'node:fs';import crypto from 'node:crypto';import assert from 'node:assert/strict';
const dir=process.argv[2]+'/',fixtures=process.argv[3]+'/',sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const f=(await import('data:text/javascript;base64,'+fs.readFileSync(dir+'lifelens_core.js').toString('base64'))).default,m=await f({wasmBinary:fs.readFileSync(dir+'lifelens_core.wasm'),locateFile:p=>dir+p});
const rows=[];for(const name of ['wet','dry','water','blocked-route','moving']){
 const bytes=fs.readFileSync(fixtures+name+'.bin'),c=new m.LifeLensWebClient();assert(c.restoreSnapshotBase64(bytes.toString('base64'))); let target;
 for(let t=0;t<=10;t++){
 const r=JSON.parse(c.residentsJson()).residents[0],p=r.presentation,cv=JSON.parse(c.civilizationWorldJson(0)),inventory=r.civilization.inventory;
 if(t===0)target=p.civilizationResourceNode;
 const animals=JSON.parse(c.terrainWindowJson(Math.floor(r.gridX/32),Math.floor(r.gridY/32),1)).wildlife.animals;
 const targetAnimal=animals.find(a=>a.id.endsWith(':'+target));
 const data=c.saveSnapshotBase64(),d=new m.LifeLensWebClient();assert(d.restoreSnapshotBase64(data));assert.equal(d.saveSnapshotBase64(),data);
 rows.push({name,minute:cv.minute,target,token:p.contextActionToken,quantity:p.civilizationQuantity,phase:p.phase,residentXY:[r.gridX,r.gridY],targetXY:targetAnimal?[targetAnimal.gridX,targetAnimal.gridY]:null,preyPresent:!!targetAnimal,hunger:r.needs.hunger,stock:r.civilization.totalInventoryUnits,held:inventory,worldUnits:cv.totalResourceUnits,stored:cv.totalStoredUnits,save:sha(Buffer.from(data,'base64'))});
 c.runMinutes(1);d.runMinutes(1);assert.equal(c.saveSnapshotBase64(),d.saveSnapshotBase64());d.delete();
 }c.delete();}
const get=(when,n)=>rows.find(a=>a.minute===when&&a.name===n);assert(get(503,'wet').preyPresent);assert(!get(504,'wet').preyPresent);assert(get(504,'wet').hunger<get(503,'wet').hunger);assert(get(503,'dry').preyPresent);assert(get(503,'dry').hunger>=get(502,'dry').hunger);
for(const a of rows)assert.equal(a.stock,0);
console.log(JSON.stringify({kind:'controlled commercial-simulation product WASM in Node; not browser, not a natural harvest rate',core:fs.readFileSync(dir+'RUNTIME_COMMIT.txt','utf8').trim(),runtime:sha(fs.readFileSync(dir+'lifelens_core.wasm')),node:process.version,inputs:Object.fromEntries(['wet','dry','water','blocked-route','moving'].map(s=>[s,sha(fs.readFileSync(fixtures+s+'.bin'))])),rows},null,2));
