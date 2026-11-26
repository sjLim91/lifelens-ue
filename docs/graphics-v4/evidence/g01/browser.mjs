#!/usr/bin/env node
// Capture the isolated renderer comparison and run identical Chromium workloads.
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
  const records=[];
  await send('Runtime.enable');
  await send('Page.enable');
  for (const [width,height] of [[412,915],[1440,900]]) {
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<800});
    await send('Page.navigate',{url});
    await until("typeof measure==='function' && document.querySelector('#status')?.textContent.includes('488')");
    for (const mode of ['canvas','webgl']) {
      console.log(width,mode);
      const metrics=await evaluate(`measure(${JSON.stringify(mode)})`);
      assert(metrics.checks.length>0);
      const misses=metrics.checks.filter(check=>!check.picked).length;
      const error=Math.max(...metrics.checks.filter(check=>check.picked).map(check=>
        Math.hypot(...check.sample.map((value,index)=>value-check.picked[index]))));
      assert.equal(misses,0);
      assert(error<1e-6);
      assert(metrics.checks.some(check=>check.label==='pan-and-zoom'));
      const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,optimizeForSpeed:true});
      writeFileSync(join(resolve(output,'..'),`${width}-${mode}.png`),Buffer.from(shot.data,'base64'));
      records.push({...metrics,misses,error});
      writeFileSync(output,JSON.stringify({records,errors},null,2)+'\n');
    }
  }
  assert.deepEqual(errors,[]);
}catch(error){console.error(error);process.exitCode=1;}
finally{
  socket?.close();
  chrome.kill('SIGTERM');
  await sleep(400);
  if(chrome.exitCode===null) chrome.kill('SIGKILL');
  rmSync(profile,{recursive:true,force:true});
}
