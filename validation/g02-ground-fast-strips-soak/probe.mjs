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
const keyMode=process.env.PIGMENT_MODE||'radial';
const layers=process.env.QA_GROUND_LAYERS;assert(['stock','calibrated-fast'].includes(layers));
const crownMode=process.env.QA_CROWN;assert(['stock','mild'].includes(crownMode));
const result=process.env.SOAK_RESULT||`results/soak-${mode}.json`;
const save=records.find(x=>x.label==='dry-valley-window');
assert(save&&seconds>=15);
const metrics=(width,height)=>({width,height,deviceScaleFactor:2,mobile:true});
await call('Emulation.setDeviceMetricsOverride',metrics(412,915));
await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
await call('Page.addScriptToEvaluateOnNewDocument',{source:'window.__g02RockSlices=[];window.__qaCrownStrength='+(crownMode==='mild'?.45:0)+';window.__qaTerrainLayers='+JSON.stringify(layers)+';'});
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
await call('Page.navigate',{url:base+(prefix+'&g02pigment=radial'+(layers==='calibrated-fast'?'&qag02strips=1':'')+(keyMode==='overlay'?'&g02ground=detail':''))+'&g02motion=fast&g02decor=cache&g02seam=underlay'+({baseline:'',contact:'&g04contact=soft',walk:'&g04walk=bridge',integrated:'&g04contact=soft&g04walk=bridge'}[mode]??assert.fail('unknown condition'))});
await until('window.__g04ContactProbe?.status().ready&&__g04ContactProbe.status().world.worldSeed==='+JSON.stringify(save.worldSeed));
await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(.95,${(save.u-.5)*8},${(save.v-.5)*8})`);
await until('__g04ContactProbe.allAtlasReady()');
await delay(400);
const state0=await ev('__g04ContactProbe.status()');
assert.equal(state0.world.minute,save.minute);
const rows=[],pointChecks=[];
const q=(x,p=.95)=>{const y=x.slice().sort((a,b)=>a-b);return y.length?+y[Math.ceil(y.length*p)-1].toFixed(3):null};
const hash=data=>createHash('sha256').update(Buffer.from(data.split(',')[1],'base64')).digest('hex');
async function groundProof(){
 await until('window.__g04ContactProbe?.mappedGround()');
 const frame=await ev(`(()=>{
  const p=__g04ContactProbe,s=p.status(),a=[];
  for(let y=1;y<=9;y++)for(let x=1;x<=7;x++)a.push(p.read(s.canvas.left+s.canvas.width*x/8,s.canvas.top+s.canvas.height*y/10));
  return {points:a,core:p.sampleCore(),zoom:s.zoom,pan:[s.panX,s.panZ],center:[s.centerX,s.centerY],minute:s.world.minute,buffer:s.buffer,viewport:[s.canvas.width,s.canvas.height],worker:p.workerInfo(),image:p.mappedGround()};
 })()`);
 const png=frame.image;delete frame.image;frame.core=createHash('sha256').update(frame.core).digest('hex');frame.ground=hash(png);
 return frame;
}
async function stableGround(label){
 const observed=[];let consecutive=0,last;
 for(let i=0;i<50;i++){
  await delay(225);
  const f=await groundProof();
  const sameKey=JSON.stringify([f.ground,f.points,f.zoom,f.pan,f.center,f.buffer,f.viewport]);
  const pending=f.worker?.pending??null;
  consecutive=pending===0&&sameKey===last?consecutive+1:pending===0?1:0;
  observed.push({ground:f.ground,zoom:f.zoom,pan:f.pan,center:f.center,buffer:f.buffer,viewport:f.viewport,pending,consecutive});
  last=sameKey;
  if(i>=5&&consecutive>=4){
   console.log('G02_FIXED_TERRAIN_READY '+JSON.stringify({label,observed}));
   return f;
  }
 }
 console.log('G02_FIXED_TERRAIN_UNREADY '+JSON.stringify({label,observed}));
 throw Error('worker terrain did not settle: '+label);
}
const setupGround=await stableGround('initial');
const start=performance.now();
await ev(`(()=>{
const start=performance.now(), samples=[], frames=[], phases=[];
const observe=(type,to,convert)=>{
  const o=new PerformanceObserver(l=>{for(const e of l.getEntries())if(e.startTime>=start)to.push(convert(e))});
  o.observe({type,buffered:false}); return o;
};
const simple=e=>({t:e.startTime-start,d:e.duration});
const task=observe('longtask',samples,simple);
const loaf=PerformanceObserver.supportedEntryTypes.includes('long-animation-frame')
 ? observe('long-animation-frame',frames,e=>({...simple(e),blocking:e.blockingDuration,scripts:e.scripts.map(s=>({function:s.sourceFunctionName,url:s.sourceURL,invoker:s.invoker,d:s.duration})).sort((a,b)=>b.d-a.d).slice(0,4)})):null;
globalThis.__llCross={mark:name=>phases.push({name,t:performance.now()-start}), read:()=>{task.disconnect();loaf?.disconnect();return {samples,frames,phases,loaf:!!loaf}}};
})()`);
let step=0,mark=0;
let sampleState;
await ev('window.__llCameraStages=[];window.__qaChunkCost=[];__g04ContactProbe.beginMotion()');
console.log(JSON.stringify({event:'START',mode,seconds,seed:save.worldSeed,initialMinute:state0.world.minute,base}));
const touch=(type,touchPoints)=>call('Input.dispatchTouchEvent',{type,touchPoints});
const steady=async () => {
 const p=await ev(`(()=>{
  const r=__g04ContactProbe.status().canvas;
  for(const u of [.52,.42,.62,.32,.72])for(const v of [.52,.44,.60,.36,.68]){
    const x=Math.round(r.left+u*r.width),y=Math.round(r.top+v*r.height);
    if(document.elementFromPoint(x-55,y)?.id==='worldCanvas'&&document.elementFromPoint(x+55,y)?.id==='worldCanvas')return {x,y};
  }
  return null;
 })()`);
 assert(p,'Canvas gesture point');
 const f=(v,i,offset=0)=>[{x:p.x-v+offset,y:p.y,id:i},{x:p.x+v+offset,y:p.y,id:i+1}];
 const shift=process.env.PINCH_FLOW==='translate'?(step%4<2?16:-16):0;
 const i=100+step*4;
 // Alternate between the same two pinch directions. The first reaches the
 // material tier from below; reverse input revisits the original zoom.
 const [a,b]=step%2?[49,30]:[30,49];
 await touch('touchStart',f(a,i));await delay(75);
 await touch('touchMove',f(40,i,shift*.5));await delay(90);
 await touch('touchMove',f(b,i,shift));await delay(65);
 await touch('touchEnd',[]);
 await delay(220);
 const direction=step%4<2?1:-1;
 const one=(dx,dy)=>[{x:p.x+dx,y:p.y+dy,id:i+2}];
 await touch('touchStart',one(0,0));await delay(60);
 for(const [x,y] of [[7,3],[14,6],[20,8]]){await touch('touchMove',one(x*direction,y));await delay(85);}
 await touch('touchEnd',[]);
 step++;
};
async function checkpoint(final=false){
 const x=await ev('__g04ContactProbe.soakRead()');
 const z=await ev('__g04ContactProbe.zoomProfile()');
 const heap=await call('Runtime.getHeapUsage');
 const elapsed=+(performance.now()-start).toFixed(2);
 const r={elapsed,mode,minute:x.minute,zoom:x.zoom,gestures:step,draws:x.durations.length,actualDrawHz:+(x.durations.length*1000/elapsed).toFixed(2),frameP95:q(x.raf),drawP95:q(x.durations),longCount:x.long.length,longMax:q(x.long,1),inputP95:q(z.map(t=>t.ms)),inputMax:q(z.map(t=>t.ms),1),events:x.eventCount,heapUsed:heap.usedSize,heapTotal:heap.totalSize,rockSlices:x.rockSlices,maxRockSlice:x.maxRockSlice,textures:x.textures,rockPending:x.rockPending,rockReady:x.rockReady,worker:x.worker?.pending??null};
 rows.push(r);if(z.length)pointChecks.push(...z);
 sampleState=x;
 await fs.writeFile(result+'.tmp',JSON.stringify({status:final?'finishing':'running',mode,seconds,rows,pointChecks},null,2)+'\n');
 await fs.rename(result+'.tmp',result);
 console.log(JSON.stringify({event:'SAMPLE',...r}));
}
for(let j=0;j<Math.ceil(seconds/7.5);j++){
 const left=seconds*1000-(performance.now()-start);
 if(left<1000)break;
 if(j>0&&j%3===0){
    await ev("__llCross.mark('resize')");
    await call('Emulation.setDeviceMetricsOverride',j%6===0?metrics(412,915):metrics(915,412));
  }
 await steady();
 const untilMark=Math.min(seconds*1000,(j+1)*7500);
 await delay(Math.max(0,untilMark-(performance.now()-start)));
 await checkpoint();
}
await delay(Math.max(0,seconds*1000-(performance.now()-start)));
await checkpoint(true);
const event=await ev('__g04ContactProbe.endMotion()');
const chunkTrace=await ev('(()=>{const rows=window.__qaChunkCost;delete window.__qaChunkCost;return rows})()');
const chunkPolicy=chunkTrace.filter(x=>x.name==='qaStripPolicy');
const stripSummary={policies:chunkPolicy.length,eligible:chunkPolicy.filter(x=>x.splitAllowed).length,used:chunkPolicy.filter(x=>x.used).length,full:chunkTrace.filter(x=>x.name==='terrainWindow').length,usedTileQueries:chunkPolicy.filter(x=>x.used).map(x=>x.tileQueries),usedDynamicQueries:chunkPolicy.filter(x=>x.used).map(x=>x.dynamicQueries)};
if(layers==='stock')assert.equal(stripSummary.used,0,'stock cannot use striped calls');
console.log('G02_STRIP_ACTIVATION '+JSON.stringify(stripSummary));
const cross=await ev('__llCross.read()');
const stages=await ev('window.__llCameraStages');
const textureKey=await ev('window.__llRadialCosts');
assert(textureKey?.all>0,'benchmark must create actual textures');
assert(textureKey.radial>0,'both modes must keep the radial base material');
 const beforeDetail=await ev('__g04ContactProbe.groundDetailProof()');
 if(keyMode==='radial')assert.equal(beforeDetail,null,'disabled detail constructed');
 else assert(beforeDetail&&beforeDetail.submitted>5&&beforeDetail.painted>5&&!beforeDetail.failed,'candidate did not paint throughout mobile interaction');
const buckets={};
for(const [key,,dt] of stages)(buckets[key]??=[]).push(dt);
const stageStats=Object.fromEntries(Object.entries(buckets).map(([k,v])=>[k,{n:v.length,median:q(v,.5),p95:q(v),max:q(v,1),total:+v.reduce((a,b)=>a+b,0).toFixed(2)}]));
assert(stageStats.zoomDraw?.n>6 && stageStats.zoomPickAfter?.n>6 && stageStats.panDraw?.n>6,'expected zoom and pan samples');
const final=await ev('__g04ContactProbe.status()');
assert(final.world.minute>save.minute);
assert(event.events.length>0&&event.events.every(x=>x[1]&&x[2]==='touch'));
assert(event.elapsed>=seconds*1000-60);
await call('Emulation.setDeviceMetricsOverride',metrics(412,915));
await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(.95,${(save.u-.5)*8},${(save.v-.5)*8})`);
await delay(600);
const finalGround=await stableGround('returned');
 const poseKey=f=>JSON.stringify([f.zoom,f.pan,f.center,f.buffer,f.viewport]);
 const pointDeltas=setupGround.points.map((a,i)=>{const b=finalGround.points[i];return a&&b?Math.hypot(a.x-b.x,a.z-b.z)*4:a===b?0:null;});
 console.log('G02_FIXED_TERRAIN_RETURN '+JSON.stringify({poseBefore:poseKey(setupGround),poseAfter:poseKey(finalGround),samePose:poseKey(setupGround)===poseKey(finalGround),different:pointDeltas.filter(d=>d!==0).length,maxDistanceCells:Math.max(0,...pointDeltas.filter(Number.isFinite)),nullMismatches:pointDeltas.filter(d=>d===null).length,coreTerrainSame:setupGround.core===finalGround.core,ground:[setupGround.ground,finalGround.ground],affected:pointDeltas}));
 const settledBefore=(await ev('__g04ContactProbe.groundDetailProof()?.painted'))??0;
 await ev('__g04ContactProbe.pose(3.15,0,0)');
 if(keyMode==='overlay')await until('(__g04ContactProbe.groundDetailProof()?.painted??0)>'+settledBefore,65);
 else await delay(1000);
 const settled=await groundProof(), afterDetail=await ev('__g04ContactProbe.groundDetailProof()');
 const settledCount=(afterDetail?.painted??0)-settledBefore;
 const stepCount=(afterDetail?.steps??[]).filter(x=>x.opacity>.05&&x.opacity<.95).length;
 assert(keyMode==='overlay'?settledCount===1&&stepCount>10:afterDetail===null,'candidate fade or disabled control incorrect');
 if(afterDetail){
   await ev('__g04ContactProbe.groundDetailDispose();__g04ContactProbe.pose(3.6,0,0)');
   await delay(1000);
   const afterDispose=await ev('__g04ContactProbe.groundDetailProof()');
   assert.equal(afterDispose.painted,afterDetail.painted);
   assert.equal(afterDispose.submitted,afterDetail.submitted);
 }
 const detail=afterDetail?{...afterDetail,stepCount}:null;
 console.log('G02_REVIEW_DETAIL_605 '+JSON.stringify({keyMode,before:beforeDetail&&{painted:beforeDetail.painted,submitted:beforeDetail.submitted,stale:beforeDetail.stale},settledCount,stepCount,zoom:settled.zoom}));
