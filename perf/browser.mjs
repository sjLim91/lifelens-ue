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
  '--headless=new','--remote-debugging-port=0',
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
  const scene=process.argv[7]==='scene';
  const acceptance=scene||process.argv[7]==='accept';
  const durationSeconds=Number(process.argv[8]??0);
  assert(Number.isFinite(durationSeconds)&&durationSeconds>=0);
  const pan=process.argv[9]==='pan';
  if(scene)await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    window.sceneAuditSprites=[];
    const drawImage=CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage=function(image,...args){
      const sheet=image?.src?.split('/').at(-1);
      if(this.canvas.id==='worldCanvas'&&args.length===8&&/^(action-rig-|sleep-rig-|walk-rig-|motion-)/.test(sheet??'')){
        const {e:x,f:y}=this.getTransform();
        window.sceneAuditSprites.push({sheet,x,y,sourceX:args[0],sourceY:args[1],sourceWidth:args[2]});
      }
      return drawImage.call(this,image,...args);
    };
    if(location.pathname.endsWith('/'))import('/src/runtime/world-session.ts').then(({WorldSession})=>{
      // Preserve the checkpoint minute while starting the real observer.
      const advance=WorldSession.prototype.runMinutes;
      const refresh=WorldSession.prototype.refresh;
      WorldSession.prototype.runMinutes=function(){};
      WorldSession.prototype.refresh=function(...args){
        window.advanceSceneAudit=minutes=>advance.call(this,minutes);
        return refresh.apply(this,args);
      };
    });
  `});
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
      window.focusSceneAudit=id=>actions.selectResident(id);
      window.readTerrainAudit=()=>store.getSnapshot();
    })()`);
    try{
      await until(`readTerrainAudit().terrain?.worldSeed===${JSON.stringify(fixture.worldSeed)} && !!document.querySelector('#worldCanvas')`);
    }catch(error){
      const boot=await evaluate(`(()=>{const s=readTerrainAudit();return {
        runtime:s.runtime,world:s.world?.worldSeed,minute:s.world?.minute,
        terrain:s.terrain?.worldSeed, canvas:document.querySelector('canvas')?.id
      };})()`);
      throw Error(error.message+'; bootstrap='+JSON.stringify(boot)+'; errors='+JSON.stringify(errors));
    }
    if((scene||acceptance)&&(fixture.observerCenter||fixture.residentId&&fixture.center)){
      const [x,y]=fixture.observerCenter??fixture.center;
      assert(Number.isInteger(x)&&Number.isInteger(y));
      await evaluate(`(()=>{const t=readTerrainAudit().terrain;moveTerrainAudit(${x}-t.centerChunkX,${y}-t.centerChunkY);})()`);
      await until(`readTerrainAudit().terrain?.centerChunkX===${x} && readTerrainAudit().terrain?.centerChunkY===${y}`);
    }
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
    if(scene){
      const observe=await evaluate(`(async()=>{
        const [{FieldObserverRenderer},{FieldResidentMotion},{fieldRigActions,fieldRigActionClips},{fieldLightAndWeather}]=await Promise.all([
          import('/src/render/field-observer-renderer.ts'),import('/src/render/field-resident-presentation.ts'),
          import('/src/render/field-rig-actions.ts'),
          import('/src/render/field-weather-presentation.ts')
        ]);
        const id=${JSON.stringify(fixture.residentId??null)};
        const found=new Map();
        let last;
        const frame=FieldResidentMotion.prototype.frame;
        FieldResidentMotion.prototype.frame=function(resident,...args){
          const value=frame.call(this,resident,...args);
          found.set(resident.id,value.pose);
          return value;
        };
        const oldDraw=FieldObserverRenderer.prototype.draw;
        FieldObserverRenderer.prototype.draw=function(options){
          const r=options.residents.find(person=>person.id===id);
          found.clear();
          window.sceneAuditSprites.length=0;
          const strokes={rain:0,snow:0,night:0};
          const renderer=this;
          const ctx=this.ctx;
          const originalStroke=ctx.stroke;
          const originalFill=ctx.fill;
          const originalFillRect=ctx.fillRect;
          ctx.stroke=function(...args){if(this.strokeStyle==='rgba(189, 220, 236, 0.43)')strokes.rain++;return originalStroke.apply(this,args);};
          ctx.fill=function(...args){if(this.fillStyle==='rgba(244, 251, 253, 0.72)')strokes.snow++;return originalFill.apply(this,args);};
          ctx.fillRect=function(...args){if(typeof this.fillStyle==='string'&&this.fillStyle.startsWith('rgba(8, 18, 34,'))strokes.night++;return originalFillRect.apply(this,args);};
          try{oldDraw.call(renderer,options);}
          finally {ctx.stroke=originalStroke;ctx.fill=originalFill;ctx.fillRect=originalFillRect;}
          const light=fieldLightAndWeather({environment:options.environment,worldMinute:options.worldMinute});
          const marker=renderer.last?.markers.find(point=>point.kind==='resident'&&point.id===id);
          const paints=window.sceneAuditSprites.filter(p=>!marker||Math.hypot(p.x-marker.x,p.y-marker.y-6)<.1);
          const pose=found.get(id);
          const expectedClip=fieldRigActionClips.indexOf(fieldRigActions[pose]);
          const onScreen=marker&&marker.x>12&&marker.y>12
            &&marker.x<renderer.canvas.width-12&&marker.y<renderer.canvas.height-12;
          const actionDrawn=onScreen&&paints.some(p=>{
            if(pose==='sleep')return p.sheet.startsWith('sleep-rig-');
            if(pose==='gather'){
              if(p.sheet.startsWith('walk-rig-'))return p.sourceX/p.sourceWidth>=9;
              const cell=p.sourceY/p.sourceWidth*4+p.sourceX/p.sourceWidth;
              return p.sheet.startsWith('motion-')&&cell>=5&&cell<=7;
            }
            return expectedClip<0||(p.sheet.startsWith('action-rig-')&&Math.floor(p.sourceX/384)===expectedClip);
          });
          last={minute:options.worldMinute,env:options.environment,light,strokes,marker,
            action:r?{id:r.id,sex:r.sex,stage:r.lifeStage,directive:r.presentation,pose}:null,
            expectedClip,actionDrawn,paints};
        };
        window.readSceneAudit=()=>last;
        const bounds=document.querySelector('#worldCanvas').getBoundingClientRect();
        return {x:bounds.x+bounds.width/2,y:bounds.y+bounds.height/2};
      })()`);
      if(fixture.residentId){
        await evaluate(`focusSceneAudit(${JSON.stringify(fixture.residentId)})`);
        if(fixture.replayMinutes){
          assert(Number.isInteger(fixture.replayMinutes)&&fixture.replayMinutes>0);
          await evaluate(`(()=>{advanceSceneAudit(${fixture.replayMinutes});setTerrainAuditSpeed(1);})()`);
        }else await evaluate('setTerrainAuditSpeed(0)');
      }else{
        // A normal wheel input repaints the weather and water at a closer zoom.
        await send('Input.dispatchMouseEvent',{type:'mouseWheel',x:observe.x,y:observe.y,deltaY:-120,deltaX:0});
      }
      const expected=fixture.pose??null;
      const condition=expected
        ? `readSceneAudit()?.action?.pose===${JSON.stringify(expected)} && readSceneAudit()?.actionDrawn`
        : 'readSceneAudit()?.env?.available===true';
      try{state.observed=await until(`(${condition}) && readSceneAudit()`,12000);}
      catch(error){
        const last=await evaluate('window.readSceneAudit?.()??null');
        throw Error(error.message+'; observation='+JSON.stringify(last)+'; browser errors='+JSON.stringify(errors));
      }
      assert.equal(state.observed.minute,fixture.minute+(fixture.replayMinutes??0),'the capture must match the intended Core minute');
      if(fixture.env)assert.equal(state.observed.env.summary,fixture.env.summary);
      assert.equal(state.observed.strokes.rain>0,state.observed.light.raining&&state.observed.light.intensity>0);
      assert.equal(state.observed.strokes.snow>0,state.observed.light.snowing&&state.observed.light.intensity>0&&!state.observed.light.raining);
      assert.equal(state.observed.strokes.night>0,state.observed.light.nightOpacity>0);
      const live=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,optimizeForSpeed:true});
      writeFileSync(output.replace(/\.json$/,'.png'),Buffer.from(live.data,'base64'));
    }else if(revised){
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
          // Mesh vertices are in the cached overscan bitmap, not the viewport.
          // Apply the product's exact translation before evaluating public pointer coordinates.
          const [rawX,rawY,u,v]=xyz,x=rawX+renderer.terrainPainter.offsetX,y=rawY+renderer.terrainPainter.offsetY;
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
      console.log('MESH_GATE_EVIDENCE',JSON.stringify(state.mesh));assert(state.mesh.probes>0&&state.mesh.maxError<1e-6);
      const zoomed=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,optimizeForSpeed:true});
      writeFileSync(output.replace(/\.json$/,'-mesh-zoom.png'),Buffer.from(zoomed.data,'base64'));
      if(acceptance){
        const zoomBefore=state.mesh.zoom;
        await wheel(1440);
        await until(`window.terrainAuditRenderer?.last?.view.zoom<${zoomBefore}`);
        await sleep(450);
        state.wide=await inspectMesh();
        console.log('WIDE_GATE_EVIDENCE',JSON.stringify(state.wide));assert(state.wide.probes>0&&state.wide.maxError<1e-6);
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
            const sample=await evaluate(`(()=>{
              const renderer=window.terrainAuditRenderer;
              const painter=renderer.terrainPainter;
              const maps=Object.fromEntries(Object.entries(painter)
                .filter(([,value])=>value instanceof Map).map(([key,value])=>[key,value.size]));
              const sample={elapsedMs:performance.now()-terrainPerf.start,
                minute:readTerrainAudit().world.minute,triangles:painter.triangles.length,maps,
                jsHeapBytes:performance.memory?.usedJSHeapSize??null,
                frameCount:terrainPerf.frame.length,drawCount:terrainPerf.draw.length};
              terrainPerf.sizes.push(sample);
              return sample;
            })()`);
            // Copy the sampled counters to the durable CI log immediately.
            console.log('FIELD_PERFORMANCE_SAMPLE '+JSON.stringify(sample));
            if(process.env.LIFELENS_TERRAIN_SAMPLE_FILE){
              const samples=await evaluate('terrainPerf.sizes');
              writeFileSync(process.env.LIFELENS_TERRAIN_SAMPLE_FILE,
                JSON.stringify({viewport,seed:state.seed,samples},null,2)+'\n');
            }
          }
          state.performance=await evaluate(`(()=>{
            setTerrainAuditSpeed(0);
            const {frame,draw,sizes,start,minute,zoom}=terrainPerf;
            const p95=values=>values.length===0?null:[...values].sort((a,b)=>a-b)[Math.floor((values.length-1)*.95)];
            return {durationMs:performance.now()-start,zoom,firstMinute:minute,lastMinute:readTerrainAudit().world.minute,
              frameCount:frame.length,drawCount:draw.length,frameRawMs:frame,drawRawMs:draw,frameIntervalP95:p95(frame),drawP95:p95(draw),sizes};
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
