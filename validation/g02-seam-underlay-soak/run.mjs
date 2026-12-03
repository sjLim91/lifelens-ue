import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const profile=await fs.mkdtemp('/tmp/ll-g01-gesture-');
const base=process.env.SOAK_BASE||'http://127.0.0.1:8924';
const chromeLog=await fs.open((process.env.SOAK_RESULT||'results/soak-fast.json')+'.chrome.log','w');
const chrome=spawn(process.env.CHROME_BIN||'/tmp/chromium',['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore',chromeLog.fd,chromeLog.fd]});
let launchError;
chrome.on('error',error=>{launchError=error;});
let ws;
const fail=setTimeout(()=>{console.error('time limit');chrome.kill();process.exit(1)},(Number(process.env.SOAK_SECONDS||605)+200)*1000);
try{
let page,dbg,lastDiscovery;
for(let i=0;i<420&&!page;i++){
 if(launchError)throw launchError;
 if(chrome.exitCode!==null || chrome.signalCode!==null)throw Error('Chrome stopped before discovery: '+chrome.exitCode+'/'+chrome.signalCode);
 try{
   const port=Number((await fs.readFile(profile+'/DevToolsActivePort','utf8')).split('\n')[0]);
   assert(Number.isInteger(port)&&port>0,'Chrome-owned CDP port');
   dbg='http://127.0.0.1:'+port;
   const list=await fetch(dbg+'/json/list',{signal:AbortSignal.timeout(2000)}).then(r=>r.json());
   page=list.find(x=>x.type==='page'&&x.webSocketDebuggerUrl);
 }catch(error){lastDiscovery=String(error);}
 if(!page)await delay(100);
}
if(!page)console.error('Chrome discovery:',lastDiscovery);
assert(page,'CDP page');console.log('CDP');
ws=new WebSocket(page.webSocketDebuggerUrl);await once(ws,'open');
const jobs=new Map(),errors=[],failedResponses=[];let id=0;
ws.onmessage=e=>{const x=JSON.parse(e.data);if(x.id){const p=jobs.get(x.id);jobs.delete(x.id);if(p)(x.error?p[1]:p[0])(x.error??x.result);}if(x.method==='Runtime.exceptionThrown')errors.push(x.params.exceptionDetails);if(x.method==='Network.responseReceived'&&x.params.response.status>=400)failedResponses.push({url:x.params.response.url,status:x.params.response.status});};
const call=(method,params={})=>new Promise((res,rej)=>{jobs.set(++id,[res,rej]);ws.send(JSON.stringify({id,method,params}));});
const ev=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
const until=async(pred,n=200)=>{for(let i=0;i<n;i++){let got;try{got=await ev(pred);}catch(e){if(i===n-1)throw e;}if(got)return got;await delay(100);}throw Error('wait: '+pred+' '+JSON.stringify(await ev('window.__g02live?.status()??{href:location.href,page:document.body?.innerText?.slice(0,600)}'))+' '+JSON.stringify(failedResponses.slice(-5)));};
console.log('WS');await call('Runtime.enable');await call('Page.enable');await call('Network.enable'); await call('Performance.enable',{timeDomain:'timeTicks'});
console.log('protocol', await ev('location.href'));
const dry=JSON.parse(await fs.readFile('results/g02-directional-relief-saves-local.json','utf8'));
const records=process.env.SOAK_SCENE==='water'?[JSON.parse(await fs.readFile('results/g02-memo-water-save.json','utf8'))]:dry;

const mode=process.env.SOAK_MODE||'baseline';
const seconds=Number(process.env.SOAK_SECONDS||605);
const result=process.env.SOAK_RESULT||`results/soak-${mode}.json`;
const save=records.find(x=>x.label===(process.env.SOAK_SCENE||'ridge'));
assert(save&&seconds>=15);
const metrics=(width,height)=>({width,height,deviceScaleFactor:2,mobile:true});
await call('Emulation.setDeviceMetricsOverride',metrics(412,915));
await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
await call('Page.addScriptToEvaluateOnNewDocument',{source:'window.__g02RockSlices=[];window.__g02MemoAccounting={hit:0,miss:0};'});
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
await call('Page.navigate',{url:base+prefix+'&g02motion=fast&g02decor=cache'+(mode==='underlay'?'&g02SeamTest=underlay':'')});
await until('window.__g04ContactProbe?.status().ready&&__g04ContactProbe.status().world.worldSeed==='+JSON.stringify(save.worldSeed));
await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(2.05,${(save.u-.5)*8},${(save.v-.5)*8})`);
await until('__g04ContactProbe.allAtlasReady()');
await delay(400);
const state0=await ev('__g04ContactProbe.status()');
assert(state0.world.minute>=save.minute&&state0.world.minute-save.minute<=24);
const rows=[],pointChecks=[];
const q=(x,p=.95)=>{const y=x.slice().sort((a,b)=>a-b);return y.length?+y[Math.ceil(y.length*p)-1].toFixed(3):null};
const hash=data=>createHash('sha256').update(Buffer.from(data.split(',')[1],'base64')).digest('hex');
async function groundProof(){
 await until('window.__g04ContactProbe?.mappedGround()');
 const frame=await ev(`(()=>{
  const p=__g04ContactProbe,s=p.status(),a=[];
  for(let y=1;y<=9;y++)for(let x=1;x<=7;x++)a.push(p.read(s.canvas.left+s.canvas.width*x/8,s.canvas.top+s.canvas.height*y/10));
  return {points:a,core:p.sampleCore(),zoom:s.zoom,pan:[s.panX,s.panZ],center:[s.centerX,s.centerY],minute:s.world.minute,image:p.mappedGround(),full:p.canvasImage()};
 })()`);
 const png=frame.image;delete frame.image;frame.core=createHash('sha256').update(frame.core).digest('hex');frame.ground=hash(png);frame.full=hash(frame.full);
 return frame;
}
const frozenProof=[],settleProof=[];
async function settlePose(){
 const started=performance.now();
 let previous='', stable=0, first, lastStats, redraws=0;
 for(let i=0;i<32;i++){
  const p=await groundProof();
  const stats=await ev('__g04ContactProbe.workerInfo()');
  if(!first)first={full:p.full,ground:p.ground,stats};
  if(stats?.unavailable)throw Error('raster worker unavailable');
  const fingerprint=JSON.stringify([p.full,p.ground,p.points,stats?.generation,stats?.applied,stats?.ready]);
  const idle=!stats||(!stats.busy&&stats.pending===0);
  const ready=idle;
  stable=ready&&previous===fingerprint?stable+1:0;
  previous=fingerprint;lastStats=stats;
  if(stable>=3&&performance.now()-started>=700)return {p,first,lastStats,redraws,ms:Math.round(performance.now()-started)};
  await delay(160);
 }
 throw Error('fixed pose did not settle '+JSON.stringify(lastStats));
}
for(const [w,h] of [[412,915],[915,412]]){
 await call('Emulation.setDeviceMetricsOverride',metrics(w,h));
 await delay(320);
 for(const z of [.88,2.3,3.6]){
  await ev(`__g04ContactProbe.pose(${z},${(save.u-.5)*8},${(save.v-.5)*8})`);
  await delay(330);
  const {p,first,lastStats,redraws,ms}=await settlePose();
  settleProof.push({w,h,z,ms,redraws,first,lastStats,final:{full:p.full,ground:p.ground}});
  frozenProof.push({w,h,z,full:p.full,ground:p.ground,points:p.points});
  console.log(JSON.stringify({event:'SETTLED_POSE',scene:save.label,mode,w,h,z,ms,redraws,start: first.ground,end:p.ground,worker:lastStats?{applied:lastStats.applied,stale:lastStats.stale,unconsumed:lastStats.ready}:null}));
 }
}
await call('Emulation.setDeviceMetricsOverride',metrics(412,915));
await delay(320);
await ev(`__g04ContactProbe.pose(2.05,${(save.u-.5)*8},${(save.v-.5)*8})`);
await delay(330);
const setupGround=await groundProof();
const memoBefore=await ev('window.__g02MemoAccounting');
const start=performance.now();
let step=0,mark=0;
let sampleState;

const perfStats=async()=>Object.fromEntries((await call('Performance.getMetrics')).metrics.map(({name,value})=>[name,value]));
const perfBefore=await perfStats();
await ev('__g04ContactProbe.beginMotion()');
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
for(let j=0;j<Math.ceil(seconds/15);j++){
 const left=seconds*1000-(performance.now()-start);
 if(left<1000)break;
 if(j>0&&j%6===0)await call('Emulation.setDeviceMetricsOverride',j%12===0?metrics(412,915):metrics(915,412));
 await steady();
 const untilMark=Math.min(seconds*1000,(j+1)*15000);
 await delay(Math.max(0,untilMark-(performance.now()-start)));
 await checkpoint();
}
await delay(Math.max(0,seconds*1000-(performance.now()-start)));
await checkpoint(true);
const event=await ev('__g04ContactProbe.endMotion()');
const underlayCosts=await ev('window.__g02AlphaFix??[]');
const underlayP95=q(underlayCosts.map(x=>x.ms)),underlayMax=q(underlayCosts.map(x=>x.ms),1);
const perfAfter=await perfStats();
const mainThreadMs=Object.fromEntries(['TaskDuration','ScriptDuration','LayoutDuration','RecalcStyleDuration'].map(key=>[key,Number.isFinite(perfAfter[key]-perfBefore[key])?Math.round(1000*(perfAfter[key]-perfBefore[key])):null]));
assert.equal(event.draw.length,event.drawStamps.length);
const actualGaps=event.drawStamps.slice(1).map((x,i)=>x-event.drawStamps[i]);
assert(actualGaps.length>0);
const actualGapP95=q(actualGaps),actualGapMax=q(actualGaps,1);
const final=await ev('__g04ContactProbe.status()');
assert(final.world.minute>save.minute);
assert(event.events.length>0&&event.events.every(x=>x[1]&&x[2]==='touch'));
assert(event.elapsed>=seconds*1000-60);
await call('Emulation.setDeviceMetricsOverride',metrics(412,915));
await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(2.05,${(save.u-.5)*8},${(save.v-.5)*8})`);
await delay(600);
const finalGround=await groundProof();
const version=await fetch(dbg+'/json/version').then(r=>r.json());
const loss=rows.every(x=>x.rockPending<=6&&x.rockReady<=48);
const complete={status:'complete',mode,seconds,elapsed:event.elapsed,coreCommit:'bd272a4021204c6e47f418e84a9fd26f5c252342',browser:version.Browser,frozenProof,settleProof,scene:save.label,rows,pointChecks,final:{worldSeed:final.world.worldSeed,minute:final.world.minute},setupGround,finalGround,matchingPoseGround:setupGround.ground===finalGround.ground,matchingPosePicks:JSON.stringify(setupGround.points)===JSON.stringify(finalGround.points),verifiedQueueCaps:loss,errors,failedResponses,summary:{actualGapP95,actualGapMax,underlayP95,underlayMax,underlaySamples:underlayCosts.length,mainThreadMs,actualDrawHz:+(event.draw.length*1000/event.elapsed).toFixed(2),frameP95:q(event.raf),drawP95:q(event.draw),inputP95:q(pointChecks.map(t=>t.ms)),inputMax:q(pointChecks.map(t=>t.ms),1),inputCount:pointChecks.length,anchorMaxCells:q(pointChecks.map(x=>x.anchorResidualCells).filter(Number.isFinite),1),longCount:event.long.length,longMax:q(event.long,1),touchEvents:event.events.length,rockMaxReady:Math.max(...rows.map(r=>r.rockReady)),rockMaxPending:Math.max(...rows.map(r=>r.rockPending)),rockSliceMaxMs:Math.max(...rows.map(r=>r.maxRockSlice)),maxTextureCount:Math.max(...rows.map(r=>r.textures)),memoryStarted:rows[0].heapUsed,memoryEnded:rows.at(-1).heapUsed,firstInputMs:pointChecks[0]?.ms}};
await fs.writeFile(result+'.tmp',JSON.stringify(complete,null,2)+'\n');
await fs.rename(result+'.tmp',result);
console.log(JSON.stringify({event:'COMPLETE',mode,elapsed:event.elapsed,summary:complete.summary,errors:errors.length,failed:failedResponses.length,loss,matchingPoseGround:complete.matchingPoseGround,matchingPosePicks:complete.matchingPosePicks,gameMinutes:final.world.minute-state0.world.minute,memoBefore,memoAfter:await ev('window.__g02MemoAccounting'),setupFull:setupGround.full,finalFull:finalGround.full,setupGround:setupGround.ground,finalGround:finalGround.ground}));
assert.equal(errors.length,0,JSON.stringify(errors));
assert.equal(failedResponses.length,0,JSON.stringify(failedResponses));
assert(loss,'queue exceeded limits');
}finally{clearTimeout(fail);ws?.close();chrome.kill();await chromeLog.close().catch(()=>{});await fs.rm(profile,{recursive:true,force:true,maxRetries:8,retryDelay:100}).catch(()=>{});}
