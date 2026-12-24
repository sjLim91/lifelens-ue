/**
 * Product React gate, NOT the strict observe.html bridge gate.
 * Runs only the pre-existing isolated product server; no browser security
 * switches, product JS injection, virtual clock, or direct Core stepping.
 */
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { StringDecoder } from 'node:string_decoder';
import { setTimeout as delay } from 'node:timers/promises';
import { createHash } from 'node:crypto';
import { pins } from './verify.mjs';
import { actualLatest } from './official-pins.mjs';

const [chrome, resultDir] = process.argv.slice(2);
if(!chrome||!resultDir)throw Error('usage: node react-save-reload.mjs <normal google-chrome> <new result dir>');
assert.equal(process.env.GITHUB_ACTIONS,'true');
assert.equal(process.env.GITHUB_REPOSITORY,'sjLim91/lifelens-ue');
assert.equal(process.env.GITHUB_REF,'refs/heads/validation/a12-1534-production-membership-react');
assert(['push','workflow_dispatch'].includes(process.env.GITHUB_EVENT_NAME));
assert(process.getuid()!==0&&process.env.RUNNER_TEMP,'normal non-root official runner required');
const out=resolve(resultDir);mkdirSync(out,{recursive:true});
const sha=x=>createHash('sha256').update(x).digest('hex');
await actualLatest('candidate');
for(const arm of ['baseline','candidate']){
 assert.equal(sha(readFileSync(arm+'/lifelens_core.js')),pins.js);
 assert.equal(sha(readFileSync(arm+'/lifelens_core.wasm')),arm==='baseline'?pins.baseWasm:pins.candidateWasm);
}
assert.equal(sha(readFileSync('candidate-runtime.mjs')),pins.js);
for(const kind of ['a1','a2'])assert.equal(sha(readFileSync(kind+'-m719.bin')),pins[kind]);
// The previous product server added only this restricted connect/object/frame
// policy. It never modifies the built product HTML or the strict bridge CSP.
const meta=JSON.parse(readFileSync(join(out,'pages-headers.json'),'utf8'));const expectedHeader=meta.security['content-security-policy'];
const profile=mkdtempSync(join(resolve(process.env.RUNNER_TEMP),'a12-real-product-'));
const env=Object.fromEntries(['PATH','HOME','TMPDIR','LANG','LC_ALL'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
const chromeProcess=spawn(chrome,['--headless=new','--lang=en-US','--no-first-run','--remote-debugging-pipe',
 '--disable-background-networking','--user-data-dir='+profile,'about:blank'],{env,stdio:['ignore','ignore','pipe','pipe','pipe']});
const pending=new Map(), tracked=new Map(), decoder=new StringDecoder('utf8');
let nextId=0,buffer='',fatal=null,stderr='';
const end=new Promise(ok=>chromeProcess.once('close',ok));
function fail(e){fatal??=e;for(const v of pending.values())v.bad(fatal);pending.clear();}
chromeProcess.on('error',fail);
chromeProcess.stderr.on('data',b=>{stderr=(stderr+b.toString()).slice(-12000);if(/no usable sandbox/i.test(stderr))fail(Error('normal launch was refused'));});
for(const i of [3,4])chromeProcess.stdio[i].on('error',fail);
end.then(()=>fail(Error('Chrome closed')));
function send(method,params={},sessionId){
 if(fatal)return Promise.reject(fatal);
 return new Promise((resolve,reject)=>{
  const id=++nextId,timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout '+method));},method==='Browser.getVersion'?30000:12000);
  pending.set(id,{ok:x=>{clearTimeout(timer);resolve(x);},bad:e=>{clearTimeout(timer);reject(e);}});
  chromeProcess.stdio[3].write(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})})+'\0',e=>e&&fail(e));
 });
}
chromeProcess.stdio[4].on('data',data=>{
 buffer+=decoder.write(data);
 try{for(let i;(i=buffer.indexOf('\0'))>=0;){
  const v=JSON.parse(buffer.slice(0,i));buffer=buffer.slice(i+1);
  if(v.id){const p=pending.get(v.id);pending.delete(v.id);if(v.error)p?.bad(Error(v.error.message));else p?.ok(v.result);continue;}
  const record=tracked.get(v.sessionId);if(!record)continue;
  const q=v.params??{};
  if(v.method==='Fetch.requestPaused'){
   const url=new URL(q.request.url);
   if(url.origin!==record.origin){record.blocked.push(url.href);
    void send('Fetch.failRequest',{requestId:q.requestId,errorReason:'BlockedByClient'},v.sessionId).catch(fail);
   }else void send('Fetch.continueRequest',{requestId:q.requestId},v.sessionId).catch(fail);
  }else if(v.method==='Network.responseReceived'){
   const r=q.response;record.responses.push({url:r.url,status:r.status,type:q.type,fromServiceWorker:!!r.fromServiceWorker,headers:r.headers});
  }else if(v.method==='Runtime.exceptionThrown'){
   record.errors.push(q.exceptionDetails?.exception?.description??q.exceptionDetails?.text??'runtime error');
  }else if(v.method==='Runtime.consoleAPICalled'&&q.type==='error'){
   record.errors.push((q.args??[]).map(a=>a.value??a.description??a.type).join(' '));
  }else if(v.method==='Page.javascriptDialogOpening'){fail(Error('unrequested product dialog')); }
 }}catch(e){fail(e);}
});
async function evaluate(sid,expression){
 const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,allowUnsafeEvalBlockedByCSP:false},sid);
 if(r.exceptionDetails)throw Error('evaluation failed: '+(r.exceptionDetails.exception?.description??r.exceptionDetails.text));
 return r.result.value;
}
async function wait(label,fn,ms=12000){
 const until=Date.now()+ms;
 do{if(fatal)throw fatal;let v=await fn();if(v)return v;await delay(80);}while(Date.now()<until);
 throw Error('timed out: '+label);
}
async function open(context,origin,kind){
 const target=await send('Target.createTarget',{url:'about:blank',...(context?{browserContextId:context}:{})});
 const {sessionId:sid}=await send('Target.attachToTarget',{targetId:target.targetId,flatten:true});
 await send('Page.enable',{},sid);
 if(origin){
  const record={origin,kind,blocked:[],errors:[],responses:[]};tracked.set(sid,record);
  await send('Runtime.enable',{},sid);await send('Network.enable',{},sid);
  await send('Network.setCacheDisabled',{cacheDisabled:true},sid);
  await send('Fetch.enable',{patterns:[{urlPattern:'*'}]},sid);
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true},sid);
  await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1},sid);
 }
 return {sid,id:target.targetId};
}
async function close(t){if(!t)return;tracked.delete(t.sid);await send('Target.closeTarget',{targetId:t.id});}
async function go(t,url){await send('Page.navigate',{url},t.sid);}
async function top(t){await send('Page.bringToFront',{},t.sid);}
const val=x=>JSON.stringify(x);
async function tap(t,selector,exactText=null){
 const point=await wait('visible exact button '+selector,()=>evaluate(t.sid,`(()=>{const nodes=[...document.querySelectorAll(${val(selector)})].filter(e=>!e.disabled&&(${val(exactText)}===null||e.innerText.trim()===${val(exactText)})&&e.getClientRects().length&&getComputedStyle(e).visibility==='visible');
 if(nodes.length!==1)return false;const e=nodes[0],b=e.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2;if(x<0||x>innerWidth||y<0||y>innerHeight)return false;const hit=document.elementFromPoint(x,y);return hit&&(hit===e||e.contains(hit))?{x,y}:false;})()`));
 await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]},t.sid);
 await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]},t.sid);
}
async function screenshot(t,name){const x=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,fromSurface:true},t.sid);const b=Buffer.from(x.data,'base64');writeFileSync(join(out,name+'.png'),b);return sha(b);}
const clock=s=>{const m=/^(\d+)일차 · (\d{2}):(\d{2})$/.exec(s??'');return m?(Number(m[1])-1)*1440+Number(m[2])*60+Number(m[3]):null;};
async function screen(t){return evaluate(t.sid,`(()=>({location:location.href,status:document.querySelector('#status')?.className,connected:document.querySelector('#status')?.title,pop:document.querySelector('#livingOverlay')?.textContent,time:document.querySelector('#timeLabel')?.textContent,
 csp:[...document.querySelectorAll('meta[http-equiv]')].filter(x=>x.httpEquiv.toLowerCase()==='content-security-policy').map(x=>x.content),
 seed:document.querySelector('dialog[open] .mobile-world-summary button b')?.innerText??null,
 pause:document.querySelector('dialog[open] button[title="일시정지"]')?.getAttribute('aria-pressed')??null,visible:document.visibilityState,dpr:devicePixelRatio,viewport:[innerWidth,innerHeight]}))()`);}
