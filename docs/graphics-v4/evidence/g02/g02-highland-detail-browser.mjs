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
for(const save of records.filter(r=>r.worldSeed==='2')){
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
  const mode='&terrain=adaptive-g02&g02pan=chunks&g02raster=worker&g02debounce=1&g02flora=cache'+(variant==='worker'?'&g02substrate=3':'');
  await call('Page.navigate',{url:base+'/?view=field&g02probe=1'+mode});
  await until('window.__g02live?.status().ready && window.__g02live.status().world.worldSeed==='+JSON.stringify(save.worldSeed));
  if(variant==='worker'||variant==='base')await ev('window.__g02WorkerDelay=0;__g02live.resetGroundTrace()');
  const move=await ev(`(()=>{const t=performance.now();__g02live.reset(${save.x},${save.y});return {ms:performance.now()-t,status:__g02live.status()};})()`);
  assert.equal(move.status.centerX,save.x);assert.equal(move.status.centerY,save.y);
  const site=await ev(`(()=>{
    const raw=JSON.parse(__g02live.sampleCore());
    const positions=new Map(raw.map(c=>[c.x+':'+c.y,c]));
    const dry=c=>c?.waterKind==='None'&&!c.waterFootprintLinear&&!(Number(c.waterFootprintRadiusCells)>0)&&c.elevationSamples?.length===289;
    const near=raw.flatMap(c=>{
      if(!dry(c)||Math.abs(c.x-(${save.x}))>3||Math.abs(c.y-(${save.y}))>3)return [];
      let dryNeighbors=0;
      for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)if(dry(positions.get(c.x+i+':'+(c.y+j))))dryNeighbors++;
      if(dryNeighbors<4)return [];
      const central=[];
      for(let u=4;u<=12;u++)for(let v=4;v<=12;v++)central.push(c.elevationSamples[u*17+v]);
      const range=Math.max(...central)-Math.min(...central);
      return [{x:c.x,y:c.y,range,dryNeighbors,biome:c.biome,grass:c.grassCoverage01,rock:c.rockCoverage01}];
    });
    near.sort((a,b)=>b.range-a.range||a.x-b.x||a.y-b.y);
    return near[0]??null;
  })()`);
  if(site)await ev(`__g02live.reset(${site.x},${site.y})`);
  const coreHash=createHash('sha256').update(await ev('__g02live.sampleCore()')).digest('hex');
  assert.equal(move.status.world.minute,save.minute);
  assert.equal(move.status.mode,'field-canvas');
  const poses={};
  const capture=async (label)=>{
    await delay(180);
    if(variant==='worker'||variant==='base')await until('!__g02live.status().stats.worker.busy && __g02live.status().stats.worker.pending===0 && __g02live.status().stats.worker.ready===0',75);
    await delay(100);
    const status=await ev('__g02live.status()');
    const pairs=await ev('__g02live.pairs()');
    assert(pairs?.length>20);
    const a=await call('Page.captureScreenshot',{format:'jpeg',quality:92});
    const layer=await ev('__g02live.groundImage()');
    await fs.writeFile(`results/g02-highland-detail-image-${save.worldSeed}-${width}-${variant}-${label}.jpg`,Buffer.from(a.data,'base64'));
    assert.equal(status.world.minute,save.minute);
    poses[label]={status,pairs,layerHash:createHash('sha256').update(Buffer.from(layer.split(',')[1],'base64')).digest('hex')};
  };
  const zoom=async (expand)=>{
   const p=await ev(`(()=>{const r=document.querySelector('#worldCanvas').getBoundingClientRect();
   for(const u of [.51,.41,.61])for(const v of [.53,.47,.60]){
    const x=Math.round(r.left+r.width*u),y=Math.round(r.top+r.height*v);
    if(document.elementFromPoint(x-58,y)?.id==='worldCanvas'&&document.elementFromPoint(x+58,y)?.id==='worldCanvas'&&__g02live.read(x,y))return {x,y};
   }return null;})()`);
   assert(p);const {x,y}=p;
   if(!mobile){await call('Input.dispatchMouseEvent',{type:'mouseWheel',x,y,deltaX:0,deltaY:expand?-120:120});}
   else {
     const fingers=d=>[{x:x-d,y,id:91},{x:x+d,y,id:92}];
     await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:fingers(expand?30:53)});
     await delay(50);
     await call('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:fingers(expand?53:30)});
     await delay(50);
     await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   }
   await delay(100);
  };
  await capture('mid');
  for(let i=0;i<3;i++)await zoom(false);
  const wide=await ev('__g02live.status()'); assert(wide.zoom<poses.mid.status.zoom);
  await ev('__g02live.testPose(0.88,0,0)');
  await capture('wide');
  for(let i=0;i<6;i++)await zoom(true);
  const close=await ev('__g02live.status()');assert(close.zoom>wide.zoom);
  await ev('__g02live.testPose(3.6,0,0)');
  await capture('close');
  const events=await ev('__g02live.events()');
  assert(poses.wide.status.zoom<poses.mid.status.zoom && poses.close.status.zoom>poses.mid.status.zoom);
  assert(events.length>0 && events.every(e=>e.trusted));
  const compare=[];
  if(tracked.base){
   assert.equal(coreHash,tracked.base.coreHash);
   for(const k of Object.keys(poses)){
    const b=tracked.base.poses[k];
    const a=poses[k];
    const poseDelta=Math.max(...['zoom','panX','panZ','centerX','centerY'].map(k=>Math.abs(a.status[k]-b.status[k])));
    const bm=new Map(b.pairs.map(p=>[p.slice(0,2).join(),p]));
    const am=new Map(a.pairs.map(p=>[p.slice(0,2).join(),p]));
    let wet=0,wetMissingOrChanged=0,matched=0;
    const wetPair=p=>p[4]!=='None'||p[5]>0;
    for(const idx of new Set([...bm.keys(),...am.keys()])){
      const p=bm.get(idx),q=am.get(idx);
      if(p && q)matched++;
      if(!(p&&wetPair(p)||q&&wetPair(q)))continue;
      wet++;if(JSON.stringify(p)!==JSON.stringify(q))wetMissingOrChanged++;
    }
    assert.equal(poseDelta,0,'same sampled camera');
    compare.push({pose:k,poseDelta,wet,wetMissingOrChanged,matched,groundExact:a.layerHash===b.layerHash});
   }
  }
  tracked[variant]={poses,coreHash};
  entries.push({seed:save.worldSeed,screen,variant,site,coreHash,events:events.length,
    poses:Object.fromEntries(Object.entries(poses).map(([k,v])=>[k,{zoom:v.status.zoom,width:v.status.buffer[0],height:v.status.buffer[1],worker:v.status.stats.worker,layerHash:v.layerHash}])),compare});
   console.log(save.worldSeed,width,variant,JSON.stringify(compare));
   await fs.writeFile('results/g02-highland-detail-proof-progress.json',JSON.stringify(entries,null,2)+'\n');
 }
 }
}
assert.equal(errors.length,0,JSON.stringify(errors));assert.equal(failedResponses.length,0,JSON.stringify(failedResponses));
const version=await fetch(dbg+'/json/version').then(r=>r.json());
await fs.writeFile('results/g02-highland-detail-proof-local.json',JSON.stringify({productCommit:process.env.PRODUCT_COMMIT,coreCommit:'bd272a4021204c6e47f418e84a9fd26f5c252342',browser:version.Browser,errors,failedResponses,entries},null,2)+'\n');
}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
