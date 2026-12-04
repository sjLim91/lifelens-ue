import fs from 'node:fs';import assert from 'node:assert/strict';
const a=JSON.parse(fs.readFileSync('stock/soak-stock.json')),b=JSON.parse(fs.readFileSync('strips/soak-strips.json'));
assert.equal(a.seed,b.seed);assert(a.used===0&&b.used>0);assert.equal(a.results.length,8);assert.equal(a.results.length,b.results.length);
let picks=0,immediateGroundDifferences=0,immediatePickDifferences=0;
const settles=[];
for(const [i,x]of a.results.entries()){
 const t=b.results[i];const pick=c=>({minute:c.minute,zoom:c.zoom,pan:c.pan,center:c.center,points:c.points,core:c.core,ground:c.ground});
 if(x.immediate.ground!==t.immediate.ground)immediateGroundDifferences++;
 if(JSON.stringify(x.immediate.points)!==JSON.stringify(t.immediate.points))immediatePickDifferences++;
 settles.push([x.after.at(-1).ms,t.after.at(-1).ms]);
 assert.deepEqual(pick(x.scene),pick(t.scene),'gesture caused divergence at '+i);
 picks+=x.scene.points.length;
}
assert.equal(immediatePickDifferences,0,'new fallback still changes pick points immediately');
const samples=[a,b].map(x=>x.results.flatMap(r=>r.stages??[]).filter(m=>m[0]==='panDraw').map(r=>r[2]).sort((a,b)=>a-b));
assert(samples.every(x=>x.length>8),'actual pan draw samples missing');
const pan=samples.map(x=>({n:x.length,median:x[Math.floor((x.length-1)*.5)],p95:x[Math.floor((x.length-1)*.95)]}));
console.log('G02_PRODUCT_TOUCH_STABLE_FACES '+JSON.stringify({pairs:a.results.length,picks,actualReuse:b.used,fallback:[a.fallback,b.fallback],pan,immediateGroundDifferences,immediatePickDifferences,settledAfterMs:settles}));