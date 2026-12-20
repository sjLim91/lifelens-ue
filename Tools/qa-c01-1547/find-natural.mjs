import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const [runtime,out]=process.argv.slice(2);
assert(runtime&&out,'usage: node find-natural.mjs RUNTIME_DIR MANIFEST.json');
const wasmBinary=readFileSync(process.env.C01_PUBLIC_CORE_WASM||resolve(runtime,'lifelens_core.wasm')),js=readFileSync(process.env.C01_PUBLIC_CORE_JS||resolve(runtime,'lifelens_core.js'));
const sha=x=>createHash('sha256').update(x).digest('hex');
assert.equal(sha(js),'d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642');
assert.equal(sha(wasmBinary),'5a21656c426345d0fb33a432672470a3a385989d6c6ef88f309446bf4418f2a7');
globalThis.window=globalThis;globalThis.document={currentScript:null};
const {default:init}=await import('data:text/javascript;base64,'+js.toString('base64'));
const M=await init({wasmBinary,locateFile:p=>p});
const tracks=new Map(), result=[];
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
for (const [seed,cx,cy] of [['77',27,32],['58',-5,-7]]) {
 const core=new M.LifeLensWebClient();
 try{
  assert(core.newGame(seed,'',4));
  const overview=()=>JSON.parse(core.worldOverviewJson());
  const terrain=()=>JSON.parse(core.terrainWindowJson(cx,cy,2));
  let before=terrain(),start=overview().minute;
  for(let m=0;m<36&&result.length<2;m++){
   const snapshotBase64=core.saveSnapshotBase64();
   core.runMinutes(5);let after=terrain(),stop=overview().minute;
   assert.equal(stop-start,5);assert.equal(before.worldSeed,seed);assert.equal(after.worldSeed,seed);
   for(const a of before.wildlife?.animals??[]){
    if(!['Hare','Deer'].includes(a.species)||tracks.has(a.species))continue;
    const b=after.wildlife?.animals.find(v=>v.id===a.id&&v.species===a.species);
    if(!b)continue;
    const distance=Math.hypot(a.gridX-b.gridX,a.gridY-b.gridY);
    const slope=groundRange(before,a),nextSlope=groundRange(after,b);
    if(distance<=0||distance>4||!(slope>.004)||!(nextSlope>.004))continue;
    const record={species:a.species,id:a.id,seed,center:[cx,cy],beforeMinute:start,afterMinute:stop,
      initial:[a.gridX,a.gridY],destination:[b.gridX,b.gridY],behavior:[a.behavior,b.behavior],slope:[slope,nextSlope],
      snapshotBase64,snapshotSha:sha(Buffer.from(snapshotBase64,'base64'))};
    const test=new M.LifeLensWebClient();
    try{
     assert(test.restoreSnapshotBase64(snapshotBase64));
     assert.equal(test.saveSnapshotBase64(),snapshotBase64);
     test.runMinutes(5);assert.equal(test.saveSnapshotBase64(),core.saveSnapshotBase64());
    }finally{test.delete();}
    result.push(record);tracks.set(a.species,true);
   }
   before=after;start=stop;
  }
 }finally{core.delete();}
 if(result.length===2)break;
}
writeFileSync(out,JSON.stringify({jsSha:sha(js),wasmSha:sha(wasmBinary),cases:result},null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify(result.map(({snapshotBase64,...head})=>head)));
assert.equal(result.length,2,'both species require a naturally observed short sloped move; stop if insufficient');
