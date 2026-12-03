import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const profile=await fs.mkdtemp('/tmp/ll-g01-gesture-');
const port=9382, base='http://127.0.0.1:8904';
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
await fs.writeFile('results/g01-pan-capture-progress.ndjson','');
for(const [width,height,deviceScaleFactor,mobile] of [[360,800,2,true],[915,412,2,true],[1440,900,1,false]]){
 await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor,mobile});
 await call('Emulation.setTouchEmulationEnabled',{enabled:false});
 for(const save of records.filter(f=>f.worldSeed==='2')){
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
    const r=document.querySelector('#worldCanvas').getBoundingClientRect(), a=[];
    for(const ym of [.25,.37,.49,.61,.73])for(const xm of [.18,.34,.50,.68,.80]){
      const x=Math.round(r.left+r.width*xm),y=Math.round(r.top+r.height*ym);
      const dx=xm<.65?85:-85,dy=ym<.55?45:-45;
      if(document.elementFromPoint(x,y)?.id!=='worldCanvas'||document.elementFromPoint(x+dx,y+dy)?.id!=='worldCanvas')continue;
      const t=__g01.read(x,y);
      if(t.painted&&t.legacy)a.push({x,y,dx,dy,rank:Math.hypot(t.legacy.x-t.painted.x,t.legacy.z-t.painted.z)});
    }
    a.sort((a,b)=>a.rank-b.rank);
    return [a[0],a[a.length-1]].filter(Boolean);
  })()`);
  assert(points.length===2,JSON.stringify(await ev('__g01.status()')));
  for(const point of points)for(const method of ['legacy','affine-pan']){

   await ev(`__g01.reset(${save.x},${save.y},${JSON.stringify(method)})`);
   const {x,y,dx,dy}=point;
   const beforeDrag=await ev(`__g01.read(${x},${y})`);
   await call('Input.dispatchMouseEvent',{type:'mouseMoved',button:'none',buttons:0,x,y});
   await delay(100);
   await call('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',buttons:1,x,y,clickCount:1});
   const states=[await ev('__g01.pointerState()')];
   await delay(50);
   for(const f of [.33,.65,1]){
      await call('Input.dispatchMouseEvent',{type:'mouseMoved',button:'none',buttons:1,x:x+Math.round(dx*f),y:y+Math.round(dy*f)});
      await delay(40);
      states.push(await ev('__g01.pointerState()'));
   }
   await call('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',buttons:0,x:x+dx,y:y+dy,clickCount:1});
   const dragEvents=(await ev('__g01.result()')).events.filter(e=>e.type.includes('pointer'));
   assert(dragEvents.some(e=>e.type==='pointerdown')&&dragEvents.some(e=>e.type==='pointerup')&&dragEvents.every(e=>e.trusted));
   const afterDrag=await ev(`__g01.read(${x+dx},${y+dy})`);
   const item={method,seed:save.worldSeed,sha:save.sha,screen:[width,height,deviceScaleFactor,mobile],point,
     drag:{beforeDrag,afterDrag,events:dragEvents,states,internal:(await ev('window.__dragInputTrace')),pans:(await ev('__g01.result()')).pans}};
   entries.push(item);
   await fs.appendFile('results/g01-pan-capture-progress.ndjson',JSON.stringify(item)+'\n');
   console.log(item.seed,item.method,item.screen,item.point);
  }
 }
}
const version=await fetch(dbg+'/json/version').then(r=>r.json());
assert.equal(errors.length,0,JSON.stringify(errors));assert.equal(failedResponses.length,0,JSON.stringify(failedResponses));
await fs.writeFile('results/g01-pan-capture.json',JSON.stringify({productCommit:process.env.PRODUCT_COMMIT,coreCommit:'bd272a4021204c6e47f418e84a9fd26f5c252342',browser:version.Browser,errors,failedResponses,entries},null,2)+'\n');
}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
