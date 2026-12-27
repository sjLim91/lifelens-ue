// Independent product restore replay. Every timing is a new Node process.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const [mode,seed,kind]=process.argv.slice(2), out='combined-natural/';
const digest=b=>createHash('sha256').update(b).digest('hex');
const filename=s=>out+'day1-'+s+'.bin';
if(mode){
 globalThis.window=globalThis;globalThis.document={currentScript:null};globalThis.fetch=async()=>{throw Error('unexpected fetch')};
 const js=readFileSync(mode+'/lifelens_core.js'),wasm=readFileSync(mode+'/lifelens_core.wasm');
 const make=(await import('data:text/javascript;base64,'+js.toString('base64'))).default;
 const m=await make({wasmBinary:wasm,locateFile:s=>s});const c=new m.LifeLensWebClient();
 const save=()=>Buffer.from(c.saveSnapshotBase64(),'base64');
 if(kind==='generate'){
   assert(c.newGame(seed,'',4));const initial=JSON.parse(c.worldOverviewJson());assert(initial.minute===480);c.runMinutes(1440-initial.minute);writeFileSync(filename(seed),save());
 }else{
   const input=readFileSync(filename(seed));assert(c.restoreSnapshotBase64(input.toString('base64')));
   const start=JSON.parse(c.worldOverviewJson()).minute;assert.equal(start,1440);
   if(kind==='natural'){
    const rows=[];let last=start;for(const day of [1,7,30]){const target=day*1440;if(target>last)c.runMinutes(target-last);const bytes=save();const r=new m.LifeLensWebClient();assert(r.restoreSnapshotBase64(bytes.toString('base64')));assert.equal(r.saveSnapshotBase64(),c.saveSnapshotBase64());r.delete();rows.push({day,minute:JSON.parse(c.worldOverviewJson()).minute,size:bytes.length,sha:digest(bytes)});last=target;}
    console.log(JSON.stringify({mode,seed,kind,rows}));
   }else{
    const cpu=process.cpuUsage(),t=process.hrtime.bigint();c.runMinutes(7*1440);const wallMs=Number(process.hrtime.bigint()-t)/1e6,use=process.cpuUsage(cpu);const end=JSON.parse(c.worldOverviewJson()).minute;assert.equal(end,start+7*1440);const b=save();console.log(JSON.stringify({mode,seed,kind,start,end,input:digest(input),sha:digest(b),size:b.length,userMs:use.user/1000,systemMs:use.system/1000,cpuMs:(use.user+use.system)/1000,wallMs}));
   }
 }c.delete();
}else{
 const run=(m,s,k)=>{const p=spawnSync(process.execPath,[fileURLToPath(import.meta.url),m,s,k],{encoding:'utf8',timeout:180000});if(p.error)throw p.error;assert.equal(p.status,0,p.stderr);if(k==='generate')return;return JSON.parse(p.stdout.trim().split('\n').at(-1));};
 for(const s of ['17','42','874213954','4242001']){run('baseline',s,'generate');const a=run('baseline',s,'natural'),b=run('candidate',s,'natural');assert.deepEqual(a.rows,b.rows);console.log(JSON.stringify({type:'natural',seed:s,baseline:a,candidate:b}));}
 for(const s of ['17','4242001'])for(let i=0;i<5;i++){
  const order=i%2?['candidate','baseline']:['baseline','candidate'];const pair=order.map(m=>run(m,s,'bench'));const a=pair.find(x=>x.mode==='baseline'),b=pair.find(x=>x.mode==='candidate');assert.equal(a.sha,b.sha);assert.equal(a.input,b.input);console.log(JSON.stringify({type:'timing',i,order,a,b}));
 }
}