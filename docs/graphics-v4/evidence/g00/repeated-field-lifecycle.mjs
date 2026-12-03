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
const rows=[],transitions=[];
let exitAudit=null;
const write=()=>{mkdirSync(resolve(output,'..'),{recursive:true});writeFileSync(output,JSON.stringify({fixture:{seed:fixture.worldSeed,minute:fixture.minute,sha256:fixture.sha256},rows,transitions,exitAudit,errors},null,2)+'\n');};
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
  await send('HeapProfiler.enable');
  const viewport=(width,height)=>send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
  await viewport(412,915);
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    window.g00Lifecycle={origin:performance.timeOrigin,draws:0,disposals:[],last:null};
    addEventListener('pagehide',e=>{
      if(!['2.5d','region'].includes(new URL(location.href).searchParams.get('view')))return;
      const saved=JSON.parse(sessionStorage.getItem('g00-lifecycle')||'[]');
      saved.push({...g00Lifecycle,persisted:e.persisted,href:location.href});
      sessionStorage.setItem('g00-lifecycle',JSON.stringify(saved));
    });
  `});
  await send('Page.navigate',{url:new URL('/field/rock.svg',url).href});
  await until("location.pathname==='/field/rock.svg'");
  // 시드 자료는 자동 생성된 제품 Core 저장이며 임시 브라우저 프로필에만 넣는다.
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
  await evaluate("sessionStorage.removeItem('g00-lifecycle');true");
  await send('Page.navigate',{url});
  const ready="document.querySelector('#status')?.textContent.includes('시뮬레이션 코어 연결됨')";
  const bind=async field=>{
    await until(ready);
    await evaluate(`(async()=>{
      const load=path=>import(performance.getEntriesByType('resource').find(entry=>new URL(entry.name).pathname===path).name);
      const [{observerStore},{readPersistedWorld}]=await Promise.all([
        load('/src/state/observer-store.ts'),load('/src/runtime/offline-world-store.ts')
      ]);
      window.g00Snapshot=observerStore.getSnapshot;
      window.g00ReadCheckpoint=async()=>{const s=await readPersistedWorld();return s&&{seed:s.worldSeed,minute:s.minute};};
      if(${field}){
        const {FieldObserverRenderer}=await load('/src/render/field-observer-renderer.ts');
        const p=FieldObserverRenderer.prototype,draw=p.draw,dispose=p.dispose;
        const count=r=>({textures:r.terrainPainter.textures.size,limit:r.terrainPainter.limit,
          images:r.atlas.images.size,plantVariants:r.atlas.plantVariants.size,walkSheets:r.atlas.motionSheets.size,
          rigSheets:r.atlas.rigSheets.size,wildlifeSheets:r.atlas.wildlifeSheets.size,positions:r.motion.positions.size,
          projected:!!r.terrainPainter.projectedLayer,canvas:[r.canvas.width,r.canvas.height]});
        p.draw=function(...args){const out=draw.apply(this,args);g00Lifecycle.draws++;g00Lifecycle.last=count(this);return out;};
        p.dispose=function(...args){const before=count(this);const out=dispose.apply(this,args);g00Lifecycle.disposals.push({before,after:count(this)});return out;};
      }
      return true;
    })()`);
    await until(`g00Snapshot().terrain?.worldSeed===${JSON.stringify(fixture.worldSeed)} && (!${field}||g00Lifecycle.draws>1&&g00Lifecycle.last?.textures>0)`);
  };
  const record=async phase=>{
    const st=await evaluate(`(async()=>{
      const s=g00Snapshot(),locks=(await navigator.locks.query()).held.filter(l=>l.name==='lifelens-active-core-world');
      const canvas=document.querySelector('#worldCanvas');
      return {seed:s.terrain?.worldSeed,minute:s.world.minute,zoom:s.camera.zoom,canvas:canvas&&[canvas.width,canvas.height],
        viewport:[innerWidth,innerHeight],screen:[screen.width,screen.height],
        checkpoint:await g00ReadCheckpoint(),locks:locks.map(l=>({mode:l.mode,client:l.clientId})),
        field:g00Lifecycle.last,doc:g00Lifecycle.origin,draws:g00Lifecycle.draws,
        view:new URL(location.href).searchParams.get('view')};
    })()`);
    const heap=await send('Runtime.getHeapUsage');
    const row={phase,...st,heap:heap.usedSize,heapTotal:heap.totalSize};
    rows.push(row);write();
    console.log('FIELD_LIFECYCLE_SAMPLE '+JSON.stringify(row));
    assert.equal(row.seed,fixture.worldSeed);
    assert.deepEqual(row.locks.map(l=>l.mode),['exclusive']);
    assert.equal(row.checkpoint?.seed,fixture.worldSeed);
    if(row.field)assert(row.field.textures<=row.field.limit && row.field.textures>0);
    return row;
  };
  await bind(true);
  const start=await record('initial-field');
  for(let round=1;round<=4;round++){
    for(const [index,[width,height]] of [[915,412],[360,800],[412,915]].entries()){
      const prev=await evaluate('g00Lifecycle.draws');
      await viewport(width,height);
      await until(`screen.width===${width}&&screen.height===${height}&&g00Lifecycle.draws>${prev}`);
      const at=await evaluate(`(()=>{const r=document.querySelector('#worldCanvas').getBoundingClientRect();return {x:r.left+r.width*.53,y:r.top+r.height*.46};})()`);
      const initialZoom=await evaluate('g00Snapshot().camera.zoom');
      await send('Input.dispatchMouseEvent',{type:'mouseWheel',...at,deltaX:0,deltaY:index%2===0?190:-190});
      await until(`Math.abs(g00Snapshot().camera.zoom-${initialZoom})>.001`);
      await record(`round-${round}-resize-${index+1}`);
    }
    for(const next of ['region','2.5d']){
      const before=await record(`round-${round}-before-${next}`);
      await evaluate("setTimeout(()=>document.querySelector('.isometric-view-switch').click(),0);true");
      await until(`new URL(location.href).searchParams.get('view')===${JSON.stringify(next)}&&${ready}`);
      await bind(next==='2.5d');
      const after=await record(`round-${round}-after-${next}`);
      const step={from:before.view,to:next,liveBefore:before.minute,savedAfter:after.checkpoint.minute,liveAfter:after.minute,
        sourceDocument:before.doc,destinationDocument:after.doc,documentChanged:before.doc!==after.doc,exclusiveWriterChanged:before.locks[0].client!==after.locks[0].client};
      transitions.push(step);write();console.log('FIELD_LIFECYCLE_TRANSITION '+JSON.stringify(step));
      assert(after.minute>=before.minute&&after.checkpoint.minute>=before.minute,'explicit toggle lost a current checkpoint');
    }
  }
  const rawExits=await evaluate("JSON.parse(sessionStorage.getItem('g00-lifecycle')||'[]')");
  const matched=transitions.map(step=>rawExits.filter(exit=>
    exit.origin===step.sourceDocument && new URL(exit.href).searchParams.get('view')===step.from
  ));
  const exits=matched.flatMap(found=>found.slice(0,1));
  const knownDocuments=new Set(transitions.map(step=>step.sourceDocument));
  const unrelated=rawExits.filter(exit=>!knownDocuments.has(exit.origin));
  exitAudit={rawExits,matchedCounts:matched.map(found=>found.length),unrelated};
  write();
  assert.equal(transitions.length,8);
  assert(transitions.every(step=>step.documentChanged));
  assert.equal(knownDocuments.size,8);
  assert(matched.every(found=>found.length>=1),'an explicit source document did not report pagehide');
  assert.equal(rows.filter(r=>r.phase.includes('-resize-')).length,12);
  assert(rows.at(-1).minute>start.minute);
  assert.deepEqual(errors,[]);
  console.log('FIELD_LIFECYCLE_SUMMARY '+JSON.stringify({samples:rows.length,transitions:transitions.length,
    heapMin:Math.min(...rows.map(r=>r.heap)),heapMax:Math.max(...rows.map(r=>r.heap)),
    textures:Math.max(...rows.map(r=>r.field?.textures??0)),rawExitEvents:rawExits.length,unrelatedExitEvents:unrelated.length,fieldExits:exits.filter(r=>r.draws).length,
    fieldDisposeObserved:matched.filter(found=>found.some(e=>e.draws&&e.disposals.length)).length,errors}));
  writeFileSync(output,JSON.stringify({...JSON.parse(readFileSync(output,'utf8')),exits},null,2)+'\n');
}catch(error){errors.push(String(error));write();console.error(error);process.exitCode=1;}
finally{
  socket?.close();
  chrome.kill('SIGTERM');
  await sleep(400);
  if(chrome.exitCode===null) chrome.kill('SIGKILL');
  rmSync(profile,{recursive:true,force:true});
}
