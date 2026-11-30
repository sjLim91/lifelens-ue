#!/usr/bin/env node
// Verify preserved 3D, region overlay and globe observer paths in Chromium.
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
  const folder=resolve(output,'..');
  mkdirSync(folder,{recursive:true});
  const evaluate=async expression=>{
    const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if(result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description??result.exceptionDetails.text);
    return result.result.value;
  };
  async function until(expression,timeout=75000){
    const deadline=Date.now()+timeout;
    while(Date.now()<deadline){
      const value=await evaluate(`Boolean(${expression})`);
      if(value) return value;
      await sleep(300);
    }
    throw Error('Timed out: '+expression);
  }
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride',{width:640,height:480,deviceScaleFactor:1,mobile:false});
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    window.webglDraws={};
    for(const proto of [WebGLRenderingContext.prototype,WebGL2RenderingContext.prototype]){
      for(const method of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){
        const draw=proto[method];
        if(!draw) continue;
        proto[method]=function(...args){
          const id=this.canvas.id||this.canvas.getAttribute('aria-label')||'unnamed';
          webglDraws[id]=(webglDraws[id]??0)+1;
          return draw.apply(this,args);
        };
      }
    }
  `});
  await send('Page.navigate',{url});
  await until("document.querySelector('#status')?.textContent.includes('시뮬레이션 코어 연결됨')");
  if(new URL(url).searchParams.get('view')==='3d') await until("webglDraws.threeWorldCanvas>0");
  const captures=[];
  const save=async (name,screenshot=true)=>{
    const status=await evaluate(`({time:document.querySelector('#timeLabel')?.textContent,
      population:document.querySelector('#livingOverlay')?.textContent,
      draws:{...webglDraws},visibleThree:document.querySelector('#threeWorldCanvas')?.style.opacity,
      fallback:document.querySelector('.render-fallback-banner')?.textContent,
      teardown:window.auditThreeTeardown,seed:window.auditStore?.().terrain?.worldSeed,
      region:!!document.querySelector('#illustrated-map-title'),
      globe:!!document.querySelector('[aria-label="지구본 닫기"]')})`);
    const row={name,...status};
    captures.push(row);
    writeFileSync(output,JSON.stringify({captures,errors},null,2)+'\n');
    try{
      if(!screenshot) return;
      const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,optimizeForSpeed:true,fromSurface:false});
      writeFileSync(join(folder,name+'.png'),Buffer.from(shot.data,'base64'));
      row.screenshot='captured';
    }catch(error){
      row.screenshot=String(error);
    }
    writeFileSync(output,JSON.stringify({captures,errors},null,2)+'\n');
  };
  if(new URL(url).searchParams.get('view')==='3d'){
    await evaluate(`(async()=>{
      const moduleUrl=path=>performance.getEntriesByType('resource').find(entry=>new URL(entry.name).pathname===path).name;
      const [{WorldRenderer},{observerStore}]=await Promise.all(['/src/render/world-renderer.ts','/src/state/observer-store.ts'].map(path=>import(moduleUrl(path))));
      window.auditStore=observerStore.getSnapshot;
      const dispose=WorldRenderer.prototype.dispose;
      WorldRenderer.prototype.dispose=function(...args){
        const before={geometries:this.renderer.info.memory.geometries,textures:this.renderer.info.memory.textures};
        const result=dispose.apply(this,args);
        window.auditThreeTeardown={before,after:{geometries:this.renderer.info.memory.geometries,textures:this.renderer.info.memory.textures}};
        return result;
      };
    })()`);
    await save('three-world',false);
    assert.equal(captures[0].visibleThree,'1');
    await evaluate(`(()=>{
      const canvas=document.getElementById('threeWorldCanvas');
      const context=canvas.getContext('webgl2')??canvas.getContext('webgl');
      context.getExtension('WEBGL_lose_context').loseContext();
    })()`);
    await until("auditThreeTeardown && document.getElementById('threeWorldCanvas').style.opacity==='0'");
    await save('webgl-context-loss-fallback');
    assert.equal(captures[1].seed,captures[0].seed);
    assert.equal(captures[1].population,captures[0].population);
    assert.deepEqual(errors,[]);
  }else{
  const click=label=>evaluate(`[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===${JSON.stringify(label)}).click()`);
  await click('지역 지도');
  await until("document.querySelector('#illustrated-map-title') && document.querySelector('[aria-label=\"지도 확대\"]')");
  await sleep(800);
  await save('region-overlay');
  await evaluate("document.querySelector('[aria-label=\"지역 지도 닫기\"]').click()");
  await click('지구 관찰');
  await until("document.querySelector('[aria-label=\"지구본 닫기\"]')");
  await sleep(2000);
  await save('globe-overlay');
  await evaluate("document.querySelector('[aria-label=\"지구본 닫기\"]').click()");
  await until("!document.querySelector('[aria-label=\"지구본 닫기\"]')");
  await save('field-return');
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
