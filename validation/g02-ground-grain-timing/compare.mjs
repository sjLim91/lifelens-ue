import fs from 'node:fs';import assert from 'node:assert/strict';
const render=['stock','calibrated','calibrated-fast'].map(k=>JSON.parse(fs.readFileSync('results/soak-'+k+'.json','utf8')));
for(const r of render){
 assert(r.matchingPoseGround&&r.matchingPosePicks&&r.elapsed>=51500);
 assert(r.summary.inputCount>=8&&r.summary.actualDrawHz>15);
}
assert(render[0].setupGround.core===render[1].setupGround.core&&render[1].setupGround.core===render[2].setupGround.core);
assert(render[0].setupGround.ground!==render[2].setupGround.ground&&render[1].setupGround.ground!==render[2].setupGround.ground);
const report=render.map(r=>({layers:r.layers,summary:r.summary,textureKey:r.textureKey,stage:r.stageStats.panDraw,ground:r.finalGround.ground}));
fs.writeFileSync('results/same-run-timing.json',JSON.stringify(report,null,2));
console.log('G02_PAIRED_MATERIAL_TIMING '+JSON.stringify({trial:process.env.QA_TIMING_TRIAL,report}));