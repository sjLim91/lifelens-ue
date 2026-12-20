import assert from 'node:assert/strict';
export const SAMPLE_SECONDS=1/30;
export const SAMPLE_COUNT=72;
const fail=(code,text)=>{throw Object.assign(new Error(text),{code});};
const vector=(p,n)=>Array.isArray(p)&&p.length===n&&p.every(Number.isFinite);
const walkContactSignature=x=>JSON.stringify(x.contact.feet.map(f=>[f.planted,f.anchor]));
const stance=x=>Number.isFinite(x.contact?.slope)&&x.contact.slope>.004&&Array.isArray(x.contact.feet)&&x.contact.feet.some(f=>f?.planted===true&&Number.isFinite(f.soleGap));
const finiteContact=x=>Number.isFinite(x.contact?.phase)&&vector(x.contact?.frame,4)&&Array.isArray(x.contact.feet)&&x.contact.feet.length===4
 && x.contact.feet.every(f=>typeof f.name==='string'&&typeof f.planted==='boolean'&&vector(f.anchor,3));
export function analyzeWalkReplay(input,replay){
 const {before,steps=[]}=replay;
 const target=[(input.to[0]/32-input.center[0]-.5)*8,(input.to[1]/32-input.center[1]-.5)*8];
 const distance=p=>vector(p,3)?Math.hypot(p[0]-target[0],p[2]-target[1]):null;
 const sloped=steps.filter(stance);
 const progressing=steps.filter((x,i)=>{
  const p=distance(i?steps[i-1].position:before?.position),q=distance(x.position);
  return p!==null&&q!==null&&p-q>1e-4;
 });
 const usable=progressing.filter(x=>x.speed===1&&x.layerSpeed===1&&x.submitted&&x.visible&&x.clip==='walk'&&x.contact?.key==='walk'&&x.contact?.blend===false&&finiteContact(x));
 const touch=usable.filter(stance);
 return {target,initialDistance:distance(before?.position),finalDistance:distance(steps.at(-1)?.position),
  samples:steps.length,progressingFrames:progressing.length,slopedStanceFrames:sloped.length,
  movingClipCounts:Object.fromEntries([...new Set(progressing.map(x=>x.clip??'none'))].map(clip=>[clip,progressing.filter(x=>(x.clip??'none')===clip).length])),
  walkUsableFrames:usable.map(x=>x.sequence),walkSlopedFrames:touch.map(x=>x.sequence),
  distinctWalkAnchors:new Set(touch.map(walkContactSignature)).size};
}
export function requireWalkReplay(input,replay,expectedBoot,metrics=analyzeWalkReplay(input,replay)){
 const {before,markers,steps}=replay;
 if(replay.diagnosticError)fail('CAPTURE_ERROR',replay.diagnosticError);
 assert.equal(replay.boot,expectedBoot,'document changed during capture');
 assert.equal(replay.viewportVisible,true,'actual visible WebGL observer required');
 assert.equal(before.minute,input.start);assert.deepEqual(before.grid,input.from);
 assert.equal(before.tier,input.tier);assert.equal(before.visible,true,'starting native subject not visible');
 assert.equal(before.behavior,input.behavior[0]);
 assert.deepEqual(markers.map(x=>[x.stage,x.minute,x.speed,x.layerSpeed,x.sequence,x.grid]),[
  ['beforeCore',input.start,1,1,-1,input.from],
  ['afterCoreBeforeRefresh',input.start,1,1,-1,input.from],
  ['afterRefreshBeforeStep',input.end,1,1,-1,input.to],
 ],'exact natural Core/observer handoff did not retain normal 1× and chronological raw markers');
 assert.deepEqual(markers[0].position,before.position,'pre-refresh raw start rebased unexpectedly');
 assert.deepEqual(markers[2].position,before.position,'unpaused refresh snapped to target before any recorded walking frame');
 assert.equal(steps.length,SAMPLE_COUNT);
 assert(steps.every((s,i)=>s.minute===input.end&&s.tier===input.tier&&s.behavior===input.behavior[1]
  &&s.sequence===i&&s.dt===SAMPLE_SECONDS&&s.speed===1&&s.layerSpeed===1&&s.submitted===true&&finiteContact(s)
  &&JSON.stringify(s.grid)===JSON.stringify(input.to)),'exact natural state/time/tier or submitted frame sample lost');
 assert.equal(replay.afterPause?.minute,input.end,'extra Core advance during fixed presentation window');
 assert.deepEqual(replay.afterPause?.grid,input.to);
 assert(metrics.initialDistance!==null&&metrics.finalDistance!==null&&metrics.finalDistance<metrics.initialDistance-1e-3,'anchor did not travel toward actual Core destination');
 assert(metrics.slopedStanceFrames>0,'natural sloped stance was not reached');
 if(metrics.walkUsableFrames.length<2)fail('NO_VALID_WALK_WINDOW','fewer than two observed, progressing, in-frame, unblended native walk samples');
 if(metrics.walkSlopedFrames.length<2)fail('NO_VALID_WALK_STANCE_WINDOW','fewer than two valid walk samples with sloped planted sole evidence');
 if(metrics.distinctWalkAnchors<2)fail('WALK_NO_ANCHOR_TRANSITION','no observable foot-anchor transition in the valid sloped walk window');
 for(const shot of ['start','finish']){
  assert(replay[shot]?.unstable===0&&replay[shot].changed>=12,'subject did not produce stable in-frame pixels');
 }
 return metrics;
}
