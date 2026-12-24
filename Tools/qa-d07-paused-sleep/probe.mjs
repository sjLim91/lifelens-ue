#!/usr/bin/env node
// D05/D07: actual first native resident mesh after a frozen Core restore.
// Every browser context and fixture is isolated; no product state is edited.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';

const [refUrl,candUrl,runtime,out,chrome,baseSha,candidateSha]=process.argv.slice(2);
assert(refUrl&&candUrl&&runtime&&out&&chrome&&baseSha&&candidateSha&&process.env.C01_PLAYWRIGHT_PACKAGE);
const urls=[refUrl,candUrl].map(s=>new URL(s));
assert(urls.every(u=>u.protocol==='http:'&&u.hostname==='127.0.0.1'&&u.port&&u.pathname==='/'));
assert.notEqual(urls[0].origin,urls[1].origin);
const hash=b=>createHash('sha256').update(b).digest('hex');
const js=await readFile(resolve(runtime,'lifelens_core.js')),wasmBinary=await readFile(resolve(runtime,'lifelens_core.wasm'));
const jsSha=hash(js),wasmSha=hash(wasmBinary);
assert.equal(jsSha,'d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642');
assert.equal(wasmSha,'2fc52dd8d4c88ecc64a3dc2b2f19d538bfcb1064ae259104b94a8a05674c259c');
const expected={770:'613415e5803059802e84a24d7dc074acbbaa2faa854ef9baf58dfca792ca5d44',771:'40cf3daa3b085992bf469789702420275ad3e2e70820e93bc265cbb59926a1fd'};
globalThis.window=globalThis;globalThis.document={currentScript:null};
const {default:init}=await import('data:text/javascript;base64,'+js.toString('base64'));
const M=await init({wasmBinary,locateFile:p=>p}),c=new M.LifeLensWebClient(),restore=new M.LifeLensWebClient(),fixtures=[];
try{
 assert(c.newGame('17','',4));c.runMinutes(290);
 for(const minute of [770,771]){
  const world=JSON.parse(c.worldOverviewJson()),people=JSON.parse(c.residentsJson()).residents;
  assert.equal(world.minute,minute);assert.equal(world.worldSeed,'17');assert.equal(world.livingResidents,4);
  const target=people.find(p=>p.id==='1');assert.deepEqual([target.gridX,target.gridY],[-375,1133]);
  assert.equal(target.presentation.physicalGoal,minute===770?'Idle':'Sleep');
  assert.equal(target.presentation.phase,minute===770?'Idle':'Interacting');
  const snapshotBase64=c.saveSnapshotBase64();assert.equal(hash(Buffer.from(snapshotBase64,'base64')),expected[minute]);
  assert(restore.restoreSnapshotBase64(snapshotBase64));assert.equal(restore.saveSnapshotBase64(),snapshotBase64);
  fixtures.push({record:{key:'active-world',schemaVersion:1,worldSeed:'17',minute,savedAtWallMs:Date.now(),earthOrigin:null,snapshotBase64},receipt:{minute,sha:expected[minute],people:people.map(x=>({id:x.id,goal:x.presentation.physicalGoal,phase:x.presentation.phase,grid:[x.gridX,x.gridY]}))}});
  if(minute===770)c.runMinutes(1);
 }
 restore.restoreSnapshotBase64(fixtures[0].record.snapshotBase64);restore.runMinutes(1);
 assert.equal(restore.saveSnapshotBase64(),fixtures[1].record.snapshotBase64);
}finally{c.delete();restore.delete();}
await mkdir(out);
await writeFile(resolve(out,'fixture-receipts.json'),JSON.stringify(fixtures.map(f=>f.receipt),null,2)+'\n',{flag:'wx'});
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
  const label=[arm?'candidate':'baseline',fixture.record.minute].join('-'),errors=[],failed=[],assetRequests=[],assetResponses=[],navigations=[],startupReloads=[],wire=[];
  let release;const held=new Promise(r=>release=r);
  const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block'});
  await context.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.origin!==url.origin)return route.abort();
   if(u.pathname.startsWith('/vendor/characters/')&&u.pathname.endsWith('.glb')){assetRequests.push(u.pathname);await held;}
   return route.continue();
  });
  const page=await context.newPage();
  page.on('framenavigated',f=>{if(f===page.mainFrame())navigations.push(f.url());});
  const isRuntime=u=>/\/runtime(?:-compat)?\/|\/api\/runtime\/core/.test(new URL(u).pathname);
  page.on('request',r=>{if(isRuntime(r.url()))wire.push({event:'request',url:r.url()});});
  page.on('response',r=>{if(isRuntime(r.url()))wire.push({event:'response',url:r.url(),status:r.status()});});
  page.on('requestfailed',r=>{if(isRuntime(r.url()))wire.push({event:'failed',url:r.url(),reason:r.failure()?.errorText??null});});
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
   await page.addInitScript(expected=>{
    if(location.pathname!=='/')return;
    const identity={id:crypto.randomUUID(),reads:{},fallback:false,rows:[]};window.d07Identity=identity;
    const fetch=window.fetch;
    window.fetch=function(input,...args){
     const u=new URL(typeof input==='string'||input instanceof URL?input:input.url,document.baseURI);
     const type=/^\/runtime\/lifelens_core\.(js|wasm)$/.exec(u.pathname)?.[1];
     const fallback=u.pathname.startsWith('/runtime-compat/')||u.pathname==='/api/runtime/core'||(u.origin!==location.origin&&/lifelens_core\.(?:js|wasm)$/.test(u.pathname));
     if(fallback)identity.fallback=true;
     const pending=Reflect.apply(fetch,this,[input,...args]);
     if(!type&&!fallback)return pending;
     const row={url:u.href,type,fallback};identity.rows.push(row);
     // Hash the actual bytes/text consumed by the product itself, without a
     // second clone/read stream that can compete with the runtime deadline.
     return pending.then(response=>{
      row.status=response.status;row.response=response.url;
      if(!type||u.origin!==location.origin||!response.ok||response.url!==u.href)return response;
      const method=type==='js'?'text':'arrayBuffer',read=response[method];
      Object.defineProperty(response,method,{configurable:true,writable:true,value:function(...readArgs){
       const body=Reflect.apply(read,this,readArgs);
       if(this===response)void body.then(async value=>{
        const bytes=typeof value==='string'?new TextEncoder().encode(value):value;
        const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
        row.consumed=method;row.digest=sha;identity.reads[type]=sha;
       }).catch(e=>{row.readError=String(e);});
       return body;
      }});
      return response;
     },error=>{row.fetchError=String(error);throw error;});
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
       get focused(){return v.focusId==='1';},set focused(value){v.focusId=value?'1':null;v.view='side';}};
      const pause=()=>{if(q.s.getSnapshot().runtime.status==='ready'&&q.s.getSnapshot().simulationSpeed!==0)q.a.setSimulationSpeed(0);};
      q.s.subscribe(pause);pause();
     }
    });
   },{js:jsSha,wasm:wasmSha});
   await page.goto(url.href+'?view=3d',{waitUntil:'domcontentloaded'});
   const boot=await wait(minute=>{
    const q=window.d07QA,s=q?.s.getSnapshot();
    if(!q?.renderer||!q.world||s.runtime.status!=='ready'||s.simulationSpeed!==0||s.world.minute!==minute||s.world.worldSeed!=='17'||q.identity.reads.js!==q.expected.js||q.identity.reads.wasm!==q.expected.wasm||q.identity.fallback)return false;
    return {identity:q.identity,minute,speed:s.simulationSpeed};
   },fixture.record.minute,'actual current Core ready and paused',60000,true);
   const prerelease=await page.evaluate(()=>{
    const q=window.d07QA,s=q.s.getSnapshot(),m=q.world.residentLayer.actors.get('1');
    q.renderer.stop();
    q.a.moveObserver(-12-s.camera.centerChunkX,35-s.camera.centerChunkY);q.focused=true;
    q.world.update(0);
    return {minute:s.world.minute,speed:s.simulationSpeed,native:!!m?.model.getObjectByName('LifeLensAuthoredAnatomicalBody')};
   });
   assert.equal(prerelease.minute,fixture.record.minute);assert.equal(prerelease.speed,0);assert.equal(prerelease.native,false,'native first observation was not actually delayed');
   const heldDeadline=performance.now()+15000;
   while(assetRequests.length===0&&performance.now()<heldDeadline)await new Promise(r=>setTimeout(r,75));
   assert(assetRequests.length>0,'no real native character asset request was held');assert.equal(assetResponses.length,0);
   release();
   await wait(minute=>{
    const q=window.d07QA,w=q.world;w.update(0);
    const m=w.residentLayer.actors.get('1'),body=m?.model.getObjectByName('LifeLensAuthoredAnatomicalBody');
    const s=q.s.getSnapshot();
    return !!(m?.initialized&&body?.isSkinnedMesh&&body.material.visible&&s.world.minute===minute&&s.simulationSpeed===0);
   },fixture.record.minute,'first actual native body',90000);
   const captured=await page.evaluate(async()=>{
    const q=window.d07QA,w=q.world,r=q.renderer.renderer,gl=r.getContext(),canvas=r.domElement;
    q.renderer.stop();w.update(0);
    const m=w.residentLayer.actors.get('1'),body=m.model.getObjectByName('LifeLensAuthoredAnatomicalBody');
    if(canvas.id!=='threeWorldCanvas'||gl.isContextLost()||!canvas.getClientRects().length||!m.root.visible||!body?.isSkinnedMesh||!body.material.visible)throw Error('native visible Observer body required');
    // Do not synthesize a motion or modify a resident. These exact mesh bounds
    // are read from the real restored character rendered at dt=0.
    m.root.updateMatrixWorld(true);body.skeleton.update();
    let low=Infinity,high=-Infinity,terrainGap=Infinity;const v=m.current.clone();
    for(let i=0;i<body.geometry.attributes.position.count;i++){
     body.getVertexPosition(i,v);v.applyMatrix4(body.matrixWorld);low=Math.min(low,v.y);high=Math.max(high,v.y);
     const ground=w.sampleGroundHeight(v.x,v.z);if(Number.isFinite(ground))terrainGap=Math.min(terrainGap,v.y-ground);
    }
    await r.compileAsync(w.scene,w.camera);
    const pix=()=>{r.render(w.scene,w.camera);const rgba=new Uint8Array(canvas.width*canvas.height*4);gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
      if(gl.getError()!==gl.NO_ERROR)throw Error('actual framebuffer read failed');return {rgba,png:canvas.toDataURL('image/png').split(',')[1]};};
    const A=pix();let B;
    try{m.root.visible=false;B=pix();}finally{m.root.visible=true;}
    const A2=pix(),digest=async a=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',a)),x=>x.toString(16).padStart(2,'0')).join('');
    let changed=0,unstable=0,colors=new Set(),signed=new Int16Array(A.rgba.length);
    for(let i=0;i<A.rgba.length;i+=4){
     let d=0,rep=0;for(let j=0;j<4;j++){const offset=i+j;signed[offset]=A.rgba[offset]-B.rgba[offset];d|=signed[offset]!==0;rep|=A.rgba[offset]!==A2.rgba[offset];}
     changed+=Boolean(d);unstable+=Boolean(rep);colors.add(A.rgba[i]*16777216+A.rgba[i+1]*65536+A.rgba[i+2]*256+A.rgba[i+3]);
    }
    const s=q.s.getSnapshot(),resident=s.residents.find(x=>x.id==='1');
    const ext=gl.getExtension('WEBGL_debug_renderer_info');
    const metrics={generation:q.identity.id,minute:s.world.minute,speed:s.simulationSpeed,goal:resident.presentation.physicalGoal,phase:resident.presentation.phase,
      active:m.active,resting:m.sleepMotion.resting,sleepTime:m.sleepMotion.time,root:m.root.position.toArray(),grid:[m.motionFacts.gridX,m.motionFacts.gridY],
      height:high-low,groundGap:low-m.current.y,terrainGap:Number.isFinite(terrainGap)?terrainGap:null,nativeVertices:body.geometry.attributes.position.count,
      camera:[...w.camera.position.toArray(),...w.camera.quaternion.toArray()],canvas:[canvas.id,canvas.width,canvas.height],gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),
      otherResidents:s.residents.filter(x=>x.id!=='1').map(x=>({id:x.id,goal:x.presentation.physicalGoal,phase:x.presentation.phase,grid:[x.gridX,x.gridY]})),
      visibilityContribution:changed,repeatChanged:unstable,colors:colors.size,normal:await digest(A.rgba),muted:await digest(B.rgba),repeat:await digest(A2.rgba),subjectDifference:await digest(new Uint8Array(signed.buffer))};
    return {metrics,images:[A.png,B.png,A2.png]};
   });
   const {metrics,images}=captured;
   for(const [i,img] of images.entries())await writeFile(resolve(out,label+['-normal.png','-without-resident.png','-repeat.png'][i]),Buffer.from(img,'base64'),{flag:'wx'});
   await page.screenshot({path:resolve(out,label+'-screen.png'),fullPage:false});
   await writeFile(resolve(out,label+'.json'),JSON.stringify({metrics,boot,prerelease,assetRequests,assetResponses,errors,failed,navigations,startupReloads,wire,fixture:fixture.receipt},null,2)+'\n',{flag:'wx'});
   assert.equal(metrics.generation,boot.identity.id);assert.equal(metrics.minute,fixture.record.minute);assert.equal(metrics.speed,0);
   assert.deepEqual(metrics.grid,[-375,1133]);assert.equal(metrics.goal,fixture.record.minute===770?'Idle':'Sleep');assert(metrics.colors>32&&metrics.visibilityContribution>0);
   assert.equal(metrics.repeatChanged,0);assert.equal(metrics.normal,metrics.repeat);assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
   assert(assetResponses.some(([p,status])=>p.endsWith('.glb')&&status===200));receipts.push({arm,label,metrics});
  }catch(error){
   const state=await page.evaluate(()=>({identity:window.d07Identity??null,runtime:window.d07QA?.s.getSnapshot().runtime??null,minute:window.d07QA?.s.getSnapshot().world.minute??null,text:document.body.innerText.slice(0,400)})).catch(()=>null);
   await writeFile(resolve(out,label+'-failure.json'),JSON.stringify({error:String(error),navigations,startupReloads,state,wire,assetRequests,assetResponses,errors,failed},null,2)+'\n',{flag:'wx'});
   throw error;
  }finally{release();await context.close();}
 }
 const pair=minute=>receipts.filter(x=>x.label.endsWith('-'+minute)).map(x=>x.metrics);
 const [idleA,idleB]=pair(770),[sleepA,sleepB]=pair(771);
 for(const [a,b] of [[idleA,idleB],[sleepA,sleepB]]){
  assert.deepEqual(a.root,b.root);assert.deepEqual(a.camera,b.camera);assert.deepEqual(a.canvas,b.canvas);assert.equal(a.gpu,b.gpu);assert.deepEqual(a.otherResidents,b.otherResidents);
  assert.equal(a.nativeVertices,b.nativeVertices);
 }
 const report={baseline:baseSha,candidate:candidateSha,jsSha,wasmSha,browser:browser.version(),receipts,
  idleFullEqual:idleA.normal===idleB.normal,idleSubjectEqual:idleA.subjectDifference===idleB.subjectDifference,
  sleepFullChanged:sleepA.normal!==sleepB.normal,sleepSubjectChanged:sleepA.subjectDifference!==sleepB.subjectDifference};
 await writeFile(resolve(out,'result.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
 // The non-sleep control must remain identical in actual causal subject pixels,
 // pose, root and mesh identity. Background variations remain in raw PNGs.
 assert.equal(idleA.height,idleB.height);assert.equal(idleA.groundGap,idleB.groundGap);
 assert.equal(idleA.active,idleB.active);assert.equal(idleA.resting,idleB.resting);assert(report.idleSubjectEqual,'non-sleep visual control changed');
 assert.equal(sleepA.active,'sleep');assert.equal(sleepB.active,'sleep');assert.equal(sleepA.resting,false);assert.equal(sleepB.resting,true);
 assert(sleepB.height<sleepA.height/2&&report.sleepFullChanged&&report.sleepSubjectChanged,'actual paused native sleep pose not restored');
 console.log('PASS targeted normal-Chromium native paused sleep first observation; not physical device / 10-min performance or overall art acceptance.');
}finally{await browser.close();}
