#!/usr/bin/env node
// Field Visual V3 mobile viewport smoke: actual Core + browser sprite painting.
// No fake residents, no mocked terrain, no user phone/device claim.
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
  const screenshots = resolve(output, '..');
  const evaluate = async expression => {
    const result = await send('Runtime.evaluate',{expression,returnByValue:true});
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description);
    return result.result.value;
  };
  async function waitFor(expression) {
    for (let i=0; i<120; i++) {
      const value=await evaluate(expression);
      if (value) return value;
      await sleep(250);
    }
    throw Error('Timed out: '+expression);
  }
  await send('Runtime.enable');
  await send('Page.enable');
  socket.addEventListener('message',event=>{
    const message=JSON.parse(event.data);
    if(message.method==='Page.javascriptDialogOpening') void send('Page.handleJavaScriptDialog',{accept:true});
  });
  const metrics = (width,height,mobile) => send('Emulation.setDeviceMetricsOverride',
    {width,height,deviceScaleFactor:1,mobile});
  await metrics(1440,900,false);
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    window.fieldTrace={frames:[], draws:0, water:[], textures:new Set(), intervals:[], heap:[]};
    const ctx=CanvasRenderingContext2D.prototype;
    const draw=ctx.drawImage, put=ctx.putImageData, curve=ctx.quadraticCurveTo, clear=ctx.clearRect;
    const generated=new WeakSet(), water=new WeakSet();
    ctx.putImageData=function(...args){
      if(this.canvas.width===80&&this.canvas.height===80) generated.add(this.canvas);
      return put.apply(this,args);
    };
    ctx.quadraticCurveTo=function(...args){
      if(generated.has(this.canvas)) water.add(this.canvas);
      return curve.apply(this,args);
    };
    ctx.clearRect=function(...args){
      if(this.canvas.id==='worldCanvas') window.fieldTrace.draws++;
      return clear.apply(this,args);
    };
    ctx.drawImage=function(image,...args){
      const result=draw.call(this,image,...args);
      if(this.canvas.id==='worldCanvas' && generated.has(image) && args.length===4){
        const trace=window.fieldTrace;
        if(trace.textures.size<150) trace.textures.add(image.width+'x'+image.height);
        if(water.has(image) && trace.water.length<150){
          trace.water.push({rect:args,frame:trace.draws,transform:this.getTransform().toString()});
        }
      }
      return result;
    };
    let last;
    const raf=(time)=>{
      const trace=window.fieldTrace;
      if(last!==undefined && trace.intervals.length<60000) trace.intervals.push(time-last);
      last=time;
      requestAnimationFrame(raf);
    };
    requestAnimationFrame(raf);
  `});
  await send('Page.navigate',{url});
  await waitFor("document.querySelector('#status')?.textContent.includes('시뮬레이션 코어 연결됨')");
  console.log(await evaluate("Array.from(document.querySelectorAll('button')).filter(el=>el.offsetWidth).map(el=>el.textContent.trim()).slice(0,55)"));
  await evaluate(`(()=>{
    const details=document.querySelector('.seed-replay');
    details.open=true;
    const input=details.querySelector('input');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'12345');
    input.dispatchEvent(new Event('input',{bubbles:true}));
  })()`);
  await sleep(200);
  await evaluate("setTimeout(()=>document.querySelector('.seed-replay button').click(),0); true");
  await sleep(1500);
  console.log(await evaluate("document.body.innerText.slice(0,3000)"));
  await evaluate("Array.from(document.querySelectorAll('.time-speed-control button')).find(b=>b.textContent.trim()==='⏸').click()");
  await sleep(250);
  await metrics(412,915,true);
  await sleep(400);
  await evaluate("Array.from(document.querySelectorAll('button')).find(b=>b.offsetWidth && b.textContent.trim()==='메뉴').click()");
  const seed=await waitFor("document.querySelector('.mobile-world-summary button b')?.textContent");
  assert.equal(seed,'#12345');
  const seedShot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  writeFileSync(join(screenshots,'seed-confirmation-mode.png'),Buffer.from(seedShot.data,'base64'));

  await evaluate("document.querySelector('.mobile-modal-close').click()");
  const checkpoint=async()=>{
    const result=await send('Runtime.evaluate',{awaitPromise:true,returnByValue:true,expression:`new Promise((resolve,reject)=>{
      const request=indexedDB.open('LifeLensContinuingWorld',1);
      request.onerror=()=>reject(request.error);
      request.onsuccess=()=>{
        const db=request.result;
        const get=db.transaction('checkpoints','readonly').objectStore('checkpoints').get('active-world');
        get.onerror=()=>{db.close();reject(get.error)};
        get.onsuccess=()=>{db.close();const rec=get.result;resolve(rec&&{worldSeed:rec.worldSeed,minute:rec.minute,bytes:rec.snapshotBase64.length})};
      };
    })`});
    if(result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description);
    return result.result.value;
  };
  const records=[];
  const record=async name=>{
    const page=await evaluate(`({
      url:location.href,time:document.querySelector('#timeLabel')?.textContent,
      population:document.querySelector('#livingOverlay')?.textContent,
      field:!!document.querySelector('.field-observer-world'),
      canvasOpacity:document.querySelector('#worldCanvas')?.style.opacity,
      threeOpacity:document.querySelector('#threeWorldCanvas')?.style.opacity,
      banner:document.querySelector('.render-fallback-banner')?.textContent
    })`);
    const save=await checkpoint();
    assert.equal(save.worldSeed,'12345');
    records.push({name,page,save});
    writeFileSync(join(screenshots,'mode-trace.json'),JSON.stringify({records,errors},null,2));
  };
  let ready="document.querySelector('#status')?.textContent.includes('시뮬레이션 코어 연결됨')";
  await sleep(1000);
  await record('field-before');
  for(const mode of ['region','2.5d','region','2.5d']){
    await evaluate("setTimeout(()=>document.querySelector('.isometric-view-switch').click(),0); true");
    await waitFor(`new URL(location.href).searchParams.get('view')==='${mode}' && ${ready}`);
    await record(mode);
  }
  await send('Page.navigate',{url:new URL('/?view=legacy&safe=1',url).href});
  await waitFor(`location.search.includes('safe=1') && ${ready}`);
  await record('legacy-safe');
  console.log(JSON.stringify({records,errors}));
}catch(e){console.error(e);process.exitCode=1;}
finally{
  socket?.close();chrome.kill('SIGTERM');await sleep(400);
  if(chrome.exitCode===null)chrome.kill('SIGKILL');
  rmSync(profile,{recursive:true,force:true});
}
