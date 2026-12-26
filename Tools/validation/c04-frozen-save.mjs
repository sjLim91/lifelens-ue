// Validation-only: a previously published controlled fixture, not the private natural original.
import assert from 'node:assert/strict';import {spawn} from 'node:child_process';import {createHash} from 'node:crypto';import {mkdtempSync,readFileSync,rmSync,mkdirSync,writeFileSync} from 'node:fs';import {createServer} from 'node:http';import {tmpdir} from 'node:os';import {resolve,join} from 'node:path';import {setTimeout as delay} from 'node:timers/promises';import {stripTypeScriptTypes} from 'node:module';
const q=JSON.stringify,sha=b=>createHash('sha256').update(b).digest('hex'),tmp=mkdtempSync(join(tmpdir(),'lifelens-bounds-')),folder='proof';mkdirSync(folder,{recursive:true});
import {gunzipSync} from 'node:zlib';
const base='03033e7d6120756a42675807ad21adbb8e03a466',head='blob:0f211360dfc36df894d1bfe6b16e280c2e64a616',core='5d84b99517c966593cea6a54cf1e33f1eabc77e8',pair=Number(process.argv[2]||0);const mods={},states={};for(const [name,blob] of [['stock','8b52709d8418d7378a2112a31b5a30ca7c73ffcb'],['candidate','0f211360dfc36df894d1bfe6b16e280c2e64a616']]){const b=readFileSync((name==='stock'?'stock/':'')+'web/src/runtime/offline-world-store.ts');assert.equal(createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),blob);mods[name]=stripTypeScriptTypes(b.toString('utf8'),{mode:'transform'});}
const src=readFileSync('release/runtime/lifelens_core.js'),wasm=readFileSync('release/runtime/lifelens_core.wasm');assert.equal(sha(wasm),'796be4c0065400ce0c2275a1c45dca079e16dc6f34e5e7e162992d361aeee1a6');const m=await(await import('data:text/javascript;base64,'+src.toString('base64'))).default({wasmBinary:wasm,locateFile:n=>'file://'+resolve('release/runtime',n)});
const data=gunzipSync(readFileSync('fixture/Tools/validation/fixtures/1274-large.public.bin.gz'));assert.equal(sha(data),'211e6dcbcb141b4a9ba16fd5497e865d20fab1288fe8e3be1cc26db488e8c763');const cc=new m.LifeLensWebClient();const save=()=>{const s=cc.saveSnapshotBase64(),b=Buffer.from(s,'base64');return {key:'active-world',schemaVersion:1,worldSeed:b.readBigUInt64LE(20).toString(),minute:b.readInt32LE(16),savedAtWallMs:5000,earthOrigin:null,snapshotBase64:s};};
try{for(const name of ['small','large']){if(name==='small')assert(cc.newGame('777331','',4)!==false);else assert(cc.restoreSnapshotBase64(data.toString('base64')));const A=save();cc.runMinutes(1);const B={...save(),savedAtWallMs:5001};assert.equal(B.minute,A.minute+1);assert(cc.restoreSnapshotBase64(B.snapshotBase64));assert.equal(save().snapshotBase64,B.snapshotBase64);const successive=[A,B];for(let n=0;n<9;n++){cc.runMinutes(1);successive.push({...save(),savedAtWallMs:5021+n});}states[name]=successive;}}finally{cc.delete();}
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
function lab(){return(async()=>{const q=new URLSearchParams(location.search),arm=q.get('arm'),size=q.get('size');const api=await import('/'+arm+'.js');const list=await(await fetch('/'+size+'.json')).json(),[a,b]=list,final=list.at(-1);if(q.get('return')==='1'){const r=await api.readPersistedWorld();if(r.minute!==final.minute||r.snapshotBase64!==final.snapshotBase64||r.savedAtWallMs!==final.savedAtWallMs)throw Error('cross-document complete-byte restore mismatch');window.answer={...JSON.parse(sessionStorage.getItem('samples')),r:r.minute,n:r.snapshotBase64.length};return;}
await api.writePersistedWorld(a);let previous=await api.readPersistedWorld();if(previous.snapshotBase64!==a.snapshotBase64)throw Error('wrong predecessor');
const samples=[];for(let i=0;i<18;i++){const v={...b,savedAtWallMs:5001+i};const s=performance.now();await api.writePersistedWorld(v,i%2?previous:undefined);const e=performance.now(),r=await api.readPersistedWorld(),t=performance.now();if(r.snapshotBase64!==b.snapshotBase64||r.minute!==b.minute||r.savedAtWallMs!==5001+i)throw Error('committed wrong bytes');if(i>=4)samples.push({kind:i%2?'cas':'ordinary',write:e-s,read:t-e});previous=r;}
const bad={...b,savedAtWallMs:5020,snapshotBase64:b.snapshotBase64.slice(0,-4)+'=A=A'};let err=false;try{await api.writePersistedWorld(bad);}catch{err=true}if(!err||(await api.readPersistedWorld()).snapshotBase64!==b.snapshotBase64)throw Error('invalid bytes not rejected/preserved');for(let i=2;i<list.length;i++){const next=list[i];const t0=performance.now();await api.writePersistedWorld(next);const t1=performance.now(),r=await api.readPersistedWorld();if(r.minute!==next.minute||r.snapshotBase64!==next.snapshotBase64)throw Error('progressed sim bytes differ');samples.push({kind:'advancing',write:t1-t0,read:performance.now()-t1});}
sessionStorage.setItem('samples',JSON.stringify({samples}));window.ready=true;})().catch(e=>{window.bad=String(e);});}
const host=createServer((req,res)=>{const u=new URL(req.url,'http://127.0.0.1'),p=u.pathname;if(p==='/'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><title>Isolated C03 bounds</title><script type="module" src="/lab.js"></script>');}else if(p==='/lab.js'){res.setHeader('Content-Type','text/javascript');res.end('('+lab.toString()+')();');}else if(p==='/stock.js'||p==='/candidate.js'){res.setHeader('Content-Type','text/javascript');res.end(mods[p.slice(1,-3)]);}else if(p==='/small.json'||p==='/large.json'){res.setHeader('Content-Type','application/json');res.end(q(states[p.slice(1,-5)]));}else{res.writeHead(404).end();}});
await new Promise((ok,no)=>{host.once('error',no);host.listen(0,'127.0.0.1',ok)});const origin='http://127.0.0.1:'+host.address().port;
let child;const traces=[];try{
 child=spawn('/usr/bin/google-chrome',['--headless=new','--no-first-run','--disable-background-networking','--remote-debugging-pipe','--user-data-dir='+join(tmp,'chrome'),'about:blank'],{stdio:['ignore','ignore','pipe','pipe','pipe'],env:{PATH:process.env.PATH,HOME:tmp,TMPDIR:tmp,LANG:'en_US.UTF-8'}});
 const {send}=transport(child), sandboxTarget=await send('Target.createTarget',{url:'chrome://sandbox'}),sandboxSession=await send('Target.attachToTarget',{targetId:sandboxTarget.targetId,flatten:true});
 const sandbox=await until(async()=>{const z=await send('Runtime.evaluate',{expression:'document.body?.innerText??""',returnByValue:true},sandboxSession.sessionId);return z.result.value?.includes('You are adequately sandboxed.')?z.result.value:null;},'sandbox not verified');
 assert(/PID namespaces\s+Yes/i.test(sandbox)&&/Seccomp-BPF sandbox\s+Yes/i.test(sandbox));await send('Target.closeTarget',{targetId:sandboxTarget.targetId});const ver=await send('Browser.getVersion');
 for(const size of ['small','large']) for(const [i,arm] of (pair%2?['candidate','stock']:['stock','candidate']).entries()){
   const {browserContextId}=await send('Target.createBrowserContext',{disposeOnDetach:true});try{
    const {targetId}=await send('Target.createTarget',{url:'about:blank',browserContextId}),{sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});const to=(method,params={})=>send(method,params,sessionId);const evalv=async e=>{const z=await to('Runtime.evaluate',{expression:e,returnByValue:true,awaitPromise:true});if(z.exceptionDetails)throw Error(z.exceptionDetails.text);return z.result.value;};
    await to('Page.enable');await to('Page.navigate',{url:origin+'/?size='+size+'&arm='+arm});await until(async()=>{const err=await evalv('window.bad');if(err)throw Error(err);return evalv('window.ready');},'real IDB preload stalled',120000);
    await to('Page.navigate',{url:origin+'/?size='+size+'&arm='+arm+'&return=1'});const rec=await until(async()=>{const err=await evalv('window.bad');if(err)throw Error(err);return evalv('window.answer');},'actual trusted pagehide record missing',120000);
    traces.push({arm,size,pair,...rec});
   }finally{await send('Target.disposeBrowserContext',{browserContextId});}
 }
 const out={head,base,core,wasm:'796be4c0065400ce0c2275a1c45dca079e16dc6f34e5e7e162992d361aeee1a6',chrome:ver.product,defaultSandbox:true,pair,source:'actual product IndexedDB reads / writes / CAS; native browser; synthetic large seed, no private fixture',inputs:Object.fromEntries(Object.entries(states).map(([k,[a,b]])=>[k,{chars:b.snapshotBase64.length,m:b.minute,sha:sha(Buffer.from(b.snapshotBase64,'base64'))}])),traces};console.log('IDB_PAIR '+JSON.stringify(out));writeFileSync(join(folder,'idb-'+pair+'.json'),JSON.stringify(out,null,2));
}finally{if(child&&child.exitCode===null){const closed=new Promise(ok=>child.once('close',ok));child.kill();await Promise.race([closed,delay(3000)]);}host.close();if(!child||child.exitCode!==null||child.signalCode!==null)rmSync(tmp,{recursive:true,force:true});}
