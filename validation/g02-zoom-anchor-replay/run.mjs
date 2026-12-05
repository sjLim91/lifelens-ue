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
console.log('WS');await call('Runtime.enable');await call('Page.enable');await call('Network.enable'); await call('Performance.enable',{timeDomain:'timeTicks'}); await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
console.log('protocol', await ev('location.href'));
const records=JSON.parse(await fs.readFile('results/core-landscape-saves.json','utf8'));
assert(records.length>0,'no actual qualifying morphology');
const view=(width,height)=>({width,height,deviceScaleFactor:2,mobile:true});
const fit=true, mute=false, arm=process.env.QA_OVERHEAD??'0', overhead=arm!=='0';
const prefix='/?view=field&g04probe=1&terrain=adaptive-g02&g02pan=chunks&g02flora=cache&g02decor=cache&g02seam=underlay&g02pigment=radial';
const trace=JSON.parse(await fs.readFile(new URL('./native-47518237541.json',import.meta.url),'utf8'));
const observations=[],fast=process.env.QA_ZOOM_FAST==='1';
for(const save of records){
 await call('Emulation.setDeviceMetricsOverride',view(412,915));
 await call('Page.navigate',{url:base+'/gesture-setup.html'});
 await until("location.pathname==='/gesture-setup.html'&&document.readyState==='complete'");
 await ev(`new Promise((ok,bad)=>{
  const r=indexedDB.open('LifeLensContinuingWorld',1);
  r.onupgradeneeded=()=>r.result.createObjectStore('checkpoints',{keyPath:'key'});
  r.onerror=()=>bad(r.error);r.onsuccess=()=>{
   const db=r.result,tx=db.transaction('checkpoints','readwrite');
   tx.objectStore('checkpoints').put(${JSON.stringify(save)});
   tx.oncomplete=()=>{db.close();ok(true);};tx.onerror=()=>bad(tx.error);
  };
 })`);
 await call('Page.navigate',{url:base+prefix+'&qaReplayZoom=1'+(fit?'&g02canopy=fit':'')+(overhead?'&qaOverhead='+arm:'')+(process.env.QA_ZOOM_FAST==='1'?'&qaZoomSingleDraw=1':'')});
 await until('window.__g04ContactProbe?.status().ready&&__g04ContactProbe.status().world.worldSeed==='+JSON.stringify(save.worldSeed));

 await ev('window.__qaCurvedAuditInput=[];window.__qaCurvedAuditMuteTrees=false');
 const focus=(save.v-.5)*8, panX=save.label==='coast'?4.8:(save.u-.5)*8;
 await call('Emulation.setDeviceMetricsOverride',process.env.QA_VIEWPORT==='portrait'?view(412,915):view(915,412));
 await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(.88,${panX},${focus});__g04ContactProbe.primeGestureZoom(.88)`);
 await until('__g04ContactProbe.allAtlasReady()');
 if(overhead)await until("window.__qaCurvedAuditOutput?.overhead>0&&!(window.__qaCurvedAuditOutput?.overheadPending>0)");
 const start=await ev(`(()=>{const p=__g04ContactProbe,s=p.status(),b=s.canvas;
   for(const py of [.50,.45,.55,.41,.59])for(const px of ${save.label===`coast`?`[.63,.57,.49,.43]`:`[.49,.57,.43,.63]`}){
     const x=Math.round(b.left+b.width*px),y=Math.round(b.top+b.height*py);
     if([-90,0,90].every(dx=>document.elementFromPoint(x+dx,y)?.id==='worldCanvas'))return {x,y,core:p.sampleCore(),center:[s.centerX,s.centerY]};
   }return null;
 })()`);
 assert(start,'trusted touch target missing');
 await ev(`(()=>{
   window.__qaOverheadPerf={active:true,touch:0,untrusted:0,raf:[],last:0,obs:[],seenMorph:0};
   const f=window.__qaOverheadPerf,c=document.getElementById('worldCanvas');
   c.addEventListener('pointermove',e=>{if(!f.active)return;if(e.isTrusted&&e.pointerType==='touch')f.touch++;else f.untrusted++;},true);
   function sample(t){if(!f.active)return;if(f.last)f.raf.push(t-f.last);f.last=t;requestAnimationFrame(sample);}
   requestAnimationFrame(sample);
   f.observer=new PerformanceObserver(l=>f.obs.push(...l.getEntries().map(y=>y.duration)));
   f.observer.observe({entryTypes:['longtask']});
   window.__qaProjectedAnchors=[];
   __g04ContactProbe.zoomProfile();
 })()`);
 const cpus=(x,y)=>ev(`(()=>{const p=__g04ContactProbe,s=p.status();return {minute:s.world.minute,seed:s.world.worldSeed,zoom:s.zoom,pan:[s.panX,s.panZ],center:[s.centerX,s.centerY],picks:[p.read(${x}-92,${y}),p.read(${x},${y}),p.read(${x}+92,${y})]};})()`);
 const ledger=[];
 const captureCore=(n,center,serialized)=>{
   const chunks=JSON.parse(serialized);
   assert(Array.isArray(chunks)&&chunks.length>0,'actual Core terrain must be present');
   assert(chunks.some(c=>c.x===center[0]&&c.y===center[1]),'window must contain camera center');
   const indexed=Object.fromEntries(chunks.map(c=>[c.x+','+c.y,createHash('sha256').update(JSON.stringify(c)).digest('hex')]));
   assert.equal(Object.keys(indexed).length,chunks.length,'duplicate chunk coordinates');
   ledger.push({n,center,chunks:indexed});
 };
 captureCore(-1,start.center,start.core);
 const frames=[],laps=[],bank=[],commands=trace[save.label][process.env.QA_TRACE];
 assert(commands?.length>=60,'recorded live callback stream missing');
 for(const [n,command] of commands.entries()){
   const [before,target,x,y]=command;
   const applied=await ev(`__qaReplayZoom(${command.join(',')})`);
   assert.equal(applied,target);
   const state=await cpus(x,y);
   assert.equal(state.minute,save.minute);assert.equal(state.seed,save.worldSeed);
   frames.push({n,command,state});
   if(state.center.some((v,i)=>v!==ledger.at(-1).center[i]))captureCore(n,state.center,await ev('__g04ContactProbe.sampleCore()'));
   if(save.label==='coast'&&(target>=1.22&&target<=1.24||target>1.64&&target<1.66||target>=1.999)){
     const rows=await ev(`__g04ContactProbe.bankPixels(24,11)?.filter(x=>['wet-core','wet-inbound','wet-rim','untouched-tile'].includes(x[4])).map(x=>[x[0],x[1],x[4],...x.slice(5)])`);
     assert(Array.isArray(rows),'missing coastal water proof');bank.push({n,rows});
   }
 }
 const final=await ev(`(()=>{const f=window.__qaOverheadPerf,p=__g04ContactProbe;f.active=false;f.observer.disconnect();
   return {profiles:p.zoomProfile(),raf:f.raf,long:f.obs,pointers:f.touch,untrusted:f.untrusted,core:p.sampleCore(),status:p.status().world,anchors:window.__qaProjectedAnchors};})()`);
 captureCore(commands.length,frames.at(-1).state.center,final.core);
 const sameCore=final.core===start.core;
 assert(final.profiles.length===commands.length&&final.pointers===0&&final.untrusted===0,'callback replay sample count must equal the recorded input stream');

 const q=(a,p=.95)=>{const v=a.filter(Number.isFinite).sort((a,b)=>a-b);return v[Math.max(0,Math.ceil(v.length*p)-1)]??null;};
 const summary={site:save.label,arm,poses:frames.length,zoomProfiles:final.profiles.length,raf95:q(final.raf),
   touchDrawWall95:q(final.profiles.map(x=>x.ms)),firstDraw95:q(final.profiles.map(x=>x.firstMs)),
   anchorResidualMax:q(final.profiles.map(x=>x.anchorResidualCells),1),longTaskCount:final.long.length,
   longTaskMax:q(final.long,1),morphFrames:frames.filter(x=>x.morph>0).length,memorySamples:laps,
   pointers:final.pointers,sameCore,fast,fastPath:final.anchors.filter(x=>x.fast).length,actualDraws:final.profiles.reduce((n,x)=>n+x.draws,0)};
 if(save.label==='coast')assert(bank.some(x=>x.rows.length>0),'coastal samples did not reach water');
 if(fast)assert(summary.fastPath>0&&summary.fastPath<final.anchors.length,'both guarded and fallback routes must run');
 console.log('G02_ZOOM_REPLAY '+JSON.stringify(summary));
 const out=await ev(`(()=>{const p=__g04ContactProbe,s=p.status();return {map:p.mappedGround(),shot:p.canvasImage(),center:[s.centerX,s.centerY],zoom:s.zoom,pan:[s.panX,s.panZ]};})()`);
 for(const kind of ['map','shot']){
   const png=Buffer.from(out[kind].split(',')[1],'base64');
   const file='results/pinch-'+(fast?'1':'0')+'-'+process.env.QA_PASS+'-'+save.label+'-'+kind+'.png';
   await fs.writeFile(file,png);out[kind]=createHash('sha256').update(png).digest('hex');
 }
 final.shot=out;
 final.core=createHash('sha256').update(final.core).digest('hex');
 observations.push({summary,frames,final,bank,ledger});
 await fs.writeFile(process.env.SOAK_RESULT,JSON.stringify({arm,fast,observations},null,2));
}
assert.equal(observations.length,1);
assert.deepEqual(errors,[]);
assert.deepEqual(failedResponses.filter(o=>!o.url.endsWith('/favicon.ico')),[]);
}finally{clearTimeout(fail);ws?.close();chrome.kill();await chromeLog.close().catch(()=>{});await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
