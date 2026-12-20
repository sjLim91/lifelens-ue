import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createReadStream,readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync,realpathSync,statSync} from 'node:fs';
import {createServer} from 'node:http';
import {join,sep,extname} from 'node:path';
import {tmpdir,release,cpus} from 'node:os';
import {once} from 'node:events';
import {performance} from 'node:perf_hooks';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {PIN,analyzeObservedFollow,corePositionRows} from './follow-evidence.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const blob=x=>createHash('sha1').update(Buffer.from('blob '+x.length+'\0')).update(x).digest('hex');
const ref='refs/heads/validation/d07-cc5-selected-follow-20261220';
const view='/?view=2.5d';
const probeKey='__lifeLensD07ShortDiagnosticOnly__';
const seedConfirm='현재 세계를 종료하고 시드 #2로 다시 시작할까요?';
function approvedBranch(e){
 return e.GITHUB_ACTIONS==='true'&&e.GITHUB_REPOSITORY==='sjLim91/lifelens-ue'&&e.GITHUB_EVENT_NAME==='push'&&e.GITHUB_REF===ref;
}
const put=(dir,key,value)=>writeFileSync(join(dir,key),JSON.stringify(value,null,2)+'\n',{flag:'wx'});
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
 const errors=[],pending=new Map(),sameOrigin=new Map(),loaded=new Set(),finished=new Map(),blockedOrigins=[];let expectedDialog=null;const acceptedDialog=[];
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
  if(msg.method==='Page.javascriptDialogOpening'){
   if(expectedDialog!==null&&q.type==='confirm'&&q.url===origin+'/?view=2.5d'&&q.message===expectedDialog&&acceptedDialog.length===0){
    const allowed=expectedDialog;expectedDialog=null;
    void send('Page.handleJavaScriptDialog',{accept:true},session).then(()=>acceptedDialog.push(allowed),fail);
   }else fail(Error('Unexpected product dialog; no acceptance'));
  }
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
 return {send,evaluate,attach,stop,clean,errors,loaded,finished,blockedOrigins,args,acceptedDialog,expectSeed2Confirm(){if(expectedDialog!==null||acceptedDialog.length)throw Error('Already expected dialog');expectedDialog='현재 세계를 종료하고 시드 #2로 다시 시작할까요?';}};
}
async function wait(launcher,kind,fn,max=18000){
 const end=Date.now()+max;
 do{launcher.clean();const result=await fn();if(result)return result;await delay(80);}while(Date.now()<end);
 throw Error('Timed out: '+kind);
}

