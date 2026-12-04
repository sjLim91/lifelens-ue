import fs from 'node:fs';
import a from 'node:assert/strict';
const read=(run,kind,file)=>JSON.parse(fs.readFileSync('results/'+run+'-'+kind+'/'+file,'utf8'));
const report=[];
for(const run of ['pinned-first','raster-first']){
 const [p,t]=['pinned','raster'].map(kind=>read(run,kind,'protected-rgba-proof.json'));
 a.deepEqual(p,t,'protected water coordinate or RGBA changed');
 const [x,y]=['pinned','raster'].map(kind=>read(run,kind,'walk-draw-budget.json'));
 report.push({run,protectedPixels:p.rows.length,drawP95:[x.perf.drawP95,y.perf.drawP95],frames:[x.perf.frames,y.perf.frames],exactPrepared:[x.exactPrepared,y.exactPrepared]});
}
console.log('G04_EXACT_RASTER_PAIRED '+JSON.stringify(report));
fs.writeFileSync('results/paired-shore.json',JSON.stringify(report,null,2));