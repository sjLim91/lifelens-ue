// Validation-only: a previously published controlled fixture, not the private natural original.
import assert from 'node:assert/strict';import {spawn} from 'node:child_process';import {createHash} from 'node:crypto';import {mkdtempSync,readFileSync,rmSync,mkdirSync,writeFileSync} from 'node:fs';import {createServer} from 'node:http';import {tmpdir} from 'node:os';import {resolve,join} from 'node:path';import {setTimeout as delay} from 'node:timers/promises';import {stripTypeScriptTypes} from 'node:module';
const q=JSON.stringify,sha=b=>createHash('sha256').update(b).digest('hex'),tmp=mkdtempSync(join(tmpdir(),'lifelens-bounds-')),folder='proof';mkdirSync(folder,{recursive:true});
const states={},mods={};const core='89d6586c2474686488f66328dd8a2d7c36a4336c',base='0e2b33f97bd18cbe7fcbc6a515f3139196d246d7',head='d7f121fd3bccbc7ea2d42da5958380d21b19ce02';
for(const [name,blob] of [['stock','30b0b53e29f9cc6ed237dbf46a9af8368c65b7a9'],['candidate','98744b0d8234591d7bc0d4fa2d51f436e3366603']]){
 const buf=readFileSync(name+'/web/src/runtime/offline-world-store.ts');assert.equal(createHash('sha1').update('blob '+buf.length+'\0').update(buf).digest('hex'),blob);
 mods[name]=stripTypeScriptTypes(buf.toString('utf8'),{mode:'transform'});}
