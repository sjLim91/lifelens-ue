import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const profile=await fs.mkdtemp('/tmp/ll-g01-gesture-');
const port=9402, base='http://127.0.0.1:8924';
const chrome=spawn(process.env.CHROME_BIN||'chromium',['--headless=new','--no-sandbox','--disable-gpu','--no-first-run','--remote-debugging-port='+port,'--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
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
await call('Emulation.setDeviceMetricsOverride',{width:412,height:915,deviceScaleFactor:2,mobile:true});
await call('Page.addScriptToEvaluateOnNewDocument',{source:`
 if(location.search.includes('g02QAworker=blocked')){
   const ActualWorker=window.Worker;
   window.Worker=class extends ActualWorker{
     constructor(url,options){
       if(String(url).includes('field-g02-raster.worker'))throw new Error('QA: field Worker unavailable');
       super(url,options);
     }
   }
 }
`});
const hash=data=>createHash('sha256').update(Buffer.from(data.split(',')[1],'base64')).digest('hex');
const opt='&terrain=adaptive-g02&g02pan=chunks&g02flora=cache';
const yes=opt+'&g02raster=worker&g02debounce=1';
const entries=[];
for(const save of records) {
  const baselines={};
  for(const [kind,root,flags] of [
    ['pristine','http://127.0.0.1:8924',''],
    ['default','http://127.0.0.1:8925','&g02pan=chunks&g02raster=worker&g02bitmap=1&g02debounce=1&g02flora=cache'],
    ['sync','http://127.0.0.1:8925',opt],
    ['worker','http://127.0.0.1:8925',yes],
    ['bitmap','http://127.0.0.1:8925',yes+'&g02bitmap=1'],
    ['fallback','http://127.0.0.1:8925',yes+'&g02QAworker=blocked'],
  ]){
    await call('Page.navigate',{url:root+'/gesture-setup.html'});
    await until("location.pathname==='/gesture-setup.html' && document.readyState==='complete'");
    await ev(`new Promise((resolve,reject)=>{
      const req=indexedDB.open('LifeLensContinuingWorld',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('checkpoints',{keyPath:'key'});
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>{const tx=req.result.transaction('checkpoints','readwrite');
        tx.objectStore('checkpoints').put(${JSON.stringify(save)});
        tx.oncomplete=()=>{req.result.close();resolve(true)};tx.onerror=()=>reject(tx.error);};
    })`);
    await call('Page.navigate',{url:root+'/?view=field&g04probe=1'+flags});
    await until('window.__g04ContactProbe?.status().ready&&window.__g04ContactProbe.status().world.worldSeed==='+JSON.stringify(save.worldSeed));
    const boot=await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.status()`);
    assert.equal(boot.world.minute,save.minute);
    assert.equal(boot.mode,'field-canvas');
    const coreHash=createHash('sha256').update(await ev('__g04ContactProbe.sampleCore()')).digest('hex');
    baselines[kind]={};
    for(const [label,z] of [['wide',.88],['mid',2.3],['close',3.6]]){
      const [w,h]=boot.buffer,tile=Math.max(16,Math.min(w*.49,h*.35)*z);
      const px=Math.round((save.u-.5)*tile)/tile*8,pz=Math.round((save.v-.5)*tile*.77)/(tile*.77)*8;
      await ev(`__g04ContactProbe.pose(${z},${px},${pz})`);
      await until('(()=>{const f=__g04ContactProbe.sprites();return f&&f.items.length>0&&f.items.every(x=>x[6]);})()',100);
      if(kind==='worker'||kind==='bitmap'){
        await delay(320);
        const ref=baselines.sync[label].ground;
        let settled=false;
        for(let i=0;i<55;i++){
          const x=await ev('__g04ContactProbe.workerInfo()');
          if(x&&!x.unavailable&&x.applied>0&&!x.busy&&x.pending===0&&x.ready===0){
            if(hash(await ev('__g04ContactProbe.mappedGround()'))===ref){settled=true;break;}
          }
          await delay(90);
        }
        assert(settled,'expected same settled ground '+save.label+' '+kind+' '+label);
      }else if(kind==='fallback'){
        await until('__g04ContactProbe.workerInfo()?.unavailable===true',45);
      }
      await until('__g04ContactProbe.allAtlasReady()',80);
      await ev(`__g04ContactProbe.pose(${z},${px},${pz})`);
      const ground=hash(await ev('__g04ContactProbe.mappedGround()'));
      const rendered=await ev('__g04ContactProbe.canvasImage()');
      const image=hash(rendered);
      const markers=await ev('__g04ContactProbe.markerProof()');
      if(save.label==='valley'&&label==='wide')await fs.writeFile('results/g02-review-valley-'+kind+'.png',Buffer.from(rendered.split(',')[1],'base64'));
      const footprints=await ev('__g04ContactProbe.sprites().items.map(i=>i.slice(0,8))');
      const worker=await ev('__g04ContactProbe.workerInfo()');
      const picks=await ev(`(()=>{
        const r=__g04ContactProbe.status().canvas,rows=[];
        for(let j=1;j<10;j++)for(let i=1;i<8;i++)
          rows.push(__g04ContactProbe.read(r.left+(i/8)*r.width,r.top+(j/10)*r.height));
        return rows;
      })()`);
      const section=await ev(`__g04ContactProbe.crossSection(${save.x},${save.y},${save.u},${save.v})`);
      assert(section?.rows.length>=12);
      assert.equal(await ev('__g04ContactProbe.status().world.minute'),save.minute);
      if(kind==='pristine'||kind==='default'||kind==='sync')assert.equal(worker,null);
      if(kind==='bitmap')assert(worker&&worker.bitmaps>0);
      if(kind==='fallback')assert(worker&&worker.unavailable&&worker.applied===0);
      const compare=kind==='default'||kind==='fallback'?'pristine':kind==='worker'||kind==='bitmap'?'sync':null;
      const x={coreHash,ground,image,picks,footprints,markers};
      if(compare){
        const old=baselines[compare][label];
        assert.equal(ground,old.ground,save.label+' '+kind+' '+label+' ground');
        assert.equal(coreHash,old.coreHash);
        assert.deepEqual(picks,old.picks,save.label+' '+kind+' '+label+' picks');
        assert.deepEqual(footprints,old.footprints,save.label+' '+kind+' '+label+' scenic anchors');
        assert.deepEqual(markers,old.markers,save.label+' '+kind+' '+label+' actor anchors');
        assert.equal(image,old.image,save.label+' '+kind+' '+label+' canvas');
      }
      baselines[kind][label]=x;
      const maxPx=Math.max(...section.rows.filter(r=>r[6]).map(r=>Math.abs(r[2]-r[3])*tile*1.30));
      if(save.label==='ridge'&&kind==='sync'&&label==='close')assert(maxPx<.001);
      entries.push({scene:save.label,seed:save.worldSeed,kind,label,compare,ground,image,picks:picks.filter(Boolean).length,scenery:footprints.length,maxPx,worker});
      await fs.writeFile('results/g02-review-source-parity-progress.json',JSON.stringify(entries,null,2)+'\n');
      console.log(save.label,kind,label,compare??'',maxPx.toFixed(2));
    }
  }
}
assert.equal(errors.length,0,JSON.stringify(errors));
assert.equal(failedResponses.length,0,JSON.stringify(failedResponses));
const version=await fetch(dbg+'/json/version').then(r=>r.json());
await fs.writeFile('results/g02-review-source-parity-local.json',JSON.stringify({productCommit:process.env.PRODUCT_COMMIT,coreCommit:'bd272a4021204c6e47f418e84a9fd26f5c252342',browser:version.Browser,errors,failedResponses,entries},null,2)+'\n');
}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
