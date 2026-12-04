import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const profile=await fs.mkdtemp('/tmp/ll-g04-live-atlas-');
const base=process.env.SOAK_BASE||'http://127.0.0.1:8924';
const chrome=spawn(process.env.CHROME_BIN||'/tmp/chromium',['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});
let chromeLog='';chrome.stderr.on('data',s=>{chromeLog=(chromeLog+s).slice(-4000);});
let ws;
const fail=setTimeout(()=>{console.error('time limit');chrome.kill();process.exit(1)},270000);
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
const fixtures=JSON.parse(await fs.readFile('results/fixtures.json','utf8'));
const mode=process.env.PACK_VIEW;assert(mode==='separated');
const bedAlign=process.env.BED_ALIGN;assert(['floor','occupant'].includes(bedAlign));
await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
const proof=[],sha=x=>createHash('sha256').update(x).digest('hex');
const prefix='/?view=field&g04probe=1&qaliveatlas=1&terrain=adaptive-g02&g02pan=chunks&g02flora=cache&g02raster=worker&g02debounce=1&g02bitmap=1&g02motion=fast&g02decor=cache&g02seam=underlay&g04contact=soft&g04walk=bridge';
for(const scene of fixtures){
 await call('Page.navigate',{url:base+'/gesture-setup.html'});
 await until("location.pathname==='/gesture-setup.html' && document.readyState==='complete'");
 await ev(`new Promise((resolve,reject)=>{
  const request=indexedDB.open('LifeLensContinuingWorld',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('checkpoints',{keyPath:'key'});
  request.onerror=()=>reject(request.error);
  request.onsuccess=()=>{const db=request.result,tx=db.transaction('checkpoints','readwrite');
   tx.objectStore('checkpoints').put(${JSON.stringify(scene.record)});
   tx.oncomplete=()=>{db.close();resolve(true);};tx.onerror=()=>reject(tx.error);};
 })`);
 await call('Page.navigate',{url:base+prefix+'&qaposture='+mode+'&qabedalign='+bedAlign});
 await until('window.__g04ContactProbe?.status().ready&&__g04ContactProbe.status().world.worldSeed==='+JSON.stringify(scene.seed));
 await ev(`__g04ContactProbe.reset(${scene.cx},${scene.cy});`);
 for(const [label,width,height] of [['portrait',412,915],['landscape',915,412]]){
  await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:2,mobile:true});
  const x=(scene.gridX/32-scene.cx-.5)*8,y=(scene.gridY/32-scene.cy-.5)*8;
  await ev(`globalThis.__qaLiveAtlas={};__g04ContactProbe.pose(3.15,${x},${y});`);
  const id=JSON.stringify(scene.id);
  const body=await until(`(()=>{const a=window.__qaLiveAtlas?.[${id}],p=__g04ContactProbe?.status();return a&&p&&a.x>30&&a.x<p.buffer[0]-30&&a.y>a.h*.75&&a.y<p.buffer[1]-35?a:null;})()`);
  await until('__g04ContactProbe.allAtlasReady()');
  await delay(500);
  const r=await ev(`(()=>{const p=__g04ContactProbe,s=p.status(),pts=[];for(let i=1;i<5;i++)for(let j=1;j<5;j++)pts.push(p.read(s.canvas.left+s.canvas.width*i/5,s.canvas.top+s.canvas.height*j/5));
   return {s,pts,art:window.__qaBedArt?.[${JSON.stringify(scene.bedId)}],bed:p.qaOperationalBed(${JSON.stringify(scene.bedId)}),actor:p.qaBedResident(${id}),bedMark:p.markerProof().find(m=>m.kind==='trace'&&m.id===${JSON.stringify(scene.bedId)}),overlap:window.__qaSleepOverlap??[],body:__qaLiveAtlas[${id}],marker:p.markerProof().find(m=>m.kind==='resident'&&m.id===${id}),core:p.sampleCore(),image:p.canvasImage(),ground:p.mappedGround()};})()`);
  assert.equal(r.s.world.minute,scene.minute,'QA core time advanced');
  assert(r.marker&&r.body,'target is not drawn in the live field');
  assert.equal(r.body.pose==='sleep',scene.label==='sleep','real stage did not match');
  assert(r.bed&&r.bed.active&&r.bed.state==='Operational'&&r.bed.facilityKind==='SleepingPlace');
  assert(r.actor?.goal==='Sleep'&&r.actor.active&&r.actor.phase==='Interacting');
  assert.deepEqual([r.bed.gridX,r.bed.gridY],[r.actor.x,r.actor.y]);
  assert(r.bedMark&&Math.abs(r.bedMark.x-r.body.x)<1e-6&&Math.abs(r.bedMark.y-r.body.y)<1e-6,'bed and actual sleeper projected to different anchors');
  assert(r.art&&r.art.centered===(bedAlign==='occupant')&&r.art.anchor[0]===r.body.x&&r.art.anchor[1]===r.body.y);
  const bytes=Buffer.from(r.image.split(',')[1],'base64');
  await fs.writeFile('results/'+scene.seed+'-'+scene.id+'-'+label+'.png',bytes);
  proof.push({mode,bedAlign,art:r.art,scene:scene.label,orientation:label,id:scene.id,sex:scene.sex,seed:scene.seed,bed:r.bed,bedMark:r.bedMark,actor:r.actor,minute:scene.minute,snapshot:scene.sha,canvas:r.s.buffer,core:sha(r.core),picks:r.pts,marker:r.marker,body:r.body,overlap:r.overlap,screen:sha(bytes),ground:sha(Buffer.from(r.ground.split(',')[1],'base64'))});
 }
}
assert.equal(proof.length,6);
await fs.rm('results/fixtures.json');
await fs.writeFile('results/operational-bed-browser.json',JSON.stringify(proof,null,2));
console.log('G04_OPERATIONAL_MAT_ART '+JSON.stringify(proof.map(({picks,...r})=>r)));
assert.deepEqual(errors,[]);
assert.deepEqual(failedResponses.filter(s=>!s.url.endsWith('/favicon.ico')),[]);
}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
