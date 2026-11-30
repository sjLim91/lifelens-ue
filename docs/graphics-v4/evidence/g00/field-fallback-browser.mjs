#!/usr/bin/env node
// Exercise existing field sprite fallbacks via Chromium network conditions.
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
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Network.enable');
  await send('Network.setBlockedURLs',{urls:['*/field/*.webp']});
  await send('Emulation.setDeviceMetricsOverride',{width:412,height:915,deviceScaleFactor:1,mobile:true});
  const blocked=[];
  socket.addEventListener('message',event=>{
    const message=JSON.parse(event.data);
    if(message.method==='Network.loadingFailed'&&message.params.blockedReason) blocked.push(message.params.blockedReason);
  });
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    const original=CanvasRenderingContext2D.prototype.drawImage;
    window.fieldFallbackDraws={direct:[],variant:[]};
    const generated=new WeakMap();
    CanvasRenderingContext2D.prototype.drawImage=function(image,...args){
      const result=original.call(this,image,...args);
      const source=image.currentSrc||image.src;
      if(source&&/\\/field\\/[^/]+\\.svg$/.test(source)){
        if(this.canvas.id==='worldCanvas') fieldFallbackDraws.direct.push(source.split('/').at(-1));
        else generated.set(this.canvas,source.split('/').at(-1));
      }else if(this.canvas.id==='worldCanvas'&&generated.has(image)){
        fieldFallbackDraws.variant.push(generated.get(image));
      }
      return result;
    };
  `});
  await send('Page.navigate',{url});
  let evidence;
  const readyBy=Date.now()+85000;
  while(Date.now()<readyBy){
    const response=await send('Runtime.evaluate',{returnByValue:true,expression:`({
      status:document.querySelector('#status')?.textContent,
      population:document.querySelector('#livingOverlay')?.textContent,
      direct:[...new Set(window.fieldFallbackDraws?.direct)],
      variant:[...new Set(window.fieldFallbackDraws?.variant)],
      loaded:performance.getEntriesByType('resource').filter(r=>r.name.includes('/field/')&&r.name.endsWith('.svg')).length
    })`});
    evidence=response.result.value;
    if(evidence?.status?.includes('시뮬레이션 코어 연결됨') && evidence.loaded===20 && evidence.direct.length+evidence.variant.length>=4) break;
    await sleep(400);
  }
  assert(evidence?.status?.includes('시뮬레이션 코어 연결됨'));
  assert.equal(evidence.loaded,20);
  assert(evidence.direct.length+evidence.variant.length>=4);
  assert(blocked.length>=25);
  assert.deepEqual(errors,[]);
  const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  writeFileSync(output.replace(/\.json$/,'.png'),Buffer.from(shot.data,'base64'));
  writeFileSync(output,JSON.stringify({...evidence,blocked:blocked.length,errors},null,2)+'\n');
}catch(error){console.error(error);process.exitCode=1;}
finally{
  socket?.close();
  chrome.kill('SIGTERM');
  await sleep(400);
  if(chrome.exitCode===null) chrome.kill('SIGKILL');
  rmSync(profile,{recursive:true,force:true});
}
