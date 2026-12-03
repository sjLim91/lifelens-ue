import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const profile=await fs.mkdtemp('/tmp/ll-g01-gesture-');
const port=9395, base='http://127.0.0.1:8917';
const chrome=spawn(process.env.CHROME_BIN||'/tmp/chromium',['--headless=new','--no-sandbox','--disable-gpu','--no-first-run','--remote-debugging-port='+port,'--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
let ws;
const fail=setTimeout(()=>{console.error('time limit');chrome.kill();process.exit(1)},420000);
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
const records=JSON.parse(await fs.readFile('results/gesture-saves-local.json','utf8'));
await call('Page.addScriptToEvaluateOnNewDocument',{source:`
  const NativeFieldWorker=window.Worker;
  window.__g02WorkerDelay=0;window.__g02Returns=0;
  window.Worker=class extends NativeFieldWorker {
    constructor(url,opts){
      const field=String(url).includes('field-g02-raster.worker');
      if(field&&location.search.includes('g02WorkerBlocked=1'))throw new Error('필드 계산 시험용 차단');
      super(url,opts);
      if(field)Object.defineProperty(this,'onmessage',{configurable:true,set:(fn)=>{
        this.addEventListener('message',(ev)=>{
          window.__g02Returns++;
          if(window.__g02WorkerDelay)setTimeout(()=>fn.call(this,ev),window.__g02WorkerDelay);
          else fn.call(this,ev);
        });
      }});
    }
  };
`});
await call('Emulation.setDeviceMetricsOverride',{width:412,height:915,deviceScaleFactor:2,mobile:true});
await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
const entries=[];
const transfer=process.env.G02_TRANSFER??'rgba';
const ext=transfer==='bitmap'?'&g02bitmap=1':transfer==='quiet'?'&g02debounce=1':'';
const file='g02-worker-'+transfer;
for(const save of records){
 const cases=save.worldSeed==='2'?['base','sync','worker','blocked']:['sync','worker'];
 const tracked={};
 for(const variant of cases){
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
  const mode=variant==='base'?'':'&terrain=adaptive-g02&g02pan=chunks'+(variant==='sync'?'':'&g02raster=worker'+ext)+(variant==='blocked'?'&g02WorkerBlocked=1':'');
  await call('Page.navigate',{url:base+'/?view=field&g02probe=1'+mode});
  await until('window.__g02live?.status().ready && window.__g02live.status().world.worldSeed==='+JSON.stringify(save.worldSeed));
  if(variant==='worker')await ev('window.__g02WorkerDelay=0;__g02live.resetGroundTrace()');
  const move=await ev(`(()=>{const t=performance.now();__g02live.reset(${save.x},${save.y});return {ms:performance.now()-t,status:__g02live.status()};})()`);
  const coreHash=createHash('sha256').update(await ev('__g02live.sampleCore()')).digest('hex');
  assert.equal(move.status.centerX,save.x);assert.equal(move.status.centerY,save.y);
  assert.equal(move.status.world.minute,save.minute);
  assert.equal(move.status.mode,'field-canvas');
  const t=performance.now();
  if(variant==='worker'){
   await until('__g02live.status().stats.calls>0 && __g02live.status().stats.worker.applied>0 && !__g02live.status().stats.worker.busy && __g02live.status().stats.worker.pending===0',85);
  }
  const settled=await ev('__g02live.status()');
  const ms=performance.now()-t;
  const bootTrace=variant==='worker'?await ev('__g02live.readGroundTrace()'):null;
  const image=await ev('__g02live.groundImage()');
  const img=Buffer.from(image.split(',')[1],'base64');
  await fs.writeFile('results/'+file+'-field-'+save.worldSeed+'-'+variant+'.png',img);
  const hash=createHash('sha256').update(img).digest('hex');
  tracked[variant]={coreHash,hash,settled};
  if(tracked.sync)assert.equal(coreHash,tracked.sync.coreHash);
  if(variant==='worker')assert.equal(hash,tracked.sync.hash,'same-pose worker should reproduce synchronous layer');
  if(variant==='blocked')assert.equal(hash,tracked.base.hash,'blocked worker should reproduce original layer');
  let controls=null;
  if(variant==='worker'){
   const point=await ev(`(()=>{const r=document.querySelector('#worldCanvas').getBoundingClientRect();
     for(const u of [.5,.43,.36,.62])for(const v of [.53,.47,.57,.38]){
      const x=Math.round(r.left+r.width*u),y=Math.round(r.top+r.height*v);
      if(document.elementFromPoint(x,y)?.id==='worldCanvas'&&document.elementFromPoint(x-63,y)?.id==='worldCanvas'&&document.elementFromPoint(x+63,y)?.id==='worldCanvas'&&__g02live.read(x,y))return {x,y};
     }} )()`);
   assert(point);
   const {x,y}=point;
   await ev('window.__g02WorkerDelay=240;__g02live.resetGroundTrace()');
   const span=d=>[{x:x-d,y,id:1},{x:x+d,y,id:2}];
   await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:span(30)});
   for(const d of [40,47,53]){await call('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:span(d)});await delay(54);}
   await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await until('__g02live.status().zoom>'+move.status.zoom,30);
   const interim=await ev('__g02live.status()');
   await until('__g02live.status().stats.calls>0 && '+(transfer==='quiet'?'__g02live.status().stats.worker.deferred>0':'__g02live.status().stats.worker.stale>0')+' && !__g02live.status().stats.worker.busy && __g02live.status().stats.worker.pending===0',95);
   await delay(300);
   const zoom=await ev('__g02live.status()');
   const trace=await ev('__g02live.readGroundTrace()');
   await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:13}]});
   for(const p of [[12,7],[24,14],[36,21]]){
    await call('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+p[0],y:y+p[1],id:13}]});await delay(65);
   }
   await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   const drag=await ev('__g02live.status()'),events=await ev('__g02live.events()');
   assert(events.some(e=>e.type==='pointerdown'&&e.trusted));
   assert.equal(drag.world.minute,save.minute);
   controls={interim,zoom,drag,events,trace};
  }
  entries.push({seed:save.worldSeed,variant,move,settled,ms,bootTrace,hash,coreHash,controls});
  await fs.writeFile('results/'+file+'-progress.json',JSON.stringify(entries,null,2)+'\n');
  console.log(save.worldSeed,variant,move.ms,move.status.stats.calls,settled.stats.calls,settled.stats.worker,controls?.zoom.stats.worker?.stale);
 }
}
assert.equal(errors.length,0,JSON.stringify(errors));assert.equal(failedResponses.length,0,JSON.stringify(failedResponses));
const version=await fetch(dbg+'/json/version').then(r=>r.json());
await fs.writeFile('results/'+file+'-local.json',JSON.stringify({productCommit:process.env.PRODUCT_COMMIT,coreCommit:'bd272a4021204c6e47f418e84a9fd26f5c252342',browser:version.Browser,errors,failedResponses,entries},null,2)+'\n');
}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
