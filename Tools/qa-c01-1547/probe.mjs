#!/usr/bin/env node
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {analyzeWalkReplay,requireWalkReplay,SAMPLE_SECONDS,SAMPLE_COUNT} from './contact-verdict.mjs';
import {compareAARaster,decodeMeasuredRGBA,ORIGINAL_COORDS} from './aa-raster.mjs';
const [a,b,manifestPath,output,chrome]=process.argv.slice(2);
assert(a&&b&&manifestPath&&output&&chrome&&process.env.C01_PLAYWRIGHT_PACKAGE);
const mode=process.env.C01_1547_COMPARE_MODE??'ab';
assert(['ab','aa-only'].includes(mode),'invalid verification scope');
const aa=mode==='aa-only';
const driver=createRequire(import.meta.url)(process.env.C01_PLAYWRIGHT_PACKAGE);
const urls=[a,b].map(s=>new URL(s));
assert(urls.every(u=>u.protocol==='http:'&&u.hostname==='127.0.0.1'&&u.port&&u.pathname==='/'&&!u.search&&!u.hash));
assert.notEqual(urls[0].origin,urls[1].origin);
const plan=JSON.parse(await readFile(manifestPath,'utf8'));
assert.deepEqual(plan.cases.map(c=>c.species).sort(),['Deer','Hare']);
await mkdir(output);
const all=[],activeBrowsers=new Set(),browserProcesses=[];
async function launchNormalChrome(arm){
 const browser=await driver.chromium.launch({executablePath:resolve(chrome),chromiumSandbox:true});
 activeBrowsers.add(browser);
 const sec=await browser.newPage();
 try{
  await sec.goto('chrome://sandbox');
  const sandbox=await sec.locator('body').innerText();
  await writeFile(resolve(output,aa?'sandbox-'+arm+'.txt':'sandbox.txt'),sandbox,{flag:'wx'});
  assert(/PID namespaces\s+Yes\b/i.test(sandbox)&&/Seccomp-BPF sandbox\s+Yes\b/i.test(sandbox)&&/You are adequately sandboxed/i.test(sandbox));
 }finally{await sec.close();}
 if(aa){
  const session=await browser.newBrowserCDPSession();
  try{
   const {processInfo}=await session.send('SystemInfo.getProcessInfo');
   const main=processInfo.filter(p=>p.type.toLowerCase()==='browser');
   assert(main.length===1&&Number.isInteger(main[0].id)&&main[0].id>0,'need one actual browser PID per isolated arm');
   const version=await session.send('Browser.getVersion');
   const row={arm,browserPid:main[0].id,product:version.product,protocolVersion:version.protocolVersion};
   await writeFile(resolve(output,'browser-process-'+arm+'.json'),JSON.stringify(row,null,2)+'\n',{flag:'wx'});
   browserProcesses.push(row);
  }finally{await session.detach();}
 }
 return browser;
}
try{
 const shared=aa?null:await launchNormalChrome('ab-shared');
 for(const [i,url] of urls.entries()){
  const browser=aa?await launchNormalChrome(i?'a2':'a1'):shared;
  const captures=[];
  for(const preset of plan.cases)for(const tier of ['near','mid']){
   if(aa&&!((preset.species==='Hare'&&tier==='near')||(preset.species==='Deer'&&tier==='mid')))continue;
   const name=[aa?(i?'aa-a2':'aa-a1'):(i?'candidate':'baseline'),preset.species,tier].join('-');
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
    if(aa)input.rawRasterForAA=true;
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
     try{
      ok();result.viewportVisible=true;
      q.latest=null;w.update(0);result.before=read('restored');
      images.start=body();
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
       if(input.rawRasterForAA){
        // The same readPixels buffer as the official SHA/PNG; no extra drawing.
        let binary='';
        for(let from=0;from<rgba.length;from+=8192)binary+=String.fromCharCode(...rgba.subarray(from,from+8192));
        result[key].rgbaB64=btoa(binary);
       }
      }catch(error){result.diagnosticError??=String(error);}
     }
     return result;
    },input);
    const pngs={},encoded={},rasters={};
    for(const shot of ['start','finish']){
     if(replay[shot]?.png){pngs[shot]=replay[shot].png;delete replay[shot].png;}
     if(replay[shot]?.rgbaB64){encoded[shot]=replay[shot].rgbaB64;delete replay[shot].rgbaB64;}
    }
    const gate=analyzeWalkReplay(input,replay);
    // Preserve observations, including non-walk and partial/error frames, BEFORE
    // running any per-arm gate (an inadequate specimen is still a failed gate).
    await writeFile(resolve(output,name+'-raw.json'),JSON.stringify({input,replay,gate,traffic,errs},null,2)+'\n',{flag:'wx'});
    for(const [shot,png] of Object.entries(pngs))await writeFile(resolve(output,name+'-'+shot+'.png'),Buffer.from(png,'base64'),{flag:'wx'});
    requireWalkReplay(input,replay,boot,gate);
    if(aa)for(const shot of ['start','finish'])rasters[shot]=decodeMeasuredRGBA(encoded[shot],replay[shot]);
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
    if(aa)captures.at(-1).rasters=rasters;
   }catch(error){
    await writeFile(resolve(output,name+'-failure.json'),JSON.stringify({name,error:String(error),code:error?.code??null,errs,traffic},null,2),{flag:'wx'});
    throw error;
   }finally{await context.close();}
  }
  all.push(captures);
  if(aa){await browser.close();activeBrowsers.delete(browser);}
 }
 if(aa){
  assert.equal(new Set(browserProcesses.map(p=>p.browserPid)).size,2,'need two independent Chrome browser processes');
  assert.equal(new Set(browserProcesses.map(p=>p.product)).size,1,'both arms must use same browser version');
  assert.deepEqual(all.map(c=>c.map(v=>v.input.species+'-'+v.input.tier)),[['Hare-near','Deer-mid'],['Hare-near','Deer-mid']]);
  const report={originalFailedRun:50589198021,mode:'baseline-A1-versus-the-same-baseline-A2',browserProcesses,pairs:[]};
  for(let q=0;q<2;q++){
   const [left,right]=all.map(arms=>arms[q]);
   for(const shot of ['start','finish']){
    const {width,height}=left.replay[shot];
    const key=[left.input.species,left.input.tier,shot].join('-');
    const stats=compareAARaster(left.rasters[shot],right.rasters[shot],width,height,ORIGINAL_COORDS[key]??[]);
    report.pairs.push({key,...stats,webglShaA1:left.replay[shot].sha,webglShaA2:right.replay[shot].sha});
   }
  }
  await writeFile(resolve(output,'aa-raster-exact.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
  // Exact full-raster and all frozen numeric fields still matter, even outside
  // the 11 predesignated coordinates. This result never accepts a candidate.
  assert(report.pairs.every(p=>p.rasterExact),'A/A full-raster mismatch on identical baseline; original A/B is still failed');
  for(const q of [0,1]){delete all[0][q].rasters;delete all[1][q].rasters;
   assert.deepEqual(all[1][q],all[0][q],'A/A exact contact, pixel coverage, or backend mismatch');
  }
  console.log('A/A diagnostic only: same baseline raster observed on two origins and fresh contexts. A/B 50589198021 remains failed; no product acceptance.');
 }else{
  for(const q of [0,1,2,3])assert.deepEqual(all[1][q],all[0][q],'contact, pixel coverage, or renderer backend differs for matched natural replay');
  console.log('PASS supplemental m839→840 paired near/mid 1× gait contact diagnostic. A/B pixels remain exact. The original m535→540 failure remains on record. Short held-scene interval logs are not 10-minute, physical hardware or speedup evidence.');
 }
}finally{await Promise.all([...activeBrowsers].map(browser=>browser.close()));}
