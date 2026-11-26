#!/usr/bin/env node
// Observe the existing same-origin Core writer gate with two Chromium tabs and trace lock transfer after owner closure.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';

const url=process.argv[2],browser=process.argv[3]||'google-chrome',
  output=resolve(process.argv[4]||'writer-handoff.json');
if(!url||!/^https?:\/\//.test(url))throw Error('usage: writer-contention-browser URL [chromium] [output.json]');
const profile=mkdtempSync(join(tmpdir(),'lifelens-field-v3-'));
const chrome=spawn(browser,[
  '--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-background-timer-throttling','--disable-renderer-backgrounding',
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
  const getTabs=async()=>await(await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const tab=(await getTabs()).find(candidate=>candidate.type==='page');
  assert(tab?.webSocketDebuggerUrl,'no browser target');
  async function connect(target) {
    socket?.close();
    socket=new WebSocket(target.webSocketDebuggerUrl);
    socket.addEventListener('message',event=>{
      const msg=JSON.parse(event.data);
      if(msg.id!==undefined){
        const p=pending.get(msg.id);
        if(!p)return;
        pending.delete(msg.id);
        if(msg.error)p.rej(Error(msg.error.message));else p.res(msg.result);
      } else if(msg.method==='Runtime.exceptionThrown'){
        errors.push(msg.params?.exceptionDetails?.text??'runtime error');
      }
    });
    await Promise.race([
      new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});
        socket.addEventListener('error',reject,{once:true});}),
      sleep(12000).then(()=>{throw Error('WebSocket timeout');}),
    ]);
  }
  await connect(tab);
  const evaluate=async expression=>{
    const response=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});
    if(response.exceptionDetails) throw Error(response.exceptionDetails.exception?.description??response.exceptionDetails.text);
    return response.result.value;
  };
  async function until(expression){
    const deadline=Date.now()+70000;
    while(Date.now()<deadline){
      const value=await evaluate(expression);
      if(value) return value;
      await sleep(750);
    }
    throw Error('Timed out: '+expression);
  }
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  await send('Page.navigate',{url});
  await until("document.querySelector('#status')?.textContent.includes('시뮬레이션 코어 연결됨')");
  const locks=()=>evaluate("navigator.locks.query().then(result=>result.held.filter(lock=>lock.name==='lifelens-active-core-world'))");
  const readState=()=>evaluate(`(async()=>{
    const load=path=>import(performance.getEntriesByType('resource').find(entry=>new URL(entry.name).pathname===path).name);
    const [{observerStore},{readPersistedWorld}]=await Promise.all([
      load('/src/state/observer-store.ts'),load('/src/runtime/offline-world-store.ts')
    ]);
    const save=await readPersistedWorld();
    if(!save) return null;
    const bytes=Uint8Array.from(atob(save.snapshotBase64),value=>value.charCodeAt(0));
    const hash=await crypto.subtle.digest('SHA-256',bytes);
    const state=observerStore.getSnapshot();
    return {
      seed:state.terrain?.worldSeed,
      liveMinute:state.world.minute,
      checkpoint:{
        seed:save.worldSeed,
        minute:save.minute,
        sha256:Array.from(new Uint8Array(hash),byte=>byte.toString(16).padStart(2,'0')).join('')
      }
    };
  })()`);
  await evaluate(`(()=>{
    const controls=document.querySelector('.seed-replay');
    controls.open=true;
    const input=controls.querySelector('input');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'12345');
    input.dispatchEvent(new Event('input',{bubbles:true}));
  })()`);
  await sleep(200);
  await evaluate("setTimeout(()=>document.querySelector('.seed-replay button').click(),0); true");
  await until("import('/src/state/observer-store.ts').then(({observerStore})=>observerStore.getSnapshot().terrain?.worldSeed==='12345')");
  const before=await locks();
  assert.equal(before.length,1);
  assert.equal(before[0].mode,'exclusive');
  assert(before[0].clientId);
  const opener=await evaluate(`(()=>{window.peer=window.open(${JSON.stringify(url)},'writer-contention-probe');return !!peer})()`);
  assert(opener);
  const rejected=await until("peer?.document?.body?.innerText.includes('다른 탭에서 LifeLens 월드를 실행 중입니다')");
  const during=await locks();
  assert.deepEqual(during,before);
  assert.equal(await evaluate("peer.document.querySelector('#status')?.textContent.includes('시뮬레이션 코어 연결됨')"),false);
  await until("(async()=>{const entry=performance.getEntriesByType('resource').find(item=>new URL(item.name).pathname==='/src/runtime/offline-world-store.ts');return !!(await (await import(entry.name)).readPersistedWorld());})()");
  await send('Page.bringToFront');
  let original;
  const checkpointDeadline=Date.now()+30000;
  while(Date.now()<checkpointDeadline){
    const state=await readState();
    if(state?.checkpoint.seed==='12345'){
      original=state;
      break;
    }
    await sleep(500);
  }
  assert(original,'expected seed 12345 checkpoint');
  const peerTarget=(await getTabs()).find(target=>target.type==='page' && target.id!==tab.id);
  assert(peerTarget,'no peer browser target');
  await connect(peerTarget);
  await send('Runtime.enable');
  await send('Page.enable');
  assert((await send('Target.closeTarget',{targetId:tab.id})).success);
  await until("navigator.locks.query().then(result=>!result.held.some(lock=>lock.name==='lifelens-active-core-world'))");
  const released=await locks();
  assert.deepEqual(released,[]);
  const releasedCheckpoint=(await readState()).checkpoint;
  assert.equal(releasedCheckpoint.seed,original.checkpoint.seed);
  assert(releasedCheckpoint.minute>=original.checkpoint.minute);
  await send('Page.reload');
  await until("document.querySelector('#status')?.textContent.includes('시뮬레이션 코어 연결됨')");
  const after=await locks();
  const successor=await readState();
  assert.equal(after.length,1);
  assert.equal(after[0].mode,'exclusive');
  assert(after[0].clientId);
  assert.notEqual(after[0].clientId,before[0].clientId);
  assert.equal(successor.seed,original.seed);
  assert.equal(successor.checkpoint.seed,original.checkpoint.seed);
  assert(successor.liveMinute>=releasedCheckpoint.minute);
  assert.deepEqual(errors,[]);
  writeFileSync(output,JSON.stringify({before,during,released,after,rejected,original,releasedCheckpoint,successor,errors},null,2)+'\n');
}catch(error){console.error(error);process.exitCode=1;}
finally{
  socket?.close();
  chrome.kill('SIGTERM');
  await sleep(400);
  if(chrome.exitCode===null) chrome.kill('SIGKILL');
  rmSync(profile,{recursive:true,force:true});
}
