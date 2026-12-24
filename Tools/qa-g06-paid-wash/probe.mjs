#!/usr/bin/env node
// G06: actual paid local and Sink washing in the native product renderer.
// Every browser context and fixture is isolated; no product state is edited.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';

const [refUrl,candUrl,runtime,manifestFile,out,chrome,baseSha,candidateSha]=process.argv.slice(2);
assert(refUrl&&candUrl&&runtime&&manifestFile&&out&&chrome&&baseSha&&candidateSha&&process.env.C01_PLAYWRIGHT_PACKAGE);
const urls=[refUrl,candUrl].map(s=>new URL(s));
assert(urls.every(u=>u.protocol==='http:'&&u.hostname==='127.0.0.1'&&u.port&&u.pathname==='/'));
assert.notEqual(urls[0].origin,urls[1].origin);
const hash=b=>createHash('sha256').update(b).digest('hex');
const js=await readFile(resolve(runtime,'lifelens_core.js')),wasmBinary=await readFile(resolve(runtime,'lifelens_core.wasm'));
const jsSha=hash(js),wasmSha=hash(wasmBinary);
assert.equal(jsSha,'d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642');
assert.equal(wasmSha,'ceffc7cf849f92f05d99c2fefef4c68da40767265a0817616cf92552f7f811d9');
const manifest=JSON.parse(await readFile(manifestFile,'utf8'));
assert.equal(manifest.jsSha,jsSha);assert.equal(manifest.wasmSha,wasmSha);assert.equal(manifest.cases.length,6);
// This is an actual new IndexedDB wrapper for the pinned synthetic Core
// bytes. Use a real positive saved timestamp (the product rejects zero);
// the same wrapper/checkpoint is reused for both arms.
const wallMs=Date.now();
const fixtures=manifest.cases.map(f=>({...f,record:{...f.record,savedAtWallMs:wallMs}}));
for(const f of fixtures)assert.equal(hash(Buffer.from(f.record.snapshotBase64,'base64')),f.receipt.sha);
await mkdir(out);
await writeFile(resolve(out,'fixture-receipts.json'),JSON.stringify({scope:manifest.scope,timeline:manifest.timeline,cases:fixtures.map(f=>f.receipt)},null,2)+'\n',{flag:'wx'});
const {chromium}=createRequire(import.meta.url)(process.env.C01_PLAYWRIGHT_PACKAGE);
const browser=await chromium.launch({executablePath:resolve(chrome),chromiumSandbox:true});
const receipts=[];
try{
 const security=await browser.newPage();
 try{
  await security.goto('chrome://sandbox');
  const s=await security.locator('body').innerText();await writeFile(resolve(out,'sandbox-status.txt'),s,{flag:'wx'});
  assert(/PID namespaces\s+Yes\b/i.test(s)&&/Seccomp-BPF sandbox\s+Yes\b/i.test(s)&&/You are adequately sandboxed/i.test(s));
 }finally{await security.close();}
 for(const [arm,url] of urls.entries())for(const fixture of fixtures){
  const label=[arm?'candidate':'baseline',fixture.receipt.type,fixture.record.minute].join('-'),errors=[],failed=[],assetRequests=[],assetResponses=[],navigations=[],startupReloads=[],wire=[];
  // Actual preceding baseline primary's HTTP200 body timed out before
  // Core startup. Do not intercept EVERY same-origin static asset through
  // CDP: normal same-origin fetch goes directly to the actual static server.
  // This is a targeted test-harness fidelity diagnostic, not a product
  // timeout change or proven root cause. External fallback stays blocked.
  const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block'});
  await context.route(target=>target.origin!==url.origin,route=>route.abort());
  const page=await context.newPage();
  page.on('framenavigated',f=>{if(f===page.mainFrame())navigations.push(f.url());});
  const isRuntime=u=>/\/runtime(?:-compat)?\/|\/api\/runtime\/core/.test(new URL(u).pathname);
  page.on('request',r=>{
   const u=new URL(r.url());if(u.pathname.startsWith('/vendor/characters/')&&u.pathname.endsWith('.glb'))assetRequests.push(u.pathname);
   if(isRuntime(r.url()))wire.push({event:'request',url:r.url(),wallMs:Date.now()});
  });
  page.on('response',r=>{if(isRuntime(r.url()))wire.push({event:'response',url:r.url(),status:r.status(),wallMs:Date.now()});});
  page.on('requestfinished',r=>{if(isRuntime(r.url()))wire.push({event:'finished',url:r.url(),timing:r.timing(),wallMs:Date.now()});});
  page.on('requestfailed',r=>{if(isRuntime(r.url()))wire.push({event:'failed',url:r.url(),reason:r.failure()?.errorText??null,timing:r.timing(),wallMs:Date.now()});});
  page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{const p=new URL(r.url()).pathname;if(r.status()>=400)failed.push([p,r.status()]);if(p.startsWith('/vendor/characters/')&&p.endsWith('.glb'))assetResponses.push([p,r.status()]);});
  const wait=async(fn,arg,name,ms=60000,allowStartupNavigation=false)=>{
   const end=performance.now()+ms;
   while(performance.now()<end){
    try{const v=await page.evaluate(fn,arg);if(v)return v;}
    catch(error){
     // Actual first run failed specifically during Vite initial dependency
     // reload, before any candidate pose. Reacquire only a destroyed startup
     // execution context; never ignore other errors or post-boot reloads.
     if(!allowStartupNavigation||!/Execution context was destroyed, most likely because of a navigation|Cannot find context with specified id/.test(String(error)))throw error;
     startupReloads.push(String(error));
    }
    await new Promise(r=>setTimeout(r,80));
   }
   throw Error('timed out: '+name);
  };
  try{
   const setup=new URL('/__d07_checkpoint__.html',url).href;
   await page.route(setup,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Isolated D07 restore</title>'}));
   await page.goto(setup);
   await page.evaluate(record=>new Promise((ok,fail)=>{
    localStorage.setItem('lifelens.web.renderMode','three-world');
    const req=indexedDB.open('LifeLensContinuingWorld',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('checkpoints',{keyPath:'key'});
    req.onerror=()=>fail(req.error);
    req.onsuccess=()=>{const db=req.result,tx=db.transaction('checkpoints','readwrite');
     tx.onabort=()=>fail(tx.error);tx.oncomplete=()=>{db.close();ok();};tx.objectStore('checkpoints').put(record);};
   }),fixture.record);
   await page.unroute(setup);
   await page.addInitScript(expected=>{
    if(location.pathname!=='/')return;
    const identity={id:crypto.randomUUID(),reads:{},fallback:false,rows:[]};window.d07Identity=identity;
    const fetch=window.fetch;
    window.fetch=function(input,...args){
     const u=new URL(typeof input==='string'||input instanceof URL?input:input.url,document.baseURI);
     const type=/^\/runtime\/lifelens_core\.(js|wasm)$/.exec(u.pathname)?.[1];
     const fallback=u.pathname.startsWith('/runtime-compat/')||u.pathname==='/api/runtime/core'||(u.origin!==location.origin&&/lifelens_core\.(?:js|wasm)$/.test(u.pathname));
     if(fallback)identity.fallback=true;
     const startedAt=performance.now();
     const pending=Reflect.apply(fetch,this,[input,...args]);
     if(!type&&!fallback)return pending;
     const row={url:u.href,type,fallback,startedAt};identity.rows.push(row);
     // Hash the actual bytes/text consumed by the product itself, without a
     // second clone/read stream that can compete with the runtime deadline.
     return pending.then(response=>{
      row.status=response.status;row.response=response.url;row.responseAt=performance.now();
      if(!type||u.origin!==location.origin||!response.ok||response.url!==u.href)return response;
      const method=type==='js'?'text':'arrayBuffer',read=response[method];
      Object.defineProperty(response,method,{configurable:true,writable:true,value:function(...readArgs){
       const body=Reflect.apply(read,this,readArgs);
       if(this===response)void body.then(async value=>{
        row.bodyResolvedAt=performance.now();
        const bytes=typeof value==='string'?new TextEncoder().encode(value):value;
        row.consumedBytes=bytes.byteLength;
        const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
        row.consumed=method;row.digest=sha;row.digestAt=performance.now();identity.reads[type]=sha;
       }).catch(e=>{row.readError=String(e);row.readErrorAt=performance.now();});
       return body;
      }});
      return response;
     },error=>{row.fetchError=String(error);row.fetchErrorAt=performance.now();throw error;});
    };
    // Use the EXISTING repository's test-built-in native resident observer
    // bridge (no Vite dev module imports, optimizer or alternate product
    // renderer). Subscribe before the real Core becomes ready.
    let actualObserver;
    Object.defineProperty(window,'__nativeResidentObserver',{
     configurable:true,enumerable:true,get:()=>actualObserver,
     set(v){
      actualObserver=v;
      const q=window.d07QA={s:v.store,a:v.actions,expected,identity,
       get renderer(){return v.renderer;},get world(){return v.world;},
       get focused(){return v.focusId===expected.target;},set focused(value){v.focusId=value?expected.target:null;v.view='side';}};
      const pause=()=>{if(q.s.getSnapshot().runtime.status==='ready'&&q.s.getSnapshot().simulationSpeed!==0)q.a.setSimulationSpeed(0);};
      q.s.subscribe(pause);pause();
     }
    });
   },{js:jsSha,wasm:wasmSha,target:fixture.receipt.id});
   await page.goto(url.href+'?view=3d',{waitUntil:'domcontentloaded'});
   const boot=await wait(({minute,seed})=>{
    const q=window.d07QA,s=q?.s.getSnapshot();
    if(!q?.renderer||!q.world||s.runtime.status!=='ready'||s.simulationSpeed!==0||s.world.minute!==minute||s.world.worldSeed!==seed||q.identity.reads.js!==q.expected.js||q.identity.reads.wasm!==q.expected.wasm||q.identity.fallback)return false;
    return {identity:q.identity,minute,speed:s.simulationSpeed};
   },{minute:fixture.record.minute,seed:fixture.receipt.seed},'actual current Core ready and paused',60000,true);
   const placement=await page.evaluate(({center,id})=>{
    const q=window.d07QA,s=q.s.getSnapshot();q.renderer.stop();
    q.a.moveObserver(center[0]-s.camera.centerChunkX,center[1]-s.camera.centerChunkY);q.focused=true;
    q.world.update(0);
    return {minute:q.s.getSnapshot().world.minute,speed:q.s.getSnapshot().simulationSpeed,id};
   },fixture.receipt);
   assert.equal(placement.minute,fixture.record.minute);assert.equal(placement.speed,0);
   await wait(({minute,id})=>{
    const q=window.d07QA,w=q.world;w.update(0);
    const m=w.residentLayer.actors.get(id),body=m?.model.getObjectByName('LifeLensAuthoredAnatomicalBody');
    const s=q.s.getSnapshot();
    return !!(m?.initialized&&body?.isSkinnedMesh&&body.material.visible&&s.world.minute===minute&&s.simulationSpeed===0);
   },fixture.receipt,'actual native body',90000);
   const captured=await page.evaluate(async(input)=>{
    const q=window.d07QA,w=q.world,r=q.renderer.renderer,gl=r.getContext(),canvas=r.domElement;
    q.renderer.stop();w.update(0);const m=w.residentLayer.actors.get(input.id);
    const body=m.model.getObjectByName('LifeLensAuthoredAnatomicalBody');
    if(canvas.id!=='threeWorldCanvas'||gl.isContextLost()||!canvas.getClientRects().length||!m.root.visible||!body?.isSkinnedMesh||!body.material.visible)throw Error('actual native visible mesh required');
    const state=()=>{
     const s=q.s.getSnapshot(),resident=s.residents.find(x=>x.id===input.id),p=resident.presentation;
     const water=resident.civilization.inventory.filter(x=>x.material==='Water').reduce((a,x)=>a+x.quantity,0);
     let facility=null;
     if(input.type==='sink'){
      const obj=s.worldObjects.smartObjects.find(x=>x.id==='500');
      facility={id:obj.id,kind:obj.kind,grid:[obj.gridX,obj.gridY],reservedById:obj.reservedById,useDurationTicks:obj.useDurationTicks};
     }
     return {minute:s.world.minute,speed:s.simulationSpeed,goal:p.physicalGoal,phase:p.phase,ticks:p.durationTicks,water,hygiene:resident.needs.hygiene,facility,
      grid:[resident.gridX,resident.gridY],emergencyFallback:p.emergencyFallback,hasObjectTarget:p.hasObjectTarget,hasTargetGrid:p.hasTargetGrid,
      living:s.residents.filter(x=>x.alive!==false).length,people:s.residents.map(x=>({id:x.id,grid:[x.gridX,x.gridY],goal:x.presentation.physicalGoal,phase:x.presentation.phase}))};
    };
    const before=state();if(before.minute!==input.minute||before.speed!==0)throw Error('actual paused payment checkpoint required');
    await r.compileAsync(w.scene,w.camera);
    const pixel=()=>{r.render(w.scene,w.camera);const rgba=new Uint8Array(canvas.width*canvas.height*4);
     gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
     if(gl.getError()!==gl.NO_ERROR)throw Error('actual framebuffer read failure');
     return {rgba,png:canvas.toDataURL('image/png').split(',')[1]};};
    const frames=[],animation=()=>({active:m.active,mixerTime:m.mixer.time,root:m.root.position.toArray()});
    frames.push({step:0,pose:animation(),frame:pixel()});
    // Replay ONLY the real native resident presentation at its own normal 1x
    // speed. The actual world snapshot remains paused at the exact paid or
    // unpaid Core minute, no new activity token/position/receipt is invented.
    w.residentLayer.setSimulationSpeed(1);
    try{
     for(let k=1;k<=48;k++){
      w.update(1/60);
      if(k===24||k===48)frames.push({step:k,pose:animation(),frame:pixel()});
     }
    }finally{w.residentLayer.setSimulationSpeed(0);}
    const after=state();if(JSON.stringify(after)!==JSON.stringify(before))throw Error('Core changed during controlled observation');
    m.root.updateMatrixWorld(true);body.skeleton.update();
    const v=m.current.clone();let low=Infinity,high=-Infinity,terrainGap=Infinity;
    for(let i=0;i<body.geometry.attributes.position.count;i++){
     body.getVertexPosition(i,v);v.applyMatrix4(body.matrixWorld);low=Math.min(low,v.y);high=Math.max(high,v.y);
     const ground=w.sampleGroundHeight(v.x,v.z);if(Number.isFinite(ground))terrainGap=Math.min(terrainGap,v.y-ground);
    }
    const a=frames.at(-1).frame;let b;try{m.root.visible=false;b=pixel();}finally{m.root.visible=true;}
    const repeat=pixel(),digest=async v=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',v)),x=>x.toString(16).padStart(2,'0')).join('');
    let changed=0,unstable=0,colors=new Set(),signed=new Int16Array(a.rgba.length);
    for(let i=0;i<a.rgba.length;i+=4){
     let d=0,rep=0;for(let j=0;j<4;j++){const offset=i+j;signed[offset]=a.rgba[offset]-b.rgba[offset];d|=signed[offset]!==0;rep|=a.rgba[offset]!==repeat.rgba[offset];}
     changed+=Boolean(d);unstable+=Boolean(rep);colors.add(a.rgba[i]*16777216+a.rgba[i+1]*65536+a.rgba[i+2]*256+a.rgba[i+3]);
    }
    const ext=gl.getExtension('WEBGL_debug_renderer_info');
    const metrics={generation:q.identity.id,before,after,active:m.active,grid:[m.motionFacts.gridX,m.motionFacts.gridY],root:m.root.position.toArray(),
     height:high-low,terrainGap:Number.isFinite(terrainGap)?terrainGap:null,nativeVertices:body.geometry.attributes.position.count,
     camera:[...w.camera.position.toArray(),...w.camera.quaternion.toArray()],canvas:[canvas.id,canvas.width,canvas.height],gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),
     frames:await Promise.all(frames.map(async x=>({step:x.step,pose:x.pose,rgba:await digest(x.frame.rgba)}))),
     visibilityContribution:changed,repeatChanged:unstable,colors:colors.size,normal:await digest(a.rgba),muted:await digest(b.rgba),repeat:await digest(repeat.rgba),subjectDifference:await digest(new Uint8Array(signed.buffer))};
    // Supplemental NORMAL product camera evidence only for already paid
    // actions. Keep the previous strict side-camera capture unchanged.
    // The first official raw PNGs revealed that the test bridge's unusual
    // close side view is partly blocked by real world objects. Do not hide
    // those occluders, move the actor, fabricate Core data or change time.
    const normalViews=[];
    const paid=input.type==='natural'&&input.minute===8361||input.type==='sink'&&input.minute===484;
    if(paid){
     const original={...w.desiredCameraState};
     const originalFocus=q.focused;
     try{
      q.focused=false;
      for(const fixed of [{key:'angle-default',angle:-.68},{key:'angle-alternative',angle:-.68+Math.PI}]){
       // Use the production camera contract: same center and actor coordinate,
       // maximum supported zoom, default elevation, two predetermined angles.
       w.setCamera({...original,panX:m.root.position.x,panZ:m.root.position.z,
        zoom:6.4,elevation:.67,angle:fixed.angle},true);
       await r.compileAsync(w.scene,w.camera);
       const n=pixel();let muted;
       try{m.root.visible=false;muted=pixel();}finally{m.root.visible=true;}
       const nr=pixel(),difference=new Int16Array(n.rgba.length);
       let changed=0,unstable=0;
       for(let i=0;i<n.rgba.length;i+=4){
        let d=0,rep=0;for(let j=0;j<4;j++){
         const k=i+j;difference[k]=n.rgba[k]-muted.rgba[k];
         d|=difference[k]!==0;rep|=n.rgba[k]!==nr.rgba[k];
        }
        changed+=Boolean(d);unstable+=Boolean(rep);
       }
       const projected=m.root.position.clone();projected.project(w.camera);
       const view={key:fixed.key,angle:fixed.angle,zoom:6.4,elevation:.67,
        camera:[...w.camera.position.toArray(),...w.camera.quaternion.toArray()],
        projectedRoot:projected.toArray(),normal:await digest(n.rgba),muted:await digest(muted.rgba),
        repeat:await digest(nr.rgba),subjectDifference:await digest(new Uint8Array(difference.buffer)),
        visibilityContribution:changed,repeatChanged:unstable,
        images:[n.png,muted.png,nr.png]};
       // Save actual normal/muted/repeat PNGs and raw metrics first;
       // the identical strict stability assertion runs immediately after
       // artifact emission outside the page.
       normalViews.push(view);
      }
     }finally{q.focused=originalFocus;w.setCamera(original,true);}
     if(JSON.stringify(state())!==JSON.stringify(before))throw Error('normal observation changed actual Core state');
    }
    return {metrics,images:[frames[0].frame.png,frames[1].frame.png,a.png,b.png,repeat.png],normalViews};
   },fixture.receipt);
   const {metrics,images,normalViews}=captured;
   for(const [i,img] of images.entries())await writeFile(resolve(out,label+['-frame0.png','-frame24.png','-normal.png','-without-resident.png','-repeat.png'][i]),Buffer.from(img,'base64'),{flag:'wx'});
   const normalReceipts=[];
   for(const {images:shots,...receipt} of normalViews){
    for(const [i,img] of shots.entries())await writeFile(resolve(out,label+'-product-'+receipt.key+['-normal.png','-without-resident.png','-repeat.png'][i]),Buffer.from(img,'base64'),{flag:'wx'});
    normalReceipts.push(receipt);
   }
   await page.screenshot({path:resolve(out,label+'-screen.png'),fullPage:false});
   await writeFile(resolve(out,label+'.json'),JSON.stringify({metrics,normalReceipts,boot,placement,assetRequests,assetResponses,errors,failed,navigations,startupReloads,wire,fixture:fixture.receipt},null,2)+'\n',{flag:'wx'});
   for(const v of normalReceipts)assert(v.repeatChanged===0&&v.normal===v.repeat,'normal product camera is not stable within same observation');
   assert.equal(metrics.generation,boot.identity.id);assert.deepEqual(metrics.before,metrics.after);
   for(const key of ['minute','goal','phase','ticks','water','hygiene','facility'])assert.deepEqual(metrics.before[key],fixture.receipt[key]);
   assert.equal(metrics.before.speed,0);assert.deepEqual(metrics.grid,fixture.receipt.grid);assert.equal(metrics.before.living,4);assert.deepEqual(metrics.before.people,fixture.receipt.people);
   assert(metrics.colors>32&&metrics.visibilityContribution>0);assert.equal(metrics.repeatChanged,0);assert.equal(metrics.normal,metrics.repeat);
   assert(metrics.frames[2].pose.mixerTime>metrics.frames[0].pose.mixerTime,'actual native animation playback did not advance');
   assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
   assert(assetResponses.some(([p,status])=>p.endsWith('.glb')&&status===200));receipts.push({arm,label,metrics,normalReceipts});
  }catch(error){
   await page.screenshot({path:resolve(out,label+'-failure-screen.png'),fullPage:false,timeout:5000}).catch(()=>null);
   const state=await page.evaluate(()=>({identity:window.d07Identity??null,runtime:window.d07QA?.s.getSnapshot().runtime??null,minute:window.d07QA?.s.getSnapshot().world.minute??null,text:document.body.innerText.slice(0,400)})).catch(()=>null);
   await writeFile(resolve(out,label+'-failure.json'),JSON.stringify({error:String(error),navigations,startupReloads,state,wire,assetRequests,assetResponses,errors,failed},null,2)+'\n',{flag:'wx'});
   throw error;
  }finally{await context.close();}
 }
 const groups=fixtures.map(f=>{
  const key=f.receipt.type+'-'+f.receipt.minute,[stock,candidate]=receipts.filter(x=>x.label.endsWith(key));
  const a=stock.metrics,b=candidate.metrics;
  assert(a&&b);assert.deepEqual(a.before,b.before);assert.deepEqual(a.after,b.after);assert.deepEqual(a.root,b.root);assert.deepEqual(a.camera,b.camera);assert.deepEqual(a.canvas,b.canvas);assert.equal(a.gpu,b.gpu);assert.equal(a.nativeVertices,b.nativeVertices);
  assert.equal(stock.normalReceipts.length,candidate.normalReceipts.length);
  const normalProductViews=stock.normalReceipts.map((n,i)=>{
   const c=candidate.normalReceipts[i];assert.equal(n.key,c.key);assert.deepEqual(n.camera,c.camera);assert.deepEqual(n.projectedRoot,c.projectedRoot);
   return {stock:n,candidate:c,subjectEqual:n.subjectDifference===c.subjectDifference,
    bothActualVisible:n.visibilityContribution>0&&c.visibilityContribution>0};
  });
  return {key,stock:a,candidate:b,subjectEqual:a.subjectDifference===b.subjectDifference,fullEqual:a.normal===b.normal,normalProductViews};
 });
 await writeFile(resolve(out,'result.json'),JSON.stringify({baseline:baseSha,candidate:candidateSha,jsSha,wasmSha,browser:browser.version(),scope:'actual paid Core events plus controlled native animation playback',groups},null,2)+'\n',{flag:'wx'});
 const each=key=>groups.find(x=>x.key===key);
 for(const key of ['natural-8360','natural-8364','sink-491']){
  const g=each(key);assert.equal(g.stock.active,'idle');assert.equal(g.candidate.active,'idle');assert.equal(g.stock.height,g.candidate.height);assert(g.subjectEqual,'idle/finished visual control changed');
 }
 for(const [key,before,after] of [['natural-8361','idle','wash'],['sink-483','interact','idle'],['sink-484','interact','wash']]){
  const g=each(key);assert.equal(g.stock.active,before);assert.equal(g.candidate.active,after);assert(!g.subjectEqual,'actual target rendered pose did not change');
  if(after==='wash')assert.notEqual(g.candidate.frames[0].rgba,g.candidate.frames[2].rgba,'native paid wash clip had no visible movement');
 }
 for(const key of ['natural-8361','sink-484']){
  const g=each(key);assert.equal(g.normalProductViews.length,2);
  for(const v of g.normalProductViews)console.log(JSON.stringify({case:key,normalProductView:v}));
  // This supplemental camera may genuinely be occluded. Keep its exact
  // evidence and report that visual limitation; the unchanged strict
  // animation binding gate is NOT full art/contact acceptance.
 }
 console.log('PASS actual native paid local and Sink washed, unpaid reserved Sink suppressed, finished controls; supplemental product camera recorded; no 10-min/mobile physical/full art/contact claim.');
}finally{await browser.close();}