const src=readFileSync('exact-pages/runtime/lifelens_core.js'),wasm=readFileSync('exact-pages/runtime/lifelens_core.wasm');assert.equal(sha(wasm),'d4c31df25387f70c4ee3538a9a6a412972e76ba1b4c42d5a17e4a752d94ba29d');
const m=await(await import('data:text/javascript;base64,'+src.toString('base64'))).default({wasmBinary:wasm,locateFile:n=>'file://'+resolve('exact-pages/runtime',n)});
const data=readFileSync('input/last-good.bin');assert.equal(sha(data),'bedd2a17cca01be6e7aeeb7a1272873ae43f842403e14ad39980a26cea1b3642');const c=new m.LifeLensWebClient();try{assert(c.restoreSnapshotBase64(data.toString('base64')));const save=()=>{const b64=c.saveSnapshotBase64(),b=Buffer.from(b64,'base64');return {key:'active-world',schemaVersion:1,worldSeed:b.readBigUInt64LE(20).toString(),minute:b.readInt32LE(16),earthOrigin:null,savedAtWallMs:5000,snapshotBase64:b64};};states.A=save();assert.equal(states.A.minute,1000095);c.runMinutes(1);states.B={...save(),savedAtWallMs:4000};assert.equal(states.B.minute,1000096);assert(states.B.snapshotBase64.length>1048576);}finally{c.delete();}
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
function lab(){return (async()=>{const args=new URLSearchParams(location.search),arm=args.get('arm');const api=await import('/'+arm+'.js');const [a,b]=await (await fetch('/fixture.json')).json();
 const fingerprint=async r=>{const u=Uint8Array.from(atob(r.snapshotBase64),c=>c.charCodeAt(0));return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',u)),v=>v.toString(16).padStart(2,'0')).join('');};
 if(args.get('return')==='1'){const row=await api.readPersistedWorld();window.answer={...JSON.parse(sessionStorage.getItem('probe')),durableMinute:row.minute,durableHash:await fingerprint(row),reservedRecovery:sessionStorage.getItem('lifelens-exit-checkpoint-v1')};return;}
 await api.writePersistedWorld(a);const persisted=await api.readPersistedWorld();if(!persisted||persisted.minute!==a.minute||persisted.snapshotBase64!==a.snapshotBase64)throw Error('native IDB mismatch');
 const measure=wt=>{const r={...b,savedAtWallMs:wt};const t=performance.now(),ok=api.stageTabExitCheckpoint(r,a);return {ms:performance.now()-t,ok};};
 let normal=[],backward=[];for(let i=0;i<7;i++){normal.push(measure(6000));backward.push(measure(4000));}
 window.addEventListener('pagehide',e=>{const exit=measure(4000);sessionStorage.setItem('probe',JSON.stringify({trusted:e.isTrusted,persisted:e.persisted,normal,backward,exit}));},{once:true});window.ready=true;})().catch(e=>{window.bad=String(e);});}
const host=createServer((req,res)=>{const u=new URL(req.url,'http://127.0.0.1'),p=u.pathname;if(p==='/'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><title>Isolated C03 bounds</title><script type="module" src="/lab.js"></script>');}else if(p==='/lab.js'){res.setHeader('Content-Type','text/javascript');res.end('('+lab.toString()+')();');}else if(p==='/stock.js'||p==='/candidate.js'){res.setHeader('Content-Type','text/javascript');res.end(mods[p.slice(1,-3)]);}else if(p==='/fixture.json'){res.setHeader('Content-Type','application/json');res.end(q([states.A,states.B]));}else{res.writeHead(404).end();}});
await new Promise((ok,no)=>{host.once('error',no);host.listen(0,'127.0.0.1',ok)});const origin='http://127.0.0.1:'+host.address().port;
let child;const traces=[];try{
 child=spawn('/usr/bin/google-chrome',['--headless=new','--no-first-run','--disable-background-networking','--remote-debugging-pipe','--user-data-dir='+join(tmp,'chrome'),'about:blank'],{stdio:['ignore','ignore','pipe','pipe','pipe'],env:{PATH:process.env.PATH,HOME:tmp,TMPDIR:tmp,LANG:'en_US.UTF-8'}});
 const {send}=transport(child), sandboxTarget=await send('Target.createTarget',{url:'chrome://sandbox'}),sandboxSession=await send('Target.attachToTarget',{targetId:sandboxTarget.targetId,flatten:true});
 const sandbox=await until(async()=>{const z=await send('Runtime.evaluate',{expression:'document.body?.innerText??""',returnByValue:true},sandboxSession.sessionId);return z.result.value?.includes('You are adequately sandboxed.')?z.result.value:null;},'sandbox not verified');
 assert(/PID namespaces\s+Yes/i.test(sandbox)&&/Seccomp-BPF sandbox\s+Yes/i.test(sandbox));await send('Target.closeTarget',{targetId:sandboxTarget.targetId});const ver=await send('Browser.getVersion');
 for(const [i,arm] of ['stock','candidate','candidate','stock','stock','candidate'].entries()){
   const {browserContextId}=await send('Target.createBrowserContext',{disposeOnDetach:true});try{
    const {targetId}=await send('Target.createTarget',{url:'about:blank',browserContextId}),{sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});const to=(method,params={})=>send(method,params,sessionId);const evalv=async e=>{const z=await to('Runtime.evaluate',{expression:e,returnByValue:true,awaitPromise:true});if(z.exceptionDetails)throw Error(z.exceptionDetails.text);return z.result.value;};
    await to('Page.enable');await to('Page.navigate',{url:origin+'/?arm='+arm});await until(async()=>{const err=await evalv('window.bad');if(err)throw Error(err);return evalv('window.ready');},'real IDB preload stalled',30000);
    await to('Page.navigate',{url:origin+'/?arm='+arm+'&return=1'});const rec=await until(async()=>{const err=await evalv('window.bad');if(err)throw Error(err);return evalv('window.answer');},'actual trusted pagehide record missing',30000);
    assert.equal(rec.trusted,true);assert.equal(rec.exit.ok,false);assert(rec.normal.every(x=>!x.ok)&&rec.backward.every(x=>!x.ok));assert.equal(rec.durableMinute,states.A.minute);assert.equal(rec.durableHash,sha(Buffer.from(states.A.snapshotBase64,'base64')));assert.equal(rec.reservedRecovery,null);
    traces.push({i,arm,...rec});
   }finally{await send('Target.disposeBrowserContext',{browserContextId});}
 }
 const out={base,head,core,chrome:ver.product,normalBrowserSandbox:true,source:'previously published controlled seed 777331 actual save; not private natural input or whole-app time',initialSHA:sha(data),from:states.A.minute,to:states.B.minute,size:states.B.snapshotBase64.length,traces};console.log(q(out));writeFileSync(join(folder,'browser.json'),JSON.stringify(out,null,2));
}finally{if(child&&child.exitCode===null){const closed=new Promise(ok=>child.once('close',ok));child.kill();await Promise.race([closed,delay(3000)]);}host.close();if(!child||child.exitCode!==null||child.signalCode!==null)rmSync(tmp,{recursive:true,force:true});}