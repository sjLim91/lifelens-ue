import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const r=JSON.parse(await fs.readFile('results/soak-605.json','utf8'));
const audit=JSON.parse(await fs.readFile('results/soak-605-witness.json','utf8'));
const median=a=>[...a].sort((x,y)=>x-y)[Math.floor(a.length/2)];
const heapsFirst=r.rows.filter(x=>x.elapsed>=120000&&x.elapsed<300000);
const heapsLast=r.rows.filter(x=>x.elapsed>=420000);
assert(heapsFirst.length>=4&&heapsLast.length>=4,'warm and late memory samples required');
const peaks=(list,key)=>Math.max(...list.map(x=>x[key]));
const timing=r.summary;
const out={coldDirect:r.coldDirect,coldAudit:r.coldAudit,scene:r.scene,initialViewport:process.env.QA_VIEWPORT,seconds:r.seconds,elapsedMs:r.elapsed,world:r.final,firstWorldMinute:r.rows[0].minute,
 rotations:r.orientationSwaps,gestures:r.gesturePasses,metrics:timing,workerEnd:r.workerEnd,
 memory:{warmMedian:median(heapsFirst.map(x=>x.heapUsed)),lateMedian:median(heapsLast.map(x=>x.heapUsed)),
 peakWarm:peaks(heapsFirst,'heapUsed'),peakLate:peaks(heapsLast,'heapUsed'),texturePeakWarm:peaks(heapsFirst,'textures'),
 texturePeakLate:peaks(heapsLast,'textures'),lastBackingStorage:r.rows.at(-1).heapBacking},
 audit,earlyRaster:r.earlyRaster,raster:{calls:r.raster.calls,pixels:r.raster.pixels},cache:r.dryReuse,
 errorCount:r.errors.length+r.failedResponses.length,queueCaps:r.verifiedQueueCaps,
 fixed:Object.fromEntries(Object.entries(r.frozen).map(([k,v])=>[k,{ground:v.ground,screen:v.screen,core:v.core,wetCount:v.wet?.length??null,workerTimedOut:!!v.worker?.timeout}])),
 sameGroundAfter:r.matchingPoseGround,samePicksAfter:r.matchingPosePicks};
await fs.writeFile('results/soak-605-report.json',JSON.stringify(out,null,2));
console.log('G02_LONG_APP '+JSON.stringify(out));
assert(out.seconds===605&&out.elapsedMs>=604940&&out.rotations>=38&&out.gestures>=115,'strong sustained workload failed');
assert(out.errorCount===0&&out.queueCaps&&audit.compares>0&&audit.changed===0&&r.dryReuse.peakBytes<=16*1024*1024);
if(r.coldDirect) assert(r.coldAudit?.compares>0&&r.coldAudit.changedChannels===0&&r.dryReuse.direct>0&&r.dryReuse.transfers>0,'missing actual direct or transfer evidence');
assert(timing.actualDrawHz>=30&&timing.actualRedrawGapP95<=50&&timing.frameP95<=50,'G02 sustained rendering performance below target');
