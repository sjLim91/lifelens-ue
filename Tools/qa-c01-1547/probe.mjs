#!/usr/bin/env node
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {analyzeWalkReplay,requireWalkReplay,SAMPLE_SECONDS,SAMPLE_COUNT} from './contact-verdict.mjs';
const [a,b,manifestPath,output,chrome]=process.argv.slice(2);
assert(a&&b&&manifestPath&&output&&chrome&&process.env.C01_PLAYWRIGHT_PACKAGE);
const diagnostic=process.env.C01_1547_REFLECTION_DIAG==='1';
const witnessCoords={"Hare-near-start":[[342,239],[383,240],[249,241],[368,241],[224,242],[173,243],[301,243],[118,245],[229,245]],"Deer-mid-finish":[[292,383],[295,393]]};
const driver=createRequire(import.meta.url)(process.env.C01_PLAYWRIGHT_PACKAGE);
const urls=[a,b].map(s=>new URL(s));
assert(urls.every(u=>u.protocol==='http:'&&u.hostname==='127.0.0.1'&&u.port&&u.pathname==='/'&&!u.search&&!u.hash));
assert.notEqual(urls[0].origin,urls[1].origin);
const plan=JSON.parse(await readFile(manifestPath,'utf8'));
assert.deepEqual(plan.cases.map(c=>c.species).sort(),['Deer','Hare']);
await mkdir(output);
const browser=await driver.chromium.launch({executablePath:resolve(chrome),chromiumSandbox:true});
const all=[];
try{
 const sec=await browser.newPage();await sec.goto('chrome://sandbox');
 const sandbox=await sec.locator('body').innerText();
 await writeFile(resolve(output,'sandbox.txt'),sandbox);
 assert(/PID namespaces\s+Yes\b/i.test(sandbox)&&/Seccomp-BPF sandbox\s+Yes\b/i.test(sandbox)&&/You are adequately sandboxed/i.test(sandbox));
 await sec.close();
 for(const [i,url] of urls.entries()){
  const captures=[];
  for(const preset of plan.cases)for(const tier of ['near','mid']){
   const shotKey=preset.species+'-'+tier;
   if(diagnostic&&!Object.keys(witnessCoords).some(k=>k.startsWith(shotKey+'-')))continue;
   const name=[i?'candidate':'baseline',preset.species,tier].join('-');
   const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block'});
   await context.route('**/*',route=>new URL(route.request().url()).origin===url.origin?route.continue():route.abort());
   const page=await context.newPage(), errs=[], traffic=[];
   page.on('pageerror',e=>errs.push(e.message));
   page.on('response',r=>{
    if(/\/(runtime(?:-compat)?\/|vendor\/wildlife\/)/.test(r.url()))traffic.push([r.url(),r.status()]);
   });
   try{
    const setup=new URL('/__c01_1547_checkpoint__.html',url).href;
    await page.route(setup,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Isolated #1547 natural world</title>'}));
    await page.goto(setup);
    await page.evaluate(record=>new Promise((done,fail)=>{
     localStorage.setItem('lifelens.web.renderMode','three-world');
     const req=indexedDB.open('LifeLensContinuingWorld',1);
     req.onupgradeneeded=()=>req.result.createObjectStore('checkpoints',{keyPath:'key'});
     req.onerror=()=>fail(req.error);
     req.onsuccess=()=>{const db=req.result,tx=db.transaction('checkpoints','readwrite');
      tx.onabort=()=>fail(tx.error);tx.oncomplete=()=>{db.close();done();};
      tx.objectStore('checkpoints').put(record);
     };
    }),{key:'active-world',schemaVersion:1,worldSeed:preset.seed,minute:preset.beforeMinute,
      savedAtWallMs:Date.now(),earthOrigin:null,snapshotBase64:preset.snapshotBase64});
    await page.addInitScript((expected)=>{
     if(location.pathname!=='/')return;
     const identity=window.contactQABoot={id:crypto.randomUUID(),reads:{}};
     const original=window.fetch;
     window.fetch=function(input,...args){
      const u=new URL(typeof input==='string'||input instanceof URL?input:input.url,document.baseURI);
      const type=/^\/runtime\/lifelens_core\.(js|wasm)$/.exec(u.pathname)?.[1];
      if(u.pathname.startsWith('/runtime-compat/')||u.pathname==='/api/runtime/core')identity.fallback=true;
      const pending=Reflect.apply(original,this,[input,...args]);
      if(type&&u.origin===location.origin)void pending.then(async r=>{
       if(!r.ok||r.url!==u.href)return;
       const bytes=await r.clone().arrayBuffer();
       identity.reads[type]=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
      }).catch(()=>{});
      return pending;
     };
     window.contactQA=Promise.all([import('/src/state/observer-store.ts'),import('/src/state/observer-actions.ts'),
      import('/src/render/world-renderer.ts'),import('/src/render/world-scene.ts'),import('/src/render/native-wildlife-contact.ts'),
      import('/src/runtime/world-session.ts'),import('/src/render/render-performance.ts'),import('/src/runtime/simulation-clock.ts')]).then(([{observerStore:s},{observerActions:a},
       {WorldRenderer:R},{WorldScene:W},{NativeWildlifeContact:C},{WorldSession:S},{renderPerformance:P},{SimulationClock:Clock}])=>{
        const qa={s,a,P,renderer:null,session:null,clock:null,target:null,sampleContact:false,latest:null,identity,expected};
        const speed=Clock.prototype.setSpeed;Clock.prototype.setSpeed=function(v){qa.clock=this;return speed.call(this,v);};
        const refresh=S.prototype.refresh;S.prototype.refresh=function(...v){qa.session=this;return refresh.apply(this,v);};
        const setCamera=R.prototype.setCamera;R.prototype.setCamera=function(v){qa.renderer=this;return setCamera.call(this,v);};
        const camera=W.prototype.applyCamera;W.prototype.applyCamera=function(v){
         const ret=camera.call(this,v);
         if(!qa.target)return ret;
         const actor=this.scene.getObjectByName('LifeLensNativeAnimal:'+qa.target.id);
         const a=s.getSnapshot().terrain?.wildlife?.animals.find(a=>a.id===qa.target.id);
         if(!a)return ret;
         const t=s.getSnapshot().terrain,p=this.camera.position.clone();
         const x=(a.gridX/32-t.centerChunkX-.5)*8,z=(a.gridY/32-t.centerChunkY-.5)*8;
         if(actor)p.copy(actor.position);else p.set(x,this.sampleGroundHeight(x,z),z);
         const distance=qa.target.tier==='near'?5:15;
         this.camera.position.set(p.x+distance*.6,p.y+1.2+distance*.17,p.z+distance*.8);
         this.camera.lookAt(p.x,p.y+.35,p.z);this.camera.updateMatrixWorld(true);return ret;
        };
        const apply=C.prototype.apply;C.prototype.apply=function(key,phase,clip,blend,scale,ground){
         const result=apply.call(this,key,phase,clip,blend,scale,ground);
         if(!qa.sampleContact||this.root.userData.coreId!==qa.target?.id)return result;
         const p=this.root.position.clone(),bounds=[ground(p.x-.15,p.z),ground(p.x+.15,p.z),ground(p.x,p.z-.15),ground(p.x,p.z+.15)];
         const h=bounds.every(Number.isFinite)?Math.max(...bounds)-Math.min(...bounds):null;
         qa.latest={key,phase,blend,slope:h,frame:this.frame.quaternion.toArray(),feet:this.feet.map(f=>{
          const points=f.indices.map(index=>{this.skin.getVertexPosition(index,p);p.applyMatrix4(this.skin.matrixWorld);
           const y=ground(p.x,p.z);return Number.isFinite(y)?p.y-y:null;}).filter(Number.isFinite);
          return {name:f.paw.name,planted:f.planted,anchor:f.anchor.toArray(),soleGap:points.length?Math.min(...points):null};
         })};
         return result;
        };
        const pause=()=>{if(s.getSnapshot().runtime.status==='ready'&&s.getSnapshot().simulationSpeed!==0)a.setSimulationSpeed(0);};
        qa.stopBootPause=s.subscribe(pause);pause();window.contactSync=qa;return qa;
      });
    },{js:plan.jsSha,wasm:plan.wasmSha});
    await page.goto(url.href,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(({seed,minute})=>{
     const q=window.contactSync,w=q?.s.getSnapshot();
     return w?.runtime.status==='ready' && w.simulationSpeed===0 && w.world.worldSeed===seed&&w.world.minute===minute
      && !!q.renderer && !!q.session && q.identity.reads.js===q.expected.js && q.identity.reads.wasm===q.expected.wasm&&!q.identity.fallback;
    },{seed:preset.seed,minute:preset.beforeMinute},{timeout:45000});
    const input={id:preset.id,species:preset.species,tier,center:preset.center,start:preset.beforeMinute,end:preset.afterMinute,
      from:preset.initial,to:preset.destination,behavior:preset.behavior,sampleSeconds:SAMPLE_SECONDS,sampleCount:SAMPLE_COUNT};
    if(diagnostic){
     input.reflectionShot=shotKey==='Hare-near'?'start':'finish';
     input.witnessCoords=witnessCoords[shotKey+'-'+input.reflectionShot];
    }
    const boot=await page.evaluate(async input=>{
     const q=await window.contactQA,w=q.s.getSnapshot();
     q.target=input;q.renderer.stop();
     q.a.moveObserver(input.center[0]-w.camera.centerChunkX,input.center[1]-w.camera.centerChunkY);
     q.sampleContact=true;return q.identity.id;
    },input);
    await page.waitForFunction(({id,tier})=>{
     const q=window.contactSync;if(!q?.renderer)return false;
     const w=q.renderer.world;
     w.update(0);
     const actor=w.scene.getObjectByName('LifeLensNativeAnimal:'+id);
     return actor?.userData.tier===tier && q.latest?.feet.length===4;
    },input,{timeout:45000});
    const replay=await page.evaluate(async(input)=>{
     const q=await window.contactQA,r=q.renderer.renderer,w=q.renderer.world,gl=r.getContext(),c=r.domElement;
     const ok=()=>{if(gl.isContextLost()||c.id!=='threeWorldCanvas'||c.getClientRects().length===0)throw Error('Actual visible WebGL Observer required');};
     const read=(stage,sequence=-1,dt=0,submitted=false)=>{
      const snapshot=q.s.getSnapshot(),d=snapshot.terrain?.wildlife?.animals.find(a=>a.id===input.id);
      const actor=w.scene.getObjectByName('LifeLensNativeAnimal:'+input.id);
      if(!d||actor?.userData.tier!==input.tier||!q.latest)throw Error('Native source rig/contact or selected LOD lost: '+stage+':'+sequence);
      const p=actor.position.clone();p.y+=.25;p.project(w.camera);
      const projected=p.toArray();
      const visible=actor.visible&&projected.every(Number.isFinite)&&Math.max(Math.abs(p.x),Math.abs(p.y))<.9&&Math.abs(p.z)<=1;
      return {stage,sequence,dt,submitted,minute:snapshot.world.minute,speed:snapshot.simulationSpeed,
       layerSpeed:w.wildlifeLayer.simulationSpeed,grid:[d.gridX,d.gridY],behavior:d.behavior,
       tier:actor.userData.tier,position:actor.position.toArray(),projected,visible,clip:actor.userData.clip,contact:q.latest};
     };
     const body=()=>{
      const pix=()=>{
       r.render(w.scene,w.camera);const a=new Uint8Array(c.width*c.height*4);
       gl.readPixels(0,0,c.width,c.height,gl.RGBA,gl.UNSIGNED_BYTE,a);return a;
      };
      const actor=w.scene.getObjectByName('LifeLensNativeAnimal:'+input.id);
      const vis=actor.visible;
      if(!vis)throw Error('Native mesh hidden');
      const p=actor.position.clone();p.y+=.25;p.project(w.camera);
      const u=(p.x*.5+.5)*c.width,v=(p.y*.5+.5)*c.height;
      if(Math.max(Math.abs(p.x),Math.abs(p.y))>=.9||Math.abs(p.z)>1)throw Error('Subject outside camera');
      let A,B,A2,png;
      try{A=pix();png=c.toDataURL('image/png').split(',')[1];actor.visible=false;B=pix();}
      finally{actor.visible=vis;A2=pix();}
      let changed=0, unstable=0;
      for(let j=0;j<A.length;j+=4){
       if(A[j]!==A2[j]||A[j+1]!==A2[j+1]||A[j+2]!==A2[j+2]||A[j+3]!==A2[j+3])unstable++;
       const x=(j/4)%c.width,y=Math.floor(j/4/c.width);
       if(Math.abs(x-u)<42&&Math.abs(y-v)<42&&Math.max(Math.abs(A[j]-B[j]),Math.abs(A[j+1]-B[j+1]),Math.abs(A[j+2]-B[j+2]))>=8)changed++;
      }
      return {png,rgba:A,changed,unstable,width:c.width,height:c.height};
     };
     const result={boot:q.identity.id,viewportVisible:false,markers:[],steps:[]};
     const images={};
     // Diagnostic-only intervention. Never use a changed reflection cache to
     // replace the original unmodified render, or as a product acceptance.
     const diagnoseReflection=()=>{
      const water=w.waterLayer,actor=w.scene.getObjectByName('LifeLensNativeAnimal:'+input.id);
      if(!actor?.visible||!water||!Object.hasOwn(water,'reflectionDirty')||!water.openWaterMaterial||!water.flowWaterMaterial)
       throw Error('exact visible actor / product reflection contract unavailable');
      const stateBefore=read('reflection-start');
      const probeState=()=>({
       frame:water.reflectionFrame,dirty:water.reflectionDirty,actorVisible:actor.visible,position:water.reflectionPosition.toArray(),
       camera:water.reflectionCamera.position.toArray(),mapped:!!water.reflectionMap,
       waterTime:water.waveUniforms.llWaterTime.value,
       open:water.openWaterMesh.geometry.getAttribute('position')?.count??0,
       flow:water.flowWaterMesh.geometry.getAttribute('position')?.count??0
      });
      const originalState=probeState();
      const capture=label=>{
       r.render(w.scene,w.camera);
       const rgba=new Uint8Array(c.width*c.height*4);
       gl.readPixels(0,0,c.width,c.height,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
       if(gl.getError()!==gl.NO_ERROR)throw Error('reflection capture WebGL read failure');
       const points=input.witnessCoords.map(([x,y])=>{
        if(x<0||x>=c.width||y<0||y>=c.height)throw Error('original witness outside exact canvas');
        const o=((c.height-1-y)*c.width+x)*4;
        return {xy:[x,y],rgba:Array.from(rgba.subarray(o,o+4))};
       });
       images[label]={rgba,png:c.toDataURL('image/png').split(',')[1],
        width:c.width,height:c.height,points};
       return rgba;
      };
      const changed=(a,b)=>{
       let count=0,minX=c.width,minY=c.height,maxX=-1,maxY=-1;
       for(let j=0;j<a.length;j+=4)if(a[j]!==b[j]||a[j+1]!==b[j+1]||a[j+2]!==b[j+2]||a[j+3]!==b[j+3]){
        count++;const x=(j/4)%c.width,y=c.height-1-Math.floor(j/4/c.width);
        minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);
       }
       return {count,bbox:count?[minX,minY,maxX+1,maxY+1]:null};
      };
      const refresh=()=>{
       const previous=water.reflectionMap,frame=water.reflectionFrame;
       // Use the actual production invalidation flag and full cube/PMREM path.
       // Respect the normal frustum gate. Do not draw imaginary water or fake a map.
       water.reflectionDirty=true;w.updateReflections(r);
       const current=water.reflectionMap;
       if(!current||current===previous||water.reflectionFrame!==frame+1||water.reflectionDirty
        ||water.openWaterMaterial.envMap!==current.texture||water.flowWaterMaterial.envMap!==current.texture)
        throw Error('normal reflection refresh not proven; no fallback');
       return probeState();
      };
      const original=capture('reflection-original');
      let direct,repeat,actorReflectionAbsent,restored,firstProbe,absentProbe,restoredProbe;
      let first;
      try{
       firstProbe=refresh();first=capture('reflection-fresh');
       // Only primary visibility changes; the real cached radiance is retained.
       actor.visible=false;
       try{direct=capture('reflection-direct-absent');}finally{actor.visible=true;}
       repeat=capture('reflection-direct-restored');
       // Change actor visibility only during the real reflection pass.
       actor.visible=false;
       try{absentProbe=refresh();}finally{actor.visible=true;}
       actorReflectionAbsent=capture('reflection-actor-radiance-absent');
      }finally{
       actor.visible=true;
       restoredProbe=refresh();restored=capture('reflection-restored');
      }
      const stateAfter=read('reflection-end');
      const stableState=JSON.stringify({...stateBefore,stage:''})===JSON.stringify({...stateAfter,stage:''});
      return {classification:'DIAGNOSTIC ONLY',originalState,firstProbe,absentProbe,restoredProbe,
       stableState,shadowMap:{enabled:r.shadowMap.enabled,autoUpdate:r.shadowMap.autoUpdate},
       originalToFresh:changed(original,first),directInfluence:changed(first,direct),
       reflectedInfluence:changed(first,actorReflectionAbsent),
       directRestored:changed(first,repeat),reflectionRestored:changed(first,restored)};
     };
     try{
      ok();result.viewportVisible=true;
      q.latest=null;w.update(0);result.before=read('restored');
      images.start=body();
      if(input.reflectionShot==='start')result.reflection=diagnoseReflection();
      q.stopBootPause();
      // From here through afterRefresh/last frame stay in one JS task at actual 1×.
      // No RAF/interval can slip in an extra Core advance through this explicit window.
      // Reset just the normal clock's elapsed-wall accumulator before a speed call
      // (setSpeed itself ticks), not any Core, state, movement, or contact policy.
      q.a.setSimulationSpeed(1);
      if(!q.clock)throw Error('normal simulation clock unavailable');
      q.latest=null;w.update(0);result.markers.push(read('beforeCore'));
      if(result.markers[0].speed!==1||result.markers[0].layerSpeed!==1)throw Error('normal 1× not set before Core step');
      q.session.runMinutes(input.end-input.start);
      result.markers.push(read('afterCoreBeforeRefresh'));
      q.clock.resetAccumulator();q.a.setSimulationSpeed(1);
      q.latest=null;w.update(0);result.markers.push(read('afterRefreshBeforeStep'));
      for(let k=0;k<input.sampleCount;k++){
       const dt=input.sampleSeconds;
       ok();q.latest=null;w.update(dt);w.updateReflections(r);r.render(w.scene,w.camera);
       result.steps.push(read('submitted',k,dt,true));
      }
      ok();images.finish=body();
      if(input.reflectionShot==='finish')result.reflection=diagnoseReflection();
      const ext=gl.getExtension('WEBGL_debug_renderer_info');
      result.gpu=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
     }catch(error){result.diagnosticError=String(error);}
     finally{
      if(q.s.getSnapshot().simulationSpeed!==0){
       try{
        if(!q.clock)throw Error('normal clock unavailable while ending capture');
        q.clock.resetAccumulator();q.a.setSimulationSpeed(0);
        const snapshot=q.s.getSnapshot(),d=snapshot.terrain?.wildlife?.animals.find(a=>a.id===input.id);
        result.afterPause={minute:snapshot.world.minute,grid:d?[d.gridX,d.gridY]:null};
       }catch(error){result.diagnosticError??=String(error);}
      }
     }
     for(const [key,value] of Object.entries(images)){
      const {rgba,...rest}=value;
      try{
       const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',rgba)),x=>x.toString(16).padStart(2,'0')).join('');
       result[key]={...rest,sha};
      }catch(error){result.diagnosticError??=String(error);}
     }
     return result;
    },input);
    const pngs={};
    for(const shot of Object.keys(replay).filter(k=>k==='start'||k==='finish'||k.startsWith('reflection-'))){
     if(replay[shot]?.png){pngs[shot]=replay[shot].png;delete replay[shot].png;}
    }
    const gate=analyzeWalkReplay(input,replay);
    // Preserve observations, including non-walk and partial/error frames, BEFORE
    // running any per-arm gate (an inadequate specimen is still a failed gate).
    await writeFile(resolve(output,name+'-raw.json'),JSON.stringify({input,replay,gate,traffic,errs},null,2)+'\n',{flag:'wx'});
    for(const [shot,png] of Object.entries(pngs))await writeFile(resolve(output,name+'-'+shot+'.png'),Buffer.from(png,'base64'),{flag:'wx'});
    requireWalkReplay(input,replay,boot,gate);
    // Short healthy delivered-frame sample only, isolated from the manual contact/pixel loop.
    const perf=await page.evaluate(async()=>{
     const q=await window.contactQA;
     q.sampleContact=false;q.renderer.start();
     await new Promise(r=>setTimeout(r,6000));
     await new Promise(r=>setTimeout(r,12000));
     const reading=q.P.snapshot();q.renderer.stop();return reading;
    });
    await writeFile(resolve(output,name+'.json'),JSON.stringify({input,replay,perf,shortHeldSceneBudget50ms:perf.frameIntervalP95Ms!==null&&perf.frameIntervalP95Ms<=50,traffic,errs},null,2)+'\n',{flag:'wx'});
    assert(perf.sampledFrames>10&&perf.frameIntervalP95Ms!==null);
    assert.deepEqual(errs,[]);
    delete replay.boot;captures.push({input,replay});
   }catch(error){
    await writeFile(resolve(output,name+'-failure.json'),JSON.stringify({name,error:String(error),code:error?.code??null,errs,traffic},null,2),{flag:'wx'});
    throw error;
   }finally{await context.close();}
  }
  all.push(captures);
 }
 if(diagnostic){
  assert.deepEqual(all.map(arms=>arms.map(x=>x.input.species+'-'+x.input.tier)),[['Hare-near','Deer-mid'],['Hare-near','Deer-mid']]);
  const pairs=all[0].map((left,k)=>{
   const right=all[1][k];
   const raw=name=>[left.replay[name],right.replay[name]];
   const rows=Object.fromEntries(Object.keys(left.replay).filter(name=>name.startsWith('reflection-')).map(name=>{
    const [a,b]=raw(name);
    return [name,{sameFullRGBA:a.sha===b.sha,a,b}];
   }));
   const checks=arms=>arms.reflection?.stableState&&arms.reflection.directRestored.count===0&&arms.reflection.reflectionRestored.count===0;
   // Manual presentation probes must not change native movement or the Core.
   for(const field of ['before','markers','steps','afterPause'])assert.deepEqual(left.replay[field],right.replay[field],'different native progression across diagnostic arms');
   assert.equal(left.replay.gpu,right.replay.gpu,'different graphics backends');
   return {case:left.input.species+'-'+left.input.tier,shot:left.input.reflectionShot,
    originalFullRGBAEqual:left.replay[left.input.reflectionShot].sha===right.replay[right.input.reflectionShot].sha,
    stableAndRestored:checks(left.replay)&&checks(right.replay),
    freshFullRGBAEqual:rows['reflection-fresh'].sameFullRGBA,
    left:left.replay.reflection,right:right.replay.reflection,rows};
  });
  await writeFile(resolve(output,'reflection-diagnostic-result.json'),JSON.stringify({
   mode:'targeted full-pixel causal diagnostic; not acceptance',originalABFailure:50589198021,originalAAFailure:50591938089,pairs
  },null,2)+'\n',{flag:'wx'});
  assert(pairs.every(p=>p.stableAndRestored),'reflection intervention was not exactly restored; no causal attribution');
  assert(pairs.every(p=>p.freshFullRGBAEqual),'same fresh reflection still has exact full-frame A/B raster differences');
  // The historical strict observation has not been replaced by the forced
  // reflection state or by masks/thresholds. Diagnostics never authorize merge.
  console.log('DIAGNOSTIC COMPLETE ONLY: compare unmodified, fresh, primary-hidden and reflection-hidden frames; full raster equality required. Original strict results remain on record.');
 }else {
  for(const q of [0,1,2,3])assert.deepEqual(all[1][q],all[0][q],'contact, pixel coverage, or renderer backend differs for matched natural replay');
 console.log('PASS supplemental m839→840 paired near/mid 1× gait contact diagnostic. A/B pixels remain exact. The original m535→540 failure remains on record. Short held-scene interval logs are not 10-minute, physical hardware or speedup evidence.');
 }
}finally{await browser.close();}
