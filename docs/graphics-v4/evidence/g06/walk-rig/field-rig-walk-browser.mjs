#!/usr/bin/env node
// Read real Core scene and paint telemetry from the unchanged Vite dev app.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,mkdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';

const url=process.argv[2],browser=process.argv[3]||'google-chrome',
  output=resolve(process.argv[4]||'field-visual-review.png');
const fixture=JSON.parse(readFileSync(process.argv[5],'utf8'));
if(!url)throw Error('usage: field-rig-walk-browser URL CHROMIUM OUTPUT.json CORE_CHECKPOINT.json');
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
  const folder=resolve(output,'..');
  mkdirSync(folder,{recursive:true});
  const evaluate=async expression=>{
    const result=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
    if(result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description);
    return result.result.value;
  };
  async function until(expression,timeoutMs=60000){
    const deadline=Date.now()+timeoutMs;
    while(Date.now()<deadline){
      const result=await evaluate(expression);
      if(result) return result;
      await sleep(300);
    }
    throw Error('Timed out: '+expression);
  }

  await send('Runtime.enable');
  await send('Page.enable');

  await send('Emulation.setDeviceMetricsOverride',{width:1000,height:760,deviceScaleFactor:1,mobile:false});
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    window.rigDraws=[];
    window.legacyMaleDraws=[];
    const draw=CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage=function(image,...coordinates){
      if(image?.src?.endsWith('/walk-rig-adult-female.png')&&window.rigDraws.length<1000){
        window.rigDraws.push({frame:coordinates[0]/96,row:coordinates[1]/112,at:performance.now()});
      }
      if(image?.src?.endsWith('/motion-m-base.webp')&&window.legacyMaleDraws.length<1000){
        window.legacyMaleDraws.push(coordinates[0]/192+4*coordinates[1]/192);
      }
      return draw.call(this,image,...coordinates);
    };
  `});
  await send('Page.navigate',{url:new URL('/field/rock.svg',url).href});
  await until("location.pathname==='/field/rock.svg'");
  const checkpoint={key:'active-world',schemaVersion:1,worldSeed:fixture.worldSeed,minute:fixture.minute,
    savedAtWallMs:Date.now(),snapshotBase64:fixture.snapshotBase64,earthOrigin:null};
  await evaluate(`new Promise((resolve,reject)=>{
    const request=indexedDB.open('LifeLensContinuingWorld',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('checkpoints',{keyPath:'key'});
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{
      const db=request.result;
      const tx=db.transaction('checkpoints','readwrite');
      tx.objectStore('checkpoints').put(${JSON.stringify(checkpoint)});
      tx.onerror=()=>reject(tx.error);
      tx.oncomplete=()=>{db.close();resolve(true);};
    };
  })`);
  const target=new URL(url);
  target.searchParams.set('residentWalk','rig');
  await send('Page.navigate',{url:target.href});
  await until("document.querySelector('#status')?.textContent.includes('시뮬레이션 코어 연결됨')");
  await until("window.rigDraws.some(draw=>draw.frame<8) && window.rigDraws.some(draw=>draw.frame===8) && window.legacyMaleDraws.some(frame=>frame<4) && window.legacyMaleDraws.includes(4)");
  const result=await evaluate(`(async()=>{
    const {observerStore}=await import('/src/state/observer-store.ts');
    const state=observerStore.getSnapshot();
    return {seed:state.terrain?.worldSeed,minute:state.world.minute,draws:window.rigDraws,
      legacyMaleDraws:window.legacyMaleDraws,
      maleRigRequested:performance.getEntriesByType('resource').some(entry=>new URL(entry.name).pathname.endsWith('/walk-rig-adult-male.png'))};
  })()`);
  assert.equal(result.seed,fixture.worldSeed);
  assert.equal(result.maleRigRequested,false);
  assert(result.draws.every(({frame,row})=>Number.isInteger(frame)&&Number.isInteger(row)&&frame>=0&&frame<=8&&row>=0&&row<8));
  const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,optimizeForSpeed:true});
  writeFileSync(output.replace(/\.json$/,'.png'),Buffer.from(shot.data,'base64'));
  assert.deepEqual(errors,[]);
  writeFileSync(output,JSON.stringify({...result,errors},null,2)+'\n');
}catch(error){console.error(error);process.exitCode=1;}
finally{
  socket?.close();
  chrome.kill('SIGTERM');
  await sleep(400);
  if(chrome.exitCode===null) chrome.kill('SIGKILL');
  rmSync(profile,{recursive:true,force:true});
}
