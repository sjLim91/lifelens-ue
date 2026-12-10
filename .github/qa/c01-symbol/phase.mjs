import make from './core.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {setImmediate} from 'node:timers/promises';
import {Session} from 'node:inspector/promises';
const core=readFileSync('./lifelens_core.wasm');
const sha=x=>createHash('sha256').update(x).digest('hex');
const factory=await make({wasmBinary:core});
const init=new factory.LifeLensWebClient();
if(!init.newGame('77','',4))throw Error('init');
const input=init.saveSnapshotBase64(), initial=JSON.parse(init.worldOverviewJson()).minute;
const warm=new factory.LifeLensWebClient();if(!warm.restoreSnapshotBase64(input))throw Error('warm restore');warm.runMinutes(360);warm.delete();
async function replay(profile=false){
 const w=new factory.LifeLensWebClient();const r=performance.now();if(!w.restoreSnapshotBase64(input))throw Error('restore');
 if(w.saveSnapshotBase64()!==input)throw Error('noncanonical');
 const restoration=performance.now()-r, sess=profile?new Session():null;
 if(sess){sess.connect();await sess.post('Profiler.enable');await sess.post('Profiler.setSamplingInterval',{interval:1000});await sess.post('Profiler.start');}
 const begin=performance.now();const chunks=[];let coreMs=0,yieldMs=0;
 for(let i=0;i<120;i++){
   const a=performance.now();w.runMinutes(360);const b=performance.now();
   await setImmediate();const c=performance.now();coreMs+=b-a;yieldMs+=c-b;chunks.push(b-a);
 }
 const loop=performance.now()-begin;
 if(sess){const p=await sess.post('Profiler.stop');sess.disconnect();writeFileSync('actual.cpuprofile',JSON.stringify(p.profile));}
 const q=performance.now();const world=JSON.parse(w.worldOverviewJson()),rs=JSON.parse(w.residentsJson()),ev=w.recentSocialEventsJson(),civ=JSON.parse(w.civilizationWorldJson()),obj=JSON.parse(w.worldObjectsJson());
 const query=performance.now()-q;const e=performance.now();const output=w.saveSnapshotBase64();const codec=performance.now()-e;
 w.delete();if(world.minute!==initial+43200)throw Error('advance');
 return {profile,worldMinute:world.minute,coreMs,yieldMs,loop,query,codec,restoration,weight:coreMs/loop,maxChunk:Math.max(...chunks),output,events:sha(ev),actors:rs.residents.length};
}
const a=await replay(),b=await replay(),p=await replay(true);if(a.output!==b.output||a.output!==p.output||a.events!==b.events||a.events!==p.events)throw Error('determinism');
const rows=[a,b,p].map(({output,...row})=>({...row,digest:sha(Buffer.from(output,'base64'))}));
const result={runtime:sha(core),seed:77,generationVersion:4,initial,origin:sha(Buffer.from(input,'base64')),same:true,rows};
console.log(JSON.stringify(result,null,2));writeFileSync('phase.json',JSON.stringify(result));
