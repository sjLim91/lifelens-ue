import fs from 'node:fs';
import assert from 'node:assert/strict';
const data=process.argv.slice(2).map(m=>JSON.parse(fs.readFileSync('results/soak-'+m+'-1.json','utf8')));
const a=data.find(x=>x.mode==='fast'),b=data.find(x=>x.mode==='memo');
for(const x of data){assert(x.elapsed>=x.seconds*1000&&x.errors.length===0&&x.failedResponses.length===0);assert(x.matchingPoseGround&&x.matchingPosePicks);}
assert.equal(a.scene,b.scene);assert.equal(a.frozenProof.length,6);
assert.deepEqual(b.frozenProof,a.frozenProof,'fixed poses must preserve all pixels and ground picks');
assert.equal(b.setupGround.full,a.setupGround.full);
const comparableEnd=a.finalGround.minute===b.finalGround.minute;
if(comparableEnd)assert.equal(a.finalGround.full,b.finalGround.full);
console.log(JSON.stringify({event:'SCENE_PARITY',scene:a.scene,seconds:a.seconds,posedFrames:a.frozenProof.length,startingPixels:true,endingPixels:comparableEnd?true:null,endingMinutes:[a.finalGround.minute,b.finalGround.minute],modeSummary:data.map(x=>({mode:x.mode,summary:x.summary}))}));