const version=await fetch(dbg+'/json/version').then(r=>r.json());
const loss=rows.every(x=>x.rockPending<=6&&x.rockReady<=48);
const complete={layers,stripSummary,chunkTrace,crownMode,detail,textureKey,keyMode,cross,stageStats,stages,status:'complete',mode,seconds,elapsed:event.elapsed,coreCommit:'bd272a4021204c6e47f418e84a9fd26f5c252342',browser:version.Browser,rows,pointChecks,final:{worldSeed:final.world.worldSeed,minute:final.world.minute},setupGround,finalGround,settled,settledCount,matchingPoseGround:setupGround.ground===finalGround.ground,matchingPosePicks:JSON.stringify(setupGround.points)===JSON.stringify(finalGround.points),verifiedQueueCaps:loss,errors,failedResponses,summary:{actualDrawHz:+(event.draw.length*1000/event.elapsed).toFixed(2),frameP95:q(event.raf),actualRedrawGapP95:q(event.drawStamps.slice(1).map((t,i)=>t-event.drawStamps[i])),drawP95:q(event.draw),inputP95:q(pointChecks.map(t=>t.ms)),inputMax:q(pointChecks.map(t=>t.ms),1),inputCount:pointChecks.length,anchorMaxCells:q(pointChecks.map(x=>x.anchorResidualCells).filter(Number.isFinite),1),longCount:event.long.length,longMax:q(event.long,1),touchEvents:event.events.length,rockMaxReady:Math.max(...rows.map(r=>r.rockReady)),rockMaxPending:Math.max(...rows.map(r=>r.rockPending)),rockSliceMaxMs:Math.max(...rows.map(r=>r.maxRockSlice)),maxTextureCount:Math.max(...rows.map(r=>r.textures)),memoryStarted:rows[0].heapUsed,memoryEnded:rows.at(-1).heapUsed,firstInputMs:pointChecks[0]?.ms}};
await fs.writeFile(result+'.tmp',JSON.stringify(complete,null,2)+'\n');
await fs.rename(result+'.tmp',result);
console.log(JSON.stringify({event:'COMPLETE',mode,layers,crownMode,elapsed:event.elapsed,summary:complete.summary,keyMode,settledCount,stepCount,textureKey,stageStats,attribution:{
  loaf:cross.loaf,frames:cross.frames.length,
  scripts:Object.entries(cross.frames.flatMap(f=>f.scripts).reduce((a,s)=>{
    const u=(s.url||'').split('?')[0].replace(base,''); const k=(u||'inline')+' '+(s.function||s.invoker||'unknown');
    a[k]=(a[k]||0)+s.d;return a;
  },{})).sort((a,b)=>b[1]-a[1]).slice(0,7),
  phases:cross.samples.reduce((counts,task)=>{
    const prev=cross.phases.findLast(p=>p.t<=task.t+task.d);
    const key=!prev?'startup':prev.name==='resize'&&task.t-prev.t<1000?'resize':prev.name==='touch-start'||(prev.name==='touch-end'&&task.t-prev.t<250)?'touch':'steady';
    counts[key]=(counts[key]||0)+1;return counts;
  },{})
},errors:errors.length,failed:failedResponses.length,loss,matchingPoseGround:complete.matchingPoseGround,matchingPosePicks:complete.matchingPosePicks,setupGround:setupGround.ground,finalGround:finalGround.ground}));
assert.equal(errors.length,0,JSON.stringify(errors));
assert.equal(failedResponses.length,0,JSON.stringify(failedResponses));
assert(loss,'queue exceeded limits');
assert.equal(poseKey(setupGround),poseKey(finalGround),'camera or viewport differs between checks');
assert.equal(setupGround.core,finalGround.core,'read-only Core terrain changed at fixed pose');
assert(complete.matchingPoseGround && complete.matchingPosePicks,'fixed terrain or picks changed after worker settled');
assert(event.draw.length===event.drawStamps.length&&event.draw.length>1000,'actual redraw intervals');
}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
