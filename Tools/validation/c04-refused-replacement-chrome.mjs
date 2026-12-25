// Validation-only harness: unchanged stock and candidate bundles, fresh normal browser contexts.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,writeFileSync,mkdtempSync,readFileSync,readdirSync,realpathSync,rmSync,statSync} from 'node:fs';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {extname,join,resolve,sep} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';
const base='57b33f60ea133575d396544876665713bd658bde',candidate='2a03544b46c0b15e609f12427c5246e024fa8b2b',stockBlob='0ac8897c40e2a739cdd8fb462809e87d9b32a5b9',candidateBlob='f62af1b9113c1772a5338b1858aaa3de4b39796e';
const core='89d6586c2474686488f66328dd8a2d7c36a4336c';
const loader='d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642';
const wasm='d4c31df25387f70c4ee3538a9a6a412972e76ba1b4c42d5a17e4a752d94ba29d';
const key='__c04NativeWrites', warning='.offline-world-banner';
const q=JSON.stringify;
const sha=b=>createHash('sha256').update(b).digest('hex');
const describe=row=>{
 assert(row?.key==='active-world'&&row.schemaVersion===1);
 const b=Buffer.from(row.snapshotBase64,'base64');
 assert.equal(b.toString('base64'),row.snapshotBase64);
 assert.equal(b.toString('ascii',0,8),'LLSNAP01');
 assert.equal(b.readInt32LE(16),row.minute);assert.equal(b.readBigUInt64LE(20).toString(),row.worldSeed);
 return {seed:row.worldSeed,minute:row.minute,savedAt:row.savedAtWallMs,bytes:b.length,sha256:sha(b)};
};
function distInfo(path){
 const dist=realpathSync(path), html=readFileSync(join(dist,'index.html'),'utf8'), runtime=join(dist,'runtime');
 const entry=html.match(/<script[^>]*\ssrc="(?:\.\/|\/)?(assets\/index-[^"\/]+\.js)"/)?.[1];
 assert(entry,'app entry missing');assert.equal(readFileSync(join(runtime,'RUNTIME_COMMIT.txt'),'utf8').trim(),core);
 assert.equal(sha(readFileSync(join(runtime,'lifelens_core.js'))),loader);
 assert.equal(sha(readFileSync(join(runtime,'lifelens_core.wasm'))),wasm);
 return {dist,runtime,entry,entrySha:sha(readFileSync(join(dist,entry)))};}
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
function pageProbe(key,warning){
 localStorage.setItem('lifelens.web.renderMode','legacy-canvas');
 const state={writes:[]}; Object.defineProperty(window,key,{value:state});
 const put=IDBObjectStore.prototype.put;
 IDBObjectStore.prototype.put=function(row,...rest){
   const result=put.call(this,row,...rest);
   if(this.name==='checkpoints' && row?.key==='active-world'){
    const x={seed:row.worldSeed,minute:row.minute,status:'started',notice:document.querySelector(warning)?.textContent??''}; state.writes.push(x);
    this.transaction.addEventListener('complete',()=>x.status='complete',{once:true});
    this.transaction.addEventListener('abort',()=>{x.status='abort';x.error=this.transaction.error?.name??result.error?.name??'unknown'},{once:true});
   } return result;
 };
}
async function examine(pipe,server,arm){ mkdirSync('native-proof',{recursive:true});
 const {send,listeners}=pipe,{browserContextId}=await send('Target.createBrowserContext',{disposeOnDetach:true});
 const {targetId}=await send('Target.createTarget',{url:'about:blank',browserContextId});
 const {sessionId:sid}=await send('Target.attachToTarget',{targetId,flatten:true});
 const sa=(m,p={})=>send(m,p,sid);
 const e=async(expression,awaitPromise=false)=>{const {result,exceptionDetails}=await sa('Runtime.evaluate',{expression,awaitPromise,returnByValue:true});if(exceptionDetails)throw Error(exceptionDetails.exception?.description??exceptionDetails.text);return result.value;};
 let dialog=null,accept,err=null;const exceptions=[];
 const events=m=>{if(m.sessionId!==sid)return;
   if(m.method==='Page.javascriptDialogOpening'){dialog=m.params.message;accept=sa('Page.handleJavaScriptDialog',{accept:true}).catch(x=>{err=x;});}
   if(m.method==='Runtime.exceptionThrown')exceptions.push(m.params.exceptionDetails.text);
   if(m.method==='Fetch.requestPaused'){const {requestId,request}=m.params,allow=new URL(request.url).origin===server.origin;
     void sa(allow?'Fetch.continueRequest':'Fetch.failRequest',{requestId,...(allow?{}:{errorReason:'BlockedByClient'})}).catch(x=>{err=x;});}
 };listeners.add(events);
 const note=()=>e('document.querySelector('+q(warning)+')?.textContent??""');
 const writes=()=>e('window['+q(key)+'].writes');
 const row=()=>e('('+database.toString()+')(null)',true);
 const shot=async tag=>{const x=await sa('Page.captureScreenshot',{format:'png'});writeFileSync('native-proof/'+arm+'-'+tag+'.png',Buffer.from(x.data,'base64'));};
 try{
   await sa('Page.enable');await sa('Runtime.enable');await sa('Network.enable');await sa('Network.setCacheDisabled',{cacheDisabled:true});
   await sa('Network.setBypassServiceWorker',{bypass:true});await sa('Fetch.enable',{patterns:[{urlPattern:'http*',requestStage:'Request'}]});
   await sa('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
   await sa('Page.addScriptToEvaluateOnNewDocument',{source:'('+pageProbe.toString()+')('+q(key)+','+q(warning)+')'});
   const blank=server.origin+'/__c04_blank__';await sa('Page.navigate',{url:blank});
   await until(()=>e('location.href==='+q(blank)+'&&document.readyState!=="loading"'),'fresh blank owner did not boot');
   assert.deepEqual(await e('indexedDB.databases()',true),[],'new test origin must be empty');
   await e("new Promise((resolve,reject)=>{const a=indexedDB.open('LifeLensContinuingWorld',1);a.onupgradeneeded=()=>a.result.createObjectStore('checkpoints',{keyPath:'key'});a.onsuccess=()=>{a.result.close();resolve(true)};a.onerror=()=>reject(a.error)})",true);
   assert.equal(await row(),null);
   await sa('Storage.overrideQuotaForOrigin',{origin:server.origin,quotaSize:1});
   await sa('Page.navigate',{url:server.origin+'/index.html?view=2.5d'});
   const initial=await until(async()=>{const n=await note();return n.includes('저장 공간이 부족합니다')?n:null;},'first real quota-limited save should fail with real warning',28000);
   assert.equal(await row(),null,'initial failed save wrote a durable record');
   const fail=await writes();assert(fail.length>0&&fail.every(x=>x.status==='abort'&&x.seed===fail[0].seed));
   const point=await e(`(()=>{const buttons=[...document.querySelectorAll('#observer-panel button')];const b=buttons.find(x=>x.textContent.trim()==='새 월드');if(!b||b.disabled)return null;b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return b.contains(document.elementFromPoint(x,y))?{x,y}:null;})()`);assert(point,'visible real desktop new world control');
   for(const type of ['mousePressed','mouseReleased'])await sa('Input.dispatchMouseEvent',{type,...point,button:'left',clickCount:1});
   await until(()=>dialog,'real confirmation dialog missing');await accept;assert(dialog.includes('새 월드를 생성'));
   const refused=await until(async()=>{const n=await note();return (arm==='stock'?n.includes('저장본이 아직 확인되지'):n===initial)&&n;},'unexpected refusal notice');
   assert.equal(await row(),null,'refused replace wrote a different world');await shot('refused');
   await sa('Storage.overrideQuotaForOrigin',{origin:server.origin});
   const successful=await until(async()=>{const w=await writes();return w.find(z=>z.status==='complete');},'restored quota did not allow periodic IDB autosave',30000);
   const saved=describe(await row());assert.equal(saved.seed,fail[0].seed);assert.equal(successful.seed,saved.seed);assert(!((await writes()).some(z=>z.seed!==saved.seed)),'refusal allowed another seed');
   const after=arm==='stock'?await note():await until(async()=> (await note())===''?'cleared':null,'candidate left save warning up');
   if(arm==='stock')assert.equal(after,refused);await shot('recovered');
   assert.deepEqual(exceptions,[]);if(err)throw err;
   return {arm,entrySha:server.config.entrySha,before:initial,refused,firstFailure:fail[0],heldRowAfterFailure:null,heldRowAfterRefusal:null,dialog,after,successful,saved,writes:await writes(),errors:exceptions};
 }finally{listeners.delete(events);await send('Target.disposeBrowserContext',{browserContextId}).catch(()=>{});}
}
async function run(paths){
 const pair=paths.map(distInfo);assert.notEqual(pair[0].dist,pair[1].dist);assert.notEqual(pair[0].entrySha,pair[1].entrySha);
 const servers=[];
 const temp=mkdtempSync(join(process.env.RUNNER_TEMP||tmpdir(),'c04-preseed-chrome-'));let child;
 try{
  for(const p of pair)servers.push(await startHost(p));
  child=spawn('/usr/bin/google-chrome',['--headless=new','--no-first-run','--lang=en-US','--disable-background-networking','--remote-debugging-pipe',
    '--user-data-dir='+join(temp,'chrome'),'about:blank'],
    {stdio:['ignore','ignore','pipe','pipe','pipe'],env:{PATH:process.env.PATH,HOME:temp,TMPDIR:temp,LANG:'en_US.UTF-8'}});
  const pipe=transport(child), {send}=pipe;
  const {targetId}=await send('Target.createTarget',{url:'chrome://sandbox'});
  const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
  const sandbox=await until(async()=>{const r=await send('Runtime.evaluate',{expression:'document.body?.innerText??""',returnByValue:true},sessionId);
    const t=r.result?.value;return t?.includes('You are adequately sandboxed.')?t:null;},'normal sandbox verification failed; no bypass');
  assert(/PID namespaces\s+Yes/i.test(sandbox)&&/Seccomp-BPF sandbox\s+Yes/i.test(sandbox),'normal sandbox feature assertion failed');
  await send('Target.closeTarget',{targetId});const version=await send('Browser.getVersion');
  const outcomes=[];for(const [i,arm] of ['stock','candidate'].entries())outcomes.push(await examine(pipe,servers[i],arm));
  console.log(q({base,stockBlob,candidateBlob,core,loader,wasm,chrome:version.product,normalSandbox:true,synthetic:true,candidate,controlledNativeQuota:true,productSourceInstrumentation:false,outcomes},null,2));
 }finally{
  if(child&&child.exitCode===null&&child.signalCode===null){
   const exit=new Promise(ok=>child.once('close',ok));child.kill();await Promise.race([exit,delay(3000)]);
  }
  for(const {server} of servers)server.close();
  if(!child||child.exitCode!==null||child.signalCode!==null)rmSync(temp,{force:true,recursive:true});
 }
}
await run(process.argv.slice(2));