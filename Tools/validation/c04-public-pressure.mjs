// C04 existing-contract validation only. No product source, customer data, clock, UI feature or IDB mutation patched.
import assert from 'node:assert/strict';import{spawn,execFileSync}from'node:child_process';import{createHash}from'node:crypto';import{createServer}from'node:http';import{mkdirSync,writeFileSync,mkdtempSync,readFileSync,realpathSync,rmSync,statSync}from'node:fs';import{extname,join,resolve,sep}from'node:path';import{tmpdir}from'node:os';import{setTimeout as delay}from'node:timers/promises';
const q=JSON.stringify,sha=b=>createHash('sha256').update(b).digest('hex'),core='cf17faf1c395ed17cd5982bad420ea00b87d6f78',pages='dfb6da15bebb6747deec80660c308d29117b2c74';const loader='d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642',wasm='7957b3cf2730314ed5bbbbd1ce993a866c1899260afbfaddd080f05353928236';
const fixture=readFileSync('input/last-good.bin');assert.equal(sha(fixture),'bedd2a17cca01be6e7aeeb7a1272873ae43f842403e14ad39980a26cea1b3642');const A={key:'active-world',schemaVersion:1,worldSeed:'777331',minute:1000095,snapshotBase64:fixture.toString('base64'),earthOrigin:null,savedAtWallMs:Date.now()-120000};assert.equal(fixture.readInt32LE(16),A.minute);mkdirSync('proof',{recursive:true});
async function startHost(config){
 const types={'.html':'text/html;charset=utf-8','.js':'text/javascript','.wasm':'application/wasm','.css':'text/css','.json':'application/json','.txt':'text/plain','.png':'image/png','.webp':'image/webp','.glb':'model/gltf-binary'};
 const server=createServer((req,res)=>{
  if(req.method!=='GET'){res.writeHead(405).end();return;}
  try{
   const u=new URL(req.url,'http://127.0.0.1');
   if(u.pathname==='/__c04_blank__'){res.writeHead(200,{'Content-Type':types['.html'],'Cache-Control':'no-store'}).end('<!doctype html><title>Synthetic C04</title>');return;}
   const lexical=resolve(config.dist,'.'+(u.pathname==='/'?'/index.html':decodeURIComponent(u.pathname)));
   if(!lexical.startsWith(config.dist+sep)){res.writeHead(403).end();return;}
   const p=realpathSync(lexical);
   if(!p.startsWith(config.dist+sep)||!statSync(p).isFile()){res.writeHead(403).end();return;}
   res.writeHead(200,{'Content-Type':types[extname(p)]??'application/octet-stream','Cache-Control':'no-store'}).end(readFileSync(p));
  }catch{res.writeHead(404).end();}
 });
 await new Promise((ok,bad)=>{server.once('error',bad);server.listen(0,'127.0.0.1',ok);});
 return {server,origin:'http://127.0.0.1:'+server.address().port,config};
}
function transport(child){
 const pending=new Map(), listeners=new Set();let id=0, buf=Buffer.alloc(0), error;
 const fail=e=>{if(error)return;error=e;for(const p of pending.values()){clearTimeout(p.t);p.no(e);}pending.clear();};
 child.once('error',fail);child.once('exit',()=>fail(Error('Chrome exited')));
 child.stderr.on('data',b=>{if(/no usable sandbox|remote debugging .* (?:not allowed|disabled|disallowed).*policy/i.test(String(b)))fail(Error('normal Chrome sandbox or pipe unavailable; no fallback'));});
 child.stdio[3].on('error',fail);child.stdio[4].on('error',fail);
 child.stdio[4].on('data',part=>{
  try{
   buf=Buffer.concat([buf,part]);assert(buf.length<16*1024*1024);
   for(let i;(i=buf.indexOf(0))>=0;){const p=buf.subarray(0,i);buf=buf.subarray(i+1);if(!p.length)continue;
    const m=JSON.parse(p.toString());if(!m.id){for(const h of listeners)h(m);continue;}
    const f=pending.get(m.id);if(!f)continue;pending.delete(m.id);clearTimeout(f.t);
    if(m.error)f.no(Error(m.error.message));else f.ok(m.result);
   }
  }catch(e){fail(e);}
 });
 const send=(method,params={},sessionId)=>error?Promise.reject(error):new Promise((ok,no)=>{
   const n=++id,t=setTimeout(()=>{pending.delete(n);no(Error('Chrome timeout: '+method));},15000);
   pending.set(n,{ok,no,t});
   child.stdio[3].write(q({id:n,method,params,...(sessionId?{sessionId}:{})})+'\0',e=>{if(e)fail(e);});
 });
 return {send,listeners};
}
async function until(fn,reason,ms=12000){
 const end=Date.now()+ms;do{const r=await fn();if(r)return r;await delay(90);}while(Date.now()<end);throw Error(reason);
}
function database(seed){
 return new Promise((ok,bad)=>{
  const o=indexedDB.open('LifeLensContinuingWorld',1);o.onerror=()=>bad(o.error);
  o.onupgradeneeded=()=>{if(!seed){o.transaction.abort();return;}o.result.createObjectStore('checkpoints',{keyPath:'key'});};
  o.onsuccess=()=>{const d=o.result,t=d.transaction('checkpoints',seed?'readwrite':'readonly'),s=t.objectStore('checkpoints');let record;
   if(seed){s.put(seed);record=seed;}else{const r=s.get('active-world');r.onsuccess=()=>record=r.result;}
   t.oncomplete=()=>{d.close();ok(record??null);};t.onabort=t.onerror=()=>{d.close();bad(t.error);};
  };
 });
}

