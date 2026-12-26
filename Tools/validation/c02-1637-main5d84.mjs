// C04 existing-contract validation only. No product source, customer data, clock, UI feature or IDB mutation patched.
import assert from 'node:assert/strict';import{spawn,execFileSync}from'node:child_process';import{createHash}from'node:crypto';import{createServer}from'node:http';import{mkdirSync,writeFileSync,mkdtempSync,readFileSync,realpathSync,rmSync,statSync}from'node:fs';import{extname,join,resolve,sep}from'node:path';import{tmpdir}from'node:os';import{setTimeout as delay}from'node:timers/promises';
const q=JSON.stringify,sha=b=>createHash('sha256').update(b).digest('hex'),core='5d84b99517c966593cea6a54cf1e33f1eabc77e8',pages='f784526db2e1430b35379e480525366c1e6eba1d';const loader='d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642',wasm='796be4c0065400ce0c2275a1c45dca079e16dc6f34e5e7e162992d361aeee1a6';
mkdirSync('proof',{recursive:true});
async function smallA(){
 const d=realpathSync('release/runtime');const js=readFileSync(join(d,'lifelens_core.js')),w=readFileSync(join(d,'lifelens_core.wasm'));assert.equal(sha(js),loader);assert.equal(sha(w),wasm);
 const mod=await(await import('data:text/javascript;base64,'+js.toString('base64'))).default({wasmBinary:w,locateFile:n=>'file://'+join(d,n)});const c=new mod.LifeLensWebClient();
 try{assert(c.newGame('777331','',4)!==false);const snapshotBase64=c.saveSnapshotBase64(),b=Buffer.from(snapshotBase64,'base64');assert.equal(b.readBigUInt64LE(20).toString(),'777331');assert.equal(b.readInt32LE(16),480);return{key:'active-world',schemaVersion:1,worldSeed:'777331',minute:480,snapshotBase64,earthOrigin:null,savedAtWallMs:0};}finally{c.delete();}
}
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

