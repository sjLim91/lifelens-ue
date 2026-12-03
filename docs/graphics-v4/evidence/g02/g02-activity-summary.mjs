import fs from 'node:fs';
const names=['interactive3','interactive-reverse','interactive-quiet','native-interactive'];
const pct=(arr,p)=>{const a=[...arr].sort((x,y)=>x-y);return a[Math.max(0,Math.ceil(a.length*p)-1)]??0;};
function merged(spans){
 const out=[];
 for(const [s,e] of spans.sort((a,b)=>a[0]-b[0])){
  if(e<=s)continue;
  const r=out.at(-1);
  if(r&&s<=r[1])r[1]=Math.max(r[1],e);
  else out.push([s,e]);
 }
 return out.reduce((n,[s,e])=>n+e-s,0);
}
const overlap=(a,b)=>merged(a.flatMap(([t,m])=>b.map(([s,n])=>[Math.max(t,s),Math.min(t+m,s+n)])));
const sum=a=>a.reduce((x,y)=>x+y,0);
const sessions=names.flatMap(name=>{
 const path='results/g02-worker-'+name+'-local.json';
 if(!fs.existsSync(path))return [];
 const d=JSON.parse(fs.readFileSync(path));
 return [{name,productCommit:d.productCommit,coreCommit:d.coreCommit,browser:d.browser,errors:d.errors,failedResponses:d.failedResponses,records:d.entries.map(r=>{
  const {raf,long,core,draw,ground}=r.capture;
  return {variant:r.variant,seed:r.seed,elapsed:r.elapsed,minute:[r.startMinute,r.endMinute],eventCount:r.events.length,
   rafCount:raf.length,rafP95:pct(raf,.95),longCount:long.length,longMs:sum(long.map(x=>x[1])),longMax:Math.max(0,...long.map(x=>x[1])),
   coreCount:core.length,coreP95:pct(core.map(x=>x[1]),.95),drawCount:draw.length,drawP95:pct(draw.map(x=>x[1]),.95),
   groundChangedSamples:ground.filter(r=>r.ms>1).length,groundChangedP95:pct(ground.filter(r=>r.ms>1).map(r=>r.ms),.95),
   taskOverlapCoreMs:overlap(core,long),taskOverlapDrawMs:overlap(draw,long),
   workerLast:r.observations.at(-1)?.stats.worker??null};
 })}];
});
console.log(JSON.stringify(sessions,null,2));
