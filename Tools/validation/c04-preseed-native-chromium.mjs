// Validation only: controlled single capture failure, never ship the hook.
// instrument <verified observer-engine.ts> prints to stdout; run <stock-dist> <candidate-dist> needs separate approval.
// The distrubtion inputs must be built from the two pinned blobs, with only the same temporary hook added.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,writeFileSync,mkdtempSync,readFileSync,readdirSync,realpathSync,rmSync,statSync} from 'node:fs';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {extname,join,resolve,sep} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';
const base='35da51353bcb0f5bbfa47047814cb56282322685';
const stockBlob='d850320931c3be379c199b54f79a4503905cddfc';
const candidateBlob='0ac8897c40e2a739cdd8fb462809e87d9b32a5b9';
const core='89d6586c2474686488f66328dd8a2d7c36a4336c';
const loader='d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642';
const wasm='d4c31df25387f70c4ee3538a9a6a412972e76ba1b4c42d5a17e4a752d94ba29d';
const key='__LIFELENS_QA_C04_PRESEED__';
const marker='C04-QA synthetic pre-seed observation fault';
const warning='.offline-world-banner';
const pause='button[title="일시정지"]';
const q=JSON.stringify;
const sha=b=>createHash('sha256').update(b).digest('hex');
function instrument(file){
 const b=readFileSync(file), blob=createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
 assert([stockBlob,candidateBlob].includes(blob),'wrong verified observer-engine blob');
 const s=b.toString('utf8'), i=s.indexOf('  function saveCheckpoint('), j=s.indexOf('  async function navigateAfterViewCheckpoint(',i);
 const old='    let captureSeed: string | undefined;\n    try {\n      const overview = ownedCore.worldOverview();';
 const code='      const p = Reflect.get(window, '+q(key)+');\n'
   +'      if (p?.phase === "armed") {\n        p.phase = "fired";\n        throw Error('+q(marker)+');\n      }\n';
 assert(i>=0&&j>i&&s.slice(i,j).split(old).length===2,'before-seed hook must match once');
 process.stdout.write(s.slice(0,i)+s.slice(i,j).replace(old,old.replace('      const overview',code+'      const overview'))+s.slice(j));
}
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
 const assets=readdirSync(join(dist,'assets')).filter(x=>x.endsWith('.js'));
 const hooks=assets.filter(x=>readFileSync(join(dist,'assets',x),'utf8').includes(marker));
 assert.equal(hooks.length,1,'expected only one injected asset');
 return {dist,runtime,entry,entrySha:sha(readFileSync(join(dist,entry))),hookSha:sha(readFileSync(join(dist,'assets',hooks[0])))};
}
async function synthetic(runtime){
 const clientFactory=(await import('data:text/javascript;base64,'+readFileSync(join(runtime,'lifelens_core.js')).toString('base64'))).default;
 const ll=await clientFactory({wasmBinary:readFileSync(join(runtime,'lifelens_core.wasm')),locateFile(n){
  assert.equal(n,'lifelens_core.wasm');return pathToFileURL(join(runtime,n)).href;
 }});
 const g=new ll.LifeLensWebClient();
 try{
   const worldSeed='874213954',minute=615;
   assert(g.newGame(worldSeed,'',4));g.runMinutes(minute-480);
   const a={key:'active-world',schemaVersion:1,worldSeed,minute,savedAtWallMs:Date.now()-120000,
     earthOrigin:null,snapshotBase64:g.saveSnapshotBase64()};
   describe(a);return a;
 }finally{g.delete();}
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
function pageProbe(key,warning){
 localStorage.setItem('lifelens.web.renderMode','legacy-canvas');
 const state={phase:'idle',writes:[]};Object.defineProperty(window,key,{value:state});
 const put=IDBObjectStore.prototype.put;
 IDBObjectStore.prototype.put=function(row,...rest){
  const result=put.call(this,row,...rest);
  if(this.name!=='checkpoints'||row?.key!=='active-world')return result;
  const item={seed:row.worldSeed,minute:row.minute,savedAt:row.savedAtWallMs,status:'started',notice:document.querySelector(warning)?.textContent??''};
  state.writes.push(item);this.transaction.addEventListener('complete',()=>item.status='complete',{once:true});
  this.transaction.addEventListener('abort',()=>item.status='abort',{once:true});return result;
 };
}
function domPoint(selector){
 const b=document.querySelector(selector);if(!b||b.disabled)return null;
 b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
 return b.contains(document.elementFromPoint(x,y))?{x,y}:null;
}
function parseMinute(t){
 const m=/^(\d+)일차 · (\d+):(\d+)$/.exec(t??'');return m?(Number(m[1])-1)*1440+Number(m[2])*60+Number(m[3]):null;
}
async function examine(pipe,server,a,arm){
 mkdirSync("preseed-proof",{recursive:true});
 const shot=async(tag)=>{const x=await sa("Page.captureScreenshot",{format:"png",captureBeyondViewport:false});writeFileSync("preseed-proof/"+arm+"-"+tag+".png",Buffer.from(x.data,"base64"));};
 const {send,listeners}=pipe, {browserContextId}=await send('Target.createBrowserContext',{disposeOnDetach:true});
 const {targetId}=await send('Target.createTarget',{url:'about:blank',browserContextId});
 const {sessionId:sid}=await send('Target.attachToTarget',{targetId,flatten:true});
 const sa=(method,p={})=>send(method,p,sid);
 const e=async(expression,awaitPromise=false)=>{
  const r=await sa('Runtime.evaluate',{expression,awaitPromise,returnByValue:true});
  assert(!r.exceptionDetails,r.exceptionDetails?.exception?.description??'browser evaluation rejected');return r.result.value;
 };
 let routingError;
 const route=m=>{
  if(m.sessionId!==sid||m.method!=='Fetch.requestPaused')return;
  const {requestId,request}=m.params, allow=new URL(request.url).origin===server.origin;
  void sa(allow?'Fetch.continueRequest':'Fetch.failRequest',{requestId,...(allow?{}:{errorReason:'BlockedByClient'})}).catch(e=>{routingError=e;});
 };
 listeners.add(route);
 const row=seed=>e('('+database.toString()+')('+q(seed)+')',true);
 const state=()=>e('window['+q(key)+']');
 const note=()=>e('document.querySelector('+q(warning)+')?.textContent??""');
 const time=()=>e('document.querySelector("#timeLabel")?.textContent?.trim()??""');
 const pressed=()=>e('document.querySelector('+q(pause)+')?.getAttribute("aria-pressed")==="true"');
 async function nav(url){const r=await sa('Page.navigate',{url});assert(!r.errorText,r.errorText);}
 try{
  await sa('Page.enable');await sa('Network.enable');await sa('Network.setCacheDisabled',{cacheDisabled:true});
  await sa('Network.setBypassServiceWorker',{bypass:true});
  await sa('Fetch.enable',{patterns:[{urlPattern:'http*',requestStage:'Request'}]});
  await sa('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
  await sa('Page.addScriptToEvaluateOnNewDocument',{source:'('+pageProbe.toString()+')('+q(key)+','+q(warning)+')'});
  const blank=server.origin+'/__c04_blank__';
  await nav(blank);
  await until(()=>e('location.href==='+q(blank)+'&&document.readyState!=="loading"'),'isolated fixture page failed');
  assert.deepEqual(await e('indexedDB.databases()',true),[],'isolated origin not fresh');
  assert.deepEqual(await row(a),a);
  await nav(server.origin+'/index.html?view=2.5d');
  await until(()=>e('document.querySelector("#status")?.textContent?.includes("코어 연결됨") && /인구.*4/.test(document.querySelector("#livingOverlay")?.textContent??"")'),
    'normal app did not become ready after restoration');
  assert.deepEqual(await e('[innerWidth,innerHeight,matchMedia("(pointer:coarse)").matches,document.visibilityState]'),[1280,900,false,'visible']);
  if(!await pressed()){
   const at=await until(()=>e('('+domPoint.toString()+')('+q(pause)+')'),'real Pause button unavailable');
   for(const type of ['mousePressed','mouseReleased'])await sa('Input.dispatchMouseEvent',{type,...at,button:'left',clickCount:1});
  }
  await until(pressed,'real Pause did not take effect');
  const frozen=await until(async()=>{const n=parseMinute(await time());return n!==null&&n>=a.minute&&n<=a.minute+45?n:0;},'view is not on the restored world time window');
  assert.deepEqual(await row(null),a,'A changed before arming; inconclusive');
  assert.deepEqual((await state()).writes,[],'save started before arm; inconclusive');
  assert(!(await note()).includes(marker));
  await e('window['+q(key)+'].phase="armed"');
  const injected=await until(async()=> (await state()).phase==='fired'&&(await note()).includes(marker)&&(await note()),
    'normal automatic save did not display the before-seed fault',22000);
  assert.deepEqual((await state()).writes,[],'failure unexpectedly reached native put');
  const afterFault=await row(null);assert.deepEqual(afterFault,a,'durable A changed after injected failure');
  await shot("warning");
  const rounds=[];
  for(let count=1;count<=2;count++){
   const writes=await until(async()=>{const w=(await state()).writes;assert(w.every(z=>z.status!=='abort'),'follow-up native tx aborted');
     return w.filter(z=>z.status==='complete').length>=count?w:null;},'normal autosave did not commit',22000);
   assert.equal(writes.length,count,'unexpected duplicate/intervening write');
   const durable=await row(null), before=writes[count-1];
   assert(durable.worldSeed===a.worldSeed&&durable.earthOrigin===null&&durable.minute===frozen,'world identity or frozen minute changed');
   assert.deepEqual([before.seed,before.minute,before.savedAt],[durable.worldSeed,durable.minute,durable.savedAtWallMs]);
   assert(durable.savedAtWallMs>(count===1?a.savedAtWallMs:rounds[0].durable.savedAt),'cannot distinguish save commits; inconclusive');
   if(count===1)assert(before.notice.includes(marker),'warning absent at first native put');
   const after=await note();
   assert.equal(after.includes(marker),arm==='stock','wrong warning state after durable tx '+count);
   assert.equal(parseMinute(await time()),frozen);
   rounds.push({before,after,durable:describe(durable)});
  }
  await shot('after-two-commits');
  assert.equal((await state()).phase,'fired');if(routingError)throw routingError;
  return {arm,entry:server.config.entry,entrySha:server.config.entrySha,hookSha:server.config.hookSha,frozen,injected,
    original:describe(a),afterFault:describe(afterFault),faultWrites:0,rounds};
 }finally{await send('Target.disposeBrowserContext',{browserContextId}).catch(()=>{});listeners.delete(route);}
}
async function run(paths){
 const pair=paths.map(distInfo);assert.notEqual(pair[0].dist,pair[1].dist);assert.notEqual(pair[0].hookSha,pair[1].hookSha);
 const a=await synthetic(pair[0].runtime), servers=[];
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
  const outcomes=[];for(const [i,arm] of ['stock','candidate'].entries())outcomes.push(await examine(pipe,servers[i],a,arm));
  console.log(q({base,stockBlob,candidateBlob,core,loader,wasm,chrome:version.product,normalSandbox:true,synthetic:true,injectedBeforeSeedRead:true,outcomes},null,2));
 }finally{
  if(child&&child.exitCode===null&&child.signalCode===null){
   const exit=new Promise(ok=>child.once('close',ok));child.kill();await Promise.race([exit,delay(3000)]);
  }
  for(const {server} of servers)server.close();
  if(!child||child.exitCode!==null||child.signalCode!==null)rmSync(temp,{force:true,recursive:true});
 }
}
const args=process.argv.slice(2);
if(args[0]==='instrument'&&args.length===2)instrument(args[1]);
else if(args[0]==='run'&&args.length===3)await run(args.slice(1));
else throw Error('Specify instrument <source> or run <stock-dist> <candidate-dist>');
