#!/usr/bin/env node
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const [a,b,manifestPath,output,chrome]=process.argv.slice(2);
assert(a&&b&&manifestPath&&output&&chrome&&process.env.C01_PLAYWRIGHT_PACKAGE);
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
      import('/src/runtime/world-session.ts'),import('/src/render/render-performance.ts')]).then(([{observerStore:s},{observerActions:a},
       {WorldRenderer:R},{WorldScene:W},{NativeWildlifeContact:C},{WorldSession:S},{renderPerformance:P}])=>{
        const qa={s,a,P,renderer:null,session:null,target:null,sampleContact:false,latest:null,identity,expected};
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
        s.subscribe(pause);pause();window.contactSync=qa;return qa;
      });
    },{js:plan.jsSha,wasm:plan.wasmSha});
    await page.goto(url.href,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(({seed,minute})=>{
     const q=window.contactSync,w=q?.s.getSnapshot();
     return w?.runtime.status==='ready' && w.simulationSpeed===0 && w.world.worldSeed===seed&&w.world.minute===minute
      && !!q.renderer && !!q.session && q.identity.reads.js===q.expected.js && q.identity.reads.wasm===q.expected.wasm&&!q.identity.fallback;
    },{seed:preset.seed,minute:preset.beforeMinute},{timeout:45000});
    const input={id:preset.id,species:preset.species,tier,center:preset.center,start:preset.beforeMinute,end:preset.afterMinute,
      from:preset.initial,to:preset.destination,behavior:preset.behavior};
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
     const read=()=>{
      const snapshot=q.s.getSnapshot(),d=snapshot.terrain?.wildlife?.animals.find(a=>a.id===input.id);
      const actor=w.scene.getObjectByName('LifeLensNativeAnimal:'+input.id);
      if(!d||actor?.userData.tier!==input.tier||!q.latest)throw Error('Native source rig or selected LOD lost');
      return {minute:snapshot.world.minute,grid:[d.gridX,d.gridY],behavior:d.behavior,
       tier:actor.userData.tier,position:actor.position.toArray(),clip:actor.userData.clip,contact:q.latest};
     };
     const body=async()=>{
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
      const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',A)),x=>x.toString(16).padStart(2,'0')).join('');
      return {png,sha,changed,unstable,width:c.width,height:c.height};
     };
     ok(); w.update(0); const before=read(),start=await body();
     q.session.runMinutes(input.end-input.start);q.a.setSimulationSpeed(0);
     // Presentation interpolation only; the Web Core remains paused at the next actual observation.
     w.wildlifeLayer.setSimulationSpeed(1);
     const steps=[];
     for(let k=0;k<72;k++){w.update(1/30);const s=read();steps.push(s);}
     w.wildlifeLayer.setSimulationSpeed(0);ok();
     const finish=await body();
     const ext=gl.getExtension('WEBGL_debug_renderer_info');
     return {boot:q.identity.id,before,steps,start,finish,gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER)};
    },input);
    assert.equal(replay.boot,boot);
    assert.equal(replay.before.minute,preset.beforeMinute);assert.deepEqual(replay.before.grid,preset.initial);
    assert(replay.steps.every(s=>s.minute===preset.afterMinute&&s.tier===tier&&JSON.stringify(s.grid)===JSON.stringify(preset.destination)));
    assert.deepEqual([replay.before.behavior,replay.steps.at(-1).behavior],preset.behavior);
    const last=replay.steps.at(-1),first=replay.before.position,final=last.position;
    const target=[(preset.destination[0]/32-preset.center[0]-.5)*8,(preset.destination[1]/32-preset.center[1]-.5)*8];
    const distance=p=>Math.hypot(p[0]-target[0],p[2]-target[1]);
    assert(distance(final)<distance(first)-1e-3,'anchor did not travel toward actual Core destination');
    const touch=replay.steps.filter(x=>x.contact.slope>.004&&x.contact.feet.some(f=>f.planted&&Number.isFinite(f.soleGap)));
    assert(touch.length>0,'natural sloped stance was not reached');
    assert(new Set(touch.map(x=>JSON.stringify(x.contact.feet.map(f=>[f.planted,f.anchor])))).size>=2,'no observable foot-anchor transition');
    for (const shot of ['start','finish']){
     await writeFile(resolve(output,name+'-'+shot+'.png'),Buffer.from(replay[shot].png,'base64'),{flag:'wx'});
     delete replay[shot].png;
     assert(replay[shot].unstable===0&&replay[shot].changed>=12,'subject did not produce stable in-frame pixels');
    }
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
    await writeFile(resolve(output,name+'-failure.json'),JSON.stringify({name,error:String(error),errs,traffic},null,2),{flag:'wx'});
    throw error;
   }finally{await context.close();}
  }
  all.push(captures);
 }
 for(const q of [0,1,2,3])assert.deepEqual(all[1][q],all[0][q],'contact, pixel coverage, or renderer backend differs for matched natural replay');
 console.log('PASS paired natural near/mid contact diagnostics; manually inspect actual canvases. Frame interval logs are short controlled samples, not 10-minute, physical hardware, or speedup evidence.');
}finally{await browser.close();}