function install(){
 const data={ticks:[],puts:[],errors:[]};window.qaCounts=data;
 const timer=window.setInterval;window.setInterval=function(cb,ms,...args){if(ms!==15000||typeof cb!=='function')return timer.call(this,cb,ms,...args);return timer.call(this,function(...x){data.ticks.push(performance.now());return cb.apply(this,x);},ms,...args);};
 const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(row,...args){const req=put.call(this,row,...args);if(this.name==='checkpoints'&&row?.key==='active-world'){const item={t:performance.now(),m:row.minute,len:row.snapshotBase64.length,state:'start'};data.puts.push(item);this.transaction.addEventListener('complete',()=>item.state='done',{once:true});this.transaction.addEventListener('abort',()=>item.state='abort',{once:true});}return req;};
 window.addEventListener('error',e=>data.errors.push(String(e.message)));window.addEventListener('unhandledrejection',e=>data.errors.push(String(e.reason)));
 // The only observer action: press the shipped pause button as soon as a live runtime enables it. No clock override.
 const observe=()=>{if(data.pauseClick!==undefined)return;const b=document.querySelector('button[title="일시정지"]');if(!b||b.disabled||!document.querySelector('.status-copy')?.textContent?.includes('연결됨'))return;data.pauseClick=performance.now();b.click();data.pauseMinuteString=document.querySelector('#timeLabel')?.textContent;observer.disconnect();};
 const observer=new MutationObserver(observe);observer.observe(document,{childList:true,subtree:true,attributes:true});observe();
}
function barrier(mode){return new Promise((resolve,reject)=>{const dbName=mode==='delayed'?'LifeLensContinuingWorld':'QAIndependentControl';const req=indexedDB.open(dbName,1);req.onupgradeneeded=()=>{if(dbName==='QAIndependentControl')req.result.createObjectStore('checkpoints',{keyPath:'key'});};req.onerror=()=>reject(req.error);req.onsuccess=()=>{const db=req.result,tx=db.transaction('checkpoints','readwrite'),st=tx.objectStore('checkpoints');let releasing=false,armed=false;let lookups=0;window.qaRelease=()=>{releasing=true;return lookups;};tx.oncomplete=()=>{window.qaReleased=true;db.close();};tx.onabort=()=>{window.qaBlockError=String(tx.error);db.close();};const turn=()=>{if(releasing)return;const g=st.getKey('QA-NONEXISTENT');g.onsuccess=()=>{lookups++;if(!armed){armed=true;resolve(true);}turn();};};turn();};});}
function readMemory(processes){
 const byType={};let pssAvailable=true;let visible=0;for(const p of processes){try{const status=readFileSync('/proc/'+p.id+'/status','utf8'),rss=Number(/^VmRSS:\s+(\d+)/m.exec(status)?.[1]);if(!Number.isFinite(rss))continue;let pss=null;try{pss=Number(/^Pss:\s+(\d+)/m.exec(readFileSync('/proc/'+p.id+'/smaps_rollup','utf8'))?.[1]);}catch{}if(pss===null||!Number.isFinite(pss))pssAvailable=false;const v=byType[p.type]??={n:0,rssKiB:0,pssKiB:0};v.n++;v.rssKiB+=rss;v.pssKiB+=pss??0;visible++;}catch{}}
 return{visible,byType,allRssKiB:Object.values(byType).reduce((s,x)=>s+x.rssKiB,0),allPssKiB:pssAvailable&&visible?Object.values(byType).reduce((s,x)=>s+x.pssKiB,0):null};
}
async function execute(mode,iteration){
 const dist=realpathSync('release'),entry=readFileSync(join(dist,'index.html'),'utf8').match(/<script[^>]*\ssrc="(?:\.\/|\/)?(assets\/index-[^"\/]+\.js)"/)?.[1];assert(entry);
 assert.equal(readFileSync(join(dist,'runtime/RUNTIME_COMMIT.txt'),'utf8').trim(),core);assert.equal(sha(readFileSync(join(dist,'runtime/lifelens_core.wasm'))),wasm);assert.equal(sha(readFileSync(join(dist,'runtime/lifelens_core.js'))),loader);
 const temp=mkdtempSync(join(tmpdir(),'c04-peak-')),server=await startHost({dist}),{origin}=server;let child;try{
 child=spawn('/usr/bin/google-chrome',['--headless=new','--no-first-run','--lang=en-US','--disable-background-networking','--remote-debugging-pipe','--user-data-dir='+join(temp,'profile'),'about:blank'],{stdio:['ignore','ignore','pipe','pipe','pipe'],env:{PATH:process.env.PATH,HOME:temp,TMPDIR:temp,LANG:'en_US.UTF-8'}});
 const pipe=transport(child),{send,listeners}=pipe;const sandboxTarget=await send('Target.createTarget',{url:'chrome://sandbox'}),sandboxSession=await send('Target.attachToTarget',{targetId:sandboxTarget.targetId,flatten:true});
 const sandbox=await until(async()=>{const t=await send('Runtime.evaluate',{expression:'document.body?.innerText??""',returnByValue:true},sandboxSession.sessionId);return t.result?.value?.includes('You are adequately sandboxed.')?t.result.value:null;},'sandbox verification missing');assert(/PID namespaces\s+Yes/i.test(sandbox)&&/Seccomp-BPF sandbox\s+Yes/i.test(sandbox));await send('Target.closeTarget',{targetId:sandboxTarget.targetId});const chrome=(await send('Browser.getVersion')).product;
 const {targetId}=await send('Target.createTarget',{url:'about:blank'}),{sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});const to=(s,a={})=>send(s,a,sessionId);const e=async(expr,awaitPromise=false)=>{const r=await to('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value;};let routeError;const route=ev=>{if(ev.sessionId!==sessionId||ev.method!=='Fetch.requestPaused')return;const {requestId,request}=ev.params;const allow=new URL(request.url).origin===origin;void to(allow?'Fetch.continueRequest':'Fetch.failRequest',{requestId,...(allow?{}:{errorReason:'BlockedByClient'})}).catch(err=>routeError=err);};listeners.add(route);
 await to('Page.enable');await to('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});await to('Network.enable');await to('Fetch.enable',{patterns:[{urlPattern:'http*'}]});const blank=origin+'/__c04_blank__';await to('Page.navigate',{url:blank});await until(()=>e('location.href==='+q(blank)+'&&document.readyState!=="loading"'),'blank ready');
 await e('('+database.toString()+')('+q(A)+').then(()=>true)',true);await to('Page.addScriptToEvaluateOnNewDocument',{source:'('+install.toString()+')()'});await to('Page.navigate',{url:origin+'/index.html?view=2.5d'});
 const pause=await until(()=>e('document.querySelector(\'button[title="일시정지"]\')?.getAttribute("aria-pressed")==="true"&&window.qaCounts?.pauseMinuteString'), 'normal product pause not observed',45000);
 // Warm up through first real normal automatic commit; anchoring later phases to actual same paused save.
 await until(()=>e('window.qaCounts?.puts.some(x=>x.state==="done")'),'paused automatic save never committed',40000);
 const fingerprint='('+database.toString()+')().then(async r=>{const b=Uint8Array.from(atob(r.snapshotBase64),c=>c.charCodeAt(0));return{seed:r.worldSeed,m:r.minute,n:b.length,sha:Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",b)),c=>c.toString(16).padStart(2,"0")).join("")};})';
 const pre=await e(fingerprint,true);const t0=await e('window.qaCounts.ticks.length'),p0=await e('window.qaCounts.puts.length');await e('('+barrier.toString()+')('+q(mode)+')',true);
 const clock=Date.now(),samples=[];const sample=async()=>{const [cp,heap]=await Promise.all([send('SystemInfo.getProcessInfo'),to('Runtime.getHeapUsage')]);samples.push({elapsedMs:Date.now()-clock,heap,linux:readMemory(cp.processInfo)});};
 // Three *real* scheduled calls. Never shorten or manually call the 15-second callback.
 while(await e('window.qaCounts.ticks.length')<t0+3){assert(Date.now()-clock<65000,'real timer stalled');await sample();await delay(425);}
 await delay(500);await sample();const during=await e('({ticks:window.qaCounts.ticks.slice('+t0+'),puts:window.qaCounts.puts.slice('+p0+'),blockError:window.qaBlockError??null})');
 assert.equal(during.blockError,null);assert.equal(during.ticks.length,3);assert(during.ticks[2]-during.ticks[0]>=29200,'real timer interval compressed');
 if(mode==='delayed')assert.equal(during.puts.length,0);else assert.equal(during.puts.filter(y=>y.state==='done').length,3);
 const queries=await e('window.qaRelease()');await until(()=>e('window.qaReleased===true'),'blocker did not complete');if(mode==='delayed')await until(()=>e('window.qaCounts.puts.slice('+p0+').some(x=>x.state==="done")'),'delayed checkpoint never durable');await sample();
 const after=await e(fingerprint,true),puts=await e('window.qaCounts.puts.slice('+p0+')');assert.deepEqual(after,pre);assert.equal(puts.length,mode==='delayed'?1:3);assert.deepEqual(await e('window.qaCounts.errors'),[]);if(routeError)throw routeError;
 const max=f=>Math.max(...samples.map(f).filter(v=>typeof v==='number'));const pss=samples.map(s=>s.linux.allPssKiB).filter(v=>v!==null);const result={mode,iteration,chrome,sandbox:true,pages,core,entry,entrySha:sha(readFileSync(join(dist,entry))),wasm,fixtureSha:sha(fixture),fixtureBytes:fixture.length,pause,pre,after,ticks:during.ticks,puts,queries,sampleCount:samples.length,spanMs:samples.at(-1).elapsedMs,peakChromeSumRssKiB:max(s=>s.linux.allRssKiB),peakChromeSumPssKiB:pss.length===samples.length?Math.max(...pss):null,peakAppUsedHeapBytes:max(s=>s.heap.usedSize),peakAppBackingStorageBytes:max(s=>s.heap.backingStorageSize),samples};
 writeFileSync('proof/'+mode+'-'+iteration+'.json',q(result));const {samples:omit,...summary}=result;console.log('PEAK_RESULT '+q(summary));
 }finally{if(child&&child.exitCode===null&&child.signalCode===null){const closed=new Promise(ok=>child.once('close',ok));child.kill();await Promise.race([closed,delay(3000)]);}server.server.close();if(!child||child.exitCode!==null||child.signalCode!==null)rmSync(temp,{recursive:true,force:true});}
}
const rep=Number(process.argv[2]);assert([1,2,3].includes(rep));for(const arm of rep%2?['normal','delayed']:['delayed','normal'])await execute(arm,rep);