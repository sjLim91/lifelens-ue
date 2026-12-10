import make from './core.mjs';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {setImmediate} from 'node:timers/promises';
const buf=readFileSync('./lifelens_core.wasm');
const sha=x=>createHash('sha256').update(x).digest('hex');
const mod=await make({wasmBinary:buf});
const seed=new mod.LifeLensWebClient();
if(!seed.newGame('77','',4)) throw Error('newGame');
const input=seed.saveSnapshotBase64();
const initial=JSON.parse(seed.worldOverviewJson()).minute;
seed.delete();
const warm=new mod.LifeLensWebClient();
if(!warm.restoreSnapshotBase64(input)) throw Error('warm restore');
warm.runMinutes(360);warm.delete();
const client=new mod.LifeLensWebClient();
if(!client.restoreSnapshotBase64(input)||client.saveSnapshotBase64()!==input) throw Error('exact restore');
let cpu=0,wall=0;const chunks=[];
const checkpoints=createHash('sha256'),observations=createHash('sha256');
const record=(h,x)=>h.update(String(x.length)).update(':').update(x);
record(checkpoints,input);
for(let i=1;i<=120;i++){
 const cw=performance.now(),ct=process.cpuUsage();client.runMinutes(360);
 const d=process.cpuUsage(ct),dt=performance.now()-cw;
 cpu+=(d.user+d.system)/1000;wall+=dt;chunks.push(dt);
 if(i%4===0){
   record(checkpoints,client.saveSnapshotBase64());
   record(observations,client.recentSocialEventsJson());
   record(observations,client.residentRuntimeJson());
   record(observations,client.worldOverviewJson());
 }
 await setImmediate();
}
const output=client.saveSnapshotBase64();
const final=JSON.parse(client.worldOverviewJson()).minute;
const num=JSON.parse(client.residentsJson()).residents.length;
const events=sha(client.recentSocialEventsJson());
client.delete();
console.log(JSON.stringify({runtime:sha(buf),initial,final,num,origin:sha(Buffer.from(input,'base64')),end:sha(Buffer.from(output,'base64')),events,checkpoints:checkpoints.digest('hex'),observations:observations.digest('hex'),cpu,wall,maxChunk:Math.max(...chunks)}));
