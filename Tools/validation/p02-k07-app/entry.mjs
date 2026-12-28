import assert from 'node:assert/strict';
import crypto from 'node:crypto';import { spawn } from 'node:child_process';import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
const url='http://127.0.0.1:8765/lifelens-ue/?view=2.5d';const seedurl='http://127.0.0.1:8765/lifelens-ue/controlled-origin.html';const browser='google-chrome';const manifest=null;const sha=b=>crypto.createHash('sha256').update(b).digest('hex');const input=readFileSync('raw/work-1.bin');const initial=input.readUInt32LE(16),version=input.readUInt32LE(8); const debug={hash:sha(input)}; const a=readFileSync('public/lifelens-ue/runtime/lifelens_core.js'), w=readFileSync('public/lifelens-ue/runtime/lifelens_core.wasm');
const profile = mkdtempSync(join(tmpdir(), 'lifelens-live-core-'));
const chrome = spawn(browser, [
  '--headless=new', 
  '--window-size=500,845', '--no-first-run', '--no-default-browser-check',
  '--remote-allow-origins=*', '--remote-debugging-port=0',
  `--user-data-dir=${profile}`, 'about:blank',
], { stdio: 'ignore' });
let socket;
const exceptions = [];
const pending = new Map();
let sequence = 0;
const responses = new Map();
const finished = new Set();
const checked = new Set();
async function verifyBootNetwork(page) {
  if (!manifest) return true;
  if (!matchesPinnedPage(url, expectedWebPath, page.href, page.entryHref)) {
    throw archiveError('document or app entry URL does not match the pinned Pages origin and path');
  }
  return verifyPinnedResponses({ expected, responses, finished, checked, send });
}

