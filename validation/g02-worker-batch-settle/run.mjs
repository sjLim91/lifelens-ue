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
const save=records.find(x=>x.label===process.env.ROUTE_SCENE);
assert(save&&seconds>=15);
const metrics=(width,height)=>({width,height,deviceScaleFactor:2,mobile:true});
const startLandscape=process.env.QA_VIEWPORT==='landscape';
const device=(land)=>land?metrics(915,412):metrics(412,915);
await call('Emulation.setDeviceMetricsOverride',device(startLandscape));
await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
await call('Page.addScriptToEvaluateOnNewDocument',{source:'window.__g02RockSlices=[];'});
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
const prefix='/?view=field&g04probe=1&terrain=adaptive-g02&g02pan=chunks&g02flora=cache&g02debounce=1&g02bitmap=1'+(process.env.QA_WORKER==='on'?'&g02raster=worker':'');
await call('Page.navigate',{url:base+prefix+'&g02stable=1&g02shiftraster=1&g02strips=1&g02pigment=radial&qaCoverageSumOn='+process.env.QA_MASK+(process.env.QA_ZOOM_FAST==='1'?'&qaZoomSingleDraw=1':'')+(process.env.QA_BATCH_WIDE==='1'?'&qaBatchWide=1':'')+'&g02motion=fast&g02decor=cache&g02seam=underlay'+(mode==='integrated'?'&g04contact=soft&g04walk=bridge':'')});
await until('window.__g04ContactProbe?.status().ready&&__g04ContactProbe.status().world.worldSeed==='+JSON.stringify(save.worldSeed));
await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(2.30,${(save.u-.5)*8},${(save.v-.5)*8})`);
await until('__g04ContactProbe.allAtlasReady()');
await delay(400);
const state0=await ev('__g04ContactProbe.status()');
assert.equal(state0.world.minute,save.minute);
await fs.mkdir('results/ground',{recursive:true});
const signature=str=>createHash('sha256').update(str).digest('hex');
const snapshots=[];
for(const [tag,landscape,z] of [['far-portrait',false,.88],['far-swapped',true,.88],['mid-swapped',true,2.30],['far-return',false,.88],['far-swapped2',true,.88]]){
 await call('Emulation.setDeviceMetricsOverride',device(landscape));
 await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(${z},${save.label==='coast'?4.8:(save.u-.5)*8},${(save.v-.5)*8})`);
 const track=[],t0=performance.now();
 for(const [n,deadline] of [50,140,320,560,850,1130,1550,1950,2400,2850].entries()){
  const wait=Math.max(0,deadline-(performance.now()-t0));
  await delay(wait);
  const ageMs=performance.now()-t0;
  const out=await ev(`(()=>{
    const p=__g04ContactProbe,s=p.status(),box=s.canvas,points=[];
    for(let k=1;k<8;k++)for(let j=1;j<8;j++)points.push(p.read(box.left+box.width*k/8,box.top+box.height*j/8));
    const q=window.__qaCoverageSum,worker=p.workerInfo?.();
    return {points,core:p.sampleCore(),status:{center:[s.centerX,s.centerY],minute:s.world.minute,seed:s.world.worldSeed,zoom:s.zoom,pan:[s.panX,s.panZ],box:[box.width,box.height]},worker,
     counts:q?{groups:q.groups,faces:q.faceCount,wet:q.wet,guard:q.guardSegments}:null,
     ground:p.mappedGround(),app:p.canvasImage(),
     wet:${save.label==='coast'}?p.bankPixels(24,11)?.filter(x=>['wet-core','wet-inbound','wet-rim','untouched-tile'].includes(x[4])):null,
     anchors:window.__qaProjectedAnchors?.length??0};
  })()`);
  assert(out.core&&out.ground&&out.app&&out.status.seed===save.worldSeed&&out.status.minute===save.minute);
  assert.equal(out.anchors,0,'no native zoom change in the fixed-position raster experiment');
  for(const kind of ['ground','app']){
   const png=Buffer.from(out[kind].split(',')[1],'base64');
   if(n===0||n===9)await fs.writeFile('results/ground/'+process.env.QA_PASS+'-'+tag+'-'+n+'-'+kind+'.png',png);
   out[kind]=signature(png);
  }
  out.core=signature(out.core);
  track.push({ageMs,...out});
 }
 snapshots.push({tag,track});
}
assert.deepEqual(errors,[]);assert.deepEqual(failedResponses.filter(r=>!r.url.endsWith('/favicon.ico')),[]);
await fs.writeFile(process.env.SOAK_RESULT,JSON.stringify({scene:save.label,worker:process.env.QA_WORKER,wide:process.env.QA_BATCH_WIDE==='1',snapshots},null,2));
}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
