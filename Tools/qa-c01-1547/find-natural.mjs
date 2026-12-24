import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const [runtime,out]=process.argv.slice(2);
assert(runtime&&out,'usage: node find-natural.mjs RUNTIME_DIR MANIFEST.json');
const wasmBinary=readFileSync(process.env.C01_PUBLIC_CORE_WASM||resolve(runtime,'lifelens_core.wasm')),js=readFileSync(process.env.C01_PUBLIC_CORE_JS||resolve(runtime,'lifelens_core.js'));
const sha=x=>createHash('sha256').update(x).digest('hex');
assert.equal(sha(js),'d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642');
assert.equal(sha(wasmBinary),'ceffc7cf849f92f05d99c2fefef4c68da40767265a0817616cf92552f7f811d9');
globalThis.window=globalThis;globalThis.document={currentScript:null};
const {default:init}=await import('data:text/javascript;base64,'+js.toString('base64'));
const M=await init({wasmBinary,locateFile:p=>p});
function sample(w,gx,gy) {
 const x=Math.floor(gx/32),y=Math.floor(gy/32);
 const c=w.chunks.find(c=>c.x===x&&c.y===y);
 if(!c||c.elevationSamples?.length!==289 || ['Ocean','Lake'].includes(c.waterKind))return null;
 const u=(gx/32-x)*16,v=(gy/32-y)*16,ix=Math.min(15,Math.floor(u)),iy=Math.min(15,Math.floor(v)),dx=u-ix,dy=v-iy;
 const [a,b,e,d]=[c.elevationSamples[iy*17+ix],c.elevationSamples[iy*17+ix+1],c.elevationSamples[(iy+1)*17+ix],c.elevationSamples[(iy+1)*17+ix+1]];
 return (dx>=dy?a*(1-dx)+b*(dx-dy)+d*dy:a*(1-dy)+e*(dy-dx)+d*dx)*48;
}
function groundRange(w,a) {
 const hs=[[-.6,0],[.6,0],[0,-.6],[0,.6]].map(([dx,dy])=>sample(w,a.gridX+dx,a.gridY+dy));
 return hs.every(x=>x!==null)?Math.max(...hs)-Math.min(...hs):null;
}
const seed='77',center=[27,32],beforeMinute=839,afterMinute=840;
const snapshotSha='4608ae66ac28857d3d18b627c07d903df2dcbda895199cd7b382f52b10df4229';
const afterSnapshotSha='68e134cb3a3013a559ee8301e2b10e13b37f2cb5defa0c0ead6dbcd5723929ee';
const scoped=[
 {id:'25:32:1704075738371588097',species:'Hare',ageDays:40,initial:[823,1032],destination:[822,1031]},
 {id:'25:32:1704075738371588102',species:'Deer',ageDays:446,initial:[814,1043],destination:[812,1045]},
];
const core=new M.LifeLensWebClient(),restored=new M.LifeLensWebClient();
try{
 assert(core.newGame(seed,'',4));
 const overview=()=>JSON.parse(core.worldOverviewJson()), terrain=()=>JSON.parse(core.terrainWindowJson(...center,2));
 assert.equal(overview().minute,480);
 core.runMinutes(beforeMinute-480);assert.equal(overview().minute,beforeMinute);
 const before=terrain(),snapshotBase64=core.saveSnapshotBase64();
 assert.equal(sha(Buffer.from(snapshotBase64,'base64')),snapshotSha);
 core.runMinutes(afterMinute-beforeMinute);assert.equal(overview().minute,afterMinute);
 const after=terrain(),afterSnapshot=core.saveSnapshotBase64();
 assert.equal(sha(Buffer.from(afterSnapshot,'base64')),afterSnapshotSha);
 assert.equal(before.worldSeed,seed);assert.equal(after.worldSeed,seed);
 assert(restored.restoreSnapshotBase64(snapshotBase64));assert.equal(restored.saveSnapshotBase64(),snapshotBase64);
 restored.runMinutes(afterMinute-beforeMinute);assert.equal(restored.saveSnapshotBase64(),afterSnapshot);
 const cases=scoped.map(expected=>{
  const lookup=w=>w.wildlife.animals.find(a=>a.id===expected.id&&a.species===expected.species);
  const a=lookup(before),b=lookup(after);assert(a&&b);
  const {id,species,ageDays,initial,destination}=expected;
  assert.equal(a.ageDays,ageDays);
  assert.deepEqual([a.gridX,a.gridY],initial);assert.deepEqual([b.gridX,b.gridY],destination);
  const behavior=[a.behavior,b.behavior];assert.deepEqual(behavior,['Flee','Rest']);
  const slope=[groundRange(before,a),groundRange(after,b)];assert(slope.every(h=>h>.004));
  const gridDistance=Math.hypot(a.gridX-b.gridX,a.gridY-b.gridY);assert(gridDistance>1&&gridDistance<=3);
  return {id,species,ageDays,seed,center,beforeMinute,afterMinute,initial,destination,behavior,gridDistance,slope,snapshotBase64,snapshotSha,afterSnapshotSha};
 });
 const result={source:'Exact e8ed2ff16df642d608dc5c1a61f7c50e3144432c public Core natural supplemental m839→840; does not replace m535→540 failure',jsSha:sha(js),wasmSha:sha(wasmBinary),cases};
 writeFileSync(out,JSON.stringify(result,null,2)+'\n',{flag:'wx'});
 console.log(JSON.stringify(cases.map(({snapshotBase64,...head})=>head)));
}finally{restored.delete();core.delete();}
