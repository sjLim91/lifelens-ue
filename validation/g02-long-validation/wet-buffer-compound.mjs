import {gapReport} from './gap-report.mjs';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const profile=await fs.mkdtemp('/tmp/ll-g02-transition-');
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
const size=process.env.QA_TRANSITION_SIZE;
const metrics=(width,height)=>({width,height,deviceScaleFactor:size==='desktop'?1:2,mobile:size!=='desktop'});
const startLandscape=process.env.QA_VIEWPORT==='landscape';
const device=(land)=>size==='desktop'?metrics(1440,900):size==='small'?metrics(360,800):land?metrics(915,412):metrics(412,915);
await call('Emulation.setDeviceMetricsOverride',device(startLandscape));
await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
await call('Page.addScriptToEvaluateOnNewDocument',{source:(coldDirect?'window.__qaColdDirectAudit={compares:0,pixels:0,changedChannels:0};':'')+'window.__qaScalarAudit={runs:0,pixels:0,changedChannels:0};window.__g02RockSlices=[];window.__qaStableMaterialWindow='+JSON.stringify(process.env.QA_WIDE_MATERIAL==='1')+';window.__qaMaterialWindows=[];window.__qaCanonicalWet='+JSON.stringify(process.env.QA_WET_SYNC==='1')+';window.__qaEdgeSyncStats=[];window.__qaMeshBoundStats={checked:0,culled:0,avoidedFaces:0,witness:0,bad:0};'});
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
await call('Page.navigate',{url:base+prefix+'&g02stable=1&g02shiftraster=1&g02strips=1&g02pigment=radial&qaCoverageSumOn='+process.env.QA_MASK+(process.env.QA_ZOOM_FAST==='1'?'&qaZoomSingleDraw=1':'')+(process.env.QA_BITMAP_SURFACE==='1'?'&qaBitmapSurface=1':'')+'&g02motion=fast&g02decor=cache&g02seam=underlay'+(mode==='integrated'?'&g04contact=soft&g04walk=bridge':'')+(process.env.QA_RETIRE_MATERIAL==='1'?'&qaRetireOtherMaterial=1':'')+(process.env.QA_WORLD_LIVE==='1'?'&qaWorldLive=1':'')+'&qaNativeArray=1'+'&qaFieldSnapshots=1&qaFarCanopyReport=1&qaDryStone=2'+'&qaFarCanopy=1&qaPaletteWindow='+Number(paletteOn)+'&qaAspectTargets='+Number(aspectOn)+'&qaDryReuse='+Number(reuseOn)+'&qaDryProtect='+Number(protectOn)+'&qaColdDirect='+Number(coldDirect)+'&qaSeamFade=1&qaCropTransfer=1&qaCullOffscreen=1&qaAffineAnchor=1&qaWetOutput=1&qaRasterScalar='+Number(scalarOn)+(process.env.QA_LIVE_WORKER==='1'?'&qaReadyDraw=1':'')});
await until('window.__g04ContactProbe?.status().ready&&__g04ContactProbe.status().world.worldSeed==='+JSON.stringify(save.worldSeed));
await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(${startZoom},${(save.u-.5)*8},${(save.v-.5)*8})`);
await until('__g04ContactProbe.allAtlasReady()');
await delay(400);
const state0=await ev('__g04ContactProbe.status()');
assert.equal(state0.world.minute,save.minute);

const session=()=>ev("window.__qaTransitionState?.()");
const boot=()=>ev("window.__qaTransitionBoot");
const getSave=()=>ev(`new Promise((resolve,reject)=>{
  const open=indexedDB.open('LifeLensContinuingWorld',1);
  open.onerror=()=>reject(open.error);
  open.onsuccess=()=>{
    const db=open.result;
    const tx=db.transaction('checkpoints','readonly'), req=tx.objectStore('checkpoints').get('active-world');
    req.onsuccess=()=>resolve(req.result??null);req.onerror=()=>reject(req.error);tx.oncomplete=()=>db.close();
  };
})`);
const digest=s=>createHash('sha256').update(s).digest('hex');
const results=[], slots=[];
let currentLandscape=startLandscape;
const durationMs=76000;
const compoundStart=performance.now();
const shot=async name=>{
 const p=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
 await fs.writeFile(groundDir+'/'+name+'.png',Buffer.from(p.data,'base64'));
};
await fs.mkdir(groundDir,{recursive:true});
await shot('00-field-initial');
const touch=(type,pts)=>call('Input.dispatchTouchEvent',{type,touchPoints:pts});
const percentile=(xs,f=.95)=>xs.length?[...xs].sort((a,b)=>a-b)[Math.ceil(xs.length*f)-1]:null;
const resource=async()=>{
 const js=await call('Runtime.getHeapUsage');
 const dom=await call('Memory.getDOMCounters');
 return {js:js.usedSize,backing:js.backingStorageSize,dom};
};
async function slot(mode,index){
 const flags=await ev("(()=>{const p=new URL(location.href).searchParams;return [p.get('qaCropTransfer'),p.get('qaCullOffscreen'),p.get('qaAffineAnchor'),p.get('qaWetOutput')]})()");
 assert.deepEqual(flags,['1','1','1','1'],'same candidate must survive real mode switch');
 await call('HeapProfiler.collectGarbage');const collectedBefore=await resource();
 await ev(`(()=>{
 const q={draw:[],input:0,p:0};
 window.__qaModeDraws=q;
 window.__qaWetOutputStats={calls:0,allocations:0,reuses:0,peak:0,logicalBytes:0,drawMs:0};
 document.addEventListener('touchstart',e=>{if(e.isTrusted)q.input++;},{capture:true,passive:true});
 window.__qaModeFrame=[];
 const r=t=>{if(window.__qaModeDraws===q){window.__qaModeFrame.push(t);requestAnimationFrame(r);}};
 requestAnimationFrame(r)
 })()`);
 const start=performance.now(),resourceBeginning=await resource();
 let touches=0,resizes=0;
 for(let counter=0;performance.now()-start<durationMs-150;counter++){
  if(counter>0&&counter%3===0){currentLandscape=!currentLandscape;await call('Emulation.setDeviceMetricsOverride',device(currentLandscape));await delay(70);resizes++;}
  const {x,y}=await ev(`(()=>{const r=document.querySelector('#worldCanvas').getBoundingClientRect();return {x:Math.round(r.x+r.width*.54),y:Math.round(r.y+r.height*.56)};})()`);
  assert(x>=100&&y>=100,'canvas center input is off-screen');
  const pt=(dx,dy,id)=>({x:x+dx,y:y+dy,id,radiusX:4,radiusY:4,force:.7});
  if(counter%2===0){
    const d=counter%4===0?20:42;
    await touch('touchStart',[pt(-d,0,1),pt(d,0,2)]);
    for(const n of [1,2,3,4]){const diff=(counter%4===0?5:-5)*n;await touch('touchMove',[pt(-d-diff,0,1),pt(d+diff,0,2)]);await delay(18);}
  }else{
    await touch('touchStart',[pt(0,0,1)]);
    for(const n of [1,2,3,4]){await touch('touchMove',[pt(n*(counter%4===1?9:-9),n*3,1)]);await delay(18);}
  }
  await touch('touchEnd',[]);touches++;
  const elapsed=performance.now()-start;await delay(Math.max(0,Math.min(durationMs,(counter+1)*5000)-elapsed));
 }
 const d=await ev('(()=>{const q=window.__qaModeDraws,frames=window.__qaModeFrame;window.__qaModeDraws=null;return {paint:q.draw,frame:frames,trusted:q.input}})()');
 const elapsed=performance.now()-start,resourceEnd=await resource();
 await call('HeapProfiler.collectGarbage');const collectedAfter=await resource();
 const bounds=await ev('window.__qaMeshBoundStats??null');
 if(mode==='field')assert(bounds&&bounds.culled>0&&bounds.bad===0,'new field path must run');
 const wet=await ev('window.__qaWetOutputStats??null');
 const affine=await ev('(window.__qaProjectedAnchors??[]).filter(x=>x.fast).length');
 const pairs=xs=>xs.slice(1).map((x,i)=>x-xs[i]);
 const out={mode,index,elapsed,touches,resizes,trusted:d.trusted,paints:d.paint.length,paintHz:d.paint.length*1000/elapsed,paintP95:percentile(pairs(d.paint)),rafP95:percentile(pairs(d.frame)),resourceBeginning,resourceEnd,collectedBefore,collectedAfter,bounds,wet,affine};
 console.log('G02_WET_BUFFER_COMPOUND_SLOT '+JSON.stringify(out));
 assert(touches>=12&&resizes>=4&&d.trusted>=touches&&d.paint.length>10,'compound touch/resize/paint evidence incomplete');
 return out;
}
for(let index=0;index<8;index++){
 const from=index%2===0?'field':'region',to=from==='field'?'region':'2.5d';
 await until("window.__qaTransitionState?.().runtime==='ready' && !document.querySelector('.isometric-view-switch')?.disabled");
 await ev('window.__qaTransitionResume()');
 const slotResult=await slot(from,index);slots.push(slotResult);
 const now=await session(), prior=await getSave();
 const button=await ev(`(()=>{const b=document.querySelector('.isometric-view-switch'),r=b?.getBoundingClientRect();return r&&{x:r.x+r.width/2,y:r.y+r.height/2,label:b.getAttribute('aria-label')};})()`);
 assert(button?.x>0&&button.y>0,'view switch not visible');
 assert(button.label.includes(from==='field'?'지역':'현장'),'wrong visible mode switch');
 // Let the authoritative clock run so a stale snapshot is detectable.
 await until('window.__qaTransitionState?.().minute>'+now.minute);
 const before=await session();
 const point=await ev(`(()=>{const r=document.querySelector('.isometric-view-switch').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
 await call('Input.dispatchMouseEvent',{type:'mousePressed',x:point.x,y:point.y,button:'left',clickCount:1});
 await call('Input.dispatchMouseEvent',{type:'mouseReleased',x:point.x,y:point.y,button:'left',clickCount:1});
 await until(`new URL(location.href).searchParams.get('view')===${JSON.stringify(to)} && document.querySelector('.isometric-view-switch') && window.__qaTransitionState?.().runtime==='ready'`,400);
 const restored=await boot(), after=await session(), stored=await getSave();
 const {savedBase64,...bootRecord}=restored??{};
 const row={index,from,to,before,after,restored:bootRecord,priorMinute:prior?.minute,storedMinute:stored?.minute,storedSeed:stored?.worldSeed,saveHash:stored?.snapshotBase64?digest(stored.snapshotBase64):null};
 results.push(row);
 console.log('G02_MODE_TRANSITION '+JSON.stringify(row));
 assert(restored&&before.seed===save.worldSeed&&after.seed===before.seed&&stored?.worldSeed===before.seed,'world seed changed');
 assert(restored.seed===stored.worldSeed&&restored.minute===restored.committedMinute&&restored.minute>=before.minute&&after.minute>=restored.minute,
   'view switch restored a stale world');
 assert.equal(digest(savedBase64),row.saveHash,'exact committed bytes restored');
 if(index===0||index===1||index===6||index===7)await shot('transition-'+String(index+1).padStart(2,'0')+'-'+to);
}
const committed=await getSave();
const rescueUrl=await ev("(()=>{const u=new URL(location.href);u.searchParams.set('view','legacy');return u.href})()");
await call('Page.navigate',{url:rescueUrl});
await until("new URL(location.href).searchParams.get('view')==='legacy' && window.__qaTransitionState?.().runtime==='ready'",400);
const restored=await boot();
const safe={seed:restored.seed,minute:restored.minute,priorCommitted:committed.minute,after:await session()};
assert.equal(restored.seed,committed.worldSeed);
assert(restored.minute>=committed.minute&&restored.committedMinute===restored.minute,'direct safe reopening lost a committed checkpoint');
await shot('safe-reopen');
const compoundElapsed=performance.now()-compoundStart;
const out={scene:save.label,size,compoundElapsed,slots,results,safe,errors,failedResponses};
console.log('G02_WET_BUFFER_COMPOUND_RESULT '+JSON.stringify({scene:out.scene,compoundElapsed,slots,transitions:results.length,safe,errors:errors.length,failed:failedResponses.length}));
assert(compoundElapsed>=605000&&slots.length===8,'need 605 seconds with eight actual modes');
assert(slots.some(x=>x.mode==='field'&&x.affine>0),'compound did not exercise affine anchor');
if(save.label==='coast')assert(slots.some(x=>x.mode==='field'&&x.wet?.reuses>0),'compound did not exercise wet output reuse');
console.log('G02_MODE_RESULT '+JSON.stringify({scene:out.scene,size,steps:results.length,advances:results.map(x=>x.restored.minute-x.before.minute),safe,errors:errors.length,failed:failedResponses.length}));
await fs.writeFile('results/transition.json',JSON.stringify(out,null,2));
assert.equal(errors.length,0,JSON.stringify(errors));
assert.equal(failedResponses.length,0,JSON.stringify(failedResponses));
} finally {clearTimeout(fail);if(ws)ws.close();chrome.kill();await once(chrome,'exit').catch(()=>{});await fs.rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:120});}
