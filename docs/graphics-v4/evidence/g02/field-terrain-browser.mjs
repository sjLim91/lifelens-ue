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
  const layout=process.argv[6];
  const mobile=['mobile','compact','landscape'].includes(layout);
  const viewport=layout==='compact'?{width:360,height:800}
    :layout==='landscape'?{width:915,height:412}
    :mobile?{width:412,height:915}:{width:1440,height:900};
  await send('Emulation.setDeviceMetricsOverride',{...viewport,deviceScaleFactor:1,mobile});
  const acceptance=process.argv[7]==='accept';
  const durationSeconds=Number(process.argv[8]??0);
  assert(Number.isFinite(durationSeconds)&&durationSeconds>=0);
  const pan=process.argv[9]==='pan';
  const captures=[];
  for(const revised of acceptance?[true]:[false,true]){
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
      const store=window.__nativeResidentObserver?.store??observerStore;
      const actions=window.__nativeResidentObserver?.actions??observerActions;
      actions.setSimulationSpeed(0);
      window.setTerrainAuditSpeed=speed=>actions.setSimulationSpeed(speed);
      window.moveTerrainAudit=(x,y)=>actions.moveObserver(x,y);
      window.readTerrainAudit=()=>store.getSnapshot();
    })()`);
    await until(`readTerrainAudit().terrain?.worldSeed===${JSON.stringify(fixture.worldSeed)} && !!document.querySelector('#worldCanvas')`);
    await sleep(950);
    const state=await evaluate(`(async()=>{
      const {world,terrain}=readTerrainAudit();
      const data=new TextEncoder().encode(JSON.stringify(terrain.chunks));
      const digest=await crypto.subtle.digest('SHA-256',data);
      return {minute:world.minute,seed:terrain.worldSeed,center:[terrain.centerChunkX,terrain.centerChunkY],
        mode:new URL(location.href).searchParams.get('terrain')??'mesh-default',
        water:terrain.chunks.reduce((out,chunk)=>(out[chunk.waterKind]=(out[chunk.waterKind]??0)+1,out),{}),
        biome:terrain.chunks.reduce((out,chunk)=>(out[chunk.biome]=(out[chunk.biome]??0)+1,out),{}),
        elevation:[Math.min(...terrain.chunks.map(chunk=>chunk.elevation01)),Math.max(...terrain.chunks.map(chunk=>chunk.elevation01))],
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
      const wheel=deltaY=>send('Input.dispatchMouseEvent',{type:'mouseWheel',
        x:bounds.x+bounds.width/2,y:bounds.y+bounds.height/2,deltaY,deltaX:0});
      await wheel(-480);
      await until('!!window.terrainAuditRenderer');
      const inspectMesh=()=>evaluate(`(async()=>{
        const renderer=window.terrainAuditRenderer,canvas=renderer.canvas,rect=canvas.getBoundingClientRect();
        const {WORLD_GRID_CONTRACT}=await import('/src/runtime/lifelens-contract.ts');
        const units=WORLD_GRID_CONTRACT.worldUnitsPerChunk;
        let probes=0,maxError=0,sharedVertices=0,maxSeamPixels=0;
        const boundary=new Map();
        for(const triangle of renderer.terrainPainter.triangles){
          const chunk=triangle.x+':'+triangle.y;
          for(const point of triangle.points){
            if(point.u!==0&&point.u!==1&&point.v!==0&&point.v!==1)continue;
            const key=(triangle.x+point.u)+':'+(triangle.y+point.v);
            const previous=boundary.get(key);
            if(!previous)boundary.set(key,{chunk,screen:point.screen});
            else if(previous.chunk!==chunk){
              sharedVertices++;
              maxSeamPixels=Math.max(maxSeamPixels,Math.hypot(previous.screen.x-point.screen.x,previous.screen.y-point.screen.y));
            }
          }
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
        const {zoom,centerChunkX,centerChunkY}=renderer.last.view;
        return {triangles:renderer.terrainPainter.triangles.length,probes,maxError,zoom,
          effectiveZoom:Math.max(.6,Math.min(3.6,zoom)),center:[centerChunkX,centerChunkY],sharedVertices,maxSeamPixels};
      })()`);
      state.mesh=await inspectMesh();
      assert(state.mesh.probes>0&&state.mesh.maxError<1e-6);
      const zoomed=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,optimizeForSpeed:true});
      writeFileSync(output.replace(/\.json$/,'-mesh-zoom.png'),Buffer.from(zoomed.data,'base64'));
      if(acceptance){
        const zoomBefore=state.mesh.zoom;
        await wheel(1440);
        await until(`window.terrainAuditRenderer?.last?.view.zoom<${zoomBefore}`);
        await sleep(450);
        state.wide=await inspectMesh();
        assert(state.wide.probes>0&&state.wide.maxError<1e-6);
        const wide=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,optimizeForSpeed:true});
        writeFileSync(output.replace(/\.json$/,'-mesh-wide.png'),Buffer.from(wide.data,'base64'));
        if(pan){
          const [x,y]=state.wide.center;
          await evaluate('moveTerrainAudit(1,0)');
          await until(`window.terrainAuditRenderer.last?.view.centerChunkX===${x+1}`);
          state.streamed=await inspectMesh();
          assert.deepEqual(state.streamed.center,[x+1,y]);
          assert(state.streamed.probes>0&&state.streamed.maxError<1e-6);
          assert(state.streamed.sharedVertices>0&&state.streamed.maxSeamPixels<1e-6);
          const panned=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,optimizeForSpeed:true});
          writeFileSync(output.replace(/\.json$/,'-mesh-streamed.png'),Buffer.from(panned.data,'base64'));
        }
        if(durationSeconds>0){
          if(process.argv[10]!=='wide')await wheel(-480);
          await sleep(450);
          await evaluate(`(()=>{
            const renderer=window.terrainAuditRenderer;
            const draw=renderer.draw;
            const samples={frame:[],draw:[],sizes:[],start:performance.now(),minute:readTerrainAudit().world.minute,zoom:renderer.last.view.zoom};
            let previous=0;
            renderer.draw=function(options){
              const start=performance.now();
              draw.call(this,options);
              samples.draw.push(performance.now()-start);
            };
            function frame(now){
              if(previous>0)samples.frame.push(now-previous);
              previous=now;
              requestAnimationFrame(frame);
            }
            requestAnimationFrame(frame);
            window.terrainPerf=samples;
            setTerrainAuditSpeed(1);
          })()`);
          const started=Date.now();
          while(Date.now()-started<durationSeconds*1000){
            await sleep(Math.min(15000,durationSeconds*1000-(Date.now()-started)));
            await evaluate(`(()=>{
              const renderer=window.terrainAuditRenderer;
              const painter=renderer.terrainPainter;
              const maps=Object.fromEntries(Object.entries(painter)
                .filter(([,value])=>value instanceof Map).map(([key,value])=>[key,value.size]));
              terrainPerf.sizes.push({elapsedMs:performance.now()-terrainPerf.start,
                minute:readTerrainAudit().world.minute,triangles:painter.triangles.length,maps,
                jsHeapBytes:performance.memory?.usedJSHeapSize??null});
            })()`);
          }
          state.performance=await evaluate(`(()=>{
            setTerrainAuditSpeed(0);
            const {frame,draw,sizes,start,minute,zoom}=terrainPerf;
            const p95=values=>values.length===0?null:[...values].sort((a,b)=>a-b)[Math.floor((values.length-1)*.95)];
            return {durationMs:performance.now()-start,zoom,firstMinute:minute,lastMinute:readTerrainAudit().world.minute,
              frameCount:frame.length,drawCount:draw.length,frameIntervalP95:p95(frame),drawP95:p95(draw),sizes};
          })()`);
        }
      }
    }
    captures.push(state);
    writeFileSync(output,JSON.stringify({viewport,captures,errors},null,2)+'\n');
  }
  if(acceptance){
    assert(!captures[0].meadowRequested);
  }else{
    assert.equal(captures[0].terrainSha,captures[1].terrainSha);
    assert.deepEqual(captures[0].center,captures[1].center);
    assert(captures[0].meadowRequested&&!captures[1].meadowRequested);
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