async function ready(t,min){
 return wait('connected exact natural UI',async()=>{
  const x=await screen(t),m=clock(x.time);
  if(x.connected==='시뮬레이션 코어 연결 실패')throw Error('actual product did not connect');
  if(x.connected!=='시뮬레이션 코어 연결됨'||x.pop!=='인구 4'||m===null||m<min)return false;
  assert(m<1080,'UI ran beyond controlled membership interval');assert.equal(x.visible,'visible');assert.equal(x.dpr,1);assert.deepEqual(x.viewport,[390,844]);
  // The immutable product source has no CSP meta. A new strict policy here
  // is not stripped or worked around: stop rather than reinterpret evidence.
  assert.deepEqual(x.csp,[],'unexpected product CSP metadata; hold');
  return x;
 },30000);
}
async function pause(t,min,tag){
 await top(t);await ready(t,min-1);
 await tap(t,'nav[aria-label="주요 관찰 메뉴"] button','메뉴');
 const menu=await wait('actual seed + population menu',async()=>{const r=await screen(t);return r.seed?r:false;});
 assert.equal(menu.seed,'#17');assert.equal(menu.pop,'인구 4');
 const menuHash=await screenshot(t,tag+'-seed-menu');
 await tap(t,'dialog[open] .mobile-menu-grid button > strong','월드 설정');
 await wait('actual observe speed controls',()=>evaluate(t.sid,`Boolean(document.querySelector('dialog[open] .mobile-world-controls button[title="일시정지"]'))`));
 const pressed=await evaluate(t.sid,`document.querySelector('dialog[open] button[title="관찰"]')?.getAttribute('aria-pressed')`);
 if(pressed!=='true')await tap(t,'dialog[open] button[title="관찰"]');
 await wait('world actually advances at 1x',async()=>{const r=await screen(t),m=clock(r.time);if(m!==null&&m>=1080)throw Error('outside interval');return m!==null&&m>=min?true:false;});
 await tap(t,'dialog[open] button[title="일시정지"]');
 const p=await wait('actual pause pressed',async()=>{const r=await screen(t);return r.pause==='true'?r:false;});
 const m=clock(p.time);assert(m>=min&&m<1080);
 await delay(650);assert.equal(clock((await screen(t)).time),m,'time remains paused');
 const pauseHash=await screenshot(t,tag+'-paused-menu');
 await tap(t,'dialog[open] button[aria-label="팝업 닫기"]');
 assert.equal(clock((await screen(t)).time),m);
 const appHash=await screenshot(t,tag+'-paused-app');
 return {minute:m,seed:menu.seed,pop:p.pop,menuHash,pauseHash,appHash};
}
// This is READ ONLY, only in the separate authorized fixture tab. It never
// writes, changes, or simulates Core and never runs in the product page.
async function receipt(qa,origin,arm,kind){
 const row=await evaluate(qa.sid,`(async()=>{if(location.origin!==${val(origin)}||location.pathname!=='/qa-checkpoint.html')throw Error('wrong receipt page');
 const db=await new Promise((ok,bad)=>{const o=indexedDB.open('LifeLensContinuingWorld',1);o.onupgradeneeded=()=>{o.transaction.abort();bad(Error('checkpoint DB absent'));};o.onsuccess=()=>ok(o.result);o.onerror=()=>bad(o.error);});
 try{return await new Promise((ok,bad)=>{const t=db.transaction('checkpoints','readonly'),q=t.objectStore('checkpoints').get('active-world');t.oncomplete=()=>ok(q.result??null);t.onabort=t.onerror=()=>bad(t.error);});}finally{db.close();}})()`);
 if(!row)return null;
 const blob=Buffer.from(row.snapshotBase64,'base64');return {arm,kind,minute:row.minute,sha256:sha(blob),record:row};
}
function assertRuntime(record,origin){
 const entries=record.responses.filter(r=>r.url.startsWith(origin+'/')&&r.status===200);
 for(const file of ['runtime/lifelens_core.js','runtime/lifelens_core.wasm'])
  assert(entries.some(r=>r.url===origin+'/lifelens-ue/'+file&&!r.fromServiceWorker),'expected actual origin runtime retrieved: '+file);
 const docs=entries.filter(r=>r.type==='Document'&&new URL(r.url).pathname==='/lifelens-ue/');
 assert(docs.length>0,'actual product document loaded');
 for(const d of docs){const csp=Object.entries(d.headers).find(([k])=>k.toLowerCase()==='content-security-policy')?.[1];assert.equal(csp,expectedHeader,'actual Pages header');for(const [k,val] of Object.entries(meta.security))assert.equal(Object.entries(d.headers).find(([n])=>n.toLowerCase()===k)?.[1],val,k);}
 assert(!record.responses.some(r=>new URL(r.url).pathname.includes('/runtime-compat/')),'unexpected compatibility fallback');assert.equal(record.blocked.length,0,'external fallback or other external request rejected');
 assert.equal(record.errors.length,0,'product runtime or console errors');
}
const rows=[],failures=[];
try{
 const v=await send('Browser.getVersion');assert.equal(v.product,'Chrome/159.0.8154.58');
 const s=await open();await go(s,'chrome://sandbox/');
 const att=await wait('normal browser protection rows',()=>evaluate(s.sid,`(()=>{if(location.href!=='chrome://sandbox/'||!document.body?.innerText)return false;const rows=[...document.querySelectorAll('tr')].map(r=>[...r.cells].map(c=>c.innerText.trim()));return rows.length?{body:document.body.innerText,rows}:false;})()`));
 assert(att.body.includes('You are adequately sandboxed.'));
 for(const key of ['pid namespaces','network namespaces','seccomp-bpf sandbox','seccomp-bpf sandbox supports tsync']){
  const r=att.rows.filter(x=>x[0]?.toLowerCase()===key);assert.equal(r.length,1);assert.equal(r[0][1],'Yes',key);
 }
 writeFileSync(join(out,'sandbox.json'),JSON.stringify({version:v.product,att},null,2)+'\n');await close(s);
 for(const [i,[arm,kind]] of [['baseline','a1'],['baseline','a2'],['candidate','a1'],['candidate','a2']].entries()){
  const prefix=arm+'-'+kind,origin='http://127.0.0.1:'+(46121+i),url=origin+'/lifelens-ue/?view=2.5d';
  let context,qa,product;
  try{
   context=(await send('Target.createBrowserContext',{disposeOnDetach:true})).browserContextId;
   qa=await open(context,origin,'fixture');
   await go(qa,origin+'/qa-checkpoint.html?arm='+arm+'&case='+kind);await top(qa);
   await tap(qa,'button#seed');
   await wait('actual new fixture receipt',async()=>{
    const x=await evaluate(qa.sid,`document.querySelector('#status')?.textContent??''`);try{const r=JSON.parse(x);assert.equal(r.input,pins[kind]);assert.equal(r.minute,719);return r;}catch{return false;}
   });
   const input=await receipt(qa,origin,arm,kind);assert.equal(input.sha256,pins[kind]);assert.equal(input.minute,719);
   product=await open(context,origin,'product');await go(product,url);
   const p1=await pause(product,720,prefix+'-first');
   const before=await wait('genuine persisted paused React checkpoint',async()=>{const x=await receipt(qa,origin,arm,kind);return x?.minute===p1.minute&&x.record.savedAtWallMs>input.record.savedAtWallMs&&x.sha256!==input.sha256?x:false;},30000);
   writeFileSync(join(out,prefix+'-before.json'),JSON.stringify(before)+'\n');
   assertRuntime(tracked.get(product.sid),origin);
   const networkCheckpoint=tracked.get(product.sid).responses.length;
   await top(product);await send('Page.reload',{ignoreCache:true},product.sid);
   // Observe a fresh document/navigation; never reuse the previous UI state as evidence.
   await wait('real reload document response',()=>tracked.get(product.sid).responses.slice(networkCheckpoint).some(x=>x.type==='Document'&&x.status===200&&x.url===url),25000);
   const p2=await pause(product,p1.minute+1,prefix+'-reloaded');
   const after=await wait('genuine new post-reload React checkpoint',async()=>{const x=await receipt(qa,origin,arm,kind);return x?.minute===p2.minute&&x.record.savedAtWallMs>before.record.savedAtWallMs&&x.sha256!==before.sha256?x:false;},30000);
   assert(after.minute>before.minute);
   writeFileSync(join(out,prefix+'-after.json'),JSON.stringify(after)+'\n');
   const afterNetwork=tracked.get(product.sid);assertRuntime(afterNetwork,origin);assertRuntime({...afterNetwork,responses:afterNetwork.responses.slice(networkCheckpoint)},origin);assert.equal(tracked.get(qa.sid).blocked.length,0);assert.equal(tracked.get(qa.sid).errors.length,0);
   const oracle=execFileSync(process.execPath,['verify-captured.mjs',join(out,prefix+'-before.json'),join(out,prefix+'-after.json')],{encoding:'utf8',cwd:process.cwd(),timeout:30000});
   const proof=JSON.parse(oracle);assert.equal(proof.arm,arm);assert.equal(proof.kind,kind);
   rows.push({arm,kind,oneXActual:true,observations:[p1,p2],oracle:proof});
  }catch(e){
   if(product)try{await screenshot(product,prefix+'-failure');}catch{}
   failures.push({arm,kind,error:e.message});
  }finally{
   for(const t of [qa,product])if(t&&tracked.has(t.sid))writeFileSync(join(out,prefix+'-'+tracked.get(t.sid).kind+'-network.json'),JSON.stringify(tracked.get(t.sid),null,2)+'\n');
   if(product)await close(product);if(qa)await close(qa);
   if(context)await send('Target.disposeBrowserContext',{browserContextId:context});
  }
 }
}finally{
 writeFileSync(join(out,'result.json'),JSON.stringify({scope:'actual product React/IndexedDB gate; separate strict bridge remains FAIL; controlled inputs; not deployed or physical mobile',rows,failures},null,2)+'\n');
 writeFileSync(join(out,'chrome-stderr.txt'),stderr);
 try{await send('Browser.close');}catch{}
 await Promise.race([end,delay(4000).then(()=>chromeProcess.kill())]);rmSync(profile,{recursive:true,force:true});
}
assert.equal(rows.length,4,'all four controls required');assert.deepEqual(failures,[],'no failed control accepted');
console.log('PASS product browser controls; strict isolated CSP bridge is a distinct unresolved gate');
