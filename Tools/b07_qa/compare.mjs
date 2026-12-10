import fs from 'node:fs';import http from 'node:http';import {spawn} from 'node:child_process';import {once} from 'node:events';import assert from 'node:assert/strict';import path from 'node:path';import crypto from 'node:crypto';
const here=process.cwd(),duration=+(process.argv[2]||605),mode=process.argv[3]||'both';
const build=process.env.B07_BUILD_ROOT||process.cwd();
const dirs={baseline:build+'/baseline-review',candidate:build+'/candidate-review'};
const seed=JSON.parse(fs.readFileSync(process.env.B07_SNAPSHOT||here+'/snap-10080.json'));
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const metrics={width:412,height:915,deviceScaleFactor:2,mobile:true};
const mime={html:'text/html',js:'text/javascript',wasm:'application/wasm',svg:'image/svg+xml',css:'text/css',webp:'image/webp',png:'image/png',txt:'text/plain',json:'application/json'};
const run=async arm=>{
 const dir=dirs[arm]; const srv=http.createServer((req,res)=>{
  const u=new URL(req.url,'http://localhost').pathname;
  if(u==='/blank'){res.setHeader('Content-Type',mime.html);return res.end('<!doctype html>');}
  const rel=u.replace(/^\/lifelens-ue\/?/,'').replace(/^\//,'')||'index.html',p=path.resolve(dir,rel);
  if(!p.startsWith(dir+'/')||!fs.existsSync(p)||!fs.statSync(p).isFile()){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',mime[p.split('.').at(-1)]??'application/octet-stream');fs.createReadStream(p).pipe(res);
 });
 srv.listen(0,'127.0.0.1');await once(srv,'listening');
 const root='http://127.0.0.1:'+srv.address().port;
 const profile=fs.mkdtempSync(here+'/profile-');
 const ch=spawn(process.env.B07_CHROMIUM||'/tmp/chromium',['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-background-timer-throttling','--disable-renderer-backgrounding','--enable-precise-memory-info','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
 const error=[],samples=[];let ws,seq=0;const pending=new Map();
 const log=(key,data)=>{const msg=JSON.stringify({arm,key,wall:new Date().toISOString(),data});console.log(msg);fs.appendFileSync(here+'/partial.jsonl',msg+'\n');};
 try{
  let page;for(let i=0;i<140&&!page;i++){try{const p=Number(fs.readFileSync(profile+'/DevToolsActivePort','utf8').split('\n')[0]);page=(await fetch('http://127.0.0.1:'+p+'/json/list').then(r=>r.json())).find(x=>x.type==='page');}catch{}if(!page)await sleep(100);}
  if(!page)throw Error('missing page');
  ws=new WebSocket(page.webSocketDebuggerUrl);await once(ws,'open');
  ws.onmessage=({data})=>{const r=JSON.parse(data);if(pending.has(r.id)){const p=pending.get(r.id);pending.delete(r.id);clearTimeout(p.t);r.error?p.no(Error(r.error.message)):p.ok(r.result);}else if(r.method==='Runtime.exceptionThrown')error.push(r.params.exceptionDetails?.exception?.description??r.params.exceptionDetails?.text);else if(r.method==='Runtime.consoleAPICalled'&&r.params.type==='error')error.push(r.params.args?.map(x=>x.value??x.description).join(' '));};
  const call=(method,params={})=>new Promise((ok,no)=>{const id=++seq,t=setTimeout(()=>{pending.delete(id);no(Error(method+' timeout'));},18000);pending.set(id,{ok,no,t});ws.send(JSON.stringify({id,method,params}));});
  const ev=async(expression)=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value;};
  const until=async expr=>{for(let i=0;i<160;i++){try{const x=await ev(expr);if(x)return x;}catch{}await sleep(150);}throw Error('timed out '+expr);};
  await call('Runtime.enable');await call('Page.enable');await call('Emulation.setDeviceMetricsOverride',metrics);await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
  await call('Page.navigate',{url:root+'/blank'});await until("location.pathname==='/blank'");
  const obj={key:seed.key,schemaVersion:seed.schemaVersion,worldSeed:seed.worldSeed,minute:seed.minute,snapshotBase64:seed.snapshotBase64,earthOrigin:null,savedAtWallMs:Date.now()};
  await ev(`new Promise((ok,no)=>{const r=indexedDB.open('LifeLensContinuingWorld',1);r.onupgradeneeded=()=>r.result.createObjectStore('checkpoints',{keyPath:'key'});r.onerror=()=>no(r.error);r.onsuccess=()=>{const d=r.result;const t=d.transaction('checkpoints','readwrite');t.objectStore('checkpoints').put(${JSON.stringify(obj)});t.oncomplete=()=>{d.close();ok(true)};t.onerror=()=>no(t.error)}})`);
  await call('Page.addScriptToEvaluateOnNewDocument',{source:`
   window.P={p:0,hold:true,frame:[],draw:[],paint:0,badges:0,mark:0,t0:0,enabled:false,initial:[],labels:{}};
   const ordinary=window.setInterval;
   window.setInterval=function(fn,delay,...args){if(delay===125&&typeof fn==='function'){window.P.intercept=(window.P.intercept??0)+1;return ordinary.call(this,()=>{if(window.P.hold){window.P.blocked=(window.P.blocked??0)+1;return;}fn(...args)},delay);}return ordinary.call(this,fn,delay,...args);};
   const clear=CanvasRenderingContext2D.prototype.clearRect;
   const fill=CanvasRenderingContext2D.prototype.fillText;
   CanvasRenderingContext2D.prototype.clearRect=function(x,y,w,h){if(this.canvas.id==='worldCanvas'&&x===0&&y===0&&w===this.canvas.width&&h===this.canvas.height){window.P.paint++;if(window.P.enabled)window.P.draw.push(performance.now());}return clear.call(this,x,y,w,h);};
   CanvasRenderingContext2D.prototype.fillText=function(s,x,y,...args){if(this.canvas.id==='worldCanvas' && (s==='그루터기'||s==='새싹'||s==='그루터기·새싹')){window.P.badges++;window.P.labels[s]=[x,y];}return fill.call(this,s,x,y,...args);};
   function frame(now){if(P.enabled&&P.p)P.frame.push(now-P.p);P.p=now;requestAnimationFrame(frame);}requestAnimationFrame(frame);
   try{localStorage.setItem('lifelens.web.renderMode','field-canvas');}catch{}
  `});
  await call('Page.navigate',{url:root+'/lifelens-ue/?view=2.5d'});
  const status=await until(`document.querySelector('#status')?.textContent.includes('시뮬레이션 코어 연결됨')&&P.paint>=2&&!!document.querySelector('#worldCanvas')`);
  await sleep(700);
  const properties=()=>ev(`(()=>{const canvas=document.querySelector('#worldCanvas');const r=canvas.getBoundingClientRect();return {bounds:[r.x,r.y,r.width,r.height],pixels:[canvas.width,canvas.height],status:document.querySelector('#status')?.textContent,time:document.body.innerText.match(/\\d+일차\\s*·\\s*\\d{2}:\\d{2}/)?.[0],paints:P.paint,badges:P.badges,labels:P.labels,blocked:P.blocked,intercept:P.intercept,visibility:document.visibilityState,body:document.body.innerText.slice(0,130)}})()`);
  const before=await properties();assert(before.time?.includes('00:00'),'start timer not canonical '+JSON.stringify(before));
  const [x,y,w,h]=before.bounds;
  await until('!!window.__b07Review?.target');
  await ev('window.__b07Review.target(3.2)');
  await sleep(950);
  const focused=await properties();log('START',focused);
  const armed=await ev(`(()=>{const s=__b07Review.state();const n=s.civilization?.resources?.find(x=>x.id==='6552145183230806173');return {minute:s.world?.minute,seed:s.world?.worldSeed,camera:s.camera,speed:s.simulationSpeed,node:n&&{id:n.id,grid:[n.gridX,n.gridY],tree:n.trees?.[0]}};})()`);log('TARGET',armed);
  assert.equal(armed.minute,10080);assert.equal(armed.seed,'77');assert.equal(armed.camera?.zoom,3.2);assert.equal(armed.camera?.centerChunkX,25);assert.equal(armed.camera?.centerChunkY,32);assert.equal(armed.node?.tree?.remainingWood,4);assert.equal(armed.speed,0);
  if(arm==='candidate'&&!focused.badges)throw Error('candidate focused badge not drawn');
  const fingerprint=Object.fromEntries(['index.html','runtime/lifelens_core.wasm','runtime/lifelens_core.js'].map(f=>[f,sha(dir+'/'+f)]));log('build',fingerprint);
  if(!focused.time?.includes('00:00'))throw Error('camera altered canonical time');
  await ev(`(()=>{P.frame=[];P.draw=[];P.drawCost=[];P.t0=performance.now();P.initial=[P.paint,P.badges];P.enabled=true;P.manual=setInterval(()=>{const t=performance.now();window.__b07Review.draw();P.drawCost.push(performance.now()-t);},1000/12);return true;})()`);
  const wall=Date.now();
  do{
    await sleep(Math.min(15000,Math.max(0,duration*1000-(Date.now()-wall))));
    const tick=await ev(`(()=>({elapsedMs:performance.now()-P.t0,frames:P.frame.length,paints:P.paint-P.initial[0],badges:P.badges-P.initial[1],
      text:document.body.innerText.match(/\\d+일차\\s*·\\s*\\d{2}:\\d{2}/)?.[0],jsHeapBytes:performance.memory?.usedJSHeapSize??null}))()`);
    const heap=await call('Runtime.getHeapUsage');tick.heap=heap;
    samples.push(tick);log('SAMPLE',tick);
  }while(Date.now()-wall<duration*1000);
  const data=await ev(`(()=>{P.enabled=false;clearInterval(P.manual);return {drawCost:P.drawCost,durationMs:performance.now()-P.t0,frame:P.frame,draw:P.draw,
    paints:P.paint-P.initial[0],badges:P.badges-P.initial[1],finished:document.body.innerText.match(/\\d+일차\\s*·\\s*\\d{2}:\\d{2}/)?.[0]};})()`);
  const percentile=(a,q)=>a.length?[...a].sort((x,y)=>x-y)[Math.floor(q*(a.length-1))]:null;
  const p95=a=>percentile(a,.95);
  const drawn=data.draw.slice(1).map((v,i)=>v-data.draw[i]);
  const summary={metrics,durationMs:data.durationMs,focused,fingerprint,finished:data.finished,frameCount:data.frame.length,frameP50:percentile(data.frame,.5),frameP95:p95(data.frame),frameP99:percentile(data.frame,.99),drawCount:data.paints,canvasHz:data.paints*1000/data.durationMs,drawCadenceP95:p95(drawn),manualDrawCount:data.drawCost.length,manualDrawCostP95:p95(data.drawCost),badgeDrawCount:data.badges,errors:error,heapBefore:samples[0]?.heap,heapAfter:samples.at(-1)?.heap};
  fs.writeFileSync(here+'/'+arm+'-raw.json',JSON.stringify({summary,samples,raw:data}));
  log('END',summary);return summary;
 }finally{ws?.close();ch.kill('SIGTERM');await sleep(100);srv.close();}
};
for(const arm of(mode==='both'?['baseline','candidate']:mode==='reverse'?['candidate','baseline']:[mode])){
 await run(arm);
}

