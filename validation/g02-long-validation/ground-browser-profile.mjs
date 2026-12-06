import {SourceMap} from 'node:module';
import {gapReport} from './gap-report.mjs';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const profile=await fs.mkdtemp('/tmp/ll-g01-gesture-');
const port=+process.env.CDP_PORT||9403, base=process.env.SOAK_BASE||'http://127.0.0.1:8924';
const chrome=spawn(process.env.CHROME_BIN||'/tmp/chromium',['--headless=new','--no-sandbox','--disable-gpu','--no-first-run','--remote-debugging-port='+port,'--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
let ws;
const fail=setTimeout(()=>{console.error('time limit');chrome.kill();process.exit(1)},(Number(process.env.SOAK_SECONDS||605)+200)*1000);
try{
let page;
const dbg='http://127.0.0.1:'+port;
for(let i=0;i<120&&!page;i++){try{page=(await fetch(dbg+'/json').then(r=>r.json())).find(x=>x.type==='page');}catch{}if(!page)await delay(100);}
assert(page,'CDP page');console.log('CDP');
ws=new WebSocket(page.webSocketDebuggerUrl);await once(ws,'open');
const jobs=new Map(),errors=[],failedResponses=[];let id=0;
ws.onmessage=e=>{const x=JSON.parse(e.data);if(x.id){const p=jobs.get(x.id);jobs.delete(x.id);if(p)(x.error?p[1]:p[0])(x.error??x.result);}if(x.method==='Runtime.exceptionThrown')errors.push(x.params.exceptionDetails);if(x.method==='Network.responseReceived'&&x.params.response.status>=400)failedResponses.push({url:x.params.response.url,status:x.params.response.status});};
const call=(method,params={})=>new Promise((res,rej)=>{jobs.set(++id,[res,rej]);ws.send(JSON.stringify({id,method,params}));});
const ev=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
const until=async(pred,n=200)=>{for(let i=0;i<n;i++){let got;try{got=await ev(pred);}catch(e){if(i===n-1)throw e;}if(got)return got;await delay(100);}throw Error('wait: '+pred+' '+JSON.stringify(await ev('window.__g02live?.status()??{href:location.href,page:document.body?.innerText?.slice(0,600)}'))+' '+JSON.stringify(failedResponses.slice(-5)));};
console.log('WS');await call('Runtime.enable');await call('Page.enable');await call('Network.enable');
console.log('protocol', await ev('location.href'));
const dry=JSON.parse(await fs.readFile('results/core-landscape-saves.json','utf8'));
const records=dry;

const mode=process.env.SOAK_MODE||'baseline';
const seconds=Number(process.env.SOAK_SECONDS||605);
const result=process.env.SOAK_RESULT||`results/soak-${mode}.json`;
const groundDir=process.env.QA_GROUND_DIR||'results/ground';
const paletteOn=true;
const startZoom=.88, coldDirect=process.env.QA_COLD_DIRECT==='1';
const poolOn=true;
const aspectOn=true;
const repeatOn=false;
const reuseOn=true;
const protectOn=false;
const quietOn=true;
const scalarOn=true;
const save=records.find(x=>x.label===process.env.ROUTE_SCENE);
assert(save&&seconds>=15);
const metrics=(width,height)=>({width,height,deviceScaleFactor:2,mobile:true});
const startLandscape=process.env.QA_VIEWPORT==='landscape';
const device=(land)=>land?metrics(915,412):metrics(412,915);
await call('Emulation.setDeviceMetricsOverride',device(startLandscape));
await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
await call('Page.addScriptToEvaluateOnNewDocument',{source:(coldDirect?'window.__qaColdDirectAudit={compares:0,pixels:0,changedChannels:0};':'')+'window.__qaScalarAudit={runs:0,pixels:0,changedChannels:0};window.__g02RockSlices=[];window.__qaStableMaterialWindow='+JSON.stringify(process.env.QA_WIDE_MATERIAL==='1')+';window.__qaMaterialWindows=[];window.__qaCanonicalWet='+JSON.stringify(process.env.QA_WET_SYNC==='1')+';window.__qaEdgeSyncStats=[];'});
await call('Page.navigate',{url:base+'/gesture-setup.html'});
await until("location.pathname==='/gesture-setup.html' && document.readyState==='complete'");
await ev(`new Promise((resolve,reject)=>{
 const request=indexedDB.open('LifeLensContinuingWorld',1);
 request.onupgradeneeded=()=>request.result.createObjectStore('checkpoints',{keyPath:'key'});
 request.onerror=()=>reject(request.error);
 request.onsuccess=()=>{const db=request.result,tx=db.transaction('checkpoints','readwrite');
 tx.objectStore('checkpoints').put(${JSON.stringify(save)});
 tx.oncomplete=()=>{db.close();resolve(true)};tx.onerror=()=>reject(tx.error);};
})`);
const prefix='/?view=field&g04probe=1&terrain=adaptive-g02&g02pan=chunks&g02flora=cache&g02raster=worker&g02debounce=1&g02bitmap=1';
await call('Page.navigate',{url:base+prefix+'&g02stable=1&g02shiftraster=1&g02strips=1&g02pigment=radial&qaCoverageSumOn='+process.env.QA_MASK+(process.env.QA_ZOOM_FAST==='1'?'&qaZoomSingleDraw=1':'')+(process.env.QA_BITMAP_SURFACE==='1'?'&qaBitmapSurface=1':'')+'&g02motion=fast&g02decor=cache&g02seam=underlay'+(mode==='integrated'?'&g04contact=soft&g04walk=bridge':'')+(process.env.QA_RETIRE_MATERIAL==='1'?'&qaRetireOtherMaterial=1':'')+(process.env.QA_WORLD_LIVE==='1'?'&qaWorldLive=1':'')+'&qaNativeArray=1'+'&qaFieldSnapshots=1&qaFarCanopyReport=1&qaDryStone=2'+'&qaFarCanopy=1&qaPaletteWindow='+Number(paletteOn)+'&qaAspectTargets='+Number(aspectOn)+'&qaDryReuse='+Number(reuseOn)+'&qaDryProtect='+Number(protectOn)+'&qaColdDirect='+Number(coldDirect)+'&qaSeamFade=1&qaCropTransfer=1&qaCullOffscreen=1&qaAffineAnchor=1&qaWetOutput=1&qaGroundPassIndex='+Number(process.env.QA_ORDERED_ATLAS==='ground')+'&qaRasterScalar='+Number(scalarOn)+(process.env.QA_LIVE_WORKER==='1'?'&qaReadyDraw=1':'')});
await until('window.__g04ContactProbe?.status().ready&&__g04ContactProbe.status().world.worldSeed==='+JSON.stringify(save.worldSeed));
await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(${startZoom},${(save.u-.5)*8},${(save.v-.5)*8})`);
await until('__g04ContactProbe.allAtlasReady()');
await delay(400);
const state0=await ev('__g04ContactProbe.status()');
assert.equal(state0.world.minute,save.minute);
const rows=[],pointChecks=[];
const q=(x,p=.95)=>{const y=x.slice().sort((a,b)=>a-b);return y.length?+y[Math.ceil(y.length*p)-1].toFixed(3):null};
const hash=data=>createHash('sha256').update(Buffer.from(data.split(',')[1],'base64')).digest('hex');
async function groundProof(tag){
 await until('window.__g04ContactProbe?.mappedGround()');
 const frame=await ev(`(()=>{
  const p=__g04ContactProbe,s=p.status(),a=[];
  for(let y=1;y<=9;y++)for(let x=1;x<=7;x++)a.push(p.read(s.canvas.left+s.canvas.width*x/8,s.canvas.top+s.canvas.height*y/10));
  return {points:a,core:p.sampleCore(),zoom:s.zoom,pan:[s.panX,s.panZ],center:[s.centerX,s.centerY],minute:s.world.minute,image:p.mappedGround()};
 })()`);
 const png=frame.image;await fs.writeFile(groundDir+'/layer-'+process.env.QA_WIDE_BUNDLE+'-'+tag+'.png',Buffer.from(png.split(',')[1],'base64'));delete frame.image;frame.core=createHash('sha256').update(frame.core).digest('hex');frame.ground=hash(png);
 return frame;
}
await fs.mkdir(groundDir,{recursive:true});
const readProof=async tag=>{
 const p=await groundProof(tag);
 const evidence=await ev(`(()=>{
   const p=__g04ContactProbe;
   return {png:p.canvasImage(),wet:${save.label==='coast'}?p.bankPixels(24,11)?.filter(x=>['wet-core','wet-inbound','wet-rim','untouched-tile'].includes(x[4])):null};
 })()`);
 await fs.writeFile(groundDir+'/'+process.env.QA_WIDE_BUNDLE+'-'+tag+'.png',Buffer.from(evidence.png.split(',')[1],'base64'));
 return {...p,screen:hash(evidence.png),wet:evidence.wet};
};
const opPan=save.label==='coast'?4.8:(save.u-.5)*8;
const settle=async ()=>{
 const t=performance.now();
 let n=0, lastApplied=-1,w,history=[];
 for(let i=0;i<48;i++){
  await delay(145);
  w=await ev('__g04ContactProbe.workerInfo()');
  assert(w&&!w.unavailable,'worker evidence missing');
  const idle=!w.busy&&w.pending===0&&w.ready===0;
  n=idle&&w.applied===lastApplied?n+1:0;
  lastApplied=w.applied;
  if(i%3===0)history.push([Math.round(performance.now()-t),w.applied,w.pending,w.ready,w.qaNotifies]);
  if(n>=3&&performance.now()-t>=900)return {...w,settleSampleMs:performance.now()-t,history};
 }
 return {...w,timeout:true,history};
};
const forward=async (tag,landscape,zoom=.88)=>{
 await call('Emulation.setDeviceMetricsOverride',device(landscape));
 await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(${zoom},${opPan},${(save.v-.5)*8})`);
 const worker=await settle();
 const trees=await ev('globalThis.__qaFarCanopy??null');
 assert(trees,'missing observed canopy');
 return {...await readProof(tag),worker,trees};
};
const frozen={portrait:await forward('before-portrait',false),landscape:await forward('before-landscape',true),nearPortrait:await forward('near-portrait',false,2.3),nearLandscape:await forward('near-landscape',true,2.3)};
await call('Emulation.setDeviceMetricsOverride',device(startLandscape));
await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(${startZoom},${(save.u-.5)*8},${(save.v-.5)*8});__g04ContactProbe.primeGestureZoom(${startZoom})`);
await delay(750);
const setupGround=await readProof('start');
await ev('window.__qaProjectedAnchors=[];window.__qaBitmapSurface=[];window.__qaProjectCalls=0;window.__qaProjectHits=0;window.__qaPanCross=0;window.__qaPanSkip=0');
const orientationMarks=[];
await ev('window.__qaEdgeSyncStats=[]');
await ev('window.__qaOffscreenParts=0;window.__qaLiveWorld={uploads:0,hits:0,draws:0,vertices:0,peakBytes:0,streamBytes:0,worldBytes:0};window.__qaLiveWorldTape=[];window.__qaNativeTerrainAtlas={fast:0,fallback:0,groups:0,peakBytes:0,maxOps:0,fail:{},sample:[]}');
await ev('window.__qaPaletteWork={hits:0,misses:0,creates:0,costs:[]}');
if(repeatOn)await ev('window.__qaDryRepeat={prior:new Map,groups:0,headerMatches:0,exact:0,sameArea:0,compareMs:0,eligibleArea:0}');
await ev('window.__qaDryReuseStats={direct:0,transfers:0,attempts:0,hits:0,savedArea:0,evictions:0,reusedEvictions:0,peakBytes:0,peakEntries:0}');
await ev('window.__qaFarCanopy=undefined;window.__qaSilenceCanopyTelemetry='+Number(quietOn));
const coldAudit=await ev('(()=>{const v=window.__qaColdDirectAudit;window.__qaColdDirectAudit=undefined;return v??null})()');
console.log('G02_COLD_DIRECT_AUDIT '+JSON.stringify(coldAudit));
if(coldDirect)assert(coldAudit?.compares>0&&coldAudit.changedChannels===0,'cold transfer pixel equivalence');
const appliedFade=await ev('window.__qaFadeTextures??0');
console.log('G02_ROCK_FADE '+JSON.stringify({requested:true,appliedBeforeMotion:appliedFade}));
assert(appliedFade>0,'need actual fade textures before motion');
const earlyRaster=await ev('(()=>{const v=window.__qaScalarAudit;window.__qaScalarAudit=undefined;return v})()');
assert.equal(earlyRaster.changedChannels,0);
console.log('G02_LONG_EARLY_RASTER '+JSON.stringify(earlyRaster));
await ev('window.__qaScalarRaster={calls:0,pixels:0,ms:[]};window.__qaCroppedTransfer={calls:0,logicalBytes:0,backingBytes:0,readMs:0,packMs:0};window.__qaMeshBoundStats={checked:0,culled:0,avoidedFaces:0,witness:0,bad:0}');
await ev('window.__qaGroundPassStats={passes:0,reused:0,clearMs:0,allFaces:0,scannedFaces:0,underlayMs:0};window.__qaWetOutputStats={calls:0,allocations:0,reuses:0,peak:0,logicalBytes:0,drawMs:0}');
await call('Performance.enable');

const profileStart=await freshClock();
await call('Profiler.enable');
await call('Profiler.setSamplingInterval',{interval:1000});
await call('Profiler.start');
async function freshClock(){
 const before=await ev('performance.now()');
 const x=await call('Performance.getMetrics');
 const after=await ev('performance.now()');
 return {jsMs:(before+after)*.5,uncertaintyMs:(after-before)*.5,cdpUs:x.metrics.find(m=>m.name==='Timestamp').value*1e6};
}

const start=performance.now();
let step=0,orientationSwaps=0,landscape=startLandscape;
let sampleState;
await ev(`(()=>{
  const tape={stage:[],input:[],resize:[],long:[]};
  window.__qaGapTape=tape;
  for(const kind of ['pointerdown','pointermove','pointerup','pointercancel','touchstart','touchmove','touchend','touchcancel']){
    document.addEventListener(kind,e=>{if(e.isTrusted)tape.input.push([kind,e.timeStamp,performance.now()]);},{capture:true,passive:true});
  }
  window.addEventListener('resize',()=>tape.resize.push(performance.now()),{passive:true});
  const po=new PerformanceObserver(l=>{for(const e of l.getEntries())tape.long.push([e.startTime,e.startTime+e.duration])});
  po.observe({type:'longtask'});
  __g04ContactProbe.beginMotion();
})()`);
console.log(JSON.stringify({event:'START',mode,seconds,seed:save.worldSeed,initialMinute:state0.world.minute,base}));
const touch=(type,touchPoints)=>call('Input.dispatchTouchEvent',{type,touchPoints});
const steady=async () => {
 const dragLimit=step%3===1?93:53;
 const p=await ev(`(()=>{
  const r=__g04ContactProbe.status().canvas;
  for(const u of [.52,.42,.62,.32,.72])for(const v of [.52,.44,.60,.36,.68]){
    const x=Math.round(r.left+u*r.width),y=Math.round(r.top+v*r.height);
    if(document.elementFromPoint(x-${dragLimit+2},y)?.id==='worldCanvas'&&document.elementFromPoint(x+${dragLimit+2},y)?.id==='worldCanvas'&&document.elementFromPoint(x,y-${dragLimit+2})?.id==='worldCanvas'&&document.elementFromPoint(x,y+${dragLimit+2})?.id==='worldCanvas')return {x,y};
  }
  return null;
 })()`);
 assert(p,'Canvas gesture point');
 const f=(v,i)=>[{x:p.x-v,y:p.y,id:i},{x:p.x+v,y:p.y,id:i+1}];
 const i=100+step*4;
 // Alternate between the same two pinch directions. The first reaches the
 // material tier from below; reverse input revisits the original zoom.
 const [a,b]=step%2?[49,30]:[30,49];
 await touch('touchStart',f(a,i));await delay(75);
 await touch('touchMove',f(40,i));await delay(90);
 await touch('touchMove',f(b,i));await delay(65);
 await touch('touchEnd',[]);
 await delay(220);
 const direction=step%4<2?1:-1,axis=step%2;
 const one=(dx,dy)=>[{x:p.x+dx,y:p.y+dy,id:i+2}];
 await touch('touchStart',one(0,0));await delay(60);
 for(const d of (dragLimit>53?[18,36,57,76,93]:[9,17,29,43,53])){await touch('touchMove',one(axis?0:d*direction,axis?d*direction:0));await delay(75);}
 await touch('touchEnd',[]);
 step++;
};
async function checkpoint(final=false){
 const x=await ev('__g04ContactProbe.soakRead()');
 const z=await ev('__g04ContactProbe.zoomProfile()');
 const heap=await call('Runtime.getHeapUsage');
 const elapsed=+(performance.now()-start).toFixed(2);
 const r={elapsed,mode,minute:x.minute,zoom:x.zoom,gestures:step,draws:x.durations.length,actualDrawHz:+(x.durations.length*1000/elapsed).toFixed(2),frameP95:q(x.raf),drawP95:q(x.durations),longCount:x.long.length,longMax:q(x.long,1),inputP95:q(z.map(t=>t.ms)),inputMax:q(z.map(t=>t.ms),1),events:x.eventCount,heapUsed:heap.usedSize,heapTotal:heap.totalSize,rockSlices:x.rockSlices,maxRockSlice:x.maxRockSlice,textures:x.textures,rockPending:x.rockPending,rockReady:x.rockReady,heapBacking:heap.backingStorageSize??null,screen:x.viewport,worker:x.worker?.pending??null};
 rows.push(r);if(z.length)pointChecks.push(...z);
 sampleState=x;
 await fs.writeFile(result+'.tmp',JSON.stringify({status:final?'finishing':'running',mode,seconds,rows,pointChecks},null,2)+'\n');
 await fs.rename(result+'.tmp',result);
 console.log(JSON.stringify({event:'SAMPLE',...r}));
}
for(let j=0;j<Math.ceil(seconds/5);j++){
 const left=seconds*1000-(performance.now()-start);
 if(left<1300)break;
 
 if(j>0&&j%3===0){
   landscape=!landscape;orientationSwaps++;
   await call('Emulation.setDeviceMetricsOverride',device(landscape));
   orientationMarks.push({ms:performance.now()-start,landscape});
   await delay(280);
 }
 await steady();
 const untilMark=Math.min(seconds*1000,(j+1)*5000);
 await delay(Math.max(0,untilMark-(performance.now()-start)));
 if(j%3===2)await checkpoint();
}
await delay(Math.max(0,seconds*1000-(performance.now()-start)));
await checkpoint(true);
const event=await ev('__g04ContactProbe.endMotion()');
const raster=await ev('(()=>{const v=window.__qaScalarRaster;window.__qaScalarRaster=undefined;return v})()');
const canopyReportedDuringMotion=await ev('Boolean(window.__qaFarCanopy)');
await ev('window.__qaSilenceCanopyTelemetry=0');
assert.equal(canopyReportedDuringMotion,!quietOn,'timed tree telemetry condition');
const dryReuse=await ev('(()=>{const v=window.__qaDryReuseStats;window.__qaDryReuseStats=undefined;return v})()');
const repeat=await ev('(()=>{const r=window.__qaDryRepeat;window.__qaDryRepeat=undefined;if(!r)return null;const {prior,...stats}=r;return stats})()');
assert(repeatOn?repeat?.groups>0:repeat===null,'repeat telemetry');
const croppedTransfer=await ev('(()=>{const a=window.__qaCroppedTransfer;window.__qaCroppedTransfer=null;return a})()');
const boundStats=await ev('(()=>{const v=window.__qaMeshBoundStats;window.__qaMeshBoundStats=null;return v})()');
assert(boundStats.checked>0&&boundStats.culled>0,'both arms must use mesh bounds');
assert.equal(boundStats.bad,0,'possibly visible mesh excluded');
const tape=await ev('(()=>{const x=window.__qaGapTape;window.__qaGapTape=null;return x})()');

const {profile:cpu}=await call('Profiler.stop');
const profileEnd=await freshClock();
await fs.writeFile(result.replace(/\.json$/,'-ground-cpu-profile.json'),JSON.stringify(cpu));
const maps=new Map();
const pathRoot='repo/web/dist';
async function original(n){
 const f=n.callFrame;
 if(!f.url.startsWith(base)||!f.url.endsWith('.js'))return null;
 const path=new URL(f.url).pathname;
 if(!/^\/assets\/[a-zA-Z0-9._/-]+$/.test(path)||path.includes('..'))return null;
 if(!maps.has(path)){
  let v;
  try{v=new SourceMap(JSON.parse(await fs.readFile(pathRoot+path+'.map','utf8')));}catch{}
  maps.set(path,v);
 }
 const entry=maps.get(path)?.findEntry(f.lineNumber,f.columnNumber);
 return entry?.originalSource?{source:entry.originalSource,line:Number(entry.originalLine)+1,name:entry.name??f.functionName}:null;
}
const byNode=new Map(cpu.nodes.map(n=>[n.id,n])),parent=new Map();
for(const n of cpu.nodes)for(const child of (n.children??[]))parent.set(child,n.id);
const pose=tape.stage.filter(([k])=>k==='groundPose').map(([,a,b])=>[a,b]);
const full=new Map(),hot=new Map();
let at=cpu.startTime,pi=0,total=0,inside=0,foreign=0;
const pathLeaf=new Map();
for(let i=0;i<cpu.samples.length;i++){
 const access=cpu.samples[i],dt=cpu.timeDeltas[i];at+=dt;
 const js=profileStart.jsMs+(at-profileStart.cdpUs)/1000;
 while(pi<pose.length&&pose[pi][1]<js)pi++;
 const inPose=pi<pose.length&&pose[pi][0]<=js&&js<=pose[pi][1];
 let leaf=pathLeaf.get(access);
 if(leaf===undefined){
  leaf=null;
  for(let n=byNode.get(access);n;n=byNode.get(parent.get(n.id))){
   const mapped=await original(n);
   if(mapped){leaf=mapped;break;}
  }
  pathLeaf.set(access,leaf);
 }
 total++;
 if(inPose)inside++;
 if(!leaf){if(inPose)foreign++;continue;}
 const id=leaf.source+':'+leaf.line+' '+leaf.name,delta=Math.max(0,Math.min(dt,8000));
 for(const map of inPose?[full,hot]:[full]){
  const a=map.get(id)??{samples:0,ms:0};a.samples++;a.ms+=delta/1000;map.set(id,a);
 }
}
const top=m=>[...m].sort((a,b)=>b[1].ms-a[1].ms).slice(0,22).map(([loc,x])=>({loc,samples:x.samples,ms:Math.round(x.ms*10)/10}));
const report={scene:save.label,startLandscape,profileStart,profileEnd,total,inside,foreign,groundPoseTop:top(hot),allTop:top(full)};
console.log('G02_BROWSER_GROUND_CPU '+JSON.stringify(report));
await fs.writeFile(result.replace(/\.json$/,'-ground-cpu-summary.json'),JSON.stringify(report,null,2));
assert(total>1000&&inside>400&&maps.size>0&&hot.size>0,'not enough source-mapped browser samples');

const explanation=gapReport(tape,event);
await fs.writeFile(result.replace(/\.json$/,'-gaps.json'),JSON.stringify({tape,draw:event.draw,drawStamps:event.drawStamps,explanation},null,2));
console.log('G02_ORIENTATION_INTERVALS '+JSON.stringify({scene:save.label,aspectOn,...explanation}));
const paletteWork=await ev('(()=>{const q=window.__qaPaletteWork;window.__qaPaletteWork=undefined;return q})()');
assert(paletteWork&&Number.isFinite(paletteWork.creates),'palette telemetry');

const arrayCounts=await ev('window.__qaArrayCounts??{groups:0,oldExpectedCalls:0,calls:0,uploads:0,bytes:0,fallback:0}');
const final=await ev('__g04ContactProbe.status()');
const handoff=await ev('window.__qaBitmapSurface');
const normalSnapshots=handoff.filter(x=>x[4]&&!x[5]).length;
const arraySurface=true;
const motionPace=await ev('window.__qaReadyDrawStats??null');
console.log(JSON.stringify({event:'G02_READY_DRAW_COALESCE',scene:save.label,nativeCandidate:process.env.QA_LIVE_WORKER,motionPace}));
const fieldSnapshotStats=await ev('window.__qaFieldSnapshotStats??{built:0,hits:0,changed:0}');
console.log(JSON.stringify({event:'G02_FAR_CANOPY_MOTION',scene:save.label,fieldSnapshotStats,farCanopyArm:process.env.QA_LIVE_WORKER,fixed:Object.fromEntries(Object.entries(frozen).map(([k,v])=>[k,{roots:v.trees.anchors.length,styled:v.trees.softened.length}]))}));
console.log(JSON.stringify({event:'G02_DRAW_ARRAY_BATCH',scene:save.label,normalSnapshots,groups:handoff.length,arraySurface,arrayCounts,handoffP95:q(handoff.map(x=>x[2]+x[3]))}));
assert(!handoff.some(x=>x[5])&&handoff.length>100&&normalSnapshots===handoff.length,'original handoff inactive');
const zoomTrace=await ev('window.__qaProjectedAnchors??[]');
const affineCount=zoomTrace.filter(x=>x.affine).length;
assert(affineCount>0,'both arms need same affine camera');
const wetOutput=await ev('(()=>{const v=window.__qaWetOutputStats;window.__qaWetOutputStats=null;return v})()');
assert(wetOutput.reuses>0,'wet buffer must be active in both arms');
const groundPass=await ev('(()=>{const v=window.__qaGroundPassStats;window.__qaGroundPassStats=null;return v})()');
const poseCosts=tape.stage.filter(([k])=>k==='groundPose').map(([,a,b])=>b-a);
const groundPose={count:poseCosts.length,p95:q(poseCosts),sum:poseCosts.reduce((a,b)=>a+b,0)};
assert.equal(groundPass.reused>0,process.env.QA_ORDERED_ATLAS==='ground','ground canvas reset did not select requested path');
if(process.env.QA_ORDERED_ATLAS==='ground')assert(groundPass.scannedFaces<groundPass.allFaces,'edge index did not reduce scan');
const coverageSum=await ev('window.__qaCoverageSum??null');
const split={painted:event.drawMeta.filter(x=>x[1]>0),stock:event.drawMeta.filter(x=>x[1]===0)};
const stepCosts=Object.fromEntries(Object.entries(split).map(([k,v])=>[k,{frames:v.length,full50:q(v.map(x=>x[0]),.5),full95:q(v.map(x=>x[0])),patch95:q(v.map(x=>x[2])),present95:q(v.map(x=>x[3])),avgPending:v.length?v.reduce((n,x)=>n+x[1],0)/v.length:null}]));
if(process.env.QA_MASK==='1')assert(coverageSum?.calls>0&&coverageSum?.groups>0&&coverageSum?.maxBatch>1,'expected multiple native paint runs');
assert(step>=Math.floor(seconds/6),'not enough sustained trusted input');
assert(final.world.minute>save.minute);
assert(event.events.length>0&&event.events.every(x=>x[1]&&x[2]==='touch'));
assert(event.elapsed>=seconds*1000-60);
await call('Emulation.setDeviceMetricsOverride',device(startLandscape));
await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(${startZoom},${(save.u-.5)*8},${(save.v-.5)*8})`);
await delay(600);
const workerEnd=await settle();
const finalGround=await readProof('restored');
const version=await fetch(dbg+'/json/version').then(r=>r.json());
const loss=rows.every(x=>x.rockPending<=6&&x.rockReady<=48);
const retireCount=await ev('globalThis.__qaRetiredMaterialCount??0');
const bundleCounts=await ev('({calls:window.__qaProjectCalls??0,hits:window.__qaProjectHits??0,cross:window.__qaPanCross??0,skips:window.__qaPanSkip??0})');
const materials=await ev('window.__qaMaterialWindows??[]');
const wetSync=await ev('window.__qaEdgeSyncStats??[]');
const offscreenParts=await ev('window.__qaOffscreenParts??0');
const worldLive=await ev('window.__qaLiveWorld');
const worldProof=await ev('window.__qaLiveWorldProof?.()??[]');

