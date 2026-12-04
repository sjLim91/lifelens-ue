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
const fail=setTimeout(()=>{console.error('time limit');chrome.kill();process.exit(1)},180000);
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
const scene=JSON.parse(await fs.readFile('results/fixtures.json','utf8'));
const mode=process.env.PACK_MODE;assert(['stock','candidate'].includes(mode));
const raster=process.env.QA_RASTER;assert(['worker','pinned'].includes(raster));
const residentId=JSON.stringify(scene.after.id), prefix='/?view=field&g04probe=1&qaliveatlas=1&terrain=adaptive-g02&g02pan=chunks&g02flora=cache&g02raster=worker&g02debounce=1&g02bitmap=1&g02motion=fast&g02decor=cache&g02seam=underlay&g04contact=soft&g04walk=bridge';
await call('Emulation.setDeviceMetricsOverride',{width:915,height:412,deviceScaleFactor:2,mobile:true});
await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
await call('Page.navigate',{url:base+'/gesture-setup.html'});
await until("location.pathname==='/gesture-setup.html' && document.readyState==='complete'");
await ev(`new Promise((resolve,reject)=>{
 const request=indexedDB.open('LifeLensContinuingWorld',1);
 request.onupgradeneeded=()=>request.result.createObjectStore('checkpoints',{keyPath:'key'});
 request.onerror=()=>reject(request.error);
 request.onsuccess=()=>{const db=request.result,tx=db.transaction('checkpoints','readwrite');
 tx.objectStore('checkpoints').put(${JSON.stringify(scene.before.record)});
 tx.oncomplete=()=>{db.close();resolve(true);};tx.onerror=()=>reject(tx.error);};
})`);
await call('Page.navigate',{url:base+(raster==='worker'?prefix:prefix+'&qaPinWalkGround=1')});
await until('window.__g04ContactProbe?.status().ready&&__g04ContactProbe.status().world.worldSeed==="2"');
const x=(scene.after.gridX/32-scene.after.cx-.5)*8,y=((scene.after.gridY/32-scene.after.cy-.5)-(scene.elevation-.5)*1.30/.77)*8;
await ev(`__g04ContactProbe.reset(${scene.after.cx},${scene.after.cy});__g04ContactProbe.pose(2.6,${x},${y});`);
await until('__g04ContactProbe.allAtlasReady()');
const before=await ev(`({minute:__g04ContactProbe.status().world.minute,id:${residentId},body:__qaLiveAtlas[${residentId}]})`);
assert.equal(before.minute,scene.before.minute);assert(before.body);
await ev('__g04ContactProbe.qaLifeAdvance(1)');
await until(`window.__qaLiveAtlas?.[${residentId}]?.pose==='walk'`,90);
const states=[];
for(const dt of [0,45,90,135,180,225,270,315]){
 const z=await ev(`(()=>{const q=__g04ContactProbe;q.qaWalkNow(${dt});const s=q.status();
  return {minute:s.world.minute,body:__qaLiveAtlas[${residentId}],paint:__qaLifePaint[${residentId}],space:window.__qaWalkSpace?.[${residentId}],
    directive:q.qaLifeDirective(${residentId}),core:q.sampleCore(),image:q.canvasImage(),ground:q.mappedGround()};})()`);
 assert.equal(z.minute,scene.after.minute);
 assert.equal(z.directive.phase,'Moving');assert.equal(z.body.pose,'walk');assert(z.paint.painted);
 assert(z.body.x>=0&&z.body.y>=0);assert(z.space&&Number.isFinite(z.space.elevation));
 z.core=createHash('sha256').update(z.core).digest('hex');
 z.ground=createHash('sha256').update(z.ground).digest('hex');
 await fs.writeFile('results/walk-'+dt+'.png',Buffer.from(z.image.split(',')[1],'base64'));delete z.image;
 states.push({dt,...z});
}
if(raster==='pinned'){
 assert(states.every(x=>x.space.adaptive!==null&&Math.abs(x.space.elevation-states[0].space.elevation)<1e-10),'adaptive ground and feet must agree from the first painted frame');
 assert(Math.max(...states.map(x=>x.body.y))-Math.min(...states.map(x=>x.body.y))<.01,'screen feet must not jump at the same observed position');
}
assert(new Set(states.map(s=>s.body.phase)).size>=3,'different walking frame phases were not drawn');
assert.deepEqual(errors,[]);assert.deepEqual(failedResponses.filter(s=>!s.url.endsWith('/favicon.ico')),[]);
await fs.writeFile('results/walk-metadata.json',JSON.stringify({mode,raster,id:scene.after.id,sex:scene.after.sex,delta:scene.delta,before,states},null,2));
console.log('G04_WALK_PINNED_GROUND '+JSON.stringify({mode,raster,samples:states.map(s=>[s.dt,s.body.y,s.space]),sex:scene.after.sex,id:scene.after.id,delta:scene.delta,phases:states.map(x=>x.body.phase),facing:states.map(x=>x.body.facing)}));
}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
