import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const profile=await fs.mkdtemp('/tmp/ll-g04-live-atlas-');
const base=process.env.SOAK_BASE||'http://127.0.0.1:8924';
const chrome=spawn(process.env.CHROME_BIN||'/tmp/chromium',['--headless=new','--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});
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
const useCandidate=process.env.QA_TIGER_NEW==='1';
const requested=Number(process.env.QA_TIGER_DIRECTION);assert([0,3,5,7].includes(requested));
const view=process.env.QA_TIGER_VIEW;assert(['portrait','landscape'].includes(view));
let study=null;
const scene=JSON.parse(await fs.readFile('results/wildlife-move-case.json','utf8')),trackedId=JSON.stringify(scene.before.id);
await call('Emulation.setDeviceMetricsOverride',{width:view==='portrait'?412:915,height:view==='portrait'?915:412,deviceScaleFactor:2,mobile:true});
await call('Page.navigate',{url:base+'/gesture-setup.html'});
await until("location.pathname==='/gesture-setup.html'&&document.readyState==='complete'");
await ev(`new Promise((resolve,reject)=>{
 const request=indexedDB.open('LifeLensContinuingWorld',1);
 request.onupgradeneeded=()=>request.result.createObjectStore('checkpoints',{keyPath:'key'});
 request.onerror=()=>reject(request.error);
 request.onsuccess=()=>{const db=request.result,tx=db.transaction('checkpoints','readwrite');
 tx.objectStore('checkpoints').put(${JSON.stringify(scene.record)});
 tx.oncomplete=()=>{db.close();resolve(true)};tx.onerror=()=>reject(tx.error);};
})`);
if(useCandidate){
 await call('Page.navigate',{url:base+'/tiger-28-native.html?direction='+requested});
 study=await until('window.__qaTigerSourceResult',300);
 assert(study.ok,study.error);assert.equal(study.frames.length,4);
 for(const v of study.frames)assert(v.alpha>100&&v.rect[0]>0&&v.rect[1]>0&&v.rect[2]<79&&v.rect[3]<79,'native cell cropped at actual field pin '+JSON.stringify(v.rect));
 for(const v of study.frames){await fs.writeFile('results/tiger-native-frame-'+v.i+'.png',Buffer.from(v.png.split(',')[1],'base64'));}
 await ev(`sessionStorage.setItem('lifeLensQATiger28',${JSON.stringify(JSON.stringify({id:String(scene.before.id),direction:requested,images:study.frames.map(x=>x.png)}))}); true`);
 for(const v of study.frames)delete v.png;
}
await call('Page.navigate',{url:base+'/?view=field&g04probe=1&qaWildlifeReview=1&terrain=adaptive-g02&g02seam=underlay'+(useCandidate?'&qaTiger28=1&qaTigerActor='+encodeURIComponent(scene.before.id):'')});
await until('window.__g04ContactProbe?.status().ready&&__g04ContactProbe.status().world.worldSeed==='+JSON.stringify(scene.record.worldSeed));
const x=(scene.u-.5)*8,y=(scene.v-.5-(scene.elev-.5)*1.30/.77)*8;
await ev(`__g04ContactProbe.reset(${scene.cx},${scene.cy});__g04ContactProbe.pose(3.0,${x},${y});`);
await until('window.__qaWildlifeReview?.['+trackedId+']?.id');
if(useCandidate)await until('window.__qaTigerRunImages?.length===4&&window.__qaTigerRunImages.every(x=>x.complete&&x.naturalWidth===80)');
const snapshot=await ev(`(()=>{const p=__g04ContactProbe;p.qaWildlifeNow(0);return {a:window.__qaWildlifeReview[${trackedId}],minute:p.status().world.minute};})()`);
assert.equal(snapshot.minute,scene.record.minute);
assert.deepEqual(snapshot.a.grid,[scene.before.gridX,scene.before.gridY]);
await ev('__g04ContactProbe.qaWildlifeAdvance()');
await until('window.__qaWildlifeReview?.['+trackedId+']?.grid?.join(",")=== '+JSON.stringify([scene.after.gridX,scene.after.gridY].join(',')));
const run=[];
for(const t of [0,35,70,105,140,175,215,260,325,415]){
 const r=await ev(`(()=>{const q=__g04ContactProbe;q.qaWildlifeNow(${t});return {a:window.__qaWildlifeReview[${trackedId}],minute:q.status().world.minute,screen:q.canvasImage()};})()`);
 assert.equal(r.minute,scene.record.minute+1);
 assert.deepEqual(r.a.grid,[scene.after.gridX,scene.after.gridY]);
 const px=r.a.renderedGrid, lower=[scene.before.gridX,scene.before.gridY], upper=[scene.after.gridX,scene.after.gridY];
 assert(px.every((v,i)=>v>=Math.min(lower[i],upper[i])-1e-6&&v<=Math.max(lower[i],upper[i])+1e-6),'interpolation left real endpoints');
 await fs.writeFile('results/motion-'+t+'.png',Buffer.from(r.screen.split(',')[1],'base64'));delete r.screen;
 run.push({t,...r});
}
const [dx,dy]=scene.delta, direction=(Math.round(Math.atan2(-dx,dy)*4/Math.PI)+8)%8;
await fs.writeFile('results/wildlife-real-step.json',JSON.stringify({candidate:useCandidate,requested,view,native:study,initial:snapshot,run},null,2));
assert.equal(direction,requested);
const moving=run.filter(({a})=>a.clip==='hunt'||a.clip==='run'||a.clip==='walk');
assert(moving.length>=2,'real translation did not show locomotion');
assert(moving.every(r=>r.a.direction===direction));
assert(moving.every(r=>(r.a.drawSource==='tiger28')===useCandidate),'new image not drawn only on intended real move '+JSON.stringify(moving.map(x=>[x.t,x.a.id,x.a.qa,x.a.drawSource])));
assert(run.filter(r=>r.a.clip!=='run').every(r=>r.a.drawSource!=='tiger28'),'non-run art swapped');
assert.deepEqual(run.at(-1).a.renderedGrid,[scene.after.gridX,scene.after.gridY]);
if(scene.after.behavior==='Flee')assert(moving.every(x=>x.a.clip==='run'));
if(scene.after.behavior==='Hunt')assert(moving.every(x=>x.a.clip==='hunt'));
assert.deepEqual(errors,[]);
assert.deepEqual(failedResponses.filter(s=>!s.url.endsWith('/favicon.ico')),[]);
console.log('G04_NATIVE_WILDLIFE_REAL_STEP '+JSON.stringify({species:scene.after.species,behavior:scene.after.behavior,delta:scene.delta,initial:snapshot,qualifying:moving.length,direction,frames:run.map(({t,a})=>[t,a.renderedGrid,a.clip,a.row])}));

}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
