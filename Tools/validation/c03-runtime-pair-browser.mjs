import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, writeFileSync, appendFileSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, resolve, extname, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { createServer } from 'node:http';
const [arm,scenario]=process.argv.slice(2);assert(['stock','candidate'].includes(arm));assert(['js-fails','wasm-fails','normal'].includes(scenario));
const OUT='loader-proof/'+arm+'-'+scenario;mkdirSync(OUT,{recursive:true});
const log=(stage,data)=>{console.log(JSON.stringify({stage,data}));appendFileSync(OUT+'/journal.jsonl',JSON.stringify({at:new Date().toISOString(),stage,data})+'\n')},sleep=ms=>new Promise(r=>setTimeout(r,ms));
const profile=mkdtempSync(join(tmpdir(),'c03-empty-'));
const runtime='exact-pages/runtime', bytes={js:readFileSync(runtime+'/lifelens_core.js'),wasm:readFileSync(runtime+'/lifelens_core.wasm')},dist=resolve(arm+'/web/dist');
const failed=scenario==='js-fails'?'js':'wasm',slow=failed==='js'?'wasm':'js',typed=ext=>ext==='js'?'text/javascript':'application/wasm';
let written=0,atFallback=null,finished=false,closed=false,failures=0,fallback=0,firstChunk,allClosed;
const slowStarted=new Promise(r=>firstChunk=r),slowEnded=new Promise(r=>allClosed=r),requests=[];
const srv=createServer(async(req,res)=>{try{const p=new URL(req.url,'http://localhost').pathname;const ext=p.endsWith('.wasm')?'wasm':'js';if(p.startsWith('/runtime/')||p.startsWith('/runtime-compat/')){
   const compat=p.startsWith('/runtime-compat/');if(!/\/lifelens_core\.(wasm|js)$/.test(p)){res.writeHead(404).end();return;}
   requests.push(p);if(compat){if(atFallback===null)atFallback=written;fallback++;}
   if(compat||scenario==='normal'){res.setHeader('content-type',typed(ext));res.setHeader('cache-control','no-store');res.end(bytes[ext]);return;}
   if(ext===failed){await slowStarted;await sleep(20);failures++;res.writeHead(503,{'content-type':'text/plain'}).end('service unavailable');return;}
   res.writeHead(200,{'Content-Type':typed(ext),'Content-Length':bytes[ext].length,'Cache-Control':'no-store'});let pos=0,timer;function chunk(){if(res.destroyed)return;const n=Math.min(pos+(ext==='js'?256:4096),bytes[ext].length);res.write(bytes[ext].subarray(pos,n));written+=n-pos;pos=n;if(pos===bytes[ext].length){finished=true;clearInterval(timer);res.end();}}
   res.on('close',()=>{clearInterval(timer);closed=true;allClosed()});chunk();firstChunk();timer=setInterval(chunk,4);return;
 }
 const file=resolve(dist,'.'+(p==='/'?'/index.html':decodeURIComponent(p)));if(!file.startsWith(dist+sep)||!existsSync(file)||!statSync(file).isFile()){res.writeHead(404).end();return;}
 const mime={'.html':'text/html;charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.wasm':'application/wasm'};res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'}).end(readFileSync(file));
 }catch(e){res.writeHead(500).end('local test fixture error');log('server-failure',String(e));}});
