#!/usr/bin/env node
// 실제 Core가 연결된 고정 시드에서 화면 크기·배율·모드 반복과 저장을 측정한다.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,mkdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';

const url=process.argv[2],browser=process.argv[3]||'google-chrome',
  output=resolve(process.argv[4]||'g00-lifecycle.json');
const fixture=JSON.parse(readFileSync(process.argv[5],'utf8'));
const rows=[],transitions=[],events=[];
let exitAudit=null;
const write=()=>{mkdirSync(resolve(output,'..'),{recursive:true});writeFileSync(output,JSON.stringify({fixture:{seed:fixture.worldSeed,minute:fixture.minute,sha256:fixture.sha256},rows,transitions,events,errors},null,2)+'\n');};
if(!url||!/^https?:\/\//.test(url))throw Error('usage: probe-field URL [chrome] [screenshot.png]');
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
    const response=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if(response.exceptionDetails) throw Error(response.exceptionDetails.exception?.description ?? response.exceptionDetails.text);
    return response.result.value;
  };
  async function until(expression){
    const deadline=Date.now()+90000;
    while(Date.now()<deadline){
      const result=await evaluate(expression).catch(()=>null);
      if(result) return result;
      await sleep(350);
    }
    throw Error('Navigation condition timed out: '+expression);
  }
  await send('Runtime.enable');
  await send('Page.enable');

  const emit=String.raw`
  (()=>{
    const record=(kind,data={})=>console.log('G00_NAV_EVENT '+JSON.stringify({kind,stamp:performance.timeOrigin,
      path:location.pathname,mode:new URL(location.href).searchParams.get('view'),safe:new URL(location.href).searchParams.get('safe'),
      millis:performance.now(),...data}));
    const read=IDBObjectStore.prototype.get,write=IDBObjectStore.prototype.put;
    const watched=(store)=>store.name==='checkpoints'&&store.transaction.db.name==='LifeLensContinuingWorld';
    IDBObjectStore.prototype.get=function(key){
      const result=read.apply(this,arguments);
      if(watched(this)&&key==='active-world'){
        result.addEventListener('success',()=>{
          const data=result.result;
          if(data)record('idb-read',{minute:data.minute,seed:data.worldSeed,wall:data.savedAtWallMs});
        },{once:true});
      }
      return result;
    };
    IDBObjectStore.prototype.put=function(data){
      const result=write.apply(this,arguments);
      if(watched(this)&&data.key==='active-world'){
        const meta={minute:data.minute,seed:data.worldSeed,wall:data.savedAtWallMs};
        record('idb-put',meta);
        this.transaction.addEventListener('complete',()=>record('idb-commit',meta),{once:true});
        this.transaction.addEventListener('abort',()=>record('idb-abort',meta),{once:true});
      }
      return result;
    };
    window.navProbeRecord=record;
    addEventListener('pagehide',e=>record('pagehide',{persisted:e.persisted}));
    addEventListener('pageshow',e=>record('pageshow',{persisted:e.persisted}));
  })();
`;
  socket.addEventListener('message',ev=>{
    const m=JSON.parse(ev.data);
    if(m.method!=='Runtime.consoleAPICalled')return;
    const value=m.params.args[0]?.value;
    if(typeof value==='string'&&value.startsWith('G00_NAV_EVENT ')){
      const rec=JSON.parse(value.slice('G00_NAV_EVENT '.length));
      events.push({...rec,observedAt:events.length});
    }
  });
  await send('Page.addScriptToEvaluateOnNewDocument',{source:emit});
  await send('Emulation.setDeviceMetricsOverride',{width:412,height:915,deviceScaleFactor:1,mobile:true});
  await send('Page.navigate',{url:new URL('/field/rock.svg',url).href});
  await until("location.pathname==='/field/rock.svg'");
  const saved={key:'active-world',schemaVersion:1,worldSeed:fixture.worldSeed,minute:fixture.minute,
    savedAtWallMs:Date.now(),snapshotBase64:fixture.snapshotBase64,earthOrigin:null};
  await evaluate(`new Promise((resolve,reject)=>{
    const request=indexedDB.open('LifeLensContinuingWorld',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('checkpoints',{keyPath:'key'});
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{
      const db=request.result,tx=db.transaction('checkpoints','readwrite');
      tx.objectStore('checkpoints').put(${JSON.stringify(saved)});
      tx.onerror=()=>reject(tx.error);
      tx.oncomplete=()=>{db.close();resolve(true);};
    };
  })`);
  const first=new URL(url);first.searchParams.set('diag','first');
  await send('Page.navigate',{url:first.href});
  const ready="document.querySelector('#status')?.textContent.includes('시뮬레이션 코어 연결됨')";
  const bind=async()=>{
    await until(ready);
    await evaluate(`(async()=>{
      const {observerStore}=await import('/src/state/observer-store.ts');
      const {readPersistedWorld}=await import('/src/runtime/offline-world-store.ts');
      const {WorldSession}=await import('/src/runtime/world-session.ts');
      const original=WorldSession.prototype.saveWorld;
      WorldSession.prototype.saveWorld=function(...args){
        const value=original.apply(this,args);
        window.navProbeRecord('snapshot-built',{observedMinute:observerStore.getSnapshot().world.minute,chars:value.length});
        return value;
      };
      window.navAudit=async()=>{const s=observerStore.getSnapshot();const p=await readPersistedWorld();return {
        minute:s.world.minute,seed:s.terrain?.worldSeed,stored:p?.minute,storedSeed:p?.worldSeed,stamp:performance.timeOrigin,
        location:location.href,writer:(await navigator.locks.query()).held.filter(l=>l.name==='lifelens-active-core-world'&&l.mode==='exclusive').length,
        banner:document.querySelector('.offline-world-banner')?.textContent??null};};
    })()`);
    await until(`navAudit().then(s=>s.seed===${JSON.stringify(fixture.worldSeed)}&&s.writer===1)`);
  };
  const read=()=>evaluate('navAudit()');
  const record=async phase=>{
    const row={phase,...await read()};
    rows.push(row);write();console.log('FIELD_NAV_SAMPLE '+JSON.stringify(row));
    assert.equal(row.seed,fixture.worldSeed);assert.equal(row.storedSeed,fixture.worldSeed);
    assert.equal(row.writer,1);
    return row;
  };
  await bind();
  const init=await record('initial-field');
  const modeSafe=new URL('/?view=legacy&safe=1&diag=direct',url).href;
  for(const label of ['direct-safe','browser-reload','browser-back','in-app-button']){
    let live;
    await until("navAudit().then(x=>x.minute-x.stored>=18)");
    live=await record(label+'-before');
    if(label==='direct-safe')await send('Page.navigate',{url:modeSafe});
    else if(label==='browser-reload')await send('Page.reload',{ignoreCache:true});
    else if(label==='in-app-button')await evaluate("setTimeout(()=>document.querySelector('.isometric-view-switch').click(),0);true");
    else {
      const h=await send('Page.getNavigationHistory');
      const original=h.entries.slice(0,h.currentIndex).reverse().find(s=>s.url===first.href);
      assert(original,'first app history entry missing');
      await send('Page.navigateToHistoryEntry',{entryId:original.id});
    }
    await until(`performance.timeOrigin!==${live.stamp}&&${ready}`);
    await bind();
    const landed=await record(label+'-after');
    const bootRead=events.find(v=>v.kind==='idb-read'&&v.path==='/'&&v.stamp===landed.stamp);
    const lastCommit=events.filter(v=>v.kind==='idb-commit'&&v.path==='/'&&v.stamp===live.stamp).at(-1);
    const departedSnapshots=events.filter(v=>v.kind==='snapshot-built'&&v.stamp===live.stamp).map(v=>v.observedMinute);
    const event={label,departedSnapshots,from:live.location,to:landed.location,documentChanged:live.stamp!==landed.stamp,
      liveBefore:live.minute,storedBefore:live.stored,firstCoreStoreRead:bootRead?.minute??null,lastCommitFromDepartedDoc:lastCommit?.minute??null,
      firstLiveAfter:landed.minute,durableAfter:landed.stored,firstLiveDelta:landed.minute-live.minute,
      bfCacheRestored:events.some(v=>v.kind==='pageshow'&&v.stamp===landed.stamp&&v.persisted)};
    transitions.push(event);write();console.log('FIELD_NAV_TRANSITION '+JSON.stringify(event));
  }
  assert.equal(transitions.length,4);
  const control=transitions.at(-1);
  assert(control.firstCoreStoreRead>=control.liveBefore && control.firstLiveAfter>=control.liveBefore,'in-app checkpoint control moved backwards');
  assert.deepEqual(errors,[]);
}catch(error){errors.push(String(error));write();console.error(error);process.exitCode=1;}
finally{
  socket?.close();
  chrome.kill('SIGTERM');
  await sleep(400);
  if(chrome.exitCode===null) chrome.kill('SIGKILL');
  rmSync(profile,{recursive:true,force:true});
}
