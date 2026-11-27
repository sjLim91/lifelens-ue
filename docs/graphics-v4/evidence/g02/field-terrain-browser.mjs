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
if(!url)throw Error('usage: field-terrain-browser URL CHROMIUM OUTPUT.json CORE_CHECKPOINT.json');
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
  const mobile=process.argv[6]==='mobile';
  const viewport=mobile ? {width:412,height:915} : {width:1440,height:900};
  await send('Emulation.setDeviceMetricsOverride',{...viewport,deviceScaleFactor:1,mobile});
  const captures=[];
  for(const revised of [false,true]){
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
    if(revised)target.searchParams.delete('terrain');
    else target.searchParams.set('terrain','legacy');
    await send('Page.navigate',{url:target.href});
    await until("document.querySelector('#status')?.textContent.includes('시뮬레이션 코어 연결됨')");
    await evaluate(`(async()=>{
      const [{observerStore},{observerActions}]=await Promise.all([
        import('/src/state/observer-store.ts'),import('/src/state/observer-actions.ts')
      ]);
      observerActions.setSimulationSpeed(0);
      window.readTerrainAudit=()=>observerStore.getSnapshot();
    })()`);
    await until(`readTerrainAudit().terrain?.worldSeed===${JSON.stringify(fixture.worldSeed)} && !!document.querySelector('#worldCanvas')`);
    await sleep(950);
    const state=await evaluate(`(async()=>{
      const {world,terrain}=readTerrainAudit();
      const data=new TextEncoder().encode(JSON.stringify(terrain.chunks));
      const digest=await crypto.subtle.digest('SHA-256',data);
      return {minute:world.minute,seed:terrain.worldSeed,center:[terrain.centerChunkX,terrain.centerChunkY],
        mode:new URL(location.href).searchParams.get('terrain')??'mesh-default',
        terrainSha:Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join(''),
        meadowRequested:performance.getEntriesByType('resource').some(entry=>entry.name.endsWith('/field/meadow-floor.webp'))};
    })()`);
    const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,optimizeForSpeed:true});
    writeFileSync(output.replace(/\.json$/,`-${state.mode}.png`),Buffer.from(shot.data,'base64'));
    if(revised){
      await evaluate(`(()=>{
        const entry=performance.getEntriesByType('resource').find(item=>new URL(item.name).pathname==='/src/render/field-observer-renderer.ts');
        return import(entry.name).then(({FieldObserverRenderer})=>{
        const draw=FieldObserverRenderer.prototype.draw;
        FieldObserverRenderer.prototype.draw=function(options){
          draw.call(this,options);
          window.terrainAuditRenderer=this;
        };
      });})()`);
      const bounds=await evaluate("document.querySelector('#worldCanvas').getBoundingClientRect().toJSON()");
      await send('Input.dispatchMouseEvent',{type:'mouseWheel',x:bounds.x+bounds.width/2,y:bounds.y+bounds.height/2,deltaY:-480,deltaX:0});
      await until('!!window.terrainAuditRenderer');
      state.mesh=await evaluate(`(async()=>{
        const renderer=window.terrainAuditRenderer,canvas=renderer.canvas,rect=canvas.getBoundingClientRect();
        const {WORLD_GRID_CONTRACT}=await import('/src/runtime/lifelens-contract.ts');
        const units=WORLD_GRID_CONTRACT.worldUnitsPerChunk;
        let probes=0,maxError=0;
        for(const triangle of renderer.terrainPainter.triangles){
          const xyz=triangle.points.reduce((sum,p)=>[sum[0]+p.screen.x/3,sum[1]+p.screen.y/3,sum[2]+p.u/3,sum[3]+p.v/3],[0,0,0,0]);
          const [x,y,u,v]=xyz;
          if(x<=0||y<=0||x>=canvas.width||y>=canvas.height)continue;
          const winner=renderer.terrainPainter.pick(x,y);
          if(!winner||Math.abs(winner.x-(triangle.x-.5+u))+Math.abs(winner.y-(triangle.y-.5+v))>1e-7)continue;
          const picked=renderer.groundPointAtClient(rect.x+x*rect.width/canvas.width,rect.y+y*rect.height/canvas.height);
          if(!picked)throw Error('Missing projected triangle pick');
          const {view}=renderer.last;
          const error=Math.hypot(picked.x-(triangle.x-.5+u-view.centerChunkX)*units,picked.z-(triangle.y-.5+v-view.centerChunkY)*units);
          maxError=Math.max(maxError,error);probes++;
        }
        return {triangles:renderer.terrainPainter.triangles.length,probes,maxError,zoom:renderer.last.view.zoom};
      })()`);
      assert(state.mesh.probes>0&&state.mesh.maxError<1e-6);
      const zoomed=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,optimizeForSpeed:true});
      writeFileSync(output.replace(/\.json$/,'-mesh-zoom.png'),Buffer.from(zoomed.data,'base64'));
    }
    captures.push(state);
    writeFileSync(output,JSON.stringify({viewport,captures,errors},null,2)+'\n');
  }
  assert.equal(captures[0].terrainSha,captures[1].terrainSha);
  assert.deepEqual(captures[0].center,captures[1].center);
  assert(captures[0].meadowRequested&&!captures[1].meadowRequested);
  assert.deepEqual(errors,[]);
}catch(error){console.error(error);process.exitCode=1;}
finally{
  socket?.close();
  chrome.kill('SIGTERM');
  await sleep(400);
  if(chrome.exitCode===null) chrome.kill('SIGKILL');
  rmSync(profile,{recursive:true,force:true});
}