await new Promise((ok,no)=>{srv.on('error',no);srv.listen(0,'127.0.0.1',ok)});const root='http://127.0.0.1:'+srv.address().port+'/';
const browser=spawn('google-chrome',['--headless=new','--no-first-run','--no-default-browser-check','--remote-debugging-pipe','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe','pipe','pipe']});
browser.stderr.on('data',s=>appendFileSync(OUT+'/chrome.log',s));
let next=0,buffer=Buffer.alloc(0),dead=false;const pending=new Map,targets=new Map,digests=new Map;
browser.on('exit',(code,signal)=>{dead=true;for(const {reject} of pending.values())reject(Error('Chrome exit '+code+'/'+signal));});
function cmd(method,params={},sessionId){if(dead)return Promise.reject(Error('Chrome closed'));const id=++next;return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout '+method))},12000);pending.set(id,{resolve:r=>{clearTimeout(timer);resolve(r)},reject:e=>{clearTimeout(timer);reject(e)}});browser.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0');});}
browser.stdio[4].on('data',s=>{buffer=Buffer.concat([buffer,s]);let i;while((i=buffer.indexOf(0))>=0){const msg=JSON.parse(buffer.subarray(0,i).toString());buffer=buffer.subarray(i+1);if(msg.id){const q=pending.get(msg.id);if(q){pending.delete(msg.id);msg.error?q.reject(Error(msg.error.message)):q.resolve(msg.result);}continue;}const t=targets.get(msg.sessionId);if(!t)continue;if(msg.method==='Network.responseReceived'){const p=msg.params;const u=new URL(p.response.url);u.search='';u.hash='';if(digests.has(u.href)){t.assets.set(p.requestId,{url:u.href,status:p.response.status});}}if(msg.method==='Network.loadingFinished')t.done.add(msg.params.requestId);if(msg.method==='Runtime.exceptionThrown')log('pageException',{role:t.role,text:msg.params.exceptionDetails?.exception?.description||msg.params.exceptionDetails?.text});}});
async function evaluate(t,expression){const r=await cmd('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true},t.session);if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;}
async function poll(label,fn,ms=35000){const until=Date.now()+ms;let last;while(Date.now()<until){try{last=await fn();if(last)return last;}catch(e){last=String(e);}await sleep(100);}throw Error(label+' timeout ('+String(last)+')');}
async function open(role){const {targetId}=await cmd('Target.createTarget',{url:'about:blank'});const {sessionId}=await cmd('Target.attachToTarget',{targetId,flatten:true});const t={role,id:targetId,session:sessionId,assets:new Map,done:new Set};targets.set(sessionId,t);await cmd('Page.enable',{},sessionId);await cmd('Runtime.enable',{},sessionId);await cmd('Network.enable',{maxTotalBufferSize:32000000,maxResourceBufferSize:11000000},sessionId);await cmd('Network.setCacheDisabled',{cacheDisabled:true},sessionId);await cmd('Emulation.setDeviceMetricsOverride',{width:1250,height:820,deviceScaleFactor:1,mobile:false},sessionId);await cmd('Page.addScriptToEvaluateOnNewDocument',{source:"try{localStorage.setItem('lifelens.web.renderMode','legacy-canvas')}catch{}"},sessionId);if(role==='restore')await cmd('Page.addScriptToEvaluateOnNewDocument',{source:"const on=()=>{const b=document.querySelector('button[title=일시정지]');if(document.querySelector('#status')?.textContent.includes('코어 연결됨')&&b&&!b.disabled&&b.getAttribute('aria-pressed')!=='true'){b.click();o.disconnect()}};const o=new MutationObserver(on);o.observe(document,{subtree:true,childList:true,attributes:true,characterData:true});"},sessionId);await cmd('Page.navigate',{url:root+'?k08-public-idb-proof='+role},sessionId);return t;}

try{const version=await cmd('Browser.getVersion');log('environment',{arm,scenario,chrome:version.product,security:'normal; private debugging pipe',input:'two exact Web builds; same archived Core; local fault-injected server, not the publicly served app'});
 const page=await open('owner');const ready=await poll('actual Core connects and residents visible',async()=>{const r=await evaluate(page,"({status:document.querySelector('#status')?.textContent,population:document.querySelector('#livingOverlay')?.textContent,time:document.querySelector('#timeLabel')?.textContent,error:document.querySelector('#errorText')?.textContent})");return r.status?.includes('코어 연결됨')&&/인구\s+4/.test(r.population||'')&&r;},40000);
 if(scenario!=='normal'){await Promise.race([slowEnded,sleep(6000)]);assert(closed&&failures===1&&fallback>=2);if(arm==='stock'){assert(finished&&written===bytes[slow].length);}else{assert(!finished&&written<bytes[slow].length);}}
 else{assert.equal(failures,0);assert.equal(fallback,0);assert(requests.some(x=>x.endsWith('/lifelens_core.wasm')));}
 const {data}=await cmd('Page.captureScreenshot',{format:'png'},page.session);writeFileSync(OUT+'/ready.png',Buffer.from(data,'base64'));
 log('PASS',{arm,scenario,ready,failedHttp:failures,compatRequests:fallback,serverBytesWritten:written,serverBytesWhenFallbackBegan:atFallback,serverBytesAfterFallback:atFallback===null?0:written-atFallback,bodyLength:bytes[slow].length,transmittedEntireBody:finished,serverSawClose:closed,requests});}
 catch(e){log('FAIL',String(e?.stack||e));process.exitCode=1;}finally{try{await cmd('Browser.close')}catch{}browser.kill('SIGTERM');srv.closeAllConnections();srv.close();}