function bridgeScript() {
 const raw=readFileSync(new URL('./follow-evidence.mjs',import.meta.url),'utf8');
 const body=raw.replace(/^export (?=(?:const|function) )/gm,'');
 assert(!/^import |^export /m.test(body),'unexpected verification module shape');
 return '(()=>{'+body+`
  if(Object.hasOwn(globalThis,`+JSON.stringify(probeKey)+`))throw Error('duplicate diagnostic binding');
  let probe=null, tapped=null;
  function trustOne(el){
   if(!el||typeof el.addEventListener!=='function')return;
   el.addEventListener('click',e=>{
    if(e.isTrusted)tapped={id:'1',name:el.querySelector('.resident-title strong')?.textContent?.trim(),trusted:e.isTrusted};
   },{capture:true,once:true});
  }
  Object.defineProperty(globalThis,`+JSON.stringify(probeKey)+`,{value:{
    snapshot:(id=null)=>readVisibleDiagnostic(document,id),
    cards:()=>cardsInActualPopup(document),
    watchCard:(xy,id)=>{
     const e=document.elementFromPoint(...xy)?.closest('dialog[open] button.resident-card-button');
     if(!e)return false;
     const r=readCommittedDiagnostic(e,'resident');
     if(!r||String(r.id)!==id||String(r.id)!=='1')return false;
     trustOne(e);return true;
    },
    input:()=>tapped,
    start:(sex)=>{const c=document.querySelector('.field-observer-world #worldCanvas');probe=startRasterProbe(c,sex);return true;},
    sample:id=>probe?.sample(id)??null,
    stop:()=>{if(!probe)return null;const out=probe.stop();probe=null;return out;},
  },configurable:true});
 })()`;
}
function locate(selector,label,substring=false){
 const candidates=[...document.querySelectorAll(selector)].filter(node=>label===null||
   (substring?(node.querySelector('strong')?.textContent??'').trim()===label:node.textContent.trim()===label));
 if(candidates.length!==1)return null;
 const e=candidates[0], r=e.getBoundingClientRect(), v=window.visualViewport;
 if(r.width<1||r.height<1||e.disabled)return null;
 const x=r.x+r.width/2,y=r.y+r.height/2;
 if(x<0||y<0||x>=(v?.width??innerWidth)||y>=(v?.height??innerHeight)||!e.contains(document.elementFromPoint(x,y)))return null;
 return [x,y];
}
const coordProbe=(s,l,sub)=>'('+locate.toString()+')('+JSON.stringify(s)+','+JSON.stringify(l)+','+JSON.stringify(sub)+')';
const evaluateProbe=(cd,call)=>cd.evaluate('globalThis['+JSON.stringify(probeKey)+'].'+call);
async function tap(cd,sid,xy){
 assert(Array.isArray(xy)&&xy.length===2&&xy.every(Number.isFinite)&&xy[0]>0&&xy[0]<390&&xy[1]>0&&xy[1]<844,'button outside trusted mobile viewport');
 await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:xy[0],y:xy[1],id:1}]},sid);
 await cd.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]},sid);
}
async function tapControl(cd,sid,s,l=null,sub=false){
 await tap(cd,sid,await wait(cd,'actual visible mobile control '+(l??s),()=>cd.evaluate(coordProbe(s,l,sub)),2500));
}
async function tapInScrollingSettings(cd,sid,selector,label=null){
 for(let n=0;n<5;n++){
  const xy=await cd.evaluate(coordProbe(selector,label,false));
  if(xy){await tap(cd,sid,xy);return;}
  const hit=await cd.evaluate(`(()=>{const m=document.querySelector('dialog[open] .mobile-modal-body');const r=m?.getBoundingClientRect();
   if(!r||m.scrollHeight<=m.clientHeight)return null;
   const x=Math.min(innerWidth-18,r.right-20),y=Math.min(innerHeight-80,r.bottom-70);
   return m.contains(document.elementFromPoint(x,y))?[x,y]:null;})()`);
  assert(hit,'settings scroller unavailable; do not synthesize world camera input');
  await cd.send('Input.synthesizeScrollGesture',{x:hit[0],y:hit[1],yDistance:-340,gestureSourceType:'touch',speed:900},sid);
  await delay(120);
 }
 throw Error('Actual mobile seed control not reached within four scroll steps');
}
async function settings(cd,sid) {
 await tapControl(cd,sid,'.mobile-navigation button','메뉴');
 await tapControl(cd,sid,'dialog[open] .mobile-menu-grid button','월드 설정',true);
 await wait(cd,'World Settings popup',()=>cd.evaluate("document.querySelector('dialog[open] #mobile-modal-title')?.textContent.trim()==='월드 설정'"),3000);
}
const closeSettings=(cd,sid)=>tapControl(cd,sid,'dialog[open] button[aria-label="팝업 닫기"]');
async function speed(cd,sid,title){
 const q='dialog[open] .time-speed-control button[title='+JSON.stringify(title)+']';
 if((await cd.evaluate('document.querySelector('+JSON.stringify(q)+')?.getAttribute("aria-pressed")'))!=='true')await tapControl(cd,sid,q);
 await wait(cd,'actual requested speed '+title,()=>cd.evaluate('document.querySelector('+JSON.stringify(q)+')?.getAttribute("aria-pressed")==="true"'),3000);
}
async function bootExact(cd,sid,origin,bytes){
 const visit=await cd.send('Page.navigate',{url:origin+view},sid);assert(!visit.errorText,visit.errorText);
 await wait(cd,'actual field canvas and app initialized',()=>cd.evaluate(`(()=>{const c=document.querySelector('.field-observer-world #worldCanvas');
 return !!(c?.width===390&&c.height>0&&document.visibilityState==='visible'&&document.hasFocus()
 && document.querySelector('#status')?.textContent.includes('시뮬레이션 코어 연결됨'));})()`),22000);
 const evidence=[];
 for(const [path,wanted] of [['/',bytes.html],['/assets/'+PIN.web,bytes.web],['/runtime/lifelens_core.js',bytes.loader],['/runtime/lifelens_core.wasm',bytes.wasm]]){
  await wait(cd,'exact published source '+path,()=>cd.loaded.has(path)&&cd.finished.has(path),7000);
  const found=await cd.send('Network.getResponseBody',{requestId:cd.finished.get(path)},sid);
  const raw=Buffer.from(found.body,found.base64Encoded?'base64':'utf8');
  assert.equal(sha(raw),sha(wanted),'published response hash does not match '+path);
  evidence.push({path,sha256:sha(raw),gitBlob:blob(raw)});
 }
 return evidence;
}
async function independentCore(profile,bytes,samples){
 const url=join(profile,'bare-exact-published-core.mjs');
 writeFileSync(url,bytes.loader,{flag:'wx'});
 assert.equal(sha(bytes.loader),PIN.loader);assert.equal(sha(bytes.wasm),PIN.wasm);
 globalThis.window=globalThis;globalThis.document={currentScript:null};
 globalThis.fetch=async()=>{throw Error('No external Node WASM files permitted');};
 const {default:factory}=await import(pathToFileURL(url));
 const runtime=await factory({wasmBinary:bytes.wasm,locateFile:p=>p});
 return corePositionRows(runtime,samples.map(v=>v.minute),'1');
}
async function run(root,out,binary){
 assert(approvedBranch(process.env),'Exact push-only validation ref required');
 assert.equal(process.version,'v24.22.3','Different Node runtime');
 const app=realpathSync(root);
 const bytes={html:readFileSync(join(app,'index.html')),web:readFileSync(join(app,'assets',PIN.web)),
   loader:readFileSync(join(app,'runtime/lifelens_core.js')),wasm:readFileSync(join(app,'runtime/lifelens_core.wasm'))};
 assert.equal(blob(bytes.html),PIN.htmlBlob);assert.equal(blob(bytes.web),PIN.webBlob);
 assert(bytes.html.toString('utf8').includes('./assets/'+PIN.web));
 assert.equal(sha(bytes.loader),PIN.loader);assert.equal(sha(bytes.wasm),PIN.wasm);
 assert.equal(readFileSync(join(app,'runtime/RUNTIME_COMMIT.txt'),'utf8').trim(),PIN.core);
 mkdirSync(out,{recursive:true});
 const {server,origin}=await serve(app);
 const profile=mkdtempSync(join(tmpdir(),'lifelens-d07-selected-synthetic-'));
 const cd=makeLaunch(binary,profile,origin);
 const onSignal=()=>{void cd.stop();}; process.once('SIGTERM',onSignal);
 let step='SANDBOX', captureActive=false, sid, end;
 let result={outcome:'STOPPED',scope:'short selected D07 diagnostic only',pin:PIN};
 try{
  const version=(await cd.send('Browser.getVersion')).product;
  const attarget=await cd.send('Target.createTarget',{url:'about:blank'});
  const aid=await cd.attach(attarget.targetId);
  await cd.send('Page.enable',{},aid);await cd.send('Page.navigate',{url:'chrome://sandbox/'},aid);
  const att=await wait(cd,'original sandbox attestation',()=>cd.evaluate("(()=>location.href==='chrome://sandbox/'&&document.querySelectorAll('tr').length?{body:document.body.innerText,rows:[...document.querySelectorAll('tr')].map(r=>[...r.cells].map(c=>c.innerText.trim()))}:null)()"));
  assert(attest(att),'Normal Chrome sandbox unverified; no fallback');
  result.sandbox=att;
  await cd.send('Target.closeTarget',{targetId:attarget.targetId});
  const {browserContextId}=await cd.send('Target.createBrowserContext',{disposeOnDetach:true});
  const {targetId}=await cd.send('Target.createTarget',{url:'about:blank',browserContextId});
  await cd.send('Target.activateTarget',{targetId});
  sid=await cd.attach(targetId);
  await cd.send('Page.enable',{},sid);await cd.send('Runtime.enable',{},sid);
  await cd.send('Network.enable',{maxTotalBufferSize:18000000,maxResourceBufferSize:4500000},sid);
  await cd.send('Fetch.enable',{patterns:[{urlPattern:'http://*',requestStage:'Request'},{urlPattern:'https://*',requestStage:'Request'}]},sid);
  await cd.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true},sid);
  await cd.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1},sid);
  step='EXACT_BOOT';
  const boot=await bootExact(cd,sid,origin,bytes);
  const si=await cd.send('SystemInfo.getInfo'),pi=await cd.send('SystemInfo.getProcessInfo');
  const backend=String(si.gpu?.auxAttributes?.glRenderer??si.gpu?.devices?.[0]?.deviceString??'');
  const pids=pi.processInfo.filter(p=>p.type.toLowerCase()==='browser').map(p=>p.id);
  assert(backend.trim()&&pids.length===1,'Chrome renderer receipt unavailable');
  result.browser={version,backend,pid:pids[0],platform:process.platform,kernel:release(),cpu:cpus()[0]?.model,physicalPhone:false};
  result.boot=boot;
  put(out,'exact-public-boot.json',result);
  await cd.evaluate(bridgeScript());
  step='TRUSTED_FRESH_SEED';
  await settings(cd,sid);
  await speed(cd,sid,'일시정지');
  await tapInScrollingSettings(cd,sid,'dialog[open] .mobile-settings-disclosure > summary','새 세계 · 시드로 다시 시작');
  const seedInput='dialog[open] input[placeholder="재현할 시드 입력"]';
  await tapInScrollingSettings(cd,sid,seedInput);
  assert(await cd.evaluate('document.activeElement?.matches('+JSON.stringify(seedInput)+')'),'trusted seed input did not receive focus');
  await cd.send('Input.insertText',{text:'2'},sid);
  await wait(cd,'actual synthetic seed input',()=>cd.evaluate('document.querySelector('+JSON.stringify(seedInput)+')?.value==="2"'),2500);
  cd.expectSeed2Confirm();
  await tapInScrollingSettings(cd,sid,'dialog[open] button.mobile-full-button','입력한 시드로 생성');
  await wait(cd,'trusted exact seed dialog',()=>cd.acceptedDialog.length===1,2600);
  assert.deepEqual(cd.acceptedDialog,[seedConfirm]);
  step='FRESH_COMMITTED_DIAGNOSTIC';
  const init=await wait(cd,'new seed2 browser committed diagnostic available',()=>evaluateProbe(cd,'snapshot()'),5500);
  assert(init&&!init.modalOpen&&init.minute>=480&&init.minute<=520,'actual seeded live app did not expose a timely committed sample');
  step='TRUSTED_SELECTED_RESIDENT';
  await settings(cd,sid);
  await speed(cd,sid,'일시정지');await closeSettings(cd,sid);
  await tapControl(cd,sid,'.mobile-navigation button','주민');
  const card=await wait(cd,'actual mobile fixed #1 card with observed grid',async()=>{
   const cards=await evaluateProbe(cd,'cards()');const ids=(cards??[]).filter(r=>r.id==='1');return ids.length===1?ids[0]:null;
  },4500);
  assert(await evaluateProbe(cd,'watchCard('+JSON.stringify(card.buttonCenter)+',"1")'),'cannot observe actual card hit target');
  await tap(cd,sid,card.buttonCenter);
  const receipt=await wait(cd,'trusted selected resident click',()=>evaluateProbe(cd,'input()'),3300);
  const selected=await wait(cd,'committed existing resident #1, actual popup closed',async()=>{
   const r=await evaluateProbe(cd,'snapshot("1")');return r&&!r.modalOpen&&r.selected?.nameShown===card.name?r:null;
  },4000);
  assert(receipt.id==='1'&&receipt.name===card.name&&receipt.trusted&&selected.selected.id===card.id,'not actual exact selected resident');
  assert(selected.minute>=480&&selected.minute<=525,'selected resident at wrong starting window; no replay injection');
  put(out,'trusted-ui-receipt.json',{init,card,selected,receipt,acceptedDialog:cd.acceptedDialog,directStateInjections:0});
  await settings(cd,sid);await speed(cd,sid,'관찰');await closeSettings(cd,sid);
  step='TWELVE_SECONDS';
  const active=await wait(cd,'selected field resumed actual 1x',async()=>{
   const r=await evaluateProbe(cd,'snapshot("1")');return r&&!r.modalOpen&&r.speed===1&&r.foreground?r:null;
  },3500);
  assert(await evaluateProbe(cd,'start('+JSON.stringify(active.selected.sex)+')'),'could not observe actual field canvas');
  captureActive=true;
  const at=performance.now(), samples=[];
  for(let k=0;k<24;k++){
   await delay(Math.max(0,120+k*500-(performance.now()-at)));
   const s=await evaluateProbe(cd,'sample("1")');if(s)samples.push(s);
  }
  await delay(Math.max(0,12040-(performance.now()-at)));
  const raw=await evaluateProbe(cd,'stop()');captureActive=false;
  assert(raw,'no field observation buffer');
  put(out,'raw-selected-field.json',{samples,raw});
  cd.clean();
  assert.deepEqual(cd.blockedOrigins,[],'product attempted non-archive network; not pinned-only');
  step='INDEPENDENT_WASM_COMPARE';
  assert(samples.length>=15&&samples[0].minute<=550,'incomplete, late or inaccessible diagnostic; no false evidence');
  const oracle=await independentCore(profile,bytes,samples);
  put(out,'exact-published-core-oracle.json',oracle);
  const metrics=await cd.send('Page.getLayoutMetrics',{},sid);
  const vp=await cd.evaluate('[innerWidth,innerHeight,devicePixelRatio]');
  const visual=(await cd.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false},sid)).data;
  const png=Buffer.from(visual,'base64');
  assert(png.length>16000&&png.readUInt32BE(16)===390&&png.readUInt32BE(20)===844,'wrong actual selected screenshot size');
  writeFileSync(join(out,'selected.png'),png,{flag:'wx'});
  const verdict=analyzeObservedFollow({tracked:'1',firstName:card.name,samples,raw,oracle,
    attestation:{normalSandbox:true,appErrors:cd.errors.length,sourceVerified:true,viewport:vp},
    inputReceipt:{trustedSelection:receipt.trusted,directStateInjections:0}});
  put(out,'short-decision.json',{verdict,begin:samples[0].minute,end:samples.at(-1).minute,
    captured:raw.elapsedMs,viewport:vp,visualSize:[metrics.cssVisualViewport.clientWidth,metrics.cssVisualViewport.clientHeight],screenshotSha256:sha(png)});
  result={...result,outcome:verdict.disposition,truth:verdict};
  end=await cd.send('Target.disposeBrowserContext',{browserContextId});
  assert.equal(verdict.disposition,'SHORT_SELECTED_FOLLOW_FEASIBLE','actual short selected-resident proof inconclusive');
 }catch(e){
  result.outcome='STOPPED_OR_INCONCLUSIVE';result.stoppedAt=step;result.failure=String(e.message);
  if(captureActive&&sid){try{const raw=await evaluateProbe(cd,'stop()');if(raw)put(out,'partial-raw-selected-field.json',raw);}catch{}}
  throw e;
 }finally{
  process.removeListener('SIGTERM',onSignal);await cd.stop();rmSync(profile,{recursive:true,force:true});
  server.close();server.closeAllConnections();put(out,'short-status.json',result);
 }
}
function sanity(){
 assert(approvedBranch({GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:'sjLim91/lifelens-ue',GITHUB_EVENT_NAME:'push',GITHUB_REF:ref}));
 assert(!approvedBranch({GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:'sjLim91/lifelens-ue',GITHUB_EVENT_NAME:'push',GITHUB_REF:'refs/heads/main'}));
 assert(!approvedBranch({GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:'sjLim91/lifelens-ue',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_REF:ref}));
 assert(attest({body:'You are adequately sandboxed.',rows:[['PID namespaces','Yes'],['Seccomp-BPF sandbox','Yes']]}));
 assert(!chromeArgs('/fresh').some(x=>/no-sandbox|disable-sandbox|disable-gpu/.test(x)));
 assert.equal(staticRelative('/?view=2.5d'),'index.html');
 for(const p of ['/./foo','/../a','/%2e%2e/a','/.git/config','/a\\b','/a%00'])assert.equal(staticRelative(p),null);
 assert(!/indexedDB|localStorage|sessionStorage|\.click\(|evaluateOnNewDocument|page\.route/i.test(readFileSync(fileURLToPath(import.meta.url),'utf8').split('function sanity(')[0]));
 const b=bridgeScript();
 assert(!/^(?:import|export) /m.test(b));
 new Function(b); // compile verification observers without evaluating the browser hook
 console.log('D07 short launcher guards passed. No browser execution.');
}
const [mode,...argv]=process.argv.slice(2);
if(mode==='--self-test')sanity();
else {assert.equal(mode,'selected');assert.equal(argv.length,3);await run(...argv);}
