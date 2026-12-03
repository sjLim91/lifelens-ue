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
const records=JSON.parse(await fs.readFile('results/g02-directional-relief-saves-local.json','utf8'));
const entries=[];
await call('Emulation.setDeviceMetricsOverride',{width:412,height:915,deviceScaleFactor:2,mobile:true});
for(const save of records){
 const tracked={};
 for(const variant of ['base','worker']){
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
  const suffix='&terrain=adaptive-g02&g02pan=chunks&g02flora=cache&g02raster=worker&g02debounce=1'+(variant==='worker'?'&g02bitmap=1':'');
  await call('Page.navigate',{url:base+'/?view=field&g04probe=1'+suffix});
  await until('window.__g04ContactProbe?.status().ready && window.__g04ContactProbe.status().world.worldSeed==='+JSON.stringify(save.worldSeed));
  const realm=await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.status()`);
  assert.equal(realm.mode,'field-canvas');assert.equal(realm.world.minute,save.minute);
  assert.equal(realm.centerX,save.x);assert.equal(realm.centerY,save.y);
  const coreHash=createHash('sha256').update(await ev('__g04ContactProbe.sampleCore()')).digest('hex');
  const metrics={};
  for(const [label,z] of [['wide',.88],['mid',2.3],['close',3.6]]){
    await ev(`__g04ContactProbe.pose(${z},${(save.u-.5)*8},${(save.v-.5)*8})`);
    await until('(()=>{const f=__g04ContactProbe.sprites();return f&&f.items.length>0&&f.items.every(x=>x[6]);})()',100);
    let settleMs=0;
    if(variant==='worker'){
      const t0=performance.now(),reference=tracked.base.metrics[label].groundHash;
      await delay(250); // let the 100 ms quiet-time queue submit jobs for this pose
      for(let i=0;i<65;i++){
        const worker=await ev('__g04ContactProbe.workerStats()');
        if(worker&&!worker.busy&&worker.pending===0&&worker.ready===0){
          const layer=await ev('__g04ContactProbe.mappedGround()');
          const sha=createHash('sha256').update(Buffer.from(layer.split(',')[1],'base64')).digest('hex');
          if(sha===reference){settleMs=performance.now()-t0;break;}
        }
        await delay(90);
      }
      assert(settleMs>0,save.label+':'+label+' worker did not reach expected bitmap');
      }else{
      await delay(350);
      await until('(()=>{const w=__g04ContactProbe.workerStats();return w&&w.applied>0&&!w.busy&&w.pending===0&&w.ready===0;})()',100);
    }
    const section=await ev(`__g04ContactProbe.crossSection(${save.x},${save.y},${save.u},${save.v})`);
    assert(section?.rows.length>=12);
    const detail=await ev('__g04ContactProbe.sprites()');
    assert.equal(detail.option,variant==='soft');assert.equal(detail.usedRamp,variant==='soft');
    const ground=await ev('__g04ContactProbe.mappedGround()');
    assert(ground.startsWith('data:image/png;base64,'));
    const groundHash=createHash('sha256').update(Buffer.from(ground.split(',')[1],'base64')).digest('hex');
    const corePicks=await ev(`(()=>{
      const r=__g04ContactProbe.status().canvas,rows=[];
      for(let j=1;j<10;j++)for(let i=1;i<8;i++)
        rows.push(__g04ContactProbe.read(r.left+(i/8)*r.width,r.top+(j/10)*r.height));
      return rows;
    })()`);
    assert(corePicks.filter(Boolean).length>25);
    const actors=detail.items.map(row=>row.slice(0,6));
    const xs=actors.reduce((a,row)=>(a[row[0]]=(a[row[0]]??0)+1,a),{});
    const transfer=await ev('__g04ContactProbe.workerStats()');
    assert(variant==='worker'?transfer.bitmaps>0:transfer.bitmaps===0);
    const samples=await ev('__g04ContactProbe.bankPixels(8,3)');
    assert(samples.length>1000);
    const counts=samples.reduce((a,row)=>(a[row[4]]=(a[row[4]]??0)+1,a),{});
    if(tracked.base){
      assert.equal(coreHash,tracked.base.coreHash);
      assert.equal(groundHash,tracked.base.metrics[label].groundHash);
      assert.deepEqual(corePicks,tracked.base.metrics[label].corePicks);
      assert.deepEqual(samples,tracked.base.metrics[label].samples);
      assert.deepEqual(actors,tracked.base.metrics[label].actors);
      const old=new Map(tracked.base.metrics[label].section.rows.map(r=>[r[0]+':'+r[1],r]));
      for(const r of section.rows){
        const baseRow=old.get(r[0]+':'+r[1]);
        if(baseRow)assert.equal(r[2],baseRow[2]);
      }
      assert(section.rows.filter(r=>r[6]&&old.get(r[0]+':'+r[1])?.[6]).length>=12);

    }
    const ip=await call('Page.captureScreenshot',{format:'png'});
    await fs.writeFile(`results/g02-projected-bitmap-safety-image-${save.worldSeed}-${variant}-${label}.png`,Buffer.from(ip.data,'base64'));
    const ms=[];
    const s=await ev('__g04ContactProbe.status()');assert.equal(s.world.minute,save.minute);
    metrics[label]={z,groundHash,actors,corePicks,section,samples,settleMs,transfer,sampleCounts:counts,counts:xs,shadowMs:ms,camera:[s.centerX,s.centerY,s.zoom,s.panX,s.panZ]};
  }
  tracked[variant]={coreHash,metrics};
  entries.push({label:save.label,seed:save.worldSeed,variant,coreHash,
    metrics:Object.fromEntries(Object.entries(metrics).map(([k,{actors,corePicks,samples,...v}])=>[k,{actors:actors.length,picks:corePicks.filter(Boolean).length,...v}]))});
  await fs.writeFile('results/g02-projected-bitmap-safety-progress.json',JSON.stringify(entries,null,2)+'\n');
  console.log(save.label,save.worldSeed,variant,Object.entries(metrics).map(([m,v])=>[m,v.counts]));
 }
}
assert.equal(errors.length,0,JSON.stringify(errors));
assert.equal(failedResponses.length,0,JSON.stringify(failedResponses));
const version=await fetch(dbg+'/json/version').then(r=>r.json());
await fs.writeFile('results/g02-projected-bitmap-safety-local.json',JSON.stringify({productCommit:process.env.PRODUCT_COMMIT,coreCommit:'bd272a4021204c6e47f418e84a9fd26f5c252342',browser:version.Browser,errors,failedResponses,entries},null,2)+'\n');
}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
