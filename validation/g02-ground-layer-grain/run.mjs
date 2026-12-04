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
const variant=process.env.SHORE_LAYER;
assert(['calibrated','calibrated-fast'].includes(variant));
const result=process.env.SOAK_RESULT||`results/soak-${mode}.json`;
const save=records.find(x=>x.label===process.env.ROUTE_SCENE);
assert(save&&seconds>=15);
const metrics=(width,height)=>({width,height,deviceScaleFactor:2,mobile:true});
await call('Emulation.setDeviceMetricsOverride',save.label==='coast'?metrics(915,412):metrics(412,915));
await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
await call('Page.addScriptToEvaluateOnNewDocument',{source:'window.__g02RockSlices=[]; window.__qaTerrainLayers='+JSON.stringify(variant)+';'});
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
await call('Page.navigate',{url:base+(prefix+'&g02pigment=radial'+(variant==='strips'?'&qag02strips=1':'')+(keyMode==='overlay'?'&g02ground=detail':''))+'&g02motion=fast&g02decor=cache&g02seam=underlay'+({baseline:'',contact:'&g04contact=soft',walk:'&g04walk=bridge',integrated:'&g04contact=soft&g04walk=bridge'}[mode]??assert.fail('unknown condition'))});
await until('window.__g04ContactProbe?.status().ready&&__g04ContactProbe.status().world.worldSeed==='+JSON.stringify(save.worldSeed));
await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(2.05,${(save.u-.5)*8},${(save.v-.5)*8})`);
await until('__g04ContactProbe.allAtlasReady()');
await delay(400);
const state0=await ev('__g04ContactProbe.status()');
assert.equal(state0.world.minute,save.minute);

const shots=[];
const hash=x=>createHash('sha256').update(x).digest('hex');
for(const [w,h,z] of [[915,412,1.48],[915,412,2.3],[412,915,1.48],[412,915,2.3]]){
 await call('Emulation.setDeviceMetricsOverride',metrics(w,h));
 await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(${z},0,0);`);
 let last=null,equal=0;
 for(let i=0;i<65;i++){
  await delay(200);
  const [a,b]=await ev('(()=>{const q=__g04ContactProbe;return [q.mappedGround(),q.workerInfo()];})()');
  if(a&&(!b||(!b.busy&&!b.ready&&!b.pending))){equal=a===last?equal+1:1;last=a;if(i>=6&&equal>=4)break;}else{last=null;equal=0;}
 }
 assert(equal>=4,'projected land did not settle before coast sample');
 const x=await ev(`(()=>{const q=__g04ContactProbe,s=q.status(),hits=[];
  for(let j=1;j<=7;j++)for(let i=1;i<=7;i++)hits.push(q.read(s.canvas.left+s.canvas.width*i/8,s.canvas.top+s.canvas.height*j/8));
  const rows=q.bankPixels(7,1).filter(r=>['wet-rim','wet-inbound','wet-core','untouched-tile'].includes(r[4]));
  return {rows,hits,core:q.sampleCore(),image:q.mappedGround(),canvas:s.buffer};})()`);
 if(save.label==='coast')assert(x.rows.length>=100,'view had no actual coastal protection');
 await fs.writeFile('results/'+variant+'-'+w+'-'+z+'.png',Buffer.from(x.image.split(',')[1],'base64'));
 shots.push({view:[w,h,z],core:hash(x.core),ground:hash(x.image),hits:x.hits,canvas:x.canvas,protectedCount:x.rows.length,protectedHash:hash(JSON.stringify(x.rows))});
}
await fs.writeFile('results/'+variant+'-shore-layer.json',JSON.stringify(shots,null,2));
console.log('G02_FAST_GRAIN_BANK_PIXELS '+JSON.stringify({variant,shots:shots.map(({hits,...x})=>x)}));
assert.deepEqual(errors,[]);
assert.deepEqual(failedResponses.filter(s=>!s.url.endsWith('/favicon.ico')),[]);
}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
