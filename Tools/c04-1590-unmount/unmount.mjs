/**
 * Controlled real React unmount and IDB abort test, with normal-product headers.
 * Distinct from immutable strict CSP bridge and from exact product main.tsx.
 * Browser protection stays active; synthetic fixture controls wall time.
 */
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { StringDecoder } from 'node:string_decoder';
import { setTimeout as delay } from 'node:timers/promises';
import { createHash } from 'node:crypto';
import {pins,checkGroup,checkArm} from './check.mjs';
const [chrome,resultDir]=process.argv.slice(2);
assert(process.env.GITHUB_ACTIONS==='true'&&process.env.GITHUB_REPOSITORY==='sjLim91/lifelens-ue'&&process.env.GITHUB_REF==='refs/heads/validation/c04-1590-unmount-browser'&&process.getuid()!==0);
const out=resolve(resultDir);const sha=x=>createHash('sha256').update(x).digest('hex');
const meta=JSON.parse(readFileSync(join(out,'pages-headers.json'),'utf8'));const expectedHeader=meta.security['content-security-policy'];
const profile=mkdtempSync(join(resolve(process.env.RUNNER_TEMP),'c04-unmount-'));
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
   if(url.origin!==record.origin&&!['data:','blob:'].includes(url.protocol)){record.blocked.push(url.href);
    void send('Fetch.failRequest',{requestId:q.requestId,errorReason:'BlockedByClient'},v.sessionId).catch(fail);
   }else void send('Fetch.continueRequest',{requestId:q.requestId},v.sessionId).catch(fail);
  }else if(v.method==='Network.responseReceived'){
   const r=q.response;record.responses.push({url:r.url,status:r.status,type:q.type,requestId:q.requestId,fromServiceWorker:!!r.fromServiceWorker,headers:r.headers});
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
  const record={origin,kind,blocked:[],errors:[],responses:[],consoleLog:[]};tracked.set(sid,record);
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
async function screenshot(t,name){const x=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,fromSurface:true},t.sid);const b=Buffer.from(x.data,'base64');writeFileSync(join(out,name+'.png'),b);return sha(b);}
const rows=[],failures=[];
try{
 const v=await send('Browser.getVersion');assert.match(v.product,/^Chrome\/[0-9.]+$/);
 const s=await open();await go(s,'chrome://sandbox/');
 const att=await wait('normal browser protection rows',()=>evaluate(s.sid,`(()=>{if(location.href!=='chrome://sandbox/'||!document.body?.innerText)return false;const rows=[...document.querySelectorAll('tr')].map(r=>[...r.cells].map(c=>c.innerText.trim()));return rows.length?{body:document.body.innerText,rows}:false;})()`));
 assert(att.body.includes('You are adequately sandboxed.'));
 for(const key of ['pid namespaces','network namespaces','seccomp-bpf sandbox','seccomp-bpf sandbox supports tsync']){
  const r=att.rows.filter(x=>x[0]?.toLowerCase()===key);assert.equal(r.length,1);assert.equal(r[0][1],'Yes',key);
 }
 writeFileSync(join(out,'sandbox.json'),JSON.stringify({version:v.product,att},null,2)+'\n');await close(s);
 for(const [i,[arm,abort]] of [['stock',false],['stock',true],['candidate',false],['candidate',true]].entries()){
  const tag=arm+'-'+(abort?'abort':'complete'),origin='http://127.0.0.1:'+(46201+i);
  let context,page,raw='';
  try{
   context=(await send('Target.createBrowserContext',{disposeOnDetach:true})).browserContextId;
   page=await open(context,origin,'fixture');await go(page,origin+'/probe.html?view=2.5d&code='+arm+'&abort='+Number(abort));await top(page);
   raw=await wait('direct root.unmount and actual IDB terminal transaction result',()=>evaluate(page.sid,`(()=>{const t=document.querySelector('#result')?.textContent;return t&&t!=='RUNNING'?t:false;})()`),110000);
   const record=tracked.get(page.sid),doc=record.responses.filter(r=>r.type==='Document'&&r.status===200&&new URL(r.url).pathname==='/probe.html');
   assert.equal(doc.length,1);const h=Object.fromEntries(Object.entries(doc[0].headers).map(([k,v])=>[k.toLowerCase(),v]));assert.equal(h['content-security-policy'],expectedHeader);for(const [k,val] of Object.entries(meta.security))assert.equal(h[k],val,k);
   const observed=[];
   for(const ext of ['js','wasm']){
    const rr=record.responses.filter(r=>r.url===origin+'/runtime/lifelens_core.'+ext&&r.status===200&&!r.fromServiceWorker);
    assert(rr.length>=1,'actual runtime response not observed: '+ext);observed.push(ext);
   }
   const row={arm,abort,codeSha:pins[arm],raw,errors:record.errors,external:record.blocked,observed,sandbox:true};
   checkArm(row);rows.push(row);
  }catch(e){failures.push({arm,abort,error:String(e),raw});}
  finally{if(page){await screenshot(page,tag).catch(()=>{});writeFileSync(join(out,tag+'-network.json'),JSON.stringify(tracked.get(page.sid),null,2));await close(page);}if(context)await send('Target.disposeBrowserContext',{browserContextId:context});}
 }
 checkGroup(rows);
}finally{
 writeFileSync(join(out,'result.json'),JSON.stringify({scope:'CONTROLLED fixture, exact previously observed stock-ABORT RED, three strict GREEN controls; actual production App and React root.unmount; real Chromium IDB and lock. Live normal product headers reproduced. Controlled Date.now only. NOT normal main.tsx user flow, strict CSP acceptance, natural world/phone or product deployed.',pins,rows,failures},null,2)+'\n');
 writeFileSync(join(out,'chrome-stderr.txt'),stderr);try{await send('Browser.close');}catch{}await Promise.race([end,delay(4000).then(()=>chromeProcess.kill())]);rmSync(profile,{recursive:true,force:true});
}
assert.deepEqual(failures,[]);assert.equal(rows.length,4);