function inspect(){
 const data={puts:[],reads:[],errors:[]};window.c02=data;
 for(const op of ['get','put']){const saved=IDBObjectStore.prototype[op];IDBObjectStore.prototype[op]=function(arg,...xs){const req=saved.call(this,arg,...xs);if(this.name==='checkpoints'&&((op==='get'&&arg==='active-world')||(op==='put'&&arg?.key==='active-world'))){if(op==='get')req.addEventListener('success',()=>{let r=req.result;data.reads.push(r?{m:r.minute,n:r.snapshotBase64.length}:null);});else{let i={m:arg.minute,status:'requested'};data.puts.push(i);this.transaction.addEventListener('abort',()=>i.status='aborted');this.transaction.addEventListener('complete',()=>i.status='done');if(location.search.includes('abortPromotion=1')&&arg.minute===486&&!data.forcedAbort){data.forcedAbort=true;this.transaction.abort();}}}return req;};}
 addEventListener('pagehide',ev=>{sessionStorage.setItem('c02-native-event',JSON.stringify({trusted:ev.isTrusted,persisted:ev.persisted,time:document.querySelector('#timeLabel')?.textContent,reads:data.reads,puts:data.puts}));});
 addEventListener('error',e=>data.errors.push(String(e.message)));addEventListener('unhandledrejection',e=>data.errors.push(String(e.reason)));
 const clock=()=>{const m=/^(\d+)일차 · (\d+):(\d+)$/.exec(document.querySelector('#timeLabel')?.textContent??'');return m?(Number(m[1])-1)*1440+Number(m[2])*60+Number(m[3]):null;};
 const ob=new MutationObserver(()=>{if(data.held)return;const b=document.querySelector('button[title="일시정지"]'),m=clock();if(m===null||!b||b.disabled||!document.querySelector('.status-copy')?.textContent?.includes('연결됨'))return;
 if(data.first===undefined)data.first=m;
 if(location.search.includes('recovery=1')||m>=486){if(b.getAttribute('aria-pressed')!=='true')b.click();data.held={m,time:performance.now()};ob.disconnect();}});
 ob.observe(document,{childList:true,subtree:true,attributes:true});
}
function barrier(mode){return new Promise((resolve,reject)=>{const dbName=mode==='delayed'?'LifeLensContinuingWorld':'QAIndependentControl';const req=indexedDB.open(dbName,1);req.onupgradeneeded=()=>{if(dbName==='QAIndependentControl')req.result.createObjectStore('checkpoints',{keyPath:'key'});};req.onerror=()=>reject(req.error);req.onsuccess=()=>{const db=req.result,tx=db.transaction('checkpoints','readwrite'),st=tx.objectStore('checkpoints');let releasing=false,armed=false;let lookups=0;window.qaRelease=()=>{releasing=true;return lookups;};tx.oncomplete=()=>{window.qaReleased=true;db.close();};tx.onabort=()=>{window.qaBlockError=String(tx.error);db.close();};const turn=()=>{if(releasing)return;const g=st.getKey('QA-NONEXISTENT');g.onsuccess=()=>{lookups++;if(!armed){armed=true;resolve(true);}turn();};};turn();};});}
async function execute(mode,A0){
 const dist=realpathSync(process.env.QA_PRODUCT_DIR || 'release'),entry=readFileSync(join(dist,'index.html'),'utf8').match(/<script[^>]*\ssrc="(?:\.\/|\/)?(assets\/index-[^"\/]+\.js)"/)?.[1];assert(entry);
 assert.equal(readFileSync(join(dist,'runtime/RUNTIME_COMMIT.txt'),'utf8').trim(),core);assert.equal(sha(readFileSync(join(dist,'runtime/lifelens_core.wasm'))),wasm);assert.equal(sha(readFileSync(join(dist,'runtime/lifelens_core.js'))),loader);
 const A={...A0,savedAtWallMs:Date.now()+(mode==='rollback'?3600000:-60000)};const temp=mkdtempSync(join(tmpdir(),'c04-peak-')),server=await startHost({dist}),{origin}=server;let child;try{
 child=spawn('/usr/bin/google-chrome',['--headless=new','--no-first-run','--lang=en-US','--disable-background-networking','--remote-debugging-pipe','--user-data-dir='+join(temp,'profile'),'about:blank'],{stdio:['ignore','ignore','pipe','pipe','pipe'],env:{PATH:process.env.PATH,HOME:temp,TMPDIR:temp,LANG:'en_US.UTF-8'}});
 const pipe=transport(child),{send,listeners}=pipe;const sandboxTarget=await send('Target.createTarget',{url:'chrome://sandbox'}),sandboxSession=await send('Target.attachToTarget',{targetId:sandboxTarget.targetId,flatten:true});
 const sandbox=await until(async()=>{const t=await send('Runtime.evaluate',{expression:'document.body?.innerText??""',returnByValue:true},sandboxSession.sessionId);return t.result?.value?.includes('You are adequately sandboxed.')?t.result.value:null;},'sandbox verification missing');assert(/PID namespaces\s+Yes/i.test(sandbox)&&/Seccomp-BPF sandbox\s+Yes/i.test(sandbox));await send('Target.closeTarget',{targetId:sandboxTarget.targetId});const chrome=(await send('Browser.getVersion')).product;
 const mk=async()=>{const {targetId}=await send('Target.createTarget',{url:'about:blank'}),{sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});const to=(s,a={})=>send(s,a,sessionId);const e=async(expr,awaitPromise=false)=>{const r=await to('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value;};await to('Page.enable');await to('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});const blank=origin+'/__c04_blank__';await to('Page.navigate',{url:blank});await until(()=>e('location.href==='+q(blank)+'&&document.readyState!=="loading"'),'blank ready');return{to,e,sessionId,targetId,blank};};
 const helper=await mk(),main=await mk(),{to,e,blank,sessionId}=main;await to('Network.enable');await to('Network.setBlockedURLs',{urls:['*://raw.githubusercontent.com/*','*://sjlim91.github.io/*']});await e('('+database.toString()+')('+q(A)+').then(()=>true)',true);
 await to('Page.addScriptToEvaluateOnNewDocument',{source:'('+inspect.toString()+')()'});await to('Page.navigate',{url:origin+'/index.html?view=2.5d'});const hold=await until(()=>e('window.c02?.held'), 'first five live product minutes not seen',55000);assert(hold.m>480);
 const pre=await e('window.c02');assert.equal(pre.puts.length,0,'must leave before any ordinary autosave');assert(pre.reads.some(x=>x?.m===480));await helper.e('('+barrier.toString()+')("delayed")',true);await to('Storage.overrideQuotaForOrigin',{origin,quotaSize:1});
 const destination=blank+'?after=1';await to('Page.navigate',{url:destination});await until(()=>e('location.href==='+q(destination)+'&&document.readyState!=="loading"'),'target exit page missing');const staged=await e("(()=>{const raw=sessionStorage.getItem('lifelens-exit-checkpoint-v1');const x=raw&&JSON.parse(raw);return {m:x?.record?.minute??null,seed:x?.record?.worldSeed??null,len:x?.record?.snapshotBase64?.length??null,base:x?.base?.minute??null,exact:typeof x?.baseSnapshotBase64==='string',clock:x?.record?.savedAtWallMs??null};})()");const nativeEvent=await e("JSON.parse(sessionStorage.getItem('c02-native-event'))");assert(nativeEvent?.trusted);
 await helper.e('window.qaRelease()');await until(()=>helper.e('window.qaReleased===true'),'block did not release');const raw=await e('('+database.toString()+')()',true),afterExit={m:raw.minute,sha:sha(Buffer.from(raw.snapshotBase64,'base64'))};let failedRecovery=null;
 if(process.env.QA_RETRY==='1' && mode==='rollback'){
    // A small quota override is not a reliable way to make an individual Chrome IDB put abort. This controlled arm explicitly aborts one real IDB transaction after put; no product method or stored bytes are changed.
    await to('Page.navigate',{url:origin+'/index.html?view=2.5d&recovery=1&abortPromotion=1'});
    try {await until(()=>e("document.querySelector('.status-copy')?.textContent==='연결 오류'"),'failed promotion not surfaced',20000);} catch(err){const status=await e("({badge:document.querySelector('.status-copy')?.textContent,tracker:window.c02,handoff:sessionStorage.getItem('lifelens-exit-checkpoint-v1')?.length})");console.log('FAILED_PROBE_DIAGNOSTIC '+q(status));throw err;}
    const snapshot=await e('('+database.toString()+')()',true);
    const state=await e("(()=>{const h=JSON.parse(sessionStorage.getItem('lifelens-exit-checkpoint-v1')||'null');return {puts:window.c02?.puts,held:window.c02?.held??null,failText:document.body.innerText.includes('이전 기록을 보관했습니다'),m:h?.record?.minute,seed:h?.record?.worldSeed,bytes:h?.record?.snapshotBase64,base:h?.base?.minute,proof:h?.baseSnapshotBase64};})()");
    failedRecovery={durable:{m:snapshot.minute,sha:sha(Buffer.from(snapshot.snapshotBase64,'base64'))},puts:state.puts,held:state.held,failText:state.failText,staged:{m:state.m,seed:state.seed,bsha:state.bytes&&sha(Buffer.from(state.bytes,'base64')),base:state.base,exactOriginal:state.proof===A.snapshotBase64}};
    writeFileSync('proof/failed-promotion.json',JSON.stringify(failedRecovery,null,2));console.log('FAILED_PROMOTION '+q(failedRecovery));
    assert.equal(failedRecovery.durable.sha,afterExit.sha);assert.equal(failedRecovery.durable.m,480);
    assert.equal(failedRecovery.staged.m,486);assert.equal(failedRecovery.staged.exactOriginal,true);assert.equal(failedRecovery.staged.base,480);
    assert.equal(failedRecovery.held,null,'failed resume may not attach or advance a world');
    assert(state.puts.some(p=>p.m===486 && p.status==='aborted'),'browser did not actually abort promotion');
 }
 await to('Storage.overrideQuotaForOrigin',{origin});await to('Page.navigate',{url:origin+'/index.html?view=2.5d&recovery=1'});await until(()=>e('window.c02?.held'),'product did not restore',55000);const recovered=await e('window.c02');const rawPost=await e('('+database.toString()+')()',true);const afterBoot={m:rawPost.minute,sha:sha(Buffer.from(rawPost.snapshotBase64,'base64'))};
 if(failedRecovery)assert.equal(afterBoot.sha,failedRecovery.staged.bsha);const result={mode,failedRecovery,pages,core,loader,wasm,entry,chrome,A:{m:A.minute,n:A.snapshotBase64.length,sha:sha(Buffer.from(A.snapshotBase64,'base64')),wall:A.savedAtWallMs},pre,hold,nativeEvent,staged,afterExit,afterBoot,recovered};writeFileSync('proof/'+mode+'.json',JSON.stringify(result,null,2));console.log('RESULT '+q(result));return result;
 }finally{if(child&&child.exitCode===null&&child.signalCode===null){const closed=new Promise(ok=>child.once('close',ok));child.kill();await Promise.race([closed,delay(3000)]);}server.server.close();if(!child||child.exitCode!==null||child.signalCode!==null)rmSync(temp,{recursive:true,force:true});}
}
const A=await smallA(),ordinary=await execute('ordinary',A),rollback=await execute('rollback',A);assert.equal(ordinary.afterExit.m,480,'control durable write completed, no failure');assert.equal(rollback.afterExit.m,480,'rollback durable write completed');assert(ordinary.staged.m>=486&&ordinary.recovered.first>=486,'ordinary recovery not exercised');console.log('OBSERVED '+q({normalRecovered:ordinary.recovered.first,rollbackRecovered:rollback.recovered.first,rollbackShouldRecoverAtLeast:rollback.hold.m,rollbackRetained:rollback.staged.m!==null}));
assert.equal(ordinary.hold.m,486); assert.equal(rollback.hold.m,486);
assert.equal(ordinary.afterExit.sha,rollback.afterExit.sha);
assert.equal(ordinary.afterBoot.m,486);
if(process.env.QA_ARM==='stock'){
 assert.equal(rollback.staged.m,null);assert.equal(rollback.afterBoot.m,480);assert.equal(rollback.recovered.first,480);assert.equal(rollback.afterBoot.sha,rollback.A.sha);
} else {
 assert.equal(process.env.QA_ARM,'candidate');
 assert.equal(rollback.staged.m,486);assert.equal(rollback.staged.base,480);assert.equal(rollback.staged.exact,true);
 assert.equal(rollback.staged.clock,rollback.A.wall+1);
 assert.equal(rollback.recovered.first,486);assert.equal(rollback.afterBoot.sha,ordinary.afterBoot.sha);
}
for (const r of [ordinary,rollback]) {assert(r.nativeEvent.trusted);assert.equal(r.afterExit.sha,r.A.sha);assert.equal(r.pre.errors.length,0);assert.equal(r.recovered.errors.length,0);}
console.log('PASS '+process.env.QA_ARM+' 정확한 원본·실제 종료·복원 결과');
