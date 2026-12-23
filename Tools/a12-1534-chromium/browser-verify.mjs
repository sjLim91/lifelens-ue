import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {readFileSync as read,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {StringDecoder} from 'node:string_decoder';
import {setTimeout as delay} from 'node:timers/promises';
import {digest,pins,same} from './verify.mjs';
import {actualLatest,branch} from './official-pins.mjs';
const mandatory=['pid namespaces','network namespaces','seccomp-bpf sandbox','seccomp-bpf sandbox supports tsync'];
function normalSandbox(report){
 if(report?.location!=='chrome://sandbox/'||typeof report.body!=='string'
   ||!report.body.includes('You are adequately sandboxed.')||!Array.isArray(report.rows))throw Error('live Chrome sandbox page not confirmed');
 for(const name of mandatory){
   const found=report.rows.filter(r=>r[0]?.trim().toLowerCase()===name);
   if(found.length!==1||found[0][1]?.trim()!=='Yes')throw Error('required Chrome sandbox status failed: '+name);
 }
 return {pid:true,network:true,seccomp:true,tsync:true};
}
const [chrome,base,candidate,folder]=process.argv.slice(2);
if(chrome==='--self-test'){
 const stored=base?JSON.parse(read(base,'utf8')).sandbox:null;
 const source=stored?{location:'chrome://sandbox/',body:stored.body,rows:stored.rows}
   :{location:'chrome://sandbox/',body:'Sandbox Status — You are adequately sandboxed.',rows:mandatory.map(k=>[k,'Yes'])};
 normalSandbox(source);
 for(const issue of ['missing','negative','duplicate','page']){
   const bad=JSON.parse(JSON.stringify(source));
   const index=bad.rows.findIndex(r=>r[0].toLowerCase()==='network namespaces');
   if(issue==='missing')bad.rows.splice(index,1);
   if(issue==='negative')bad.rows[index][1]='No';
   if(issue==='duplicate')bad.rows.push([...bad.rows[index]]);
   if(issue==='page')bad.location='about:blank';
   let rejected=false;try{normalSandbox(bad);}catch{rejected=true;}
   same(rejected,true,'unproven attestation refused: '+issue);
 }
 console.log('normal-sandbox row gate positive/negative controls; not browser verification');process.exit(0);
}
if(!folder)throw Error('node browser-verify.mjs <google-chrome> <e79 dir> <c53 official artifact> <fresh m719 directory>');
same(process.env.GITHUB_ACTIONS,'true','official environment');
same(process.env.GITHUB_REPOSITORY,'sjLim91/lifelens-ue','authorized repo');
if(!['push','workflow_dispatch'].includes(process.env.GITHUB_EVENT_NAME))throw Error('scoped validation run only');
same(process.env.GITHUB_REF,branch,'independent validation branch');
if(process.getuid()===0||!process.env.RUNNER_TEMP)throw Error('normal non-root official runner required');
const build=await actualLatest(candidate);
same(await digest(read(join(base,'lifelens_core.wasm'))),pins.baseWasm,'immutable baseline Actions WASM');
const allow=new Map([['/verified-build.json',Buffer.from(JSON.stringify(build),'utf8')]]);
function add(route,file,pin){
 const contents=read(file);allow.set('/'+route,contents);
 if(pin)return digest(contents).then(value=>same(value,pin,'receipt hash '+route));
}
for(const file of ['observe.html','observe.mjs','verify.mjs'])add(file,new URL(file,import.meta.url));
await Promise.all([
 add('runtime.mjs',join(candidate,'lifelens_core.js'),pins.js),
 add('base.wasm',join(base,'lifelens_core.wasm'),pins.baseWasm),
 add('candidate.wasm',join(candidate,'lifelens_core.wasm'),build.wasmSha256),
 add('a1-m719.bin',join(folder,'a1-m719.bin'),pins.a1),
 add('a2-m719.bin',join(folder,'a2-m719.bin'),pins.a2),
]);
same(await digest(read(join(base,'lifelens_core.js'))),pins.js,'identical baseline loader');
const visited=[],denied=[];
const server=createServer((q,r)=>{
 const file=new URL(q.url,'http://127.0.0.1:4202').pathname;
 if(file==='/favicon.ico'){r.writeHead(204);r.end();return;}
 if(q.method!=='GET'||q.headers.host!=='127.0.0.1:4202'||!allow.has(file)){
  denied.push(file);r.writeHead(404);r.end();return;
 }
 visited.push(file);
 const type=file.endsWith('.mjs')?'text/javascript; charset=utf-8':file.endsWith('.html')?'text/html; charset=utf-8':file.endsWith('.wasm')?'application/wasm':file.endsWith('.json')?'application/json; charset=utf-8':'application/octet-stream';
 const buf=allow.get(file);r.writeHead(200,{'Content-Type':type,'Content-Length':buf.length,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});r.end(buf);
});
await new Promise((ok,err)=>{server.once('error',err);server.listen(4202,'127.0.0.1',ok);});
// Reuse the successful #1560 normal stock Chrome launch and live CDP
// navigation/row oracle. This changes observation, not protection.
const profile=mkdtempSync(join(resolve(process.env.RUNNER_TEMP),'a12-1534-live-chrome-'));
const env=Object.fromEntries(['PATH','HOME','TMPDIR','LANG','LC_ALL'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
const browser=spawn(chrome,['--headless=new','--lang=en-US','--no-first-run','--remote-debugging-pipe',
 '--disable-background-networking','--user-data-dir='+profile,'about:blank'],{env,stdio:['ignore','ignore','pipe','pipe','pipe']});
const pending=new Map(),decoder=new StringDecoder('utf8'),blocked=[],errors=[];
const ended=new Promise(ok=>browser.once('close',ok));
let error=null,buf='',stderr='',id=0,session=null;
const fail=e=>{error??=e;for(const p of pending.values())p.reject(error);pending.clear();};
browser.on('error',fail);
ended.then(()=>fail(Error('Chrome closed')));
for(const i of [3,4])browser.stdio[i].on('error',fail);
browser.stderr.setEncoding('utf8').on('data',x=>{
 stderr=(stderr+x).slice(-6500);
 if(/no usable sandbox|remote debugging .* (?:not allowed|disabled|disallowed).*policy/i.test(stderr))
    fail(Error('Chrome refused normal protected launch or permitted diagnostics; no fallback'));
});
function send(method,params={},sid){
 if(error)return Promise.reject(error);
 return new Promise((ok,bad)=>{
   const n=++id, timer=setTimeout(()=>{pending.delete(n);bad(Error('CDP timeout '+method));},n===1?30000:9000);
   pending.set(n,{resolve:r=>{clearTimeout(timer);ok(r);},reject:e=>{clearTimeout(timer);bad(e);}});
   browser.stdio[3].write(JSON.stringify({id:n,method,params,...(sid?{sessionId:sid}:{})})+'\0',e=>e&&fail(e));
 });
}
browser.stdio[4].on('data',bytes=>{
 buf+=decoder.write(bytes);
 try{
   for(let i;(i=buf.indexOf('\0'))>=0;){
     const v=JSON.parse(buf.slice(0,i));buf=buf.slice(i+1);
     if(v.id){
       const p=pending.get(v.id);pending.delete(v.id);
       if(v.error)p?.reject(Error(v.error.message));else p?.resolve(v.result);
       continue;
     }
     if(v.sessionId!==session)continue;
     const q=v.params??{};
     if(v.method==='Runtime.exceptionThrown')errors.push(q.exceptionDetails?.text??'Runtime exception');
     if(v.method==='Runtime.consoleAPICalled'&&q.type==='error')errors.push(q.args?.[0]?.value??'Console error');
     if(v.method==='Page.javascriptDialogOpening')fail(Error('unrequested dialog'));
     if(v.method==='Fetch.requestPaused'){
       const request=new URL(q.request.url);
       if(request.origin!=='http://127.0.0.1:4202'){
         blocked.push(request.origin);void send('Fetch.failRequest',{requestId:q.requestId,errorReason:'BlockedByClient'},session).catch(fail);
       }else void send('Fetch.continueRequest',{requestId:q.requestId},session).catch(fail);
     }
   }
 }catch(e){fail(e);}
});
async function evaluate(expression){
 const x=await send('Runtime.evaluate',{expression,returnByValue:true},session);
 if(x.exceptionDetails)throw Error('live page evaluation failed');
 return x.result.value;
}
async function open(browserContextId){
 const t=await send('Target.createTarget',{url:'about:blank',...(browserContextId?{browserContextId}:{})});
 ({sessionId:session}=await send('Target.attachToTarget',{targetId:t.targetId,flatten:true}));
 await send('Page.enable',{},session);return t.targetId;
}
async function wait(label,check,budget=15000){
 const until=Date.now()+budget;
 do{
    if(error)throw error;
    const val=await check();if(val)return val;await delay(85);
 }while(Date.now()<until);
 throw Error('timed out waiting for live rendered '+label);
}
const attestationFile=join(process.cwd(),'artifacts','a12-1534-chromium','sandbox-attestation.json');
try{
 const version=await send('Browser.getVersion');
 if(version.product!=='Chrome/159.0.8154.58')throw Error('exact approved normal Chrome build not running');
 const tab=await open();
 await send('Page.navigate',{url:'chrome://sandbox/'},session);
 const attestation=await wait('chrome://sandbox/ diagnostic rows',()=>evaluate(`(()=>{
    if(!document.body?.innerText||location.href!=='chrome://sandbox/')return false;
    const rows=[...document.querySelectorAll('tr')].map(r=>[...r.cells].map(c=>c.innerText.trim()));
    return rows.length?{location:location.href,body:document.body.innerText,rows}:false;
 })()`));
 writeFileSync(attestationFile,JSON.stringify({version:version.product,attestation},null,2)+'\n');
 const sandbox=normalSandbox(attestation);
 await send('Target.closeTarget',{targetId:tab});
 const context=await send('Target.createBrowserContext',{disposeOnDetach:true});
 const testTab=await open(context.browserContextId);
 await send('Fetch.enable',{patterns:[{urlPattern:'*'}]},session);
 await send('Network.enable',{},session);
 await send('Network.setCacheDisabled',{cacheDisabled:true},session);
 await send('Network.setBypassServiceWorker',{bypass:true},session);
 await send('Runtime.enable',{},session);
 await send('Page.navigate',{url:'http://127.0.0.1:4202/observe.html'},session);
 const row=await wait('exact Core result',()=>evaluate(`(()=>{
   if(location.href!=='http://127.0.0.1:4202/observe.html')return false;
   const node=document.querySelector('pre#proof');
   return node?.dataset.status?{status:node.dataset.status,text:node.textContent}:false;
 })()`),40000);
 if(row.status!=='pass')throw Error('actual browser verifier rejected result: '+row.text);
 const result=JSON.parse(row.text);
 if(!/Chrome\/159\./.test(result.browser))throw Error('missing exact Chrome browser identity');
 same(result.proof.candidate,build.head,'exact candidate product result');
 for(const f of allow.keys())if(!visited.includes(f))throw Error('resource not actually transported: '+f);
 same(denied.length,0,'unknown requested assets');
 same(blocked.length,0,'no external origins requested');
 same(errors.length,0,'Chrome product errors');
 await send('Target.closeTarget',{targetId:testTab});
 console.log(JSON.stringify({environment:'normal isolated Chromium product WASM bridge; not React UI or deployment',sandbox,attestation,visited,build,result},null,2));
} finally{
 browser.kill('SIGTERM');
 await Promise.race([ended,delay(4000)]);
 browser.kill('SIGKILL');
 rmSync(profile,{recursive:true,force:true});
 await new Promise(ok=>server.close(ok));
}

