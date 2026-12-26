// C04 existing-contract validation only. No product source, customer data, clock, UI feature or IDB mutation patched.
import assert from 'node:assert/strict';import{spawn,execFileSync}from'node:child_process';import{createHash}from'node:crypto';import{createServer}from'node:http';import{mkdirSync,writeFileSync,mkdtempSync,readFileSync,realpathSync,rmSync,statSync}from'node:fs';import{extname,join,resolve,sep}from'node:path';import{tmpdir}from'node:os';import{setTimeout as delay}from'node:timers/promises';
const q=JSON.stringify,sha=b=>createHash('sha256').update(b).digest('hex'),core='03033e7d6120756a42675807ad21adbb8e03a466',pages='202822098bd0777619e39f903c7d963862985a07';const loader='d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642',wasm='45534465fde1651ee3344660a3d1d66f0e8ba3455e4afa13556deba15e5d415a';
mkdirSync('proof',{recursive:true});
import{gunzipSync}from'node:zlib';const bytes=gunzipSync(readFileSync('fixture/Tools/validation/fixtures/1274-large.public.bin.gz'));const fixtureSha='211e6dcbcb141b4a9ba16fd5497e865d20fab1288fe8e3be1cc26db488e8c763';assert.equal(sha(bytes),fixtureSha);const a0={key:'active-world',schemaVersion:1,worldSeed:'777331',minute:1000000,earthOrigin:null,savedAtWallMs:1,snapshotBase64:bytes.toString('base64')};assert.equal(bytes.readInt32LE(16),a0.minute);assert.equal(bytes.readBigUInt64LE(20).toString(),a0.worldSeed);
async function startHost(config){
 const types={'.html':'text/html;charset=utf-8','.js':'text/javascript','.wasm':'application/wasm','.css':'text/css','.json':'application/json','.txt':'text/plain','.png':'image/png','.webp':'image/webp','.glb':'model/gltf-binary'};
 const server=createServer((req,res)=>{
  if(req.method!=='GET'){res.writeHead(405).end();return;}
  try{
   const u=new URL(req.url,'http://127.0.0.1');
   if(u.pathname==='/fixture.txt'){res.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'}).end(a0.snapshotBase64);return;}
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

function inspect(){
 const data={puts:[],reads:[],errors:[]};window.c02=data;
 for(const op of ['get','put']){const saved=IDBObjectStore.prototype[op];IDBObjectStore.prototype[op]=function(arg,...xs){const req=saved.call(this,arg,...xs);if(this.name==='checkpoints'&&((op==='get'&&arg==='active-world')||(op==='put'&&arg?.key==='active-world'))){if(op==='get')req.addEventListener('success',()=>{let r=req.result;data.reads.push(r?{m:r.minute,n:r.snapshotBase64.length}:null);});else{let i={m:arg.minute,status:'requested'};data.puts.push(i);this.transaction.addEventListener('abort',()=>i.status='aborted');this.transaction.addEventListener('complete',()=>i.status='done');}}return req;};}
 addEventListener('pagehide',ev=>{sessionStorage.setItem('c02-native-event',JSON.stringify({trusted:ev.isTrusted,persisted:ev.persisted,time:document.querySelector('#timeLabel')?.textContent,reads:data.reads,puts:data.puts}));});
 addEventListener('error',e=>data.errors.push(String(e.message)));addEventListener('unhandledrejection',e=>data.errors.push(String(e.reason)));
 const clock=()=>{const m=/^(\d+)일차 · (\d+):(\d+)$/.exec(document.querySelector('#timeLabel')?.textContent??'');return m?(Number(m[1])-1)*1440+Number(m[2])*60+Number(m[3]):null;};
 const ob=new MutationObserver(()=>{if(data.held)return;const b=document.querySelector('button[title="일시정지"]'),m=clock();if(m===null||!b||b.disabled||!document.querySelector('.status-copy')?.textContent?.includes('연결됨'))return;
 if(data.first===undefined)data.first=m;
 if(location.search.includes('recovery=1')||m>=1000006){if(b.getAttribute('aria-pressed')!=='true')b.click();data.held={m,time:performance.now()};ob.disconnect();}});
 ob.observe(document,{childList:true,subtree:true,attributes:true});
}
async function execute(mode,A0){
 const dist=realpathSync(process.env.QA_PRODUCT_DIR || 'release'),entry=readFileSync(join(dist,'index.html'),'utf8').match(/<script[^>]*\ssrc="(?:\.\/|\/)?(assets\/index-[^"\/]+\.js)"/)?.[1];assert(entry);
 assert.equal(readFileSync(join(dist,'runtime/RUNTIME_COMMIT.txt'),'utf8').trim(),core);assert.equal(sha(readFileSync(join(dist,'runtime/lifelens_core.wasm'))),wasm);assert.equal(sha(readFileSync(join(dist,'runtime/lifelens_core.js'))),loader);
 const A={...A0,savedAtWallMs:Date.now()-60000};const temp=mkdtempSync(join(tmpdir(),'c04-peak-')),server=await startHost({dist}),{origin}=server;let child;try{
 const launch=()=>spawn('/usr/bin/google-chrome',['--headless=new','--no-first-run','--lang=en-US','--disable-background-networking','--remote-debugging-pipe','--user-data-dir='+join(temp,'profile'),'about:blank'],{detached:true,stdio:['ignore','ignore','pipe','pipe','pipe'],env:{PATH:process.env.PATH,HOME:temp,TMPDIR:temp,LANG:'en_US.UTF-8'}});
 child=launch();let pipe=transport(child),send=pipe.send,listeners=pipe.listeners;const sandboxTarget=await send('Target.createTarget',{url:'chrome://sandbox'}),sandboxSession=await send('Target.attachToTarget',{targetId:sandboxTarget.targetId,flatten:true});
 const sandbox=await until(async()=>{const t=await send('Runtime.evaluate',{expression:'document.body?.innerText??""',returnByValue:true},sandboxSession.sessionId);return t.result?.value?.includes('You are adequately sandboxed.')?t.result.value:null;},'sandbox verification missing');assert(/PID namespaces\s+Yes/i.test(sandbox)&&/Seccomp-BPF sandbox\s+Yes/i.test(sandbox));await send('Target.closeTarget',{targetId:sandboxTarget.targetId});const chrome=(await send('Browser.getVersion')).product;
 const mk=async()=>{const {targetId}=await send('Target.createTarget',{url:'about:blank'}),{sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});const to=(s,a={})=>send(s,a,sessionId);const e=async(expr,awaitPromise=false)=>{const r=await to('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value;};await to('Page.enable');await to('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});const blank=origin+'/__c04_blank__';await to('Page.navigate',{url:blank});await until(()=>e('location.href==='+q(blank)+'&&document.readyState!=="loading"'),'blank ready');return{to,e,sessionId,targetId,blank};};
 const main=await mk(),{to,e,sessionId}=main;await send('Target.activateTarget',{targetId:main.targetId});await to('Page.bringToFront');
 const serve=async t=>{await t.to('Network.enable');await t.to('Network.setBlockedURLs',{urls:['*://raw.githubusercontent.com/*','*://sjlim91.github.io/*']});await t.to('Page.addScriptToEvaluateOnNewDocument',{source:'('+inspect.toString()+')()'});};
 const short=async(t)=>t.e('('+database.toString()+')().then(async r=>({m:r.minute,seed:r.worldSeed,n:r.snapshotBase64.length,h:[...new Uint8Array(await crypto.subtle.digest("SHA-256",Uint8Array.from(atob(r.snapshotBase64),c=>c.charCodeAt(0))))].map(b=>b.toString(16).padStart(2,"0")).join("")}))',true);
 // Read exactly the published controlled fixture from a local same-origin URL,
 // avoiding a multi-megabyte DevTools expression.
 await e("fetch('/fixture.txt').then(r=>r.text()).then(base=>("+database.toString()+")({key:'active-world',schemaVersion:1,worldSeed:'777331',minute:1000000,earthOrigin:null,savedAtWallMs:"+String(A.savedAtWallMs)+",snapshotBase64:base})).then(()=>true)",true);await serve(main);
 await to('Page.navigate',{url:origin+'/index.html?view=2.5d'});
 const held=await until(()=>e('window.c02?.held'),'product never advanced to checkpoint',95000);assert(held.m>=1000006);
 const prior=await e('window.c02');if(mode==='after'){try{await until(()=>e('window.c02.puts.some(x=>Number(x.m)>1000000&&x.status==="done")'),'real periodic write never completed',50000);}catch(error){console.log('C03_DIAGNOSTIC',JSON.stringify(await e('({data:window.c02,visibility:document.visibilityState,clock:document.querySelector("#timeLabel")?.textContent,writer:document.querySelector(".status-copy")?.textContent,banner:document.querySelector(".offline-world-banner")?.textContent})')),JSON.stringify(await short(main)));throw error;}}
 const firstCommit=await short(main);await until(()=>e('window.c02.puts.filter(x=>Number(x.m)>1000000&&x.status==="done").length>=2'),'real repeat autosave never completed',50000); const before=await short(main),current=await e('window.c02');assert.equal(before.m,firstCommit.m);assert.equal(before.h,firstCommit.h);if(mode==='before'){assert.equal(current.puts.length,0,'ordinary save already happened');assert.equal(before.m,1000000);assert.equal(before.h,fixtureSha);}else{assert(before.m>1000000);assert(current.puts.some(x=>x.m===before.m&&x.status==='done'));assert.notEqual(before.h,fixtureSha);}
 // Fault injection is confined to this disposable process group and synthetic browser profile.
 const killed=child, targetPid=killed.pid;assert(Number.isInteger(targetPid)&&targetPid>1&&targetPid!==process.pid);
 const proc=readFileSync('/proc/'+targetPid+'/stat','utf8'),tail=proc.slice(proc.lastIndexOf(')')+1).trim().split(/\s+/);
 assert.equal(Number(tail[2]),targetPid,'must own the newly created dedicated process group');
 const cmdline=readFileSync('/proc/'+targetPid+'/cmdline').toString().split('\0');
 assert(cmdline.includes('--user-data-dir='+join(temp,'profile')),'never terminate a shared or unidentified browser');
 const terminated=new Promise((ok,no)=>{killed.once('exit',(code,sig)=>{if(sig==='SIGKILL')ok({code,sig,pid:targetPid});else no(Error('unexpected exit '+code+' '+sig));});});
 process.kill(-targetPid,'SIGKILL');const crash=await terminated;
 child=launch();pipe=transport(child);send=pipe.send;listeners=pipe.listeners;
 assert.equal((await send('Browser.getVersion')).product,chrome);
 const reopened=await mk();await serve(reopened);await reopened.to('Page.navigate',{url:origin+'/index.html?view=2.5d&recovery=1'});
 const recovered=await until(()=>reopened.e('window.c02?.held'),'new renderer failed to restore',95000);
 const post=await short(reopened),audit=await reopened.e('window.c02');assert.equal(audit.first,before.m);assert.equal(post.m,before.m);assert.equal(post.h,before.h);assert.equal(post.seed,A.worldSeed);assert.equal(current.errors.length+audit.errors.length,0);
 const out={arm:process.env.QA_ARM,mode,pages,core,loader,wasm,entry,firstCommit,chrome,synthetic:true,privateInput:false,A:{m:A.minute,sha:fixtureSha,n:A.snapshotBase64.length},held,prior,current,before,crash,recovered,post,audit,clickedUiMinusRestoredCore:held.m-post.m,durableMinutesLost:before.m-post.m};writeFileSync('proof/'+mode+'.json',JSON.stringify(out,null,2));console.log('C03_CRASH '+q(out));
 }finally{if(child&&child.exitCode===null&&child.signalCode===null){const closed=new Promise(ok=>child.once('close',ok));child.kill();await Promise.race([closed,delay(3000)]);}server.server.close();if(!child||child.exitCode!==null||child.signalCode!==null)rmSync(temp,{recursive:true,force:true});}
}
await execute('after',a0);