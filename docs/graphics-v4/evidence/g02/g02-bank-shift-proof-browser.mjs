import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const profile=await fs.mkdtemp('/tmp/ll-g01-gesture-');
const port=9402, base='http://127.0.0.1:8924';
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
const entries=[];
for(const save of records.filter(r=>['2','12345','8'].includes(r.worldSeed))){
 const screens=[[412,915,2,true]];
 for(const screen of screens){
 const [width,height,dpr,mobile]=screen;
 await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:dpr,mobile});
 await call('Emulation.setTouchEmulationEnabled',{enabled:mobile,maxTouchPoints:2});
 const cases=['base','worker'];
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
  const mode='&terrain=adaptive-g02&g02pan=chunks&g02raster=worker&g02debounce=1&g02flora=cache'+(variant==='worker'?'&g02substrate=4':'');
  await call('Page.navigate',{url:base+'/?view=field&g02probe=1'+mode});
  await until('window.__g02live?.status().ready && window.__g02live.status().world.worldSeed==='+JSON.stringify(save.worldSeed));
  if(variant==='worker'||variant==='base')await ev('window.__g02WorkerDelay=0;__g02live.resetGroundTrace()');
  const move=await ev(`(()=>{const t=performance.now();__g02live.reset(${save.x},${save.y});return {ms:performance.now()-t,status:__g02live.status()};})()`);
  const coreHash=createHash('sha256').update(await ev('__g02live.sampleCore()')).digest('hex');
  assert.equal(move.status.centerX,save.x);assert.equal(move.status.centerY,save.y);
  assert.equal(move.status.world.minute,save.minute);
  assert.equal(move.status.mode,'field-canvas');
  const captured={};
  for(const step of [0,1]){
    await ev(`__g02live.reset(${save.x+step},${save.y})`);
    const at=await ev('__g02live.status()');
    assert.equal(at.centerX,save.x+step);assert.equal(at.centerY,save.y);
    const coreAt=createHash('sha256').update(await ev('__g02live.sampleCore()')).digest('hex');
    for(const [key,z] of [['wide',.88],['mid',2.3],['close',3.6]]){
      const scale=Math.min(at.buffer[0]*.49,at.buffer[1]*.35);
      const fixedEvenTile=2*Math.floor(z*scale/2);
      await ev(`__g02live.testPose(${fixedEvenTile/scale},${4-8*step},0)`);
      await delay(200);
      await until('!__g02live.status().stats.worker.busy && __g02live.status().stats.worker.pending===0 && __g02live.status().stats.worker.ready===0',75);
      await delay(100);
      const status=await ev('__g02live.status()');
      assert.equal(status.world.minute,save.minute);
      const start=performance.now();
      const rows=await ev('__g02live.bankPixels(8,3)');
      assert(rows.length>300);
      const measurements={};
      const fieldKeys=['width','height'];
      const token=step+'-'+key;
      if(tracked.base){
        const prior=tracked.base[token];
        assert.equal(prior.coreAt,coreAt);
        assert.deepEqual(prior.status.buffer,status.buffer);
        assert.equal(prior.rows.length,rows.length);
        for(let i=0;i<rows.length;i++){
          const a=prior.rows[i],b=rows[i];
          for(let k=0;k<5;k++)assert.equal(a[k],b[k],token+': ground pick or protected area drift');
          const kind=b[4],rgb=b.slice(5),old=a.slice(5);
          const d=Math.max(...rgb.map((c,i)=>Math.abs(c-old[i])));
          const bucket=measurements[kind]??={total:0,changed:0,over4:0,maxChannel:0};
          bucket.total++;if(d>0)bucket.changed++;if(d>4)bucket.over4++;bucket.maxChannel=Math.max(bucket.maxChannel,d);
        }
        for(const kind of ['wet-core','wet-inbound','wet-rim','untouched-tile','missing-ring']){
          if(measurements[kind])assert.equal(measurements[kind].changed,0,`${save.worldSeed} ${token}: ${kind} ${JSON.stringify(measurements[kind])}`);
        }
      }
      const img=await call('Page.captureScreenshot',{format:'jpeg',quality:88});
      await fs.writeFile(`results/g02-bank-shift-image-${save.worldSeed}-${variant}-${token}.jpg`,Buffer.from(img.data,'base64'));
      captured[token]={coreAt,status,rows,measurements,ms:performance.now()-start};
    }
  }
  const overlap={};
  if(tracked.base){
    for(const key of ['wide','mid','close']){
      const make=m=>new Map(m.rows.map(r=>[r[0]+':'+r[1],r]));
      const a=make(tracked.base['0-'+key]),aAfter=make(tracked.base['1-'+key]),b=make(captured['0-'+key]),bAfter=make(captured['1-'+key]);
      const q={shared:0, excluded:0, relit:0, mismatches:0, maxDelta:0};
      for(const [pos,old] of a){
        const p=aAfter.get(pos),x=b.get(pos),y=bAfter.get(pos);
        if(!p||!x||!y||old[4]!==p[4]||Math.abs(old[2]-p[2])+Math.abs(old[3]-p[3])>1e-7){q.excluded++;continue;}
        const d=Math.max(...[5,6,7].map(i=>Math.abs((x[i]-old[i])-(y[i]-p[i]))));
        if([5,6,7].some(i=>x[i]!==old[i]||y[i]!==p[i]))q.relit++;
        q.shared++;q.maxDelta=Math.max(q.maxDelta,d);if(d>1)q.mismatches++;
      }
      assert(q.shared>1000,JSON.stringify({seed:save.worldSeed,key,q}));
      overlap[key]=q;
    }
  }
  tracked[variant]=captured;
  entries.push({seed:save.worldSeed,variant,coreHash,overlap,poses:Object.fromEntries(Object.entries(captured).map(([k,v])=>[k,{samples:v.rows.length,coreAt:v.coreAt,zoom:v.status.zoom,center:[v.status.centerX,v.status.centerY],measurements:v.measurements}]))});
  console.log(save.worldSeed,variant,JSON.stringify(Object.fromEntries(Object.entries(captured).map(([k,v])=>[k,v.measurements]))));
  await fs.writeFile('results/g02-bank-shift-proof-progress.json',JSON.stringify(entries,null,2)+'\n');
 }
 }
}
assert.equal(errors.length,0,JSON.stringify(errors));assert.equal(failedResponses.length,0,JSON.stringify(failedResponses));
const version=await fetch(dbg+'/json/version').then(r=>r.json());
await fs.writeFile('results/g02-bank-shift-proof-local.json',JSON.stringify({productCommit:process.env.PRODUCT_COMMIT,coreCommit:'bd272a4021204c6e47f418e84a9fd26f5c252342',browser:version.Browser,errors,failedResponses,entries},null,2)+'\n');
}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