const deadline = Date.now() + 50000;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(Error(`DevTools timeout: ${method}`));
    }, 10000);
    pending.set(id, {
      resolve: result => { clearTimeout(timer); resolve(result); },
      reject: error => { clearTimeout(timer); reject(error); },
    });
    socket.send(JSON.stringify({ id, method, params }));
  });
}
try {
  let port;
  while (Date.now() < deadline) {
    try {
      port = Number(readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]);
      if (port > 0) break;
    } catch {}
    if (chrome.exitCode !== null) throw Error(`Chrome exited ${chrome.exitCode}`);
    await sleep(200);
  }
  assert(port, 'Chrome did not expose its remote debugging port');
  const tabs = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const target = tabs.find(tab => tab.type === 'page');
  assert(target?.webSocketDebuggerUrl, 'Chrome did not open a page target');
  socket = new WebSocket(target.webSocketDebuggerUrl);
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    if (message.id !== undefined) {
      const result = pending.get(message.id);
      if (!result) return;
      pending.delete(message.id);
      if (message.error) result.reject(Error(message.error.message));
      else result.resolve(message.result);
      return;
    }
    if (message.method === 'Network.responseReceived') {
      const { requestId, response } = message.params;
      const resource = new URL(response.url);
      const asset = resource.origin + resource.pathname;
      // Compatible/raw Core use the same filenames at other URLs. The
      // backend alternative transports the loader and WASM as one JSON body.
      const runtime = /\/lifelens_core\.(js|wasm)$/.test(resource.pathname)
        || resource.pathname === '/api/runtime/core';
      if (response.status === 200 && runtime) {
        responses.set(requestId, asset);
      }
    }
    if (message.method === 'Network.loadingFinished'
        && responses.has(message.params.requestId)) {
      finished.add(message.params.requestId);
    }
    if (message.method === 'Runtime.exceptionThrown') {
      exceptions.push(
        message.params?.exceptionDetails?.exception?.description
        ?? message.params?.exceptionDetails?.text ?? 'Unknown JS exception',
      );
    }
  });
  await Promise.race([
    new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve, { once: true });
      socket.addEventListener('error', reject, { once: true });
    }),
    sleep(10000).then(() => { throw Error('Chrome DevTools WebSocket connection timed out'); }),
  ]);
  await send('Runtime.enable');
  await send('Page.enable');
  {
    await send('Network.enable', { maxTotalBufferSize: 40000000, maxResourceBufferSize: 10000000 });
  }

  async function ev(expression){let v=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(v.exceptionDetails)throw Error(v.exceptionDetails.exception?.description||v.exceptionDetails.text);return v.result?.value;}
  async function nav(u){let t=await send('Page.navigate',{url:u});if(t.errorText)throw Error(t.errorText);for(let i=0;i<60;++i){try{if((await ev('location.href')).startsWith(u))return;}catch{}await sleep(150);}throw Error('navigation '+u);}
  const extract="({href:location.href,status:document.querySelector('#status')?.textContent||'',living:document.querySelector('#livingOverlay')?.textContent||'',error:document.querySelector('.error-card:not(.hidden) #errorText')?.textContent||'',canvas:[...document.querySelectorAll('canvas')].map(v=>[v.id,v.width,v.height,getComputedStyle(v).display]),text:document.body.innerText.slice(0,2200),buttons:[...document.querySelectorAll('button')].filter(v=>v.offsetWidth>0).slice(0,30).map(b=>[b.id,b.textContent,b.title,b.getAttribute('aria-label')])})";
  async function boot(k){await nav(url);let last;for(let i=0;i<120;++i){try{last=await ev(extract);if(last.status.includes('시뮬레이션 코어 연결됨')&&!last.error&&/인구\s+[1-9]\d*/.test(last.living)){debug[k]=last;const img=await send('Page.captureScreenshot',{format:'png'});writeFileSync('out/'+k+'.png',Buffer.from(img.data,'base64'));return;}if(last.error)throw Error(last.error);}catch(e){if(last?.error)throw e;}await sleep(250);}debug[k]=last;throw Error('boot '+k+': '+JSON.stringify(last));}
  await nav(seedurl); const seed=input.readBigUInt64LE(20).toString();assert(initial>0&&[8,9].includes(version));debug.version=version;debug.initial=initial;const rec={key:'active-world',schemaVersion:1,minute:initial,worldSeed:seed,savedAtWallMs:Date.now(),earthOrigin:null,snapshotBase64:input.toString('base64')};
  const entryPop=await ev("(async()=>{const M=await (await import('./runtime/lifelens_core.js')).default({locateFile:p=>new URL('./runtime/'+p,location.href).href});const s=new M.LifeLensWebClient();if(!s.restoreSnapshotBase64("+JSON.stringify(rec.snapshotBase64)+"))throw Error('original snapshot did not restore');const rr=JSON.parse(s.residentsJson()).residents;const n=rr.filter(x=>x.alive!==false).length;s.delete();return n;})()");assert(entryPop>0);debug.inputPopulation=entryPop;
  await ev("new Promise((res,rej)=>{let db=indexedDB.open('LifeLensContinuingWorld',1);db.onupgradeneeded=()=>db.result.createObjectStore('checkpoints',{keyPath:'key'});db.onsuccess=()=>{let tx=db.result.transaction('checkpoints','readwrite');tx.objectStore('checkpoints').put("+JSON.stringify(rec)+");tx.oncomplete=()=>{db.result.close();res(true)};tx.onerror=()=>rej(tx.error.message)};db.onerror=()=>rej(db.error.message)})");
  // Exclude the fixture decoder in the previous document. Only real app response
  // handles survive this navigation; hash both loaded product assets explicitly below.
  responses.clear();finished.clear();
  await boot('first-real-entry');await sleep(6500);
  const net={};for(const [id,adr] of responses){if(!finished.has(id))continue;let p=new URL(adr),n=p.pathname.split('/').pop();if(!['lifelens_core.js','lifelens_core.wasm'].includes(n))continue;let b=await send('Network.getResponseBody',{requestId:id});net[n]=sha(Buffer.from(b.body,b.base64Encoded?'base64':'utf8'));}debug.net=net;assert.equal(net['lifelens_core.js'],sha(a));assert.equal(net['lifelens_core.wasm'],sha(w));
  debug.preExit=await ev(extract);await nav(seedurl);const persisted=await ev("new Promise((res,rej)=>{let db=indexedDB.open('LifeLensContinuingWorld',1);db.onsuccess=()=>{let q=db.result.transaction('checkpoints').objectStore('checkpoints').get('active-world');q.onsuccess=()=>{res({key:q.result.key,seed:q.result.worldSeed,minute:q.result.minute,wall:q.result.savedAtWallMs});db.result.close()};q.onerror=()=>rej(q.error.message)}})");debug.afterExit=persisted;assert.equal(persisted.seed,seed);assert(persisted.minute>=initial);
  await boot('second-real-entry');const koreanMinute=v=>{const m=/(\d+)일차\s*[·]\s*(\d+):(\d+)/.exec(v.text);assert(m,'실제 한국어 세계시간 미표시');return (Number(m[1])-1)*1440+Number(m[2])*60+Number(m[3]);}; const first=koreanMinute(debug['first-real-entry']),before=koreanMinute(debug.preExit),restored=koreanMinute(debug['second-real-entry']);debug.visibleMinutes={first,before,restored};assert(before>initial&&restored>initial,'복원 이후 실제 경과 미확인');const popPattern=new RegExp('인구\\s+'+entryPop+'(?![0-9])');assert(popPattern.test(debug['first-real-entry'].living)&&popPattern.test(debug['second-real-entry'].living),'원 입력 인구 복원 확인');debug.ua=await ev('navigator.userAgent');debug.exceptions=exceptions;assert.equal(exceptions.length,0);writeFileSync('out/result.json',JSON.stringify(debug,null,2));console.log('ACTUAL_APP_ENTRY_OK',JSON.stringify({seed,initial:initial,checkpoint:persisted.minute,ua:debug.ua,net}));process.exitCode=0;
} catch(e){debug.failure=String(e);debug.exceptions=exceptions;writeFileSync('out/result.json',JSON.stringify(debug,null,2));console.error(e);process.exitCode=1;}finally{socket?.close();chrome.kill('SIGTERM');await sleep(500);if(chrome.exitCode===null)chrome.kill('SIGKILL');}
