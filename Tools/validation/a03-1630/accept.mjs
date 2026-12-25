import {createServer} from 'node:http';
import {readFile,writeFile,mkdtemp,mkdir} from 'node:fs/promises';
import {spawn,execFileSync} from 'node:child_process';
import {resolve,join,extname} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const h=b=>createHash('sha256').update(b).digest('hex'), sleep=m=>new Promise(r=>setTimeout(r,m));
const path=resolve('Tools/validation/a03-1630'),root=resolve('browser-1630'),out=resolve('results-1630');await mkdir(out,{recursive:true});
const pack=JSON.parse(await readFile(join(path,'inputs.json'),'utf8')), data=execFileSync('xz',['-dc'],{input:Buffer.from(pack.xz,'base64')});let offset=0;
const inputs=pack.files.map(x=>{let b=data.subarray(offset,offset+x.bytes);offset+=x.bytes;assert.equal(h(b),x.sha);return {...x,b};});assert.equal(offset,data.length);
const mt={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.wasm':'application/wasm','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp'};
const server=createServer(async(req,res)=>{try{const u=new URL(req.url,'http://127.0.0.1');if(u.pathname==='/seed.html'){res.writeHead(200,{'Content-Type':mt['.html']});return res.end('<!doctype html><title>격리 입력 준비</title>');}
 const file=resolve(root,'.'+decodeURIComponent(u.pathname));if(!file.startsWith(root+'/'))throw Error('outside');
 const bytes=await readFile(file);res.writeHead(200,{'Content-Type':mt[extname(file)]||'application/octet-stream'});res.end(bytes);
}catch(e){res.writeHead(404);res.end('not found');}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
async function run(arm,inp){
 const dir=await mkdtemp(join(tmpdir(),'a03ui-')),chrome=spawn('google-chrome',['--headless=new','--no-first-run','--no-default-browser-check','--window-size=1440,900','--remote-debugging-port=0','--user-data-dir='+dir,'about:blank'],{stdio:['ignore','ignore','pipe']});
 let log='';chrome.stderr.on('data',c=>{log=(log+String(c)).slice(-16000)});let ws,wait=new Map(),next=0,events=[];let shot=async()=>{};
 try{
 let port;for(let n=0;n<150&&!port;n++){try{port=+(await readFile(join(dir,'DevToolsActivePort'),'utf8')).split('\n')[0]}catch{await sleep(100)}}
 assert(port,'native Chrome not started');const target=(await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(t=>t.type==='page');ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});ws.onmessage=e=>{let m=JSON.parse(e.data);if(m.id){let f=wait.get(m.id);if(f){wait.delete(m.id);m.error?f[1](Error(m.error.message)):f[0](m.result)}}else if(m.method==='Runtime.exceptionThrown'||m.method==='Log.entryAdded')events.push(m)};
 const call=(method,params={})=>new Promise((r,j)=>{let id=++next;wait.set(id,[r,j]);ws.send(JSON.stringify({id,method,params}));setTimeout(()=>{if(wait.delete(id))j(Error('CDP timeout: '+method))},20000).unref()});
 const ev=async(expression)=>{let a=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(a.exceptionDetails)throw Error(a.exceptionDetails.exception?.description||a.exceptionDetails.text);return a.result.value;};
 const poll=async(q)=>{let v,last;for(let n=0;n<200;n++){try{v=await ev(q);if(v)return v}catch(e){last=String(e)}await sleep(130)}throw Error('DOM timeout: '+q.slice(0,85)+' '+last+' '+String(await ev('document.body.innerText.slice(0,1100)')))};
 shot=async(key)=>{let p=await call('Page.captureScreenshot',{format:'png',fromSurface:true});let b=Buffer.from(p.data,'base64');await writeFile(join(out,key+'.png'),b);return {bytes:b.length,sha:h(b)};};
 await Promise.all([call('Runtime.enable'),call('Page.enable'),call('Log.enable')]);await call('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
 await call('Page.navigate',{url:origin+'/seed.html'});await poll('document.title==="격리 입력 준비"');
 const seed=await ev(`(async()=>{const db=await new Promise((ok,no)=>{const r=indexedDB.open('LifeLensContinuingWorld',1);r.onupgradeneeded=()=>r.result.createObjectStore('checkpoints',{keyPath:'key'});r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});const v={key:'active-world',schemaVersion:1,worldSeed:'818181',minute:${inp.minute},savedAtWallMs:Date.now(),snapshotBase64:${JSON.stringify(inp.b.toString('base64'))},earthOrigin:null};await new Promise((ok,no)=>{const t=db.transaction('checkpoints','readwrite');t.oncomplete=ok;t.onerror=()=>no(t.error);t.objectStore('checkpoints').put(v)});const got=await new Promise((ok,no)=>{const r=db.transaction('checkpoints').objectStore('checkpoints').get('active-world');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});db.close();return got.snapshotBase64===v.snapshotBase64&&got.minute===v.minute;})()`);assert(seed);
 await call('Page.navigate',{url:origin+'/'+arm+'/index.html?view=2.5d'});await poll("document.querySelectorAll('#observer-panel #residentList .resident-card-button').length===4");
 let names=await ev("Array.from(document.querySelectorAll('#observer-panel #residentList .resident-card-button'),e=>e.querySelector('strong')?.innerText||e.innerText.split('\\n')[0])");
 await ev("document.querySelectorAll('#observer-panel #residentList .resident-card-button')[2].click()");
 const sel="Array.from(document.querySelectorAll('#observer-panel details.resident-mind-panel')).find(d=>d.querySelector('summary')?.textContent.includes('발명과 제작 지식'))";
 await poll("("+sel+")?.querySelector('[aria-label=\"개인 제작 지식\"]')?.textContent.includes('12259336941425454296')");
 await ev("(()=>{let d="+sel+";if(!d.open)d.querySelector('summary').click();d.scrollIntoView({block:'center'});})()");await sleep(250);
 let result=await ev("(()=>{const d="+sel+"; const r=d.getBoundingClientRect();return {text:d.innerText,events:d.querySelector('[aria-label=\"발명 인과 기록\"]')?.innerText,hint:d.querySelector('[aria-label=\"개인 제작 지식\"] .hint')?.innerText,selected:document.querySelectorAll('#observer-panel #residentList .resident-card-button')[2].getAttribute('aria-pressed'),visible:d.open&&r.height>0&&r.top<innerHeight&&r.bottom>0,chrome:navigator.userAgent,loadedRuntime:performance.getEntriesByType('resource').map(e=>e.name).filter(n=>n.includes('lifelens_core')).map(n=>new URL(n).pathname)}})()");
 assert.equal(result.selected,'true');assert(result.visible);assert(result.loadedRuntime.includes('/'+arm+'/runtime/lifelens_core.wasm'));
 let record=inp.name.startsWith('read'),two=inp.name.includes('two');assert(result.hint.includes(two?'재현 가능':'가설·학습 중'));assert(!result.text.includes('작성자 #2')&&!result.text.includes('시범자 #2'));if(arm==='candidate'){assert(result.events.includes(record?'제작 기록 읽기 · 기록 작성자 #1':'제작법 시범 관찰 · 시범자 #4'));assert(result.hint.includes(record?'기록 작성자 #1':'시범자 #4'));}else{assert(result.events.includes('제작법 학습'));assert(!/기록 작성자 #|시범자 #/.test(result.text));}
 return {arm,input:inp.name,sha:inp.sha,bytes:inp.bytes,storedAt:inp.minute,names,result,screen:await shot(arm+'-'+inp.name)};
 }catch(e){try{await shot('failure-'+arm+'-'+inp.name)}catch{}await writeFile(join(out,arm+'-'+inp.name+'-error.log'),String(e.stack)+'\n'+log+'\n'+JSON.stringify(events.slice(-10)));throw e;}
 finally{ws?.close();chrome.kill('SIGTERM');}
}
let rows=[];try{for (let arm of ['stock','candidate'])for(const inp of inputs){const row=await run(arm,inp);rows.push(row);await writeFile(join(out,'result.json'),JSON.stringify({rows},null,2));console.log(arm,inp.name,row.result.hint,row.screen.sha);}assert.equal(rows.length,8);}finally{server.close();}
