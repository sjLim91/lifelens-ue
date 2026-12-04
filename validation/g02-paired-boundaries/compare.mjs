import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const trials=await Promise.all([0,1,2,3].map(async n=>JSON.parse(await fs.readFile('results/soak-'+n+'.json','utf8'))));
assert.equal(trials.map(t=>t.variant==='stock'?'a':'b').join(''),process.env.ROUTE_ORDER);
const rows=[];
for(const [ai,bi] of [[0,1],[2,3]]){
 const pair=trials.slice(ai,bi+1),a=pair.find(t=>t.variant==='stock'),b=pair.find(t=>t.variant==='strips');
 assert(a&&b);assert.equal(a.seed,b.seed);assert.equal(a.scene,b.scene);assert.equal(a.results.length,b.results.length);
 for(let i=0;i<a.results.length;i++){
   const x=a.results[i],y=b.results[i];
   assert.equal(x.name,y.name);assert.deepEqual(x.after,y.after);
   assert.deepEqual(x.pinned,y.pinned,'fixed physical landmark differs at '+x.name);
   const entry=t=>t.measured.costs.find(c=>c.name==='qaStripPolicy');
   const cost=t=>Number(t.measured.stage.find(s=>s[0]==='panRefresh')?.[2]);
   assert(x.full&&!x.strips);assert.equal(entry(y)?.used,y.strips);
   assert(Number.isFinite(cost(x)+cost(y)));
   rows.push({pair:ai/2,name:x.name,center:x.after,minute:x.pinned.minute,
     strips:y.strips,fullFallback:y.full,readTile:y.strips?entry(y).tileQueries:null,readDynamic:y.strips?entry(y).dynamicQueries:null,
     totalMs:[x.measured.dt,y.measured.dt],panRefreshMs:[cost(x),cost(y)]});
 }
}
const report={scene:trials[0].scene,sequence:process.env.ROUTE_ORDER,allGroundCorePicksMatch:true,rows};
assert(rows.some(r=>r.strips),'no actual optimized branch in matched trial');
await fs.writeFile('results/route-comparison.json',JSON.stringify(report,null,2));
console.log('G02_PAIRED_ROUTE '+JSON.stringify(report));
