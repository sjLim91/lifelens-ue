// Verification-only. Launcher contract derived from official D17 run 50468638609;
// no product browser script is imported or executable as a fallback.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync, realpathSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, sep, extname } from 'node:path';
import { tmpdir, hostname, cpus, release } from 'node:os';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { recordReleasedFieldArm, parseWorldMinute } from './released-field-recorder.mjs';

const CORE='e79ea98dc8fe2aeced74cd89995a214d728b18d9';
const LOADER='d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642';
const WASM='5a21656c426345d0fb33a432672470a3a385989d6c6ef88f309446bf4418f2a7';
const RELEASE=Object.freeze({sourceMain:'3930e399ba382917799cf55b2709518bb4694708',
 pages:'46f4c9e4aca2749edf385b7a79624e2304e113bd',webBundle:'index-CLIP2NQJ.js'});
const HTML='4c507f4992b241badd71e44fef854ac656585fd8078601a0f971b46e2890f2b7';
const BUNDLE='82cfa61f6c548510d4d5b15051f78d2d65fe76a8711b3aaa9b87c652809d6d18';
const FIXTURE='05a37413126b128392917fcbd907c64a6f2fb3cde607a0bacde03bd2f84f8ece';
const viewport={width:390,height:844,deviceScaleFactor:1,mobile:true};
const hex=x=>createHash('sha256').update(x).digest('hex');
const shaFile=p=>hex(readFileSync(p));
const route='/?view=2.5d';
function approvedBranch(env){
 return env.GITHUB_ACTIONS==='true'&&env.GITHUB_REPOSITORY==='sjLim91/lifelens-ue'&&env.GITHUB_EVENT_NAME==='push'&&
   env.GITHUB_REF==='refs/heads/validation/d07-field-duration-3930-20261220';
}
function chromeArgs(profile) {
 return ['--headless=new','--lang=en-US','--no-first-run','--remote-debugging-pipe','--user-data-dir='+profile,'about:blank'];
}
function chromeEnv(env){
 // Same normal D17 scope; no capability fallback or unreviewed font sources.
 return Object.fromEntries(['PATH','HOME','TMPDIR','LANG','LC_ALL'].filter(k=>typeof env[k]==='string').map(k=>[k,env[k]]));
}
function attest(value){
 const yes=k=>value.rows?.some(row=>String(row[0]).trim().toLowerCase()===k&&/^yes$/i.test(String(row[1]).trim()));
 return !!(value.body?.includes('You are adequately sandboxed.')&&yes('pid namespaces')&&yes('seccomp-bpf sandbox'));
}
function staticRelative(url) {
 const raw=String(url).split('?')[0],decoded=decodeURIComponent(raw);
 if(!decoded.startsWith('/')||decoded.includes('\\')||decoded.includes('\0'))return null;
 const parts=decoded.split('/').slice(1);
 if(parts.some(x=>x.startsWith('.')||x==='..'))return null;
 return parts.join('/')||'index.html';
}
async function serve(releaseRoot){
 const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
  '.wasm':'application/wasm','.json':'application/json','.geojson':'application/json','.txt':'text/plain; charset=utf-8',
  '.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.glb':'model/gltf-binary'};
 const server=createServer((req,res)=>{
  try{
   if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405).end();return;}
   const relative=staticRelative(req.url);
   if(!relative){res.writeHead(404).end();return;}
   const full=realpathSync(join(releaseRoot,relative)),stat=statSync(full);
   if(!full.startsWith(releaseRoot+sep)||!stat.isFile()){res.writeHead(404).end();return;}
   res.writeHead(200,{'Content-Type':types[extname(full)]??'application/octet-stream','Content-Length':stat.size});
   if(req.method==='HEAD'){res.end();return;}
   const source=createReadStream(full);source.on('error',()=>res.destroy());source.pipe(res);
  }catch{if(!res.headersSent)res.writeHead(404);res.end();}
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');
 return {server,origin:'http://127.0.0.1:'+server.address().port};
}
function makeLaunch(executable,profile,origin){
 const args=chromeArgs(profile),env=chromeEnv(process.env);
 const child=spawn(executable,args,{env,stdio:['ignore','ignore','pipe','pipe','pipe']});
 let end=false, seq=0, buffer=Buffer.alloc(0), broken, stderr='',session=null;
 const errors=[],pending=new Map(),sameOrigin=new Map(),loaded=new Set(),finished=new Map(),blockedOrigins=[];
 function fail(e){
  broken??=e;
  for(const [i,v] of pending){clearTimeout(v.timer);v.reject(e);pending.delete(i);}
 }
 const closed=new Promise(resolve=>child.once('close',()=>{end=true;fail(Error('Normal Chrome target closed'));resolve();}));
 child.on('error',fail);
 child.stderr.on('data',x=>{
  stderr=(stderr+x.toString()).slice(-5000);
  if(/no usable sandbox|remote debugging .* (?:not allowed|disabled|disallowed).*policy/i.test(stderr))fail(Error('Chrome refused normal sandbox or debugging; no fallback'));
 });
 for(const fd of [3,4])child.stdio[fd].on('error',fail);
 function onObject(msg){
  if(msg.id){
   const x=pending.get(msg.id);if(!x)return;
   clearTimeout(x.timer);pending.delete(msg.id);
   if(msg.error)x.reject(Error(msg.error.message));else x.resolve(msg.result);return;
  }
  if(!session||msg.sessionId!==session)return;
  const q=msg.params??{};
  if(msg.method==='Runtime.exceptionThrown')errors.push(q.exceptionDetails?.text??'Runtime exception');
  if(msg.method==='Runtime.consoleAPICalled'&&q.type==='error')errors.push(q.args?.[0]?.value??'Console error');
  if(msg.method==='Page.javascriptDialogOpening')fail(Error('Unexpected dialog; not accepted'));
  if(msg.method==='Fetch.requestPaused'){
   const target=new URL(q.request.url);
   if(target.origin===origin)void send('Fetch.continueRequest',{requestId:q.requestId},session).catch(fail);
   else {blockedOrigins.push(target.origin);
    void send('Fetch.failRequest',{requestId:q.requestId,errorReason:'BlockedByClient'},session).catch(fail);}
  }
  if(msg.method==='Network.requestWillBeSent'&&q.request?.url?.startsWith(origin+'/'))sameOrigin.set(q.requestId,new URL(q.request.url).pathname);
  if(msg.method==='Network.loadingFinished'&&sameOrigin.has(q.requestId))finished.set(sameOrigin.get(q.requestId),q.requestId);
  if(msg.method==='Network.loadingFailed'&&sameOrigin.has(q.requestId)&&!q.canceled)errors.push(sameOrigin.get(q.requestId)+': '+q.errorText);
  if(msg.method==='Network.responseReceived'&&sameOrigin.has(q.requestId)&&q.response?.status>=200&&q.response?.status<300)
    loaded.add(sameOrigin.get(q.requestId));
 }
 child.stdio[4].on('data',chunk=>{
  try{
   buffer=Buffer.concat([buffer,chunk]);assert(buffer.length<=16*1024*1024,'CDP response exceeds bound');
   let n;
   while((n=buffer.indexOf(0))!==-1){
    if(n)onObject(JSON.parse(buffer.subarray(0,n).toString('utf8')));
    buffer=buffer.subarray(n+1);
   }
  }catch(e){fail(e);}
 });
 const send=(method,params={},sid)=>new Promise((resolve,reject)=>{
  if(broken)return reject(broken);
  const id=++seq;
  const timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout: '+method));},id===1?30000:9000);
  pending.set(id,{timer,resolve,reject});
  child.stdio[3].write(JSON.stringify({id,method,params,...(sid?{sessionId:sid}:{})})+'\0',err=>{if(err)fail(err);});
 });
 const clean=()=>{if(broken)throw broken;if(errors.length)throw Error(String(errors[0]));};
 const evaluate=async(expr,awaitPromise=false)=>{
  const r=await send('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise},session);
  assert(!r.exceptionDetails,'Evaluation failed: '+String(r.exceptionDetails?.text??''));
  return r.result.value;
 };
 const attach=async targetId=>{({sessionId:session}=await send('Target.attachToTarget',{targetId,flatten:true}));return session;};
 const stop=async()=>{
  if(!end&&!broken)void send('Browser.close').catch(()=>{});
  await Promise.race([closed,delay(1800)]);
  if(!end)child.kill('SIGTERM');
  await Promise.race([closed,delay(1500)]);
  if(!end)child.kill('SIGKILL');
  await Promise.race([closed,delay(1500)]);
 };
 return {send,evaluate,attach,stop,clean,errors,loaded,finished,blockedOrigins,args};
}
async function wait(launcher,kind,fn,max=18000){
 const end=Date.now()+max;
 do{launcher.clean();const result=await fn();if(result)return result;await delay(80);}while(Date.now()<end);
 throw Error('Timed out: '+kind);
}
function pauseAtFixture() {
 // Existing D17 technique: use only the actual UI; no clock/time or Core
 // override. Stop once actual pause controls announce paused.
 let openingMenu=false,openingWorld=false,pausing=false;
 const watcher=new MutationObserver(()=>{
  const b=document.querySelector('dialog[open] .mobile-world-controls button[title="일시정지"]');
  if(b){
   if(b.disabled)return;
   if(b.getAttribute('aria-pressed')==='true'){watcher.disconnect();return;}
   if(!pausing){pausing=true;b.click();}
   return;
  }
  const settings=[...document.querySelectorAll('dialog[open] .mobile-menu-grid button')].find(el=>el.querySelector('strong')?.textContent.trim()==='월드 설정');
  if(settings&&!openingWorld){openingWorld=true;settings.click();return;}
  const menu=[...document.querySelectorAll('.mobile-navigation button')].find(el=>el.textContent.trim()==='메뉴');
  if(menu&&!openingMenu&&!document.querySelector('dialog[open]')){openingMenu=true;menu.click();}
 });
 watcher.observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['disabled','aria-pressed','open']});
}
function appReady(){
 const c=document.querySelector('.field-observer-world #worldCanvas');
 return !!(c?.width&&c.height&&document.visibilityState==='visible'&&document.hasFocus()&&
  !document.querySelector('.render-fallback-banner,.error-card:not(.hidden) #errorText')&&
  document.querySelector('#status')?.textContent.includes('시뮬레이션 코어 연결됨'));
}
function switchToObservation(){
 const b=document.querySelector('dialog[open] .mobile-world-controls button[title="관찰"]');
 const close=document.querySelector('dialog[open] button[aria-label="팝업 닫기"]');
 return !!(b&&!b.disabled&&close&&!close.disabled&&(
   b.click(), b.getAttribute('aria-pressed')==='true' && (close.click(),true)
 ));
}
function finishSwitch(){
 const b=document.querySelector('dialog[open] .mobile-world-controls button[title="관찰"]');
 const close=document.querySelector('dialog[open] button[aria-label="팝업 닫기"]');
 if(!b||b.getAttribute('aria-pressed')!=='true'||!close||close.disabled)return false;
 close.click();return true;
}
async function runArm(root,fixtureFile,output,browser){
 assert(approvedBranch(process.env),'Dedicated push-only validation ref required; no execution');
 const arm='current',pin=RELEASE;
 const releaseRoot=realpathSync(root),fixture=JSON.parse(readFileSync(fixtureFile,'utf8'));
 assert.equal(readFileSync(join(root,'runtime/RUNTIME_COMMIT.txt'),'utf8').trim(),CORE);
 assert.deepEqual([shaFile(join(root,'runtime/lifelens_core.js')),shaFile(join(root,'runtime/lifelens_core.wasm'))],[LOADER,WASM]);
 assert(readFileSync(join(root,'index.html'),'utf8').includes('./assets/'+pin.webBundle),'Wrong HTML bundle');
 assert.deepEqual([shaFile(join(root,'index.html')),shaFile(join(root,'assets',pin.webBundle))],[HTML,BUNDLE]);
 assert(fixture.worldSeed==='2'&&fixture.minute===480&&fixture.snapshotBase64,'Require canonical fresh e79 seed2/480');
 assert.equal(hex(Buffer.from(fixture.snapshotBase64,'base64')),fixture.sha256);
 assert.equal(fixture.sha256,FIXTURE);
 mkdirSync(output,{recursive:true});
 const {server,origin}=await serve(releaseRoot);
 let profile;
 try{profile=mkdtempSync(join(tmpdir(),'lifelens-c01-sandbox-'));}catch(error){server.close();throw error;}
 const cd=makeLaunch(browser,profile,origin);
 const stop=()=>{void cd.stop();}; process.once('SIGTERM',stop);
 let evidence={arm,pages:pin.pages,core:CORE,outcome:'STOPPED'};
 try{
  const version=(await cd.send('Browser.getVersion')).product;
  const attarget=await cd.send('Target.createTarget',{url:'about:blank'});
  const asid=await cd.attach(attarget.targetId);
  await cd.send('Page.enable',{},asid);await cd.send('Page.navigate',{url:'chrome://sandbox/'},asid);
  const attestation=await wait(cd,'normal Chrome sandbox',()=>cd.evaluate("(()=>location.href==='chrome://sandbox/'&&document.querySelectorAll('tr').length?{body:document.body.innerText,rows:[...document.querySelectorAll('tr')].map(r=>[...r.cells].map(c=>c.innerText.trim()))}:null)()"));
  assert(attest(attestation),'Normal Chrome sandbox unverified; no fallback');
  await cd.send('Target.closeTarget',{targetId:attarget.targetId});
  const {browserContextId}=await cd.send('Target.createBrowserContext',{disposeOnDetach:true});
  const {targetId}=await cd.send('Target.createTarget',{url:'about:blank',browserContextId});
  await cd.send('Target.activateTarget',{targetId});
  const sid=await cd.attach(targetId);
  await cd.send('Page.enable',{},sid);await cd.send('Runtime.enable',{},sid);
  await cd.send('Network.enable',{maxTotalBufferSize:15000000,maxResourceBufferSize:3500000},sid);
  await cd.send('Fetch.enable',{patterns:[{urlPattern:'http://*',requestStage:'Request'},{urlPattern:'https://*',requestStage:'Request'}]},sid);
  await cd.send('Emulation.setDeviceMetricsOverride',viewport,sid);await cd.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1},sid);
  const marker=origin+'/runtime/RUNTIME_COMMIT.txt';
  const checkmarker=await cd.send('Page.navigate',{url:marker},sid);assert(!checkmarker.errorText,checkmarker.errorText);
  await wait(cd,'immutable local runtime origin',()=>cd.evaluate('location.href==='+JSON.stringify(marker)+'&&document.body?.textContent.trim()==='+JSON.stringify(CORE)));
  const record={schemaVersion:1,key:'active-world',worldSeed:fixture.worldSeed,minute:fixture.minute,earthOrigin:null,snapshotBase64:fixture.snapshotBase64};
  // This is the new test profile only. The source checkpoint never leaves RUNNER_TEMP.
  assert.equal(await cd.evaluate('(async()=>{const req=indexedDB.open("LifeLensContinuingWorld",1);req.onupgradeneeded=()=>req.result.createObjectStore("checkpoints",{keyPath:"key"});const db=await new Promise((ok,no)=>{req.onsuccess=()=>ok(req.result);req.onerror=()=>no(req.error)});try{await new Promise((ok,no)=>{const tx=db.transaction("checkpoints","readwrite");tx.oncomplete=ok;tx.onerror=()=>no(tx.error);tx.onabort=()=>no(tx.error);tx.objectStore("checkpoints").add({...'+JSON.stringify(record)+',savedAtWallMs:Date.now()})})}finally{db.close()}return true})()',true),true);
  await cd.send('Page.addScriptToEvaluateOnNewDocument',{source:'('+pauseAtFixture.toString()+')()'},sid);
  const visit=await cd.send('Page.navigate',{url:origin+route},sid);assert(!visit.errorText,visit.errorText);
  const paused=await wait(cd,'actual paused seed checkpoint',()=>cd.evaluate('('+appReady.toString()+')()&&document.querySelector(\'dialog[open] .mobile-world-controls button[title="일시정지"]\')?.getAttribute("aria-pressed")==="true"?document.querySelector("#timeLabel")?.textContent:false'));
  assert.equal(parseWorldMinute(paused),fixture.minute,'Exact seed checkpoint was not paused in time');
  const baseInfo=await cd.send('SystemInfo.getInfo');
  const backend=String(baseInfo.gpu?.auxAttributes?.glRenderer??baseInfo.gpu?.devices?.[0]?.deviceString??'');
  assert(backend.trim(),'Browser rendering backend receipt unavailable');
  const required=[['/runtime/lifelens_core.js',LOADER],['/runtime/lifelens_core.wasm',WASM],['/assets/'+pin.webBundle,BUNDLE]];
  const browserAssets=[];
  for(const [pathname,hash] of required){
   await wait(cd,'exact archived response '+pathname,()=>cd.loaded.has(pathname)&&cd.finished.has(pathname));
   const result=await cd.send('Network.getResponseBody',{requestId:cd.finished.get(pathname)},sid);
   assert.equal(hex(Buffer.from(result.body,result.base64Encoded?'base64':'utf8')),hash,'browser fetched wrong immutable bytes: '+pathname);
   browserAssets.push({pathname,sha256:hash});
  }
  const bootAssets=[...cd.loaded].filter(p=>p.startsWith('/assets/')||p.startsWith('/runtime/')).sort();
  const pi=await cd.send('SystemInfo.getProcessInfo');
  const browserPids=pi.processInfo.filter(p=>p.type.toLowerCase()==='browser').map(p=>p.id);
  assert.equal(browserPids.length,1,'normal browser process receipt missing');
  const platform={kernel:release(),architecture:process.arch,platform:process.platform,cpu:cpus()[0]?.model,cores:cpus().length,
    processName:process.release.name,node:process.version,rendererBackend:backend,browserPid:browserPids[0]};
  const browserSha=hex(JSON.stringify({version,args:cd.args.slice(0,4),attestation,backend,bootAssets,browserAssets,platform}));
  writeFileSync(join(output,'verified-boot.json'),JSON.stringify({pin,fixtureSha256:FIXTURE,browserAssets,platform,attestation,bootAssets})+'\n',{flag:'wx'});
  await delay(1800);
  const clickedAndClosed=await cd.evaluate('('+switchToObservation.toString()+')()');
  if(!clickedAndClosed)await wait(cd,'actual observe speed selected and close setup panel',()=>cd.evaluate('('+finishSwitch.toString()+')()'));
  // A fixed fresh context, same source control/camera settings and no camera input.
  // This receipt records initialization, not a claim of measured numeric camera transforms.
  const cameraReceiptSha256=hex(JSON.stringify({viewport,route,camera:'fresh-profile product default; no pan/zoom or target selection'}));
  const workloadSha256=hex(JSON.stringify({viewport,route,speed:1,durationSeconds:600,setup:'D17 pause then actual observe UI',warmupPausedMs:1800,selected:null,defaultSeed:fixture.worldSeed,cameraReceiptSha256}));
  const hostFingerprint=hex(JSON.stringify({host:hostname(),platform:process.platform,arch:process.arch,release:release(),cpu:cpus()[0]?.model,n:cpus().length,node:process.version}));
  const timing=await recordReleasedFieldArm({send:cd.send,sessionId:sid,getLauncherErrors:()=>cd.errors,
    pin:{...pin,core:CORE,wasm:WASM,loader:LOADER,seed:fixture.worldSeed,checkpointSha256:fixture.sha256,
      cameraReceiptSha256,workloadSha256,hostFingerprint,attestedSpeed:1},
    browser:{version,backend,platform,standardLaunch:true,physicalPhone:false,receiptSha256:browserSha},attestation,
    persistRaw:raw=>writeFileSync(join(output,'current-raw.json'),JSON.stringify(raw)+'\n',{flag:'wx'})});
  assert.equal(timing.beginMinute,fixture.minute,'1x arm did not start on the same exact observed minute');
  cd.clean();
  assert.deepEqual(cd.blockedOrigins,[],'isolation blocked an attempted app network destination; no live comparison');
  const shot=await cd.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false},sid);
  const png=Buffer.from(shot.data,'base64');
  assert(png.length>16000&&png.readUInt32BE(16)===390&&png.readUInt32BE(20)===844,'Wrong screenshot shape');
  const result={...timing,captureSha256:hex(png)};
  writeFileSync(join(output,arm+'.png'),png,{flag:'wx'});
  writeFileSync(join(output,arm+'.json'),JSON.stringify(result)+'\n',{flag:'wx'});
  evidence={arm,pages:pin.pages,core:CORE,attestation,bootAssets,beginMinute:result.beginMinute,
   outcome:'CURRENT_CHARACTERIZATION_NOT_PRODUCT_ACCEPTANCE_RSS_GPU_UNMEASURED',captureSha256:result.captureSha256};
  await cd.send('Target.disposeBrowserContext',{browserContextId});
 }catch(e){evidence.outcome='STOPPED';evidence.failure=String(e.message);throw e;}
 finally{
  process.removeListener('SIGTERM',stop);
  await cd.stop();
  rmSync(profile,{recursive:true,force:true}); // only the fresh profile allocated above
  server.close();server.closeAllConnections();
  writeFileSync(join(output,arm+'-status.json'),JSON.stringify(evidence)+'\n',{flag:'wx'});
 }
}
function selfTest(){
 const r='refs/heads/validation/d07-field-duration-3930-20261220';
 assert(approvedBranch({GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:'sjLim91/lifelens-ue',GITHUB_EVENT_NAME:'push',GITHUB_REF:r}));
 assert(!approvedBranch({GITHUB_ACTIONS:'false',GITHUB_REPOSITORY:'sjLim91/lifelens-ue',GITHUB_EVENT_NAME:'push',GITHUB_REF:r}));
 assert(!approvedBranch({GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:'sjLim91/lifelens-ue',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_REF:r}));
 assert(!approvedBranch({GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:'sjLim91/lifelens-ue',GITHUB_EVENT_NAME:'push',GITHUB_REF:'refs/heads/main'}));
 assert.equal(staticRelative('/?view=2.5d'),'index.html');
 for(const path of ['/./foo','/../a','/%2e%2e/a','/.git/config','/a\\b','/a%00'])assert.equal(staticRelative(path),null);
 assert(attest({body:'You are adequately sandboxed.',rows:[['PID namespaces','Yes'],['Seccomp-BPF sandbox','Yes']]}));
 assert(!attest({body:'You are adequately sandboxed.',rows:[['PID namespaces','Yes']]}));
 assert(!chromeArgs('/isolated').some(x=>/disable-sandbox|no-sandbox|disable-gpu/.test(x)));
 assert.deepEqual(chromeEnv({PATH:'x',XDG_DATA_HOME:'private',AUTH_TOKEN:'private'}),{PATH:'x'});
 console.log('PASS isolated launch/pin controls; no browser, server, or network started');
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 const [mode,...args]=process.argv.slice(2);
 if(mode==='--self-test')selfTest();
 else {assert(mode==='current'&&args.length===4);await runArm(...args);}
}
