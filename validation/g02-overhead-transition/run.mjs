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
const records=JSON.parse(await fs.readFile('results/broad-landform-saves.json','utf8'));
assert(records.length>0,'no actual qualifying morphology');
const view=(width,height)=>({width,height,deviceScaleFactor:2,mobile:true});
const fit=true, mute=false, arm=process.env.QA_OVERHEAD??'0', overhead=arm!=='0';
const prefix='/?view=field&g04probe=1&terrain=adaptive-g02&g02pan=chunks&g02flora=cache&g02decor=cache&g02seam=underlay&g02pigment=radial';
const figures=[],gestures=[];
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
 await call('Page.navigate',{url:base+prefix+(fit?'&g02canopy=fit':'')+(overhead?'&qaOverhead='+arm:'')});
 await until('window.__g04ContactProbe?.status().ready&&__g04ContactProbe.status().world.worldSeed==='+JSON.stringify(save.worldSeed));
 const selected=(save.chain??[]).flatMap(x=>x.s.map(p=>p.slice(0,3)));
 await ev(`window.__qaCurvedAuditInput=${JSON.stringify(selected)};window.__qaCurvedAuditMuteTrees=${mute};true`);
 const focus=(save.v-.5-(save.exactHeight-.5)*1.30/.77)*8, panX=(save.u-.5)*8;
 await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(1.14,${panX},${focus})`);
 await until('__g04ContactProbe.allAtlasReady()');
 for(const [w,h,z] of [.88,1.02,1.15,1.30,1.44,1.46,1.62].map(z=>[915,412,z])){
  await call('Emulation.setDeviceMetricsOverride',view(w,h));await delay(480);
  await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(${z},${panX},${focus})`);
  await delay(370);
  if(overhead&&z<1.45)await until("window.__qaCurvedAuditOutput?.overhead>0&&!(window.__qaCurvedAuditOutput?.overheadPending>0)");
  const out=await ev(`(()=>{
   const p=__g04ContactProbe,s=p.status(),b=s.canvas,a=[];
   for(let j=1;j<5;j++)for(let i=1;i<5;i++)a.push(p.read(b.left+b.width*i/5,b.top+b.height*j/5));
   return {state:{seed:s.world.worldSeed,minute:s.world.minute,center:[s.centerX,s.centerY],zoom:s.zoom,pan:[s.panX,s.panZ]},
      points:a,audit:window.__qaCurvedAuditOutput,core:p.sampleCore(),wet:p.wetPaintProof(),image:p.canvasImage(),ground:p.mappedGround()};
  })()`);
  assert.equal(out.state.seed,save.worldSeed);
  assert.equal(out.state.minute,save.minute);assert.equal(out.state.zoom,z);
  const id=[save.label,w,z].join('-');
  for(const tag of ['image','ground']){
   const png=Buffer.from(out[tag].split(',')[1],'base64');
   if(tag==='image')await fs.writeFile('results/profile-'+id+'.png',png);
   out[tag]=createHash('sha256').update(png).digest('hex');
  }
  out.core=createHash('sha256').update(out.core).digest('hex');
  figures.push({site:save.label,w,h,z,...out});
  console.log('G02_BROAD_LANDFORM '+JSON.stringify({name:id,seed:save.worldSeed,angle:save.angle,fit,range:save.range}));
 }
 if(save.label==='valley-best'||save.label==='ridge-best'){
  await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(.88,${panX},${focus});__g04ContactProbe.primeGestureZoom(.88);window.__qaZoomEvents=[];document.getElementById('worldCanvas').addEventListener('pointermove',e=>{window.__qaZoomEvents.push([e.pointerType,e.isTrusted]);},true);`);
  await delay(300);
  const start=await ev(`(()=>{
    const p=__g04ContactProbe,s=p.status(),b=s.canvas;
    for(const y of [.50,.45,.55,.41,.59])for(const x of [.49,.57,.43,.63]){
      const X=Math.round(b.left+b.width*x),Y=Math.round(b.top+b.height*y);
      if([-90,-60,0,60,90].every(dx=>document.elementFromPoint(X+dx,Y)?.id==='worldCanvas'))return {x:X,y:Y,z:s.zoom,inputZ:p.gesturePose().zoom};
    }return null;
  })()`);
  assert(start,'touch region not on world canvas');
  assert.equal(start.inputZ,start.z,'input zoom did not match displayed initial zoom');
  const pts=d=>[{x:start.x-d,y:start.y,id:0},{x:start.x+d,y:start.y,id:1}];
  const press=(type,p)=>call('Input.dispatchTouchEvent',{type,touchPoints:p});
  await press('touchStart',pts(33));
  const frames=[];
  for(const d of [34,37,41,46,51,55,59,62,67,72,78,86]){
    await press('touchMove',pts(d));await delay(75);
    const f=await ev(`(()=>{const p=__g04ContactProbe,s=p.status();return {zoom:s.zoom,pan:[s.panX,s.panZ],minute:s.world.minute,seed:s.world.worldSeed,audit:window.__qaCurvedAuditOutput,photo:p.canvasImage()};})()`);
    assert(Math.abs(f.zoom-start.z*d/33)<.015,'native pinch must follow the two-finger distance');
    assert.equal(f.minute,save.minute);
    assert.equal(f.seed,save.worldSeed);
    const path='results/pinch-'+save.label+'-'+d+'.png';
    await fs.writeFile(path,Buffer.from(f.photo.split(',')[1],'base64'));delete f.photo;
    frames.push({d,...f});
  }
  await press('touchEnd',[]);
  const events=await ev('window.__qaZoomEvents');
  if(frames.at(-1).zoom>start.z+.25)assert(events.length>=2&&events.every(e=>e[0]==='touch'&&e[1]),'not trusted touch');
  assert(frames.at(-1).zoom>start.z+.25,'zoom did not reach transition');
  const report={site:save.label,start,events:events.length,frames};
  gestures.push(report);
  await fs.writeFile('results/pinch-'+save.label+'.json',JSON.stringify(report,null,2));
  if(overhead){
    assert(frames.some(f=>f.zoom>=.94&&f.zoom<1.45&&f.audit?.transition>0),'actual touch never displayed mixed canopy');
    if(arm==='2'||arm==='3')assert(frames.some(f=>f.audit?.isolated===f.audit?.transition&&f.audit?.isolated>0),'isolated alpha not exercised');
    if(arm==='3')assert(frames.some(f=>f.audit?.boundedMorph>0),'rooted transition shape not exercised');
    assert(frames.some(f=>f.zoom>=1.45&&!(f.audit?.overhead>0)),'actual touch did not return to unmixed near art');
  }
 }
}
await fs.writeFile('results/volume-layout.json',JSON.stringify({fit,mute,overhead,arm,figures,gestures},null,2));
assert.deepEqual(errors,[]);
assert.deepEqual(failedResponses.filter(o=>!o.url.endsWith('/favicon.ico')),[]);
}finally{clearTimeout(fail);ws?.close();chrome.kill();await chromeLog.close().catch(()=>{});await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
