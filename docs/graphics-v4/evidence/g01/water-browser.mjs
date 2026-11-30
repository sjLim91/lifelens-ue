#!/usr/bin/env node
// Compare baseline and refined hydrology on the same Chromium replay.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';

const url=process.argv[2],browser=process.argv[3]||'google-chrome',
  output=resolve(process.argv[4]||'water-metrics.json');
if(!url||!/^https?:\/\//.test(url))throw Error('usage: water-browser URL [chromium] [metrics.json] [performance|sustained|memory]');
const memory=process.argv[5]==='memory';
const sustained=process.argv[5]==='sustained';
const performanceRun=memory || sustained || process.argv[5]==='performance';
const profile=mkdtempSync(join(tmpdir(),'lifelens-field-v3-'));
const chrome=spawn(browser,[
  '--headless=new','--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader',
  ...(performanceRun ? [] : ['--use-gl=angle','--use-angle=swiftshader']),
  '--disable-background-timer-throttling','--disable-renderer-backgrounding',
  '--no-first-run','--remote-allow-origins=*','--remote-debugging-port=0',
  `--user-data-dir=${profile}`,'about:blank',
],{stdio:'ignore'});
let socket,sequence=0;
const pending=new Map(),errors=[],sleep=ms=>new Promise(r=>setTimeout(r,ms));
const send=(method,params={})=>new Promise((res,rej)=>{
  const id=++sequence;
  const timeout=setTimeout(()=>{pending.delete(id);rej(Error(method+' timeout'));},memory || sustained ? 660000 : 45000);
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
  const endpoint=`http://127.0.0.1:${port}`;
  const {webSocketDebuggerUrl}=await(await fetch(`${endpoint}/json/version`)).json();
  const gpuSocket=new WebSocket(webSocketDebuggerUrl);
  let gpuInfo;
  try {
    gpuInfo=await new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>reject(Error('SystemInfo.getInfo timeout')),12000);
      gpuSocket.addEventListener('open',()=>gpuSocket.send(JSON.stringify({id:1,method:'SystemInfo.getInfo'})),{once:true});
      gpuSocket.addEventListener('message',event=>{
        clearTimeout(timeout);
        const response=JSON.parse(event.data);
        if(response.error) reject(Error(response.error.message));
        else resolve(response.result.gpu);
      },{once:true});
      gpuSocket.addEventListener('error',()=>{
        clearTimeout(timeout);
        reject(Error('Browser debugger connection failed'));
      },{once:true});
    });
  } finally {
    gpuSocket.close();
  }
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
  const version=await send('Browser.getVersion');
  const viewports=performanceRun ? [[412,915]] : [[412,915],[1440,900]];
  const sites=memory ? ['plains'] : sustained ? ['coast'] : ['lake','coast','plains'];
  for (const [index,site] of sites.entries()) for (const [width,height] of viewports) {
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<800});
    let previous;
    const styles=memory || sustained ? ['rounded'] : performanceRun && index%2 ? ['rounded','smooth'] : ['smooth','rounded'];
    for (const water of styles) {
      const target=new URL(url);
      target.searchParams.set('water',water);
      target.searchParams.set('site',site);
      await send('Page.navigate',{url:target.href});
      await until(`new URL(location.href).searchParams.get('water')==='${water}' && typeof auditHydrology==='function' && auditHydrology().site===${JSON.stringify(site)}`);
      const {refined,style,...hydrology}=await evaluate('auditHydrology()');
      assert(refined);
      assert.equal(style,water);
      assert.equal(hydrology.site,site);
      assert(hydrology.shoreBandsValid);
      assert(hydrology.roundedValid && hydrology.roundedRings>0);
      assert.equal(hydrology.strips,hydrology.shoreEdges*16);
      assert.equal(hydrology.shoreBands,hydrology.shoreEdges*64);
      if(previous) assert.deepEqual(hydrology,previous);
      previous=hydrology;
      assert(hydrology.shoreEdges>0);
      assert(hydrology.waterFaces>0);
      assert.equal(hydrology.links.length,hydrology.reaches.length);
      hydrology.reaches.forEach((reach,index)=>{
        assert(reach.finite);
        assert.equal(reach.count,17);
        assert.deepEqual([[reach.start.x,reach.start.y],[reach.end.x,reach.end.y]],hydrology.links[index]);
      });
      const heap=[];
      const sampleHeap=async()=>{
        const {usedSize,totalSize}=await send('Runtime.getHeapUsage');
        heap.push({elapsedMs:Math.round(performance.now()-start),usedSize,totalSize});
      };
      const start=performance.now();
      if(sustained) await sampleHeap();
      const timer=sustained ? setInterval(()=>{
        sampleHeap().catch(error=>errors.push(error.message));
      },60000) : undefined;
      let result;
      const memorySamples=[], windows=[];
      async function sampleRetainedHeap() {
        await send('HeapProfiler.collectGarbage');
        const {usedSize,totalSize,embedderHeapUsedSize,backingStorageSize}=await send('Runtime.getHeapUsage');
        const dom=await send('Memory.getDOMCounters');
        memorySamples.push({elapsedMs:Math.round(performance.now()-start),usedSize,totalSize,embedderHeapUsedSize,backingStorageSize,dom});
        writeFileSync(output,JSON.stringify({version,gpuInfo,site,water,memorySamples,windows,errors},null,2)+'\n');
      }
      if(memory) {
        await sampleRetainedHeap();
        for(let i=0;i<10;i++) {
          result=await evaluate("measure('canvas', 128, 60000)");
          const {checks,...windowMetrics}=result;
          assert(checks.every(({sample,picked})=>picked&&Math.hypot(...sample.map((value,index)=>value-picked[index]))<1e-6));
          windows.push(windowMetrics);
          await sampleRetainedHeap();
        }
      } else try {
        const expression=sustained ? "measure('canvas', 128, 600000)" : performanceRun ? "measure('canvas', 128)" : "measure('canvas')";
        result=await evaluate(expression);
      } finally {
        clearInterval(timer);
      }
      if(sustained) await sampleHeap();
      const {checks,...metrics}=result;
      const renderer=await evaluate(`(() => {
        const context=document.createElement('canvas').getContext('webgl');
        const info=context?.getExtension('WEBGL_debug_renderer_info');
        const renderer=info && context.getParameter(info.UNMASKED_RENDERER_WEBGL);
        context?.getExtension('WEBGL_lose_context')?.loseContext();
        return renderer;
      })()`);
      assert(checks.length>0);
      assert(checks.every(({sample,picked})=>picked&&Math.hypot(...sample.map((value,index)=>value-picked[index]))<1e-6));
      const viewport=await evaluate("document.querySelector('#view').getBoundingClientRect().toJSON()");
      await send('Input.dispatchMouseEvent',{type:'mouseWheel',x:viewport.x+viewport.width/2,
        y:viewport.y+viewport.height/2,deltaY:-480,deltaX:0});
      await until('auditView().zoom>1');
      const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,optimizeForSpeed:true});
      writeFileSync(join(resolve(output,'..'),`${site}-${width}-${water}.png`),Buffer.from(shot.data,'base64'));
      const cadence=performanceRun ? {averageFpsPass:metrics.averageFps>=30, p95Pass:metrics.intervalP95<=50} : undefined;
      records.push({site,water,renderer,hydrology,metrics,cadence,heap,memorySamples,windows,checks:checks.length});
      writeFileSync(output,JSON.stringify({version,gpuInfo,records,errors},null,2)+'\n');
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
