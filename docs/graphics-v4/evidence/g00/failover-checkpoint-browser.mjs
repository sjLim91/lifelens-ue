#!/usr/bin/env node
// Read actual IndexedDB checkpoint continuity after browser WebGL context loss.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,mkdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';

const url=process.argv[2],browser=process.argv[3]||'google-chrome',
  output=resolve(process.argv[4]||'field-visual-review.png');
if(!url||!/^https?:\/\//.test(url))throw Error('usage: probe-field URL [chrome] [screenshot.png]');
const profile=mkdtempSync(join(tmpdir(),'lifelens-field-v3-'));
const chrome=spawn(browser,[
  '--headless=new','--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding',
  '--no-first-run','--remote-allow-origins=*','--remote-debugging-port=0',
  `--user-data-dir=${profile}`,'about:blank',
],{stdio:'ignore'});
let socket,sequence=0;
const pending=new Map(),errors=[],sleep=ms=>new Promise(r=>setTimeout(r,ms));
const send=(method,params={})=>new Promise((res,rej)=>{
  const id=++sequence;
  const timeout=setTimeout(()=>{pending.delete(id);rej(Error(method+' timeout'));},45000);
  pending.set(id,{res:x=>{clearTimeout(timeout);res(x);},
    rej:e=>{clearTimeout(timeout);rej(e);}});
  socket.send(JSON.stringify({id,method,params}));
});
try{
  const deadline=Date.now()+80000;
  let port;
  while(Date.now()<deadline){
    try{port=Number(readFileSync(join(profile,'DevToolsActivePort'),'utf8').split('\n')[0]);
      if(port>0)break;}catch{}
    if(chrome.exitCode!==null)throw Error('Chrome closed before field QA');
    await sleep(200);
  }
  assert(port,'Chrome debugging port unavailable');
  const tabs=await(await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const tab=tabs.find(t=>t.type==='page');
  assert(tab?.webSocketDebuggerUrl,'no browser target');
  socket=new WebSocket(tab.webSocketDebuggerUrl);
  socket.addEventListener('message',event=>{
    const msg=JSON.parse(event.data);
    if(msg.id!==undefined){
      const p=pending.get(msg.id);if(!p)return;pending.delete(msg.id);
      if(msg.error)p.rej(Error(msg.error.message));else p.res(msg.result);
    } else if(msg.method==='Runtime.exceptionThrown'){
      errors.push(msg.params?.exceptionDetails?.text??'runtime error');
    }
  });
  await Promise.race([
    new Promise((res,rej)=>{socket.addEventListener('open',res,{once:true});
      socket.addEventListener('error',rej,{once:true});}),
    sleep(12000).then(()=>{throw Error('WebSocket timeout');}),
  ]);
  const evaluate=async expression=>{
    const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if(result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description??result.exceptionDetails.text);
    return result.result.value;
  };
  const rows=[];
  const flush=()=>writeFileSync(output,JSON.stringify({rows,errors},null,2)+'\n');
  async function until(expression,timeout=85000){
    const deadline=Date.now()+timeout;
    while(Date.now()<deadline){
      const value=await evaluate(expression);
      if(value) return value;
      await sleep(500);
    }
    throw Error('Timed out: '+expression);
  }
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride',{width:640,height:480,deviceScaleFactor:1,mobile:false});
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    window.storageFailures=[];
    let lastBanner='';
    const capture=()=>{
      const banner=document.querySelector('.offline-world-banner')?.textContent??'';
      if(banner&&banner!==lastBanner) storageFailures.push({banner,at:performance.now(),time:document.querySelector('#timeLabel')?.textContent});
      lastBanner=banner;
    };
    new MutationObserver(capture).observe(document,{childList:true,subtree:true,characterData:true});
  `});
  const ready="document.querySelector('#status')?.textContent.includes('시뮬레이션 코어 연결됨')";
  await send('Page.navigate',{url});
  await until(ready);
  const bind=()=>evaluate(`(async()=>{
    const moduleUrl=path=>performance.getEntriesByType('resource').find(entry=>new URL(entry.name).pathname===path).name;
    const [{observerStore},{readPersistedWorld}]=await Promise.all(['/src/state/observer-store.ts','/src/runtime/offline-world-store.ts'].map(path=>import(moduleUrl(path))));
    window.auditStore=observerStore.getSnapshot;
    window.auditCheckpoint=async()=>{
      const save=await readPersistedWorld();
      if(!save) return null;
      const {worldSeed,minute,savedAtWallMs,snapshotBase64}=save;
      const bytes=Uint8Array.from(atob(snapshotBase64),x=>x.charCodeAt(0));
      const hash=await crypto.subtle.digest('SHA-256',bytes);
      return {worldSeed,minute,savedAtWallMs,bytes:bytes.length,sha256:Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')};
    };
  })()`);
  await bind();
  const record=async phase=>{
    const value=await evaluate(`(async()=>({phase:${JSON.stringify(phase)},
      seed:auditStore().terrain?.worldSeed,minute:auditStore().world.minute,
      checkpoint:await auditCheckpoint(),fallback:document.querySelector('.render-fallback-banner')?.textContent,
      storageFailures:[...storageFailures],locks:(await navigator.locks.query()).held.filter(x=>x.name==='lifelens-active-core-world').length}))()`);
    rows.push(value);
    flush();
    return value;
  };
  await until("auditCheckpoint().then(save=>!!save)");
  const before=await record('three-before-loss');
  assert.equal(await evaluate("document.getElementById('threeWorldCanvas').style.opacity"),'1');
  await evaluate(`(()=>{
    const canvas=document.getElementById('threeWorldCanvas');
    const context=canvas.getContext('webgl2')??canvas.getContext('webgl');
    context.getExtension('WEBGL_lose_context').loseContext();
  })()`);
  await until("document.getElementById('threeWorldCanvas').style.opacity==='0' && !!document.querySelector('.render-fallback-banner')");
  await record('two-after-loss');
  for(let index=1;index<=3;index++){
    await sleep(11000);
    await record('two-checkpoint-'+index);
  }
  const after=rows.at(-1);
  assert.equal(after.seed,before.seed);
  const target=new URL('/?view=legacy&safe=1',url).href;
  await send('Page.navigate',{url:target});
  await until(`location.href===${JSON.stringify(target)} && ${ready}`);
  await bind();
  await record('safe-reload');
  assert.equal(rows.at(-1).seed,before.seed);
  assert.deepEqual(errors,[]);
}catch(error){console.error(error);process.exitCode=1;}
finally{
  socket?.close();
  chrome.kill('SIGTERM');
  await sleep(400);
  if(chrome.exitCode===null) chrome.kill('SIGKILL');
  rmSync(profile,{recursive:true,force:true});
}
