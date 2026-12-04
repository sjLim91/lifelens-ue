import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const profile=await fs.mkdtemp('/tmp/ll-g01-gesture-');
const base=process.env.SOAK_BASE||'http://127.0.0.1:8924';
const chrome=spawn(process.env.CHROME_BIN||'/tmp/chromium',['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});
let chromeLog='';chrome.stderr.on('data',s=>{chromeLog=(chromeLog+s).slice(-4000);});
let ws;
const fail=setTimeout(()=>{console.error('time limit');chrome.kill();process.exit(1)},(Number(process.env.SOAK_SECONDS||605)+200)*1000);
try{
let page;
for(let i=0;i<330&&!page;i++){
  try{
    const port=+(await fs.readFile(profile+'/DevToolsActivePort','utf8')).split('\n')[0];
    page=(await fetch('http://127.0.0.1:'+port+'/json/list').then(r=>r.json())).find(x=>x.type==='page');
  }catch{}
  if(!page)await delay(100);
}
assert(page,'CDP page did not start: '+chromeLog);console.log('CDP');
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
const keyMode='radial';
const variant=process.env.BOUNDARY_VARIANT;
assert(['stock','strips'].includes(variant));
const result=process.env.SOAK_RESULT||`results/soak-${mode}.json`;
const save=records.find(x=>x.label===process.env.ROUTE_SCENE);
assert(save&&seconds>=15);
const metrics=(width,height)=>({width,height,deviceScaleFactor:2,mobile:true});
await call('Emulation.setDeviceMetricsOverride',save.label==='coast'?metrics(915,412):metrics(412,915));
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
const prefix='/?view=field&g04probe=1&terrain=adaptive-g02&g02pan=chunks&g02flora=cache&g02raster=worker&g02debounce=1&g02bitmap=1';
await call('Page.navigate',{url:base+(prefix+'&g02pigment=radial'+(variant==='strips'?'&g02strips=1':'')+(keyMode==='overlay'?'&g02ground=detail':''))+'&g02motion=fast&g02decor=cache&g02seam=underlay'+({baseline:'',contact:'&g04contact=soft',walk:'&g04walk=bridge',integrated:'&g04contact=soft&g04walk=bridge'}[mode]??assert.fail('unknown condition'))});
await until('window.__g04ContactProbe?.status().ready&&__g04ContactProbe.status().world.worldSeed==='+JSON.stringify(save.worldSeed));
await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(2.05,${(save.u-.5)*8},${(save.v-.5)*8})`);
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
  return {points:a,core:p.sampleCore(),zoom:s.zoom,pan:[s.panX,s.panZ],center:[s.centerX,s.centerY],minute:s.world.minute,image:p.mappedGround()};
 })()`);
 const png=frame.image;delete frame.image;frame.core=createHash('sha256').update(frame.core).digest('hex');frame.ground=hash(png);
 return frame;
}
const results=[];const epochs=10,clock=performance.now();
for(let epoch=0;epoch<epochs;epoch++){
 await delay(Math.max(0,clock+60000*epoch-performance.now()));
 for(const [round,[name,x,y]] of [['east',1,0],['south',0,1],['diagonal',-1,-1],['far',3,0],['far-back',-3,0],['time-shift',0,-1],['new-minute-diagonal',1,1],['new-minute-west',-1,0]].entries()){
 if(name==='time-shift')await ev('__g04ContactProbe.qaBoundaryAdvance(30)');
 await ev('__g04ContactProbe.pose(2.05,0,0)');
 const before=await ev('__g04ContactProbe.status()');
 const measured=await ev(`(()=>{const q=__g04ContactProbe;window.__qaChunkCost=[];window.__llCameraStages=[];const t=performance.now();
  q.qaBoundaryPanBy(${x*8.25},${y*8.25});const dt=performance.now()-t;
  const a={costs:window.__qaChunkCost,stage:window.__llCameraStages,dt};
  window.__qaChunkCost=null;window.__llCameraStages=null;return a;})()`);
 const now=await ev('__g04ContactProbe.status()');
 assert.deepEqual([now.centerX,now.centerY],[before.centerX+x,before.centerY+y],'did not cover requested actual region');
 assert.equal(now.world.minute,before.world.minute);
 await ev('__g04ContactProbe.pose(2.05,0,0)');
 await delay(620);
 const pinned=await groundProof();
 const full=measured.costs.some(x=>x.name==='terrainWindow'),attempt=measured.costs.some(x=>x.name==='terrainWindowStrips'),strips=attempt&&!full;
 if(variant==='stock'||['far','far-back','time-shift'].includes(name))assert(full&&!strips,'unsafe fallback decision at '+name);
 results.push({epoch,round,name,full,attempt,strips,after:[now.centerX,now.centerY],measured,pinned});
 }
 await fs.writeFile(result+'.progress',JSON.stringify({variant,epoch,steps:results.length,elapsed:performance.now()-clock,used:results.filter(r=>r.strips).length}));
 console.log('G02_BOUNDARY_SOAK_SAMPLE '+JSON.stringify({variant,epoch,steps:results.length,elapsed:performance.now()-clock,used:results.filter(r=>r.strips).length}));
}
await delay(Math.max(0,clock+605000-performance.now()));
const duration=performance.now()-clock;
assert(duration>=604980&&results.length===80);
const checked={duration,epochs,variant,scene:save.label,seed:save.worldSeed,wet:save.wet,results};
await fs.writeFile(result,JSON.stringify(checked,null,2));
console.log('G02_BOUNDARY_SOAK_COMPLETE '+JSON.stringify({variant,scene:save.label,duration,epochs,used:results.filter(x=>x.strips).length,results:results.length}));
if(variant==='strips'){
 const proof=results.map(r=>({r,p:r.measured.costs.find(x=>x.name==='qaStripPolicy')}));
 assert(proof.every(x=>x.p&&x.p.used===x.r.strips),'policy telemetry mismatches actual rendering path');
 for(const {r,p} of proof){
   if(r.strips)assert(p.radius===p.priorRadius&&Number(p.snapshotMinute)===p.priorMinute&&p.tileQueries>0&&p.dynamicQueries===1);
   else assert(p.tileQueries===0,'unexpected fallback after reading small strips');
 }
 if(save.label==='coast'){
   assert(proof.some(x=>x.r.name==='south'&&x.r.strips),'true south strip not reached');
   assert(proof.some(x=>x.r.name==='diagonal'&&x.r.strips),'true diagonal rebuild not reached');
 }else{
   assert(proof.filter(x=>x.r.strips).length>=10,'valley did not exercise actual strip reuse across the 605s window');
   assert(proof.some(({r,p})=>r.full&&p.radius!==p.priorRadius),'valley query-radius change not exercised');
 }
}
assert.equal(errors.length,0,JSON.stringify(errors));
assert.equal(failedResponses.length,0,JSON.stringify(failedResponses));
}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
