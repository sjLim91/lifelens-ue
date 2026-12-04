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
const fail=setTimeout(()=>{console.error('time limit');chrome.kill();process.exit(1)},240000);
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
const [scene]=JSON.parse(await fs.readFile('results/fixtures.json','utf8'));
const ref=JSON.parse(await fs.readFile('results/continuous-observation.json','utf8'));
const mode=process.env.REST_MODE;assert(['stock','combined'].includes(mode));
const variant=process.env.ART_VARIANT;assert(['previous','yaw'].includes(variant));
const combined=mode==='combined', residentIdJson=JSON.stringify(scene.id);
const prefix='/?view=field&g04probe=1&qaliveatlas=1&terrain=adaptive-g02&g02pan=chunks&g02flora=cache&g02raster=worker&g02debounce=1&g02bitmap=1&g02motion=fast&g02decor=cache&g02seam=underlay&g04contact=soft&g04walk=bridge&qaposture=separated';
await call('Emulation.setDeviceMetricsOverride',{width:412,height:915,deviceScaleFactor:2,mobile:true});
await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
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
await call('Page.navigate',{url:base+prefix+(combined?'&qarestloop=1':'')+(variant==='yaw'?'&qarestyaw=1':'')});
await until('window.__g04ContactProbe?.status().ready&&__g04ContactProbe.status().world.worldSeed==="2"');
const mount=await ev('performance.timeOrigin');
const x=(scene.gridX/32-scene.cx-.5)*8,y=(scene.gridY/32-scene.cy-.5)*8;
await ev(`__g04ContactProbe.reset(${scene.cx},${scene.cy});globalThis.__qaLiveAtlas={};__g04ContactProbe.pose(3.15,${x},${y});`);
await until(`window.__qaLiveAtlas?.[${residentIdJson}]?.pose==='idle'`);
await until('__g04ContactProbe.allAtlasReady()',350);
const stateAt=(minute)=>{const r=ref.samples.find(o=>o.minute===minute);assert(r,'minute missing in original WASM reference');let {id,x,y,goal,phase,active}=r;return {id,x,y,goal,phase,active}};
async function edge(kind,start,end){
 const before=kind==='lay'?'idle':'sleep',after=kind==='lay'?'sleep':'idle';
 const settled=kind==='lay'?'reclined':'upright';
 const series=await ev(`(async()=>{const q=__g04ContactProbe,frames=[],pictures=[],indices=new Set([0,6,10,18,25,28,31,41]);
 for(let n=0;n<42;n++){
   await new Promise(r=>requestAnimationFrame(r));
   if(n===6)q.wakeAdvanceOne();else q.wakeDraw();
   const current=window.__qaLiveAtlas?.[${residentIdJson}],resident=q.wakeResident(${residentIdJson});
   frames.push({n,minute:q.status().world.minute,current,resident});
   if(indices.has(n))pictures.push({n,image:q.canvasImage().split(',')[1]});
 }return {frames,pictures};})()`);
 const {frames,pictures}=series;
 assert.equal(frames.length,42);
 for(const f of frames){const changed=f.n>=6,t=changed?end:start;
   assert.equal(f.minute,t);assert.deepEqual(f.resident,stateAt(t));assert.equal(f.current.pose,changed?after:before);
   if(combined&&changed)assert.equal(f.current.qaDraw,f.current.wake?kind:settled);
 }
 const seen=frames.map(x=>x.current.wake).filter(Boolean);
 if(combined){
   assert(seen.every((v,j)=>v.kind===kind&&(!j||v.column>=seen[j-1].column)));
   if(variant==='yaw'){
     const heading=['S','SW','W','NW','N','NE','E','SE'].indexOf(frames[5].current.facing);
     assert(heading>=0&&seen.every(v=>v.row===heading),'the atlas chosen must end at the real standing heading');
     assert(seen.some(x=>x.column===0)&&seen.some(x=>x.column===8),'must see both exact endpoints on a real field frame');
   }
   assert(new Set(seen.map(x=>x.column)).size>=4,'actual intermediate '+kind+' cells were not drawn');
   assert.equal(frames.at(-1).current.qaDraw,settled);
 }else assert.equal(seen.length,0);
 for(const {n,image} of pictures)await fs.writeFile('results/'+kind+'-'+n+'.png',Buffer.from(image,'base64'));
 return {start,end,frames,cells:[...new Set(seen.map(x=>x.column))]};
}
const lie=await edge('lay',scene.minute,scene.sleepMinute);
const middle=[];
for(let t=scene.sleepMinute;t<ref.wake.before.minute;){
 const step=Math.min(8,ref.wake.before.minute-t);t+=step;
 const row=await ev(`(()=>{const q=__g04ContactProbe;q.restAdvance(${step});return {minute:q.status().world.minute,resident:q.wakeResident(${residentIdJson})};})()`);
 assert.equal(row.minute,t);assert.deepEqual(row.resident,stateAt(t));middle.push(row);
}
await until('__g04ContactProbe.allAtlasReady()',350);
const rise=await edge('wake',ref.wake.before.minute,ref.wake.after.minute);
assert.equal(await ev('performance.timeOrigin'),mount,'the document was reloaded between transitions');
await fs.writeFile('results/rest-loop.json',JSON.stringify({mode,variant,sex:scene.sex,id:scene.id,middle,lie,rise},null,2));
console.log('G04_FULL_REST_YAW '+JSON.stringify({mode,sex:scene.sex,lay:lie.cells,wake:rise.cells,reference:[lie.start,lie.end,rise.start,rise.end],sameBrowserMount:true,middle:middle.length,paths:[lie.frames.map(x=>x.current.qaDraw),rise.frames.map(x=>x.current.qaDraw)]}));
assert.deepEqual(errors,[]);
assert.deepEqual(failedResponses.filter(s=>!s.url.endsWith('/favicon.ico')),[]);
}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