const complete={coldDirect,coldAudit,paletteOn,startZoom,poolOn,aspectOn,repeatOn,repeat,reuseOn,protectOn,quietOn,scalarOn,raster,earlyRaster,canopyReportedDuringMotion,dryReuse,paletteWork,motionPace,fieldSnapshotStats,arraySurface,arrayCounts,worldLive,worldProof,materials,wetSync,offscreenParts,status:'complete',wideBundle:process.env.QA_WIDE_BUNDLE,bundleCounts,retire:process.env.QA_RETIRE_MATERIAL,retireCount,mode,handoff,frozen,workerEnd,bitmap:process.env.QA_BITMAP_SURFACE==='1',orientationMarks,fastRequested:process.env.QA_ZOOM_FAST==='1',guarded:zoomTrace.filter(x=>x.fast).length,fallback:zoomTrace.filter(x=>!x.fast).length,guardedOnExactlyOneDraw:zoomTrace.filter(x=>x.fast).every(x=>x.draws===1),scene:save.label,alpha:process.env.QA_MASK,startLandscape,orientationSwaps,gesturePasses:step,coverageSum,stepCosts,seconds,elapsed:event.elapsed,coreCommit:'bd272a4021204c6e47f418e84a9fd26f5c252342',browser:version.Browser,rows,pointChecks,final:{worldSeed:final.world.worldSeed,minute:final.world.minute},setupGround,finalGround,matchingPoseGround:setupGround.ground===finalGround.ground,matchingPosePicks:JSON.stringify(setupGround.points)===JSON.stringify(finalGround.points),verifiedQueueCaps:loss,errors,failedResponses,summary:{actualDrawHz:+(event.draw.length*1000/event.elapsed).toFixed(2),frameP95:q(event.raf),actualRedrawGapP95:q(event.drawStamps.slice(1).map((t,i)=>t-event.drawStamps[i])),drawP95:q(event.draw),inputP95:q(pointChecks.map(t=>t.ms)),inputMax:q(pointChecks.map(t=>t.ms),1),inputCount:pointChecks.length,anchorMaxCells:q(pointChecks.map(x=>x.anchorResidualCells).filter(Number.isFinite),1),longCount:event.long.length,longMax:q(event.long,1),touchEvents:event.events.length,rockMaxReady:Math.max(...rows.map(r=>r.rockReady)),rockMaxPending:Math.max(...rows.map(r=>r.rockPending)),rockSliceMaxMs:Math.max(...rows.map(r=>r.maxRockSlice)),maxTextureCount:Math.max(...rows.map(r=>r.textures)),memoryStarted:rows[0].heapUsed,memoryEnded:rows.at(-1).heapUsed,firstInputMs:pointChecks[0]?.ms}};
await fs.writeFile(result+'.tmp',JSON.stringify(complete,null,2)+'\n');
await fs.rename(result+'.tmp',result);
console.log(JSON.stringify({event:'COMPLETE',mode,elapsed:event.elapsed,summary:complete.summary,errors:errors.length,failed:failedResponses.length,loss,matchingPoseGround:complete.matchingPoseGround,matchingPosePicks:complete.matchingPosePicks,setupGround:setupGround.ground,finalGround:finalGround.ground}));
assert.equal(errors.length,0,JSON.stringify(errors));
assert.equal(failedResponses.length,0,JSON.stringify(failedResponses));
assert(loss,'queue exceeded limits');
assert(event.draw.length===event.drawStamps.length&&event.draw.length>400,'actual redraw intervals');
if(reuseOn){
 await ev('window.__qaGroundPassAudit={checks:0,bad:0};window.__qaDryAudit={compares:0,pixels:0,changed:0};window.__qaScalarAudit={runs:0,pixels:0,changedChannels:0};__g04ContactProbe.beginMotion()');
 for(let i=0;i<9;i++)await steady();
 await ev('__g04ContactProbe.endMotion()');
 const witness=await ev('window.__qaDryAudit');
 const groundAudit=await ev('window.__qaGroundPassAudit');
 if(process.env.QA_ORDERED_ATLAS==='ground')assert(groundAudit.checks>0&&groundAudit.bad===0,'ground boundary evidence missing');
 const out={arm:process.env.QA_ORDERED_ATLAS,startLandscape,scene:save.label,croppedTransfer,boundStats,wetOutput,groundPass,groundPose,groundAudit,affineCount,fast:zoomTrace.filter(x=>x.fast).length,worldResidual:{count:pointChecks.filter(x=>Number.isFinite(x.anchorWorldResidualCells??x.anchorResidualCells)).length,max:q(pointChecks.map(x=>x.anchorWorldResidualCells??x.anchorResidualCells).filter(Number.isFinite),1),over1:pointChecks.filter(x=>(x.anchorWorldResidualCells??x.anchorResidualCells??0)>1).length},dryReuse,summary:complete.summary,fixed:Object.fromEntries(Object.entries(frozen).map(([k,v])=>[k,{ground:v.ground,core:v.core,wet:(v.wet??[]).length}])),samePose:[complete.matchingPoseGround,complete.matchingPosePicks],errorCount:errors.length+failedResponses.length};
 console.log('G02_GROUND_PASS_INDEX '+JSON.stringify(out));
 await fs.writeFile('results/ground-pass-index-'+process.env.QA_ORDERED_ATLAS+'.json',JSON.stringify(out,null,2));
 const exact=await ev('window.__qaScalarAudit');
 console.log('G02_RASTER_LIVE_WITNESS '+JSON.stringify({scalarOn,...exact}));
 assert.equal(exact.changedChannels,0);
 console.log('G02_DRY_REUSE_PIXELS '+JSON.stringify(witness));
 assert(witness.compares>0&&witness.changed===0,'no exact cache proof');
 await fs.writeFile(result.replace(/\.json$/,'-witness.json'),JSON.stringify(witness));
}
assert(orientationSwaps>=2,'not enough real orientation changes');
assert(!complete.fastRequested||complete.guardedOnExactlyOneDraw,'guarded zoom is not one draw');
{
 const old=await ev("(window.__qaProjectedAnchors??[]).filter(x=>!x.fast).length");
 await ev("window.__qaForceAnchorFallback=true");
 try{await steady();}finally{await ev("window.__qaForceAnchorFallback=false");}
 const count=await ev("(window.__qaProjectedAnchors??[]).filter(x=>!x.fast).length");
 console.log('G02_AFFINE_COMPATIBILITY '+JSON.stringify({timedNaturalFallback:complete.fallback,explicit:count-old}));
 assert(count>old,'explicit guarded fallback did not draw');
}
}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}

// Retry the camera timing probe with the prerequisite instrumentation retained.

// Retain the existing panRefresh and field-render timing wrappers.

// This file is now the explicit CI entry point for both camera runs.
