import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {Session} from 'node:inspector';
import {platform,arch,release,cpus} from 'node:os';
import {performance} from 'node:perf_hooks';
import {pathToFileURL} from 'node:url';
const sha=x=>createHash('sha256').update(x).digest('hex');
const startMinute=480,endMinute=3360,chunkMinutes=360,chunks=8,requiredRuns=5;
const expectedRuntime={
 loader:'d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642',
 wasm:'5a21656c426345d0fb33a432672470a3a385989d6c6ef88f309446bf4418f2a7',
};
const policy={requestedIntervalUs:1000,minMappedSelfSamplesPerRun:100,minMappedSelfSamplesAll:500,
 minNamedWasmCoverage:0.9,stableTopRank:3,minRecurrentRuns:4,minExclusiveSampleShare:0.10};
const getJson=path=>JSON.parse(readFileSync(path,'utf8'));
const putJson=(path,v)=>writeFileSync(path,JSON.stringify(v,null,2)+'\n',{flag:'wx'});
const readBytes=(filename,max=4000000)=>{
 const b=readFileSync(filename);
 assert(b.length>0&&b.length<=max,'invalid evidence byte length'); return b;
};
function readMap(txt){
 assert(txt.length<4000000);
 const result=new Map();
 for(const l of txt.replace(/\r\n/g,'\n').trimEnd().split('\n')){
   const m=l.match(/^([0-9]+):([^:\s].*)$/);
   assert(m,'unexpected emitted symbol map row format: '+l.slice(0,120));
   const i=Number(m[1]);assert(Number.isSafeInteger(i)&&i>=0&&!result.has(i),'duplicate/invalid WASM index');
   const name=m[2].trim();assert(name.length>0);
   result.set(i,name);
 }
 assert(result.size>0,'missing symbol rows');
 return result;
}
function exactBridgeState(client,center){
 const [x,y,r]=center;
 const raw={
  worldOverview:client.worldOverviewJson(),
  earthScenario:client.earthScenarioJson(),
  earthSolar:client.earthSolarJson(),
  residentRuntime:client.residentRuntimeJson(),
  residents:client.residentsJson(),
  stableTerrainTraceWildlife:client.humanTracesWindowJson(x,y,r),
  dynamicEnvironment:client.dynamicEnvironmentJson(x,y),
  recentSocial:client.recentSocialEventsJson(32),
  civilization:client.civilizationWorldWindowJson(16,x,y,r),
  worldObjects:client.worldObjectsJson(),
 };
 return {minute:JSON.parse(raw.worldOverview).minute,
   shaByQuery:Object.fromEntries(Object.entries(raw).map(([k,v])=>[k,sha(v)]))};
}
function profileOnly360Chunks(c){
 const times=[];
 for(let i=0;i<chunks;i++){
   const t=performance.now();c.runMinutes(chunkMinutes);times.push(performance.now()-t);
 }
 return times;
}
function rank(rows){
 return [...rows].sort((a,b)=>b.samples-a.samples||a.index-b.index);
}
function analyze(profile, map){
 const {nodes,samples,timeDeltas}=profile;
 assert(Array.isArray(nodes)&&Array.isArray(samples)&&Array.isArray(timeDeltas)&&samples.length===timeDeltas.length);
 const byId=new Map(), parent=new Map();
 for(const n of nodes){
  assert(!byId.has(n.id)&&n.callFrame,'invalid debugger node');
  byId.set(n.id,n);
  for(const child of n.children??[]){assert(!parent.has(child),'invalid debugger tree');parent.set(child,n.id);}
 }
 const inProbeScope=id=>{
  for(let p=id,n=0;p!==undefined&&n<=nodes.length;p=parent.get(p),n++){
   const frame=byId.get(p)?.callFrame;
   if(frame?.functionName==='profileOnly360Chunks'&&frame.url?.endsWith('/probe.mjs'))return true;
  }
  return false;
 };
 const counts={scopeSamples:0,nonWasmLeaves:0,wasmLeaves:0,numberedWasmLeaves:0,mapped:0,unnamedOrUnparsed:0};
 const mapped=new Map(),indices=new Map();
 for(let i=0;i<samples.length;i++){
   assert(Number.isFinite(timeDeltas[i])&&timeDeltas[i]>=0,'invalid V8 timing');
   if(!inProbeScope(samples[i]))continue;
   counts.scopeSamples++;
   const f=byId.get(samples[i]).callFrame;
   if(!f.url?.startsWith('wasm://')){counts.nonWasmLeaves++;continue;}
   counts.wasmLeaves++;
   const m=f.functionName.match(/^wasm-function\[([0-9]+)\]$/);
   if(!m){counts.unnamedOrUnparsed++;continue;}
   const index=Number(m[1]);assert(Number.isSafeInteger(index));
   counts.numberedWasmLeaves++;
   const counted=indices.get(index)??{index,samples:0};
   counted.samples++;indices.set(index,counted);
   const name=map?.get(index);
   if(name===undefined||/^(?:\d+|wasm-function(?:\[\d+\])?|func\d+)$/i.test(name)){counts.unnamedOrUnparsed++;continue;}
   counts.mapped++;
   const row=mapped.get(index)??{index,name,samples:0};
   row.samples++;mapped.set(index,row);
 }
 return {counts,selfByIndex:rank(indices.values()),mappedSelf:rank(mapped.values()),rawSamples:samples.length,
   captureStartUs:profile.startTime,captureEndUs:profile.endTime};
}
function decision(runs){
 assert.equal(runs.length,requiredRuns,'exactly five independent actual reports required');
 const totalMapped=runs.reduce((a,r)=>a+r.analysis.counts.mapped,0);
 const totalWasm=runs.reduce((a,r)=>a+r.analysis.counts.wasmLeaves,0);
 const table=new Map();
 for(const {analysis:{mappedSelf}} of runs){
  for(const [i,row] of mappedSelf.entries()){
   const cur=table.get(row.index)??{index:row.index,name:row.name,samples:0,top3Runs:0};
   assert.equal(cur.name,row.name,'symbol map not stable');
   cur.samples+=row.samples;if(i<policy.stableTopRank)cur.top3Runs++;
   table.set(row.index,cur);
  }
 }
 const ranked=rank(table.values()).map(x=>({...x,exclusiveShare:x.samples/(totalWasm||1)}));
 const qualifyingCoverage=totalWasm>0&&totalMapped/totalWasm>=policy.minNamedWasmCoverage
   &&totalMapped>=policy.minMappedSelfSamplesAll
   &&runs.every(x=>x.analysis.counts.mapped>=policy.minMappedSelfSamplesPerRun);
 const qualifying=qualifyingCoverage?ranked.filter(x=>x.top3Runs>=policy.minRecurrentRuns
   &&x.exclusiveShare>=policy.minExclusiveSampleShare):[];
 return {scope:'Node V8 CPU exclusive Wasm leaf samples inside real 360-minute batches only; time estimates not equivalent to browser or live UI',
  policy,runs:requiredRuns,coverage:{totalWasm,totalMapped,ratio:totalWasm?totalMapped/totalWasm:null,qualifyingCoverage},
  disposition:qualifying.length?'READ_AND_ATTRIBUTE_ONE_RECURRENT_HOT_FUNCTION_BEFORE_ANY_PATCH':'NO_DEFENSIBLE_FUNCTION_CANDIDATE',
  ranked,eligibleForSourceAttribution:qualifying};
}
async function profileOnce(mode,jsPath,wasmPath,expectPath,outPrefix,mapPath=null){
 assert(['fresh','restore','preflight'].includes(mode));
 const expected=getJson(expectPath);
 assert.equal(expected.seed,'2');
 assert.equal(expected.begin.minute,startMinute);assert.equal(expected.end.minute,endMinute);
 const js=readBytes(jsPath),wasm=readBytes(wasmPath);
 assert.equal(sha(js),expectedRuntime.loader);assert.equal(sha(wasm),expectedRuntime.wasm);
 const mapBytes=mapPath?readBytes(mapPath):null;
 const bind=mapBytes?readMap(mapBytes.toString('utf8')):null;
 assert(mode==='preflight'||bind&&bind.size>=100,'no symbol sidecar for an actual profiling arm');
 globalThis.window=globalThis;globalThis.document={currentScript:null};
 globalThis.fetch=async()=>{throw Error('profile has no external fetch');};
 const {default:factory}=await import(pathToFileURL(jsPath).href);
 const core=await factory({wasmBinary:wasm,locateFile:p=>p});
 const warm=new core.LifeLensWebClient();
 let expectedState;
 try{
   assert(warm.newGame('2','',4));
   expectedState=warm.saveSnapshotBase64();
   assert.equal(sha(Buffer.from(expectedState,'base64')),expected.inputSaveSha);
   assert.equal(Buffer.from(expectedState,'base64').length,expected.inputSaveBytes);
   profileOnly360Chunks(warm); // same profile workload, but outside the recorder for this process.
   assert.equal(sha(Buffer.from(warm.saveSnapshotBase64(),'base64')),expected.outputSaveSha);
 }finally{warm.delete();}
 const c=new core.LifeLensWebClient();
 let profile=null,result;
 const session=new Session();
 try{
  assert(mode==='restore'?c.restoreSnapshotBase64(expectedState):c.newGame('2','',4));
  assert.equal(c.saveSnapshotBase64(),expectedState);
  const before=exactBridgeState(c,expected.begin.center);
  assert.deepEqual(before,{minute:expected.begin.minute,shaByQuery:expected.begin.shaByQuery});
  const mark=process.cpuUsage();
  session.connect();
  const post=(method,params={})=>new Promise((resolve,reject)=>session.post(method,params,(e,r)=>e?reject(e):resolve(r)));
  await post('Profiler.enable');
  await post('Profiler.setSamplingInterval',{interval:policy.requestedIntervalUs});
  await post('Profiler.start');
  const wall=profileOnly360Chunks(c);
  ({profile}=await post('Profiler.stop'));
  await post('Profiler.disable');
  const after=exactBridgeState(c,expected.end.center);
  assert.deepEqual(after,{minute:expected.end.minute,shaByQuery:expected.end.shaByQuery});
  const finalBytes=Buffer.from(c.saveSnapshotBase64(),'base64');
  assert.equal(finalBytes.length,expected.outputSaveBytes);
  assert.equal(sha(finalBytes),expected.outputSaveSha);
  const analysis=analyze(profile,bind);
  assert(analysis.counts.numberedWasmLeaves>0,'V8 did not expose a proven exact WASM function-index leaf in measured scope');
  const rehearse=new core.LifeLensWebClient();
  try{
   assert(rehearse.restoreSnapshotBase64(finalBytes.toString('base64')));
   assert.equal(rehearse.saveSnapshotBase64(),finalBytes.toString('base64'),'output failed exact repeat restore');
  }finally{rehearse.delete();}
  result={mode,seed:2,pid:process.pid,startedRuntime:{source:expected.core,publicPages:expected.pages,
    loader:sha(js),wasm:sha(wasm),symbolMap:mapBytes?sha(mapBytes):null},
    node:process.version,host:{platform:platform(),arch:arch(),release:release(),cpu:cpus()[0]?.model??'unknown'},
    phase:{startMinute,endMinute,chunkMinutes,chunks,wall,scopeIncludingProfilerCallbacksCpuUs:process.cpuUsage(mark)},
    outputSave:{bytes:finalBytes.length,sha:sha(finalBytes)},before,after,analysis};
  putJson(outPrefix+'.json',result);
  console.log(JSON.stringify({mode,pid:process.pid,outputSave:result.outputSave,counts:analysis.counts,topUnresolvedIndices:analysis.selfByIndex.slice(0,5)}));
 }finally{
  if(profile)putJson(outPrefix+'.cpuprofile',profile);
  session.disconnect();c.delete();
 }
}
function selfTest(){
 const f=(functionName,url='file:///sample/probe.mjs')=>({functionName,url});
 const testProfile={startTime:1,endTime:8,nodes:[
  {id:1,callFrame:f('(root)',''),children:[2,7]},
  {id:2,callFrame:f('profileOnly360Chunks'),children:[3,4,5,6]},
  {id:3,callFrame:f('wasm-function[41]','wasm://wasm/000')},
  {id:4,callFrame:f('wasm-function[37]','wasm://wasm/000')},
  {id:5,callFrame:f('helper')},
  {id:6,callFrame:f('namedButNotAnIndex','wasm://wasm/000')},
  {id:7,callFrame:f('wasm-function[41]','wasm://wasm/000')},
 ],samples:[3,3,4,5,6,7],timeDeltas:[1,1,1,1,1,1]};
 const map=readMap('41:LifeLens::ready()\n37:func37\n');
 const analyzed=analyze(testProfile,map);
 assert.deepEqual(analyzed.counts,{scopeSamples:5,nonWasmLeaves:1,wasmLeaves:4,numberedWasmLeaves:3,mapped:2,unnamedOrUnparsed:2});
 assert.throws(()=>readMap('41:named\n41:duplicate\n'));
 assert.throws(()=>readMap('41:named\ninvalid:duplicate\n'));
 assert.equal(decision(Array(5).fill({analysis:analyzed})).eligibleForSourceAttribution.length,0);
 const synthetic=(samples)=>({analysis:{counts:{wasmLeaves:120,mapped:115},
  mappedSelf:[{index:41,name:'LifeLens::ready()',samples}]}});
 assert.equal(decision(Array(5).fill(synthetic(20))).eligibleForSourceAttribution[0].index,41);
 assert.equal(decision(Array(5).fill(synthetic(7))).eligibleForSourceAttribution.length,0);
 assert.throws(()=>decision(Array(4).fill(synthetic(20))));
 console.log('7/7 scope, index, coverage, recurrence volume and false-promotion controls');
}
const [mode,...argv]=process.argv.slice(2);
if(mode==='self-test') selfTest();
else if(mode==='aggregate'){
 const [out,expectedFile,...reports]=argv;
 const xs=reports.map(getJson);const e=getJson(expectedFile);assert.equal(xs.length,requiredRuns);
 assert.equal(new Set(xs.map(x=>x.pid)).size,requiredRuns);
 assert.equal(new Set(xs.map(x=>x.startedRuntime.symbolMap)).size,1);
 assert.deepEqual(xs.map(x=>x.mode),['fresh','restore','fresh','restore','fresh']);
 for(const r of xs) {
  assert.equal(r.startedRuntime.loader,expectedRuntime.loader);assert.equal(r.startedRuntime.wasm,expectedRuntime.wasm);
  assert.equal(r.startedRuntime.source,e.core);assert.equal(r.startedRuntime.publicPages,e.pages);
  assert.equal(r.outputSave.sha,e.outputSaveSha);assert.equal(r.outputSave.bytes,e.outputSaveBytes);
  assert.deepEqual(r.before,{minute:e.begin.minute,shaByQuery:e.begin.shaByQuery});
  assert.deepEqual(r.after,{minute:e.end.minute,shaByQuery:e.end.shaByQuery});
 }
 const published=decision(xs);putJson(out,published);
 console.log(JSON.stringify({disposition:published.disposition,coverage:published.coverage,ranked:published.ranked.slice(0,10)}));
} else {
 await profileOnce(mode,...argv);
}
