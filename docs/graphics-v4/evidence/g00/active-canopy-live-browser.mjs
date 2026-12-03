import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const rounds=process.argv.slice(2).length?process.argv.slice(2).map(Number):[100,40,100];
const duration=Number(process.env.DRAW_WINDOW_MS||30000);
const host=process.env.LIFELENS_FIXTURE_ORIGIN||'http://127.0.0.1:8892';
await fs.mkdir('results',{recursive:true});
const seed=process.env.CORE_SEED||'2';
const fixture=JSON.parse(await fs.readFile('fixture-'+seed+'.json','utf8'));
const saveSource=(rq)=>`new Promise((ok,bad)=>{
 const q=indexedDB.open('LifeLensContinuingWorld',1);
 q.onupgradeneeded=()=>q.result.createObjectStore('checkpoints',{keyPath:'key'});
 q.onerror=()=>bad(q.error);q.onsuccess=()=>{const db=q.result;const tx=db.transaction('checkpoints',${rq?'\'readwrite\'':'\'readonly\''});
 const s=tx.objectStore('checkpoints');const req=${rq?'s.put('+JSON.stringify(rq)+')':'s.get("active-world")'};
 let result;
 req.onsuccess=()=>{const x=req.result;result=${rq?'x':'x?{seed:x.worldSeed,minute:x.minute,b64:x.snapshotBase64.length}:null'};};
 tx.oncomplete=()=>{db.close();ok(result);};tx.onerror=()=>{db.close();bad(tx.error);};};
})`;
function instrument(delay){
 const page=globalThis;
 const probe=page.__drawCadence={delay,registrations:[],calls:[],frames:[],rafs:[],longtasks:[],active:false};
 let current=null;
 const originalTimer=page.setInterval.bind(page);
 page.setInterval=(fn,ms,...args)=>{
   if(typeof fn!=='function')return originalTimer(fn,ms,...args);
   const source=String(fn);
   const kind=(ms===100&&source.includes('simulationSpeed'))?'presentation':(ms===500&&/\brefresh\(/.test(source))?'refresh':(ms===125&&/\btick\(/.test(source))?'tick':null;
   if(!kind)return originalTimer(fn,ms,...args);
   const interval=kind==='presentation'?delay:ms;
   probe.registrations.push({kind,ms,interval,source});
   return originalTimer(function(...a){
     const start=performance.now(),prev=current;current=kind;
     try{return Reflect.apply(fn,this,a);}
     finally{current=prev;if(probe.active)probe.calls.push({kind,start,elapsed:performance.now()-start});}
   },interval,...args);
 };
 const Canvas=CanvasRenderingContext2D.prototype;
 const clear=Canvas.clearRect;
 Canvas.clearRect=function(...args){
   if(probe.active && this.canvas.id==='worldCanvas' && args[0]===0 && args[1]===0 && args[2]===this.canvas.width && args[3]===this.canvas.height){
      probe.frames.push({at:performance.now(),kind:current??'other',size:[this.canvas.width,this.canvas.height]});
   }
   return Reflect.apply(clear,this,args);
 };
 const raf=stamp=>{if(probe.active)probe.rafs.push(stamp);requestAnimationFrame(raf);};
 requestAnimationFrame(raf);
 if(PerformanceObserver.supportedEntryTypes.includes('longtask')){
  new PerformanceObserver((l)=>{if(probe.active)for(const x of l.getEntries())probe.longtasks.push({at:x.startTime,ms:x.duration});}).observe({entryTypes:['longtask']});
 }
}
const roundResults=[];
for(let round=0;round<rounds.length;round++){
 const delay=rounds[round];
 assert([100,40,33,25].includes(delay));
 const profile=await fs.mkdtemp('/tmp/lifelens-cadence-');
 const chrome=spawn(process.env.CHROME_BIN||'chromium',['--headless=new','--no-sandbox','--disable-gpu','--no-first-run','--disable-dev-shm-usage','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
 let ws;
 const errors=[];
 const failed=[];
 try{
  let port;for(let i=0;i<100&&!port;i++){try{port=Number((await fs.readFile(profile+'/DevToolsActivePort','utf8')).split('\n')[0]);}catch{}if(!port)await sleep(100);}
  assert(port,'no CDP port');
  const base='http://127.0.0.1:'+port;
  const pages=await fetch(base+'/json/list').then(r=>r.json());
  const version=await fetch(base+'/json/version').then(r=>r.json());
  ws=new WebSocket(pages.find(x=>x.type==='page').webSocketDebuggerUrl);
  await new Promise((ok,bad)=>{ws.onopen=ok;ws.onerror=bad;});
  let id=0;const bag=new Map();
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=bag.get(m.id);if(p){bag.delete(m.id);clearTimeout(p.t);m.error?p.bad(Error(JSON.stringify(m.error))):p.ok(m.result);}}
   if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text);
   if(m.method==='Network.responseReceived'&&m.params.response.status>=400)failed.push([m.params.response.status,m.params.response.url]);};
  const call=(method,params={})=>new Promise((ok,bad)=>{const n=++id;bag.set(n,{ok,bad,t:setTimeout(()=>{bag.delete(n);bad(Error(method+' timeout'));},22000)});ws.send(JSON.stringify({id:n,method,params}));});
  const ev=async expression=>{const x=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(x.exceptionDetails)throw Error(x.exceptionDetails.exception?.description??x.exceptionDetails.text);return x.result.value;};
  const wait=async (expr,n=200)=>{for(let i=0;i<n;i++){try{const x=await ev(expr);if(x)return x;}catch{}await sleep(150);}throw Error('failed ready: '+expr+' // '+JSON.stringify(await ev('({url:location.href,status:document.querySelector("#status")?.textContent,body:document.body?.innerText.slice(0,500)})')));};
  await call('Runtime.enable');await call('Page.enable');await call('Network.enable');
  await call('Emulation.setDeviceMetricsOverride',{width:412,height:915,deviceScaleFactor:1,mobile:true});
  await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
  await call('Page.navigate',{url:host+'/ready.html'});
  await wait('location.pathname==="/ready.html"&&document.readyState==="complete"');
  assert.equal(await ev(saveSource(fixture.save)),'active-world');
  assert.deepEqual(await ev(saveSource()),{seed,minute:fixture.save.minute,b64:fixture.save.snapshotBase64.length});
  await call('Page.addScriptToEvaluateOnNewDocument',{source:`(${instrument.toString()})(${delay});`});
  await call('Page.navigate',{url:host+'/lifelens-ue/?view=2.5d'});
  await wait('document.querySelector("#status.ready")&&document.querySelector("#livingOverlay")?.textContent.includes("인구 4")&&document.querySelector("#worldCanvas")?.width===412');
  await sleep(4000);
  const registrations=await ev('window.__drawCadence.registrations');
  for(const k of ['presentation','refresh','tick'])assert.equal(registrations.filter(x=>x.kind===k).length,1,JSON.stringify(registrations));
  const begin=await ev(`({visibility:document.visibilityState,font:document.querySelector('#timeLabel')?.textContent,terrain:document.querySelector('#biomeLabel')?.textContent,url:location.href})`);
  assert.equal(begin.visibility,'visible');
  const atSave=await ev(saveSource());
  const path=[];
  const pos=()=>ev('window.__canopyView');
  const toc=()=>ev('window.__canopyCtr');
  async function mark(label){
    const view=await pos(),before=await toc();
    const start=await ev('performance.now()');
    await sleep(4000);
    const end=await ev('performance.now()');
    const after=await toc();
    const diff=await ev('window.__drawCadence.calls');
    const present=diff.filter(x=>x.kind==='presentation'&&x.start>=start&&x.start<=end).map(x=>x.elapsed).sort((a,b)=>a-b);
    path.push({label,view,seconds:(end-start)/1000,hit:after.hit-before.hit,miss:after.miss-before.miss,evict:after.evict-before.evict,peak:after.peak,presentCalls:present.length,presentP95:present[Math.ceil(.95*present.length)-1]??null});
  }
  async function tap(expr){
    const rect=await ev('(()=>{const e='+expr+';if(!e)return null;const r=e.getBoundingClientRect();return [r.left,r.top,r.width,r.height];})()');
    assert(rect);
    await touch(rect[0]+rect[2]/2,rect[1]+rect[3]/2);
  }
  async function touch(x,y){
   await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
   await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }
  async function move(dx,dy){
   const v=await pos();
   await tap('document.querySelector(".earth-topbar-actions button")');
   await wait('document.querySelector(".illustrated-map-stage canvas")?.width>100');
   const rect=await ev('(()=>{const r=document.querySelector(".illustrated-map-stage canvas").getBoundingClientRect();return [r.left,r.top,r.width,r.height]})()');
   const tile=Math.max(.1,Math.min((rect[2]-32)/v.spanX,(rect[3]-32)/v.spanY));
   const x=rect[0]+rect[2]/2+dx*tile,y=rect[1]+rect[3]/2+dy*tile;
   assert(await ev('document.elementFromPoint('+x+','+y+')?.tagName==="CANVAS"'));
   await touch(x,y);
   await wait('!document.querySelector(".illustrated-map-stage")&&window.__canopyView?.x==='+String(v.x+dx)+'&&window.__canopyView?.y==='+String(v.y+dy)+'&&window.__canopyView?.tx==='+String(v.x+dx)+'&&window.__canopyView?.ty==='+String(v.y+dy));
  }
  const canopyBefore=await toc();
  let started=await ev('(()=>{const x=window.__drawCadence;x.start=performance.now();x.active=true;return x.start;})()');
  await mark('start');
  await move(2,0);await mark('east two');
  await move(0,2);await mark('south two');
  await move(-2,-2);await mark('return');
  const sustainMs=Number(process.env.SUSTAIN_MS||0);
  if(sustainMs>0){
    started=await ev('(()=>{const x=window.__drawCadence;x.calls=[];x.frames=[];x.rafs=[];x.longtasks=[];x.start=performance.now();return x.start;})()');
    const segmentPath='profile-results/segment-'+seed+'-'+delay+'.jsonl';
    let elapsed=0;
    while(elapsed<sustainMs){
      await sleep(Math.min(15000,sustainMs-elapsed));
      const partial=await ev('(()=>{const x=window.__drawCadence;return {elapsed:performance.now()-x.start,draws:x.frames.length,raf:x.rafs.length,longTasks:x.longtasks.length,window:window.__canopyView,canopy:window.__canopyCtr};})()');
      partial.save=await ev(saveSource());
      elapsed=partial.elapsed;
      await fs.appendFile(segmentPath,JSON.stringify(partial)+'\n');
      console.log('G00_CANOPY_SEGMENT '+JSON.stringify(partial));
    }
  }
  const raw=await ev('(()=>{const x=window.__drawCadence;x.stop=performance.now();x.active=false;return x;})()');
  assert.equal(raw.start,started);
  if(sustainMs>0)assert(raw.stop-raw.start>=sustainMs);
  const canopyAfter=await toc(),endSave=await ev(saveSource());
  assert.equal(atSave.seed,seed);assert.equal(endSave.seed,seed);assert(endSave.minute>atSave.minute);
  assert(raw.frames.length>0&&raw.rafs.length>0);
  assert.equal(errors.length,0,JSON.stringify(errors));assert.equal(failed.length,0,JSON.stringify(failed));
  const end=await ev(`({visibility:document.visibilityState,font:document.querySelector('#timeLabel')?.textContent,terrain:document.querySelector('#biomeLabel')?.textContent})`);
  assert.equal(end.visibility,'visible');
  const elapsed=(raw.stop-raw.start)/1000;
  const pct=(a,f)=>{const b=[...a].sort((x,y)=>x-y);return +(b[Math.max(0,Math.ceil(b.length*f)-1)]??0).toFixed(3);};
  const deltas=a=>a.slice(1).map((x,i)=>x-a[i]);
  const stat=a=>({n:a.length,p50:pct(a,.5),p95:pct(a,.95),max:pct(a,1)});
  const fields=['presentation','refresh','tick','other'];
  const frameReasons=Object.fromEntries(fields.map(k=>[k,raw.frames.filter(x=>x.kind===k).length]));
  const callStat=Object.fromEntries(fields.map(k=>{const a=raw.calls.filter(x=>x.kind===k);return [k,{interval:stat(deltas(a.map(x=>x.start))),duration:stat(a.map(x=>x.elapsed))}];}));
  const uniqueSize=[...new Set(raw.frames.map(x=>x.size.join('x')))];assert.equal(uniqueSize.length,1);
  const s={path,seed,limit:Number(process.env.CAP_LIMIT),canopyBefore,canopyAfter,round:round+1,delay,duration:elapsed,browser:version.Browser,originFixtureSha256:fixture.sha256,begin,end,atSave,endSave,canvasSize:uniqueSize[0],rafPerSec:+(raw.rafs.length/elapsed).toFixed(3),drawsPerSec:+(raw.frames.length/elapsed).toFixed(3),
    rafInterval:stat(deltas(raw.rafs)),drawInterval:stat(deltas(raw.frames.map(x=>x.at))),frameReasons,callStat,
    longtasks:{count:raw.longtasks.length,totalMs:raw.longtasks.reduce((n,x)=>n+x.ms,0)},registrations,errors,failed};
  console.log(JSON.stringify(s));roundResults.push(s);
 }finally{ws?.close();chrome.kill();}
}
await fs.writeFile('profile-results/active-live-'+seed+'-'+rounds[0]+(process.env.SUSTAIN_MS?'-sustained':'')+'.json',JSON.stringify({results:roundResults},null,2)+'\n');
