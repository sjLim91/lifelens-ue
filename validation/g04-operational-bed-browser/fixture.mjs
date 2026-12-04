import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const samples=JSON.parse(fs.readFileSync('observed/operational-sleep-scenes.json','utf8'));
assert.equal(samples.length,3);
const fixture=samples.map(r=>{
 assert(r.bed.active&&r.bed.state==='Operational'&&r.bed.facilityKind==='SleepingPlace');
 assert.deepEqual(r.grid,[r.bed.gridX,r.bed.gridY]);
 assert.equal(createHash('sha256').update(Buffer.from(r.snapshotBase64,'base64')).digest('hex'),r.sha);
 const [gridX,gridY]=r.grid;
 return {...r,snapshotBase64:undefined,gridX,gridY,label:'sleep',record:{key:'active-world',schemaVersion:1,savedAtWallMs:1,earthOrigin:null,worldSeed:r.seed,minute:r.minute,snapshotBase64:r.snapshotBase64}};
});
fs.writeFileSync('results/fixtures.json',JSON.stringify(fixture));
