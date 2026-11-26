#!/usr/bin/env node
// Sample real field cache cardinalities throughout a ten-minute Chromium session.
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
    const deadline=Date.now()+85000;
    while(Date.now()<deadline){
      const value=await evaluate(expression);
      if(value) return value;
      await sleep(300);
    }
    throw Error('Timed out: '+expression);
  }
  await send('Runtime.enable');
  await send('Page.enable');
  const interceptionErrors=[];
  socket.addEventListener('message',event=>{
    const message=JSON.parse(event.data);
    if(message.method!=='Fetch.requestPaused') return;
    const {requestId,responseStatusCode,responseHeaders}=message.params;
    void (async()=>{
      if(responseStatusCode!==200){
        await send('Fetch.continueResponse',{requestId});
        return;
      }
      const response=await send('Fetch.getResponseBody',{requestId});
      const original=response.base64Encoded?Buffer.from(response.body,'base64').toString('utf8'):response.body;
      const suffix='\nwindow.readLayoutCacheSizes=()=>({canopy:canopyLayoutCache.size,ground:groundLayoutCache.size});\n';
      await send('Fetch.fulfillRequest',{requestId,responseCode:200,
        responseHeaders:responseHeaders.filter(header=>!['content-length','content-encoding','transfer-encoding'].includes(header.name.toLowerCase())),
        body:Buffer.from(original+suffix).toString('base64')});
    })().catch(error=>interceptionErrors.push(String(error)));
  });
  await send('Fetch.enable',{patterns:[{urlPattern:'*/src/render/field-natural-art.ts*',requestStage:'Response'}]});
  const viewport=(width,height,mobile)=>send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile});
  await viewport(1440,900,false);
  await send('Page.navigate',{url});
  await until("document.querySelector('#status')?.textContent.includes('시뮬레이션 코어 연결됨') && typeof readLayoutCacheSizes==='function'");
  await evaluate(`(()=>{
    const details=document.querySelector('.seed-replay');details.open=true;
    const input=details.querySelector('input');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'12345');
    input.dispatchEvent(new Event('input',{bubbles:true}));
    document.querySelector('.seed-replay button').click();
  })()`);
  const moduleUrl=path=>`performance.getEntriesByType('resource').find(entry=>new URL(entry.name).pathname===${JSON.stringify(path)}).name`;
  await evaluate(`import(${moduleUrl('/src/state/observer-store.ts')}).then(m=>{window.readStore=m.observerStore.getSnapshot})`);
  await until("readStore().terrain?.worldSeed==='12345'");
  await evaluate(`import(${moduleUrl('/src/render/field-observer-renderer.ts')}).then(({FieldObserverRenderer})=>{
    const draw=FieldObserverRenderer.prototype.draw;
    FieldObserverRenderer.prototype.draw=function(...args){
      const result=draw.apply(this,args);
      window.readFieldSizes=()=>({terrain:this.terrainPainter.textures.size,images:this.atlas.images.size,
        variants:this.atlas.plantVariants.size,motionSheets:this.atlas.motionSheets.size,residents:this.motion.positions.size});
      return result;
    };
  })`);
  await viewport(412,915,true);
  await until("typeof readFieldSizes==='function'");
  await sleep(2500);
  const samples=[];
  const start=Date.now();
  const sample=async()=>{
    const row=await evaluate(`({elapsed:performance.now(),minute:readStore().world.minute,
      state:readStore().runtime,viewport:[innerWidth,innerHeight],camera:readStore().camera,
      jsHeapBytes:performance.memory?.usedJSHeapSize,caches:{...readLayoutCacheSizes(),...readFieldSizes()}})`);
    samples.push(row);
    writeFileSync(output,JSON.stringify({samples,errors,interceptionErrors},null,2)+'\n');
  };
  await sample();
  for(let minute=1;minute<=10;minute++){
    await sleep(Math.max(0,start+minute*60000-Date.now()));
    const wide=minute%2===0;
    await viewport(wide?915:412,wide?412:915,!wide);
    const {x,y}=await evaluate("(()=>{const r=document.querySelector('#worldCanvas').getBoundingClientRect();return {x:r.left+r.width*.5,y:r.top+r.height*.5}})()");
    await send('Input.dispatchMouseEvent',{type:'mouseWheel',x,y,deltaY:wide?300:-300,deltaX:0});
    await sleep(300);
    await sample();
  }
  assert(samples.at(-1).elapsed-samples[0].elapsed>=599000);
  assert(samples.at(-1).minute>samples[0].minute);
  assert(samples.every(row=>row.caches.terrain<=112&&row.caches.canopy<=384&&row.caches.ground<=384));
  assert.deepEqual(interceptionErrors,[]);
  assert.deepEqual(errors,[]);
}catch(error){console.error(error);process.exitCode=1;}
finally{
  socket?.close();
  chrome.kill('SIGTERM');
  await sleep(400);
  if(chrome.exitCode===null) chrome.kill('SIGKILL');
  rmSync(profile,{recursive:true,force:true});
}
