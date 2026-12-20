import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {SAMPLE_COUNT,SAMPLE_SECONDS,analyzeWalkReplay,requireWalkReplay} from './contact-verdict.mjs';
const input={tier:'near',center:[27,32],start:839,end:840,from:[823,1032],to:[822,1031],behavior:['Flee','Rest']};
const token='node-fake-not-browser';
function mock(){
 const rgba={unstable:0,changed:12};
 const to=[(input.to[0]/32-27-.5)*8,(input.to[1]/32-32-.5)*8];
 const position=[to[0]+.25,1,to[1]+.25];
 const before={minute:839,grid:input.from,position,tier:'near',visible:true,behavior:'Flee'};
 const markers=[
  {...before,stage:'beforeCore',speed:1,layerSpeed:1,sequence:-1},
  {...before,stage:'afterCoreBeforeRefresh',speed:1,layerSpeed:1,sequence:-1},
  {...before,stage:'afterRefreshBeforeStep',minute:840,grid:input.to,speed:1,layerSpeed:1,sequence:-1},
 ];
 const steps=Array.from({length:SAMPLE_COUNT},(_,sequence)=>{
  const move=Math.min(12,sequence+1)/12,clip=sequence<12?'walk':'rest';
  const feet=Array.from({length:4},(_,i)=>({name:'paw'+i,planted:true,anchor:[i+move,1,i],soleGap:.001}));
  return {minute:840,grid:input.to,tier:'near',behavior:'Rest',visible:true,speed:1,layerSpeed:1,
   dt:SAMPLE_SECONDS,position:[position[0]-.25*move,1,position[2]-.25*move],clip,sequence,submitted:true,
   contact:{key:clip,phase:move,blend:sequence<3,slope:.07,frame:[0,0,0,1],feet}};
 });
 return {boot:token,before,markers,steps,viewportVisible:true,start:{...rgba},finish:{...rgba},afterPause:{minute:840,grid:input.to}};
}
test('valid walk-only contact input passes while blend and rest contribute no frames',()=>{
 const r=mock(),a=requireWalkReplay(input,r,token);
 assert.deepEqual(a.walkSlopedFrames,[3,4,5,6,7,8,9,10,11]);
 assert.equal(a.distinctWalkAnchors,9);assert.equal(a.slopedStanceFrames,72);
});
test('idle/rest anchor churn does not qualify',()=>{
 const r=mock();
 for(const x of r.steps){x.clip='rest';x.contact.key='rest';}
 assert.throws(()=>requireWalkReplay(input,r,token),{code:'NO_VALID_WALK_WINDOW'});
});
test('run does not substitute for real walk',()=>{
 const r=mock();for(const x of r.steps){x.clip='run';x.contact.key='run';}
 assert.throws(()=>requireWalkReplay(input,r,token),{code:'NO_VALID_WALK_WINDOW'});
});
test('clip and applied contact key must independently agree',()=>{
 const r=mock();for(const x of r.steps)x.contact.key='idle';
 assert.throws(()=>requireWalkReplay(input,r,token),{code:'NO_VALID_WALK_WINDOW'});
});
test('walk while warped/no advancing position cannot pass',()=>{
 const r=mock();r.steps[0].clip='idle';r.steps[0].contact.key='idle';r.steps[0].position=r.steps.at(-1).position;
 for(const x of r.steps)x.position=r.steps[0].position;
 assert.throws(()=>requireWalkReplay(input,r,token),{code:'NO_VALID_WALK_WINDOW'});
});
test('all hidden or blend-only walk are insufficient',()=>{
 for(const key of ['hidden','blend']){
  const r=mock();for(const x of r.steps){if(key==='hidden')x.visible=false;else x.contact.blend=true;}
  assert.throws(()=>requireWalkReplay(input,r,token),{code:'NO_VALID_WALK_WINDOW'});
 }
});
test('static planted walk fails even though all later rest anchors vary',()=>{
 const r=mock();for(const x of r.steps)if(x.clip==='walk')for(const p of x.contact.feet)p.anchor=[1,1,1];
 assert.throws(()=>requireWalkReplay(input,r,token),{code:'WALK_NO_ANCHOR_TRANSITION'});
});
test('sloped stationary feet cannot discharge the separate sloped walking gate',()=>{
 const r=mock();for(const x of r.steps)if(x.clip==='walk')x.contact.slope=0;
 assert.throws(()=>requireWalkReplay(input,r,token),{code:'NO_VALID_WALK_STANCE_WINDOW'});
});
test('wrong speed, skipped m840, mismatched tier, or old snap fails the invariant',()=>{
 for(const change of [r=>r.markers[0].layerSpeed=0,r=>r.steps[0].minute=841,
  r=>r.steps[9].tier='mid',r=>r.markers[2].position=r.steps.at(-1).position]){
  const r=mock();change(r);assert.throws(()=>requireWalkReplay(input,r,token),{code:'ERR_ASSERTION'});
 }
});
test('broken known scope or snap A/B/A subject pixel gate never passes',()=>{
 const r=mock();r.finish.unstable=1;
 assert.throws(()=>requireWalkReplay(input,r,token),/stable in-frame pixels/);
});
test('partial failing records remain analyzable and never pass the real gate',()=>{
 const r={diagnosticError:'bounded capture stopped',steps:[{position:null,contact:{slope:.07}}]};
 assert.equal(analyzeWalkReplay(input,r).samples,1);
 assert.throws(()=>requireWalkReplay(input,r,token),{code:'CAPTURE_ERROR'});
});
test('probe retains raw-before-gate, pre-refresh recording, exact A/B and Chrome sandbox contract',()=>{
 const p=readFileSync(new URL('./probe.mjs',import.meta.url),'utf8');
 const ordered=(...a)=>{let i=0;for(const s of a){const j=p.indexOf(s,i);assert(j>=i,s);i=j+s.length;}};
 ordered("result.markers.push(read('beforeCore'))","q.session.runMinutes(input.end-input.start)",
  "result.markers.push(read('afterCoreBeforeRefresh'))","q.clock.resetAccumulator();q.a.setSimulationSpeed(1)",
  "result.markers.push(read('afterRefreshBeforeStep'))","w.update(dt);w.updateReflections(r);r.render(w.scene,w.camera)",
  "result.steps.push(read('submitted',k,dt,true))","q.clock.resetAccumulator();q.a.setSimulationSpeed(0)");
 ordered("name+'-raw.json'","requireWalkReplay(input,replay,boot,gate)","assert.deepEqual(all[1][q],all[0][q]");
 for(const s of ['chromiumSandbox:true','Seccomp-BPF sandbox','PID namespaces',"for(const tier of ['near','mid'])"])
  assert(p.includes(s),s);
});
