import{readFileSync as read}from'node:fs';import assert from'node:assert/strict';import{createHash}from'node:crypto';import factory from'./candidate-runtime.mjs';import{pins}from'./verify.mjs';
const S=x=>createHash('sha256').update(x).digest('hex');
const receipts=process.argv.slice(2);assert.equal(receipts.length,2,'pass before & after real React reload as two independent receipts');const data=receipts.map(f=>JSON.parse(read(f,'utf8')));
const [{arm,kind}]=data;assert(['candidate','baseline'].includes(arm)&&['a1','a2'].includes(kind));assert(arm===data[1].arm&&kind===data[1].kind);
assert(data[0].minute>=720&&data[1].minute>=data[0].minute&&data[1].minute<1080,'must observe first m720 membership only');
const material=read(arm+'/lifelens_core.wasm'),input=read(kind+'-m719.bin');assert.equal(S(input),pins[kind]);assert.equal(S(material),arm==='baseline'?pins.baseWasm:pins.candidateWasm);
assert.equal(S(read(arm+'/lifelens_core.js')),pins.js);assert.equal(S(read('candidate-runtime.mjs')),pins.js);
const M=await factory({wasmBinary:material,locateFile:x=>x}),observed=[];
for(const a of data){const r=a.record,c=new M.LifeLensWebClient(),v=new M.LifeLensWebClient();try{
 assert.equal(r.minute,a.minute);assert.equal(r.worldSeed,'17');assert.equal(r.key,'active-world');assert.equal(r.schemaVersion,1);assert.equal(S(Buffer.from(r.snapshotBase64,'base64')),a.sha256);assert(c.restoreSnapshotBase64(input.toString('base64')));c.runMinutes(a.minute-719);
 assert.equal(S(Buffer.from(c.saveSnapshotBase64(),'base64')),a.sha256,'identical full independent WebCore output at actual saved minute');assert(v.restoreSnapshotBase64(r.snapshotBase64));assert.equal(v.saveSnapshotBase64(),r.snapshotBase64);
 const facts=JSON.parse(v.residentsJson()).residents.flatMap(x=>x.memories.filter(m=>m.what==='institution:1'&&m.where==='society-organization'&&m.source==='DirectWitness'&&m.witnessed&&m.who===x.id&&m.sourceCharacter===x.id).map(m=>[x.id,m.minute,...m.tags.filter(t=>/^fact:[1-9][0-9]*$/.test(t))])).sort((a,b)=>a[0].localeCompare(b[0]));const facts3=[['1',720,'fact:2012615578341256997'],['2',720,'fact:18295338810376189538'],['3',720,'fact:4928219101529102472']];assert.deepEqual(facts,facts3.slice(0,arm==='baseline'?3:kind==='a1'?0:2));observed.push({minute:a.minute,sha256:a.sha256,bytes:Buffer.from(r.snapshotBase64,'base64').length,facts});
 }finally{c.delete();v.delete();}}console.log(JSON.stringify({arm,kind,scope:'checks two real browser receipts if provided; does not launch a browser',observed},null,2));
