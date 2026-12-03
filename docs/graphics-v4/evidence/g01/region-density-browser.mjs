import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const profile=await fs.mkdtemp('/tmp/ll-g01-gesture-');
const port=9383, base='http://127.0.0.1:8905';
const chrome=spawn(process.env.CHROME_BIN||'/tmp/chromium',['--headless=new','--no-sandbox','--disable-gpu','--no-first-run','--remote-debugging-port='+port,'--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
let ws;
const fail=setTimeout(()=>{console.error('time limit');chrome.kill();process.exit(1)},310000);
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
const until=async(pred,n=200)=>{for(let i=0;i<n;i++){let got;try{got=await ev(pred);}catch(e){if(i===n-1)throw e;}if(got)return got;await delay(100);}throw Error('wait: '+pred+' '+JSON.stringify(await ev('window.__g01?.status()??{href:location.href,page:document.body?.innerText?.slice(0,600)}'))+' '+JSON.stringify(failedResponses.slice(-5)));};
console.log('WS');await call('Runtime.enable');await call('Page.enable');await call('Network.enable');
console.log('protocol', await ev('location.href'));
const records=JSON.parse(await fs.readFile('results/gesture-saves-local.json','utf8'));
const entries=[];
await fs.writeFile('results/g01-density-progress.ndjson','');
for(const [width,height,deviceScaleFactor,mobile] of [[360,800,2,true],[915,412,2,true],[1440,900,1,false]]){
 await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor,mobile});
 for(const save of records.filter(f=>f.worldSeed!=='12345')){
  await call('Page.navigate',{url:base+'/gesture-setup.html'});
  await until("location.pathname==='/gesture-setup.html' && document.readyState==='complete'");
  await ev(`new Promise((resolve,reject)=>{
   const req=indexedDB.open('LifeLensContinuingWorld',1);
   req.onupgradeneeded=()=>req.result.createObjectStore('checkpoints',{keyPath:'key'});
   req.onerror=()=>reject(req.error);
   req.onsuccess=()=>{const tx=req.result.transaction('checkpoints','readwrite');
     tx.objectStore('checkpoints').put(${JSON.stringify(save)});
     tx.oncomplete=()=>{req.result.close();resolve(true)};tx.onerror=()=>reject(tx.error);};
   })`);
  await call('Page.navigate',{url:base+'/?view=region'});
  await until('window.__g01?.status().ready && window.__g01.status().data.worldSeed==='+JSON.stringify(save.worldSeed));
  await ev(`__g01.reset(${save.x},${save.y},'affine')`);
  const points=await ev(`(()=>{
    const r=document.querySelector('#worldCanvas').getBoundingClientRect(),a=[];
    for(const ym of [.50,.54,.56,.59,.62])for(const xm of [.46,.49,.50,.52,.55]){
      const x=Math.round(r.left+r.width*xm),y=Math.round(r.top+r.height*ym);
      if(document.elementFromPoint(x,y)?.id!=='worldCanvas')continue;
      const t=__g01.read(x,y);
      if(t.painted) a.push({x,y,m:Math.abs(xm-.5)+Math.abs(ym-.56)});
    }
    return a.sort((a,b)=>a.m-b.m).slice(0,2);
  })()`);
  assert(points.length===2,JSON.stringify(await ev('__g01.status()')));
  const density=t=>t<18?8:t<38?4:2;
  for(const threshold of [18,38])for(const point of points)for(const method of ['legacy','affine']){
   const {x,y}=point;
   await ev(`__g01.reset(${save.x},${save.y},${JSON.stringify(method)})`);
   const original=await ev(`__g01.read(${x},${y})`);
   const start=threshold/(original.tile/original.zoom)*.95;
   if(start<.55||start>6.4){console.log('threshold outside legal zoom',[width,height,deviceScaleFactor,mobile],save.worldSeed,threshold,start);continue;}
   await ev(`__g01.reset(${save.x},${save.y},${JSON.stringify(method)},${start})`);
   await call('Input.dispatchMouseEvent',{type:'mouseWheel',x,y,deltaX:0,deltaY:-170});
   await until('__g01.result().zooms.length===1',45);
   const r=await ev('__g01.result()');
   const q=r.zooms[0];
   assert(q.before.tile<threshold&&q.final.tile>=threshold,JSON.stringify(q));
   assert(density(q.before.tile)!==density(q.final.tile));
   assert(r.events.some(e=>e.type==='wheel'&&e.trusted));
   const item={method,seed:save.worldSeed,sha:save.sha,screen:[width,height,deviceScaleFactor,mobile],point,threshold,output:q};
   entries.push(item);
   await fs.appendFile('results/g01-density-progress.ndjson',JSON.stringify(item)+'\n');
   console.log(item.seed,item.method,item.screen,item.threshold,item.point,q.before.reason,q.final.reason);
  }
 }
}
const version=await fetch(dbg+'/json/version').then(r=>r.json());
assert.equal(errors.length,0,JSON.stringify(errors));assert.equal(failedResponses.length,0,JSON.stringify(failedResponses));
await fs.writeFile('results/g01-density.json',JSON.stringify({productCommit:process.env.PRODUCT_COMMIT,coreCommit:'bd272a4021204c6e47f418e84a9fd26f5c252342',browser:version.Browser,errors,failedResponses,entries},null,2)+'\n');
}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
