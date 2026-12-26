import fs from 'node:fs';import crypto from 'node:crypto';import assert from 'node:assert/strict';import zlib from 'node:zlib';
globalThis.window=globalThis;globalThis.document={currentScript:null};fs.mkdirSync('trace',{recursive:true});const out=(n,x)=>fs.writeFileSync('trace/'+n,JSON.stringify(x,null,2));const sha=b=>crypto.createHash('sha256').update(b).digest('hex'),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),modes=['main','candidate'];const modules=[],worlds=[];
for(const name of modes){const js=fs.readFileSync(name+'/lifelens_core.js'),wasm=fs.readFileSync(name+'/lifelens_core.wasm'),mod=await(await import('data:text/javascript;base64,'+js.toString('base64'))).default({wasmBinary:wasm,locateFile:p=>p});modules.push(mod);const c=new mod.LifeLensWebClient();assert(c.newGame('2','',2));worlds.push(c);console.log(name,sha(js),sha(wasm));}
const crops=c=>JSON.parse(c.civilizationWorldJson(0)).facilities.filter(x=>x.cropPlanted||x.cropPlantedMinute>0).map(x=>({id:x.id,planted:x.cropPlantedMinute,last:x.cropLastProcessedDay,growth:x.cropGrowth01,care:x.cropCare01,moisture:x.cropMoisture01,harvest:x.cropHarvestUnits}));
const rr=c=>JSON.parse(c.residentRuntimeJson()).residents.map(x=>({id:x.id,alive:x.alive,kind:x.activityKind,label:x.activityLabel,target:x.activityTargetId,goal:x.physicalGoal,pos:x.position??x.pos,needs:x.needs,token:x.presentation?.contextActionToken,act:x.presentation?.civilizationIntent}));
const views=(cc)=>({crops:crops(cc),residents:rr(cc)});
const project=(v,key)=>key==='crop'?v.crops:key==='harvest'?v.crops.map(f=>[f.id,f.harvest]):key==='person'?v.residents:v.residents.map(r=>[r.id,r.kind,r.label,r.goal,r.target,r.token,r.act]);
const restore=(i,b)=>{const c=new modules[i].LifeLensWebClient();assert(c.restoreSnapshotBase64(b));return c;};
assert.equal(worlds[0].saveSnapshotBase64(),worlds[1].saveSnapshotBase64());
const result={seed:2,version:2,start:480,step:60,first:{},peaks:{},daily:[]};const samples=[[],[]],streak=[null,null],best=[[],[]];let dayStart,priorDay,prevStates,minute=480;
const saveEvent=(key,prev,m)=>{const restored=prev.map((s,i)=>restore(i,s));restored.forEach(c=>c.runMinutes(m-60-dayStart.minute));for(let t=m-59;t<=m;t++){const before=restored.map(views);restored.forEach(c=>c.runMinutes(1));const after=restored.map(views);if(!same(...after.map(v=>project(v,key)))){result.first[key]={minute:t,before,after};if(key==='crop'){for(const [i,s] of prev.entries())fs.writeFileSync('trace/crop-pre-'+modes[i]+'.bin.gz',zlib.gzipSync(Buffer.from(s,'base64')));}console.log('first',key,t);break;}}restored.forEach(c=>c.delete());};
function close(i){const s=streak[i];if(!s)return;best[i].push(s);best[i].sort((a,b)=>(b.to-b.from)-(a.to-a.from));best[i].splice(5);streak[i]=null;}
function append(i,m,r){const p=r.find(x=>String(x.id)==='2');assert(p&&Number.isFinite(p.needs.sleep));if(p.needs.sleep>=.999){if(!streak[i])streak[i]={from:m,to:m,anchor:priorDay?.minute??dayStart.minute,snapshot:(priorDay??dayStart).s[i]};streak[i].to=m;}else close(i);}
for(let h=1;h<=365*24;h++){
 if((h-1)%24===0){priorDay=dayStart;dayStart={minute,s:worlds.map(c=>c.saveSnapshotBase64())};}
 const pending=['crop','harvest','person','behavior'].filter(k=>!(k in result.first));if(pending.length)prevStates=dayStart.s;
 worlds.forEach(c=>c.runMinutes(60));minute+=60;
 const v=worlds.map(c=>({crops:pending.length?crops(c):null,residents:rr(c)}));
 for(const k of pending)if(!same(...v.map(x=>project(x,k))))saveEvent(k,prevStates,minute);
 for(const [i,x] of v.entries())append(i,minute,x.residents);
 if(h%24===0){const day=h/24;result.daily.push({day,minute,plots:worlds.map(crops),resident2:v.map(y=>y.residents.find(q=>String(q.id)==='2'))});if(day%30===0){out('progress.json',{day,first:Object.fromEntries(Object.entries(result.first).map(([k,v])=>[k,v.minute]))});console.log('day',day);}}
}
for(let i=0;i<2;i++){close(i);result.peaks[modes[i]]=[];for(const q of best[i]){
 const start=q.from-60,end=Math.min(480+365*1440,q.to+60);const c=restore(i,q.snapshot);c.runMinutes(start-q.anchor);let long=0,n=0,last=-1;const phases=[];let pk;for(let m=start;m<=end;m++){if(m>start)c.runMinutes(1);const x=rr(c).find(o=>String(o.id)==='2');if(x.needs.sleep>=.999){n++;if(n>long){long=n;last=m;}}else n=0;const k=[x.kind,x.label,x.goal,x.token,x.act].join(':');if(k!==pk||m===end){phases.push({m,r:x});pk=k;}}
 result.peaks[modes[i]].push({hourFrom:q.from,hourTo:q.to,minuteFrom:last-long+1,minuteTo:last,longest:long,phases});c.delete();
 }}out('result.json',result);console.log('FIRST',Object.fromEntries(Object.entries(result.first).map(([k,v])=>[k,v.minute])),'PEAK',Object.fromEntries(Object.entries(result.peaks).map(([k,v])=>[k,v.map(x=>[x.minuteFrom,x.minuteTo,x.longest])])));worlds.forEach(c=>c.delete());