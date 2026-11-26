#!/usr/bin/env node
// Observe field resource ownership during real browser mode navigation.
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
  await send('Emulation.setDeviceMetricsOverride',{width:412,height:915,deviceScaleFactor:1,mobile:true});
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    const row={href:location.href,originTime:performance.timeOrigin,draws:0,disposals:[],last:null,restored:[]};
    window.lifecycleRow=row;
    addEventListener('pageshow',event=>{if(event.persisted) row.restored.push({draws:row.draws,last:row.last});});
    addEventListener('pagehide',event=>{
      const log=JSON.parse(sessionStorage.getItem('g00-lifecycle')||'[]');
      log.push({...row,persisted:event.persisted,hidden:document.hidden});
      sessionStorage.setItem('g00-lifecycle',JSON.stringify(log));
    });
  `});
  await send('Page.navigate',{url});
  const ready="document.querySelector('#status')?.textContent.includes('시뮬레이션 코어 연결됨')";
  await until(ready);
  const observer=async()=>evaluate(`import(performance.getEntriesByType('resource').find(entry=>new URL(entry.name).pathname==='/src/render/field-observer-renderer.ts').name).then(({FieldObserverRenderer})=>{
    const prototype=FieldObserverRenderer.prototype;
    const draw=prototype.draw,dispose=prototype.dispose;
    const counts=renderer=>({textures:renderer.terrainPainter.textures.size,sprites:renderer.atlas.images.size,
      variants:renderer.atlas.plantVariants.size,sheets:renderer.atlas.motionSheets.size,
      residentPositions:renderer.motion.positions.size,lastView:!!renderer.last});
    prototype.draw=function(...args){
      const result=draw.apply(this,args);
      lifecycleRow.draws++;
      lifecycleRow.last=counts(this);
      return result;
    };
    prototype.dispose=function(...args){
      const before=counts(this);
      const result=dispose.apply(this,args);
      lifecycleRow.disposals.push({before,after:counts(this)});
      return result;
    };
    return true;
  })`);
  for(const target of ['region','2.5d','region','2.5d']){
    if(target==='region'){
      await observer();
      await until('lifecycleRow.draws>2 && lifecycleRow.last.textures>0');
    }
    await evaluate("setTimeout(()=>document.querySelector('.isometric-view-switch').click(),0); true");
    console.log('Switching to '+target);
    await until(`new URL(location.href).searchParams.get('view')===${JSON.stringify(target)} && ${ready}`);
  }
  const result=await evaluate("({events:JSON.parse(sessionStorage.getItem('g00-lifecycle')),active:lifecycleRow})");
  assert.equal(result.events.length,4);
  assert.equal(result.events.filter(event=>event.draws>2).length,2);
  assert.equal(new Set([...result.events.map(event=>event.originTime),result.active.originTime]).size,5);
  await evaluate("setTimeout(()=>history.go(-2),0); true");
  const returned=await until(`performance.timeOrigin!==${result.active.originTime} && ${ready} && lifecycleRow`);
  await sleep(1000);
  result.back=await evaluate("({row:lifecycleRow,time:document.querySelector('#timeLabel')?.textContent,locks:navigator.locks.query()})");
  result.back.locks=await evaluate("navigator.locks.query()");
  result.back.restoredDocument=returned.originTime===result.events[2].originTime;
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
