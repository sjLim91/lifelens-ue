#!/usr/bin/env node
// C01 / #1554: scene acceptance only. Hooks an isolated Vite app, never a public profile.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
const require = createRequire(process.cwd() + '/package.json');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const center = [27,32], zoom = 1;
function pixelDelta(a,b,w,h,rocks) {
  if(a.length!==w*h*4 || b.length!==a.length) throw Error('RGBA dimensions differ');
  let changed=0, outside=0, meaningful=0;
  for(let i=0;i<a.length;i+=4) {
    const d=Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]),Math.abs(a[i+3]-b[i+3]));
    if(!d) continue;
    const x=(i/4)%w,y=Math.floor(i/4/w);
    if(!rocks.some(r=>x>=r.left && x<r.right && y>=r.top && y<r.bottom)) outside++;
    else if(d>=6) meaningful++;
    changed++;
  }
  return {changed,outside,meaningful};
}
function sandboxOkay(t) {
  return /PID namespaces[ \t\n]+Yes\b/i.test(t)
    && /Seccomp-BPF sandbox[ \t\n]+Yes\b/i.test(t) && /You are adequately sandboxed/i.test(t)
    && !/not adequately sandboxed/i.test(t);
}
if(process.argv.includes('--self-test')){
  const a=new Uint8Array(4*3*4), b=a.slice(), box=[{left:1,top:1,right:3,bottom:2}];
  assert.deepEqual(pixelDelta(a,b,4,3,box),{changed:0,outside:0,meaningful:0});
  b[(1*4+1)*4]=8; b[(1*4+2)*4]=1; b[8]=9;
  assert.deepEqual(pixelDelta(a,b,4,3,box),{changed:3,outside:1,meaningful:1});
  assert.throws(()=>pixelDelta(a,b.slice(1),4,3,box),/dimensions/);
  assert(sandboxOkay('PID namespaces\tYes\nSeccomp-BPF sandbox\tYes\nYou are adequately sandboxed.'));
  assert(!sandboxOkay('PID namespaces\tNo\nSeccomp-BPF sandbox\tYes\nYou are adequately sandboxed.'));
  assert(!sandboxOkay('PID namespaces\tYes\nSeccomp-BPF sandbox\tYes\nnot adequately sandboxed'));
  console.log('PASS: pixel controls (none / subtle / contributing / outside / size) and normal-sandbox controls. No Chromium used.');
  process.exit(0);
}
const [refURL,candURL,runtime,out,chrome,refSha,candSha]=process.argv.slice(2);
assert(refURL&&candURL&&runtime&&out&&chrome&&refSha&&candSha,
  'usage: node probe.mjs REF_DEV_URL CAND_DEV_URL RUNTIME_DIR EMPTY_OUTPUT_DIR CHROMIUM REF_SHA CANDIDATE_SHA');
assert.match(refSha,/^[a-f0-9]{40}$/); assert.match(candSha,/^[a-f0-9]{40}$/); assert.notEqual(refSha,candSha);
function isolatedURL(str) {
  const u=new URL(str);
  assert(u.protocol==='http:' && u.hostname==='127.0.0.1' && u.port && u.pathname==='/' && !u.search && !u.hash,
    'Only test-owned loopback Vite roots; no deployed site or personal browser');
  return u;
}
const urls=[isolatedURL(refURL),isolatedURL(candURL)];
assert.notEqual(urls[0].port,urls[1].port,'two exact checkouts on distinct origins');
await access(resolve(chrome),1); // no download, launcher fallback, or sandbox relaxation
const driver=process.env.C01_PLAYWRIGHT_PACKAGE;
const {chromium}=require(driver ? resolve(driver) : 'playwright'), js=await readFile(resolve(runtime,'lifelens_core.js')),
  wasmBinary=await readFile(resolve(runtime,'lifelens_core.wasm'));
globalThis.window=globalThis; globalThis.document={currentScript:null};
const {default:create}=await import('data:text/javascript;base64,'+js.toString('base64'));
const core=new (await create({wasmBinary,locateFile:p=>p})).LifeLensWebClient();
let fixture;
try {
  assert(core.newGame('77','',4)); const w=JSON.parse(core.worldOverviewJson());
  assert.equal(w.worldSeed,'77'); assert.equal(w.livingResidents,4); assert(Number.isInteger(w.minute));
  fixture={key:'active-world',schemaVersion:1,worldSeed:'77',minute:w.minute,
    savedAtWallMs:Date.now(),snapshotBase64:core.saveSnapshotBase64(),earthOrigin:null};
  assert(fixture.snapshotBase64.length>0);
} finally{core.delete();}
await mkdir(out);
const browser=await chromium.launch({executablePath:resolve(chrome),chromiumSandbox:true});
try{
  const safety=await browser.newPage();
  await safety.goto('chrome://sandbox');
  const sandbox=await safety.locator('body').innerText();
  await writeFile(resolve(out,'sandbox-status.txt'),sandbox+'\n',{flag:'wx'});
  assert(sandboxOkay(sandbox),'missing verified namespace, Seccomp-BPF or adequacy confirmation');
  await safety.close();
  const arms=[];
  for (const [i,url] of urls.entries()) {
    const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block'});
    await context.route('**/*',route=>{
      const req=new URL(route.request().url());
      return req.origin===url.origin ? route.continue() : route.abort();
    });
    const page=await context.newPage(), errors=[],wire=[],documents=[];
    const label=i?'candidate':'baseline';
    const track=(event,value,status)=>{
      const u=new URL(value);
      if(u.pathname.includes('lifelens_core')||u.pathname.includes('runtime-compat')||u.pathname==='/api/runtime/core')
        wire.push({event,origin:u.origin,path:u.pathname,status});
    };
    page.on('framenavigated',frame=>{if(frame===page.mainFrame())documents.push({event:'navigation',url:frame.url()});});
    page.on('request',request=>track('request',request.url()));
    page.on('response',response=>track('response',response.url(),response.status()));
    page.on('pageerror',e=>errors.push(e.message));
    await page.exposeBinding('c01Record',(_source,row)=>documents.push(row));
    const bootstrap=new URL('/__c01_isolated_test_profile__.html',url).href;
    await page.route(bootstrap,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Isolated scene setup</title>'}));
    await page.goto(bootstrap);
    await page.evaluate(record=>new Promise((done,fail)=>{
      localStorage.setItem('lifelens.web.renderMode','field-canvas');
      const req=indexedDB.open('LifeLensContinuingWorld',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('checkpoints',{keyPath:'key'});
      req.onerror=()=>fail(req.error); req.onsuccess=()=>{
        const db=req.result,tx=db.transaction('checkpoints','readwrite');
        tx.onabort=()=>fail(tx.error);
        tx.oncomplete=()=>{db.close();done(true);};
        tx.objectStore('checkpoints').put(record);
      };
    }),fixture);
    // Dynamic import attaches only to the authenticated local Vite QA process.
    // The app and browser hooks share module identity; production bundles are not this harness.
    await page.addInitScript(() => {
      if(location.pathname!=='/')return;
      const generation=crypto.randomUUID(), navigation=performance.getEntriesByType('navigation')[0]?.type??'unknown';
      const trace=window.c01CoreTrace={generation,navigation,rows:[]};
      const report=(kind,row={})=>{if(typeof window.c01Record==='function')void window.c01Record({event:kind,generation,navigation,...row}).catch(()=>{});};
      report('product-document');
      const originalFetch=window.fetch;
      window.fetch=function(input,...extras){
        const raw=typeof input==='string'||input instanceof URL?input:input.url;
        if(raw===undefined)return Reflect.apply(originalFetch,this,[input,...extras]);
        const request=new URL(raw,document.baseURI);
        if(!/\/lifelens_core\.(js|wasm)$/.test(request.pathname)&&!request.pathname.startsWith('/runtime-compat/')&&request.pathname!=='/api/runtime/core')
          return Reflect.apply(originalFetch,this,[input,...extras]);
        const row={origin:request.origin,path:request.pathname,scope:request.origin===location.origin
          && /^\/runtime\/lifelens_core\.(js|wasm)$/.test(request.pathname)?'primary':'fallback'};
        trace.rows.push(row);report('core-fetch',row);
        return Reflect.apply(originalFetch,this,[input,...extras]).then(response=>{
          row.status=response.status;
          if(response.url){const got=new URL(response.url);row.responded=got.pathname;row.respondedOrigin=got.origin;}
          report('core-response',row);
          if(row.scope==='primary'&&response.ok){
            // Clone raw bytes for the digest; do not replace what the app receives.
            // Independently record fulfillment of the app's own body consumption.
            response.clone().arrayBuffer().then(b=>crypto.subtle.digest('SHA-256',b))
              .then(b=>{row.digest=Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');report('core-bytes',row);})
              .catch(e=>{row.digestError=String(e);report('core-bytes-error',row);});
            const method=request.pathname.endsWith('.js')?'text':'arrayBuffer', read=response[method];
            Object.defineProperty(response,method,{configurable:true,writable:true,value:function(...args){
              const pending=Reflect.apply(read,this,args);
              if(this===response) void pending.then(()=>{row.consumed=method;report('core-body-consumed',row);})
                .catch(e=>{row.readError=String(e);report('core-read-error',row);});
              return pending;
            }});
          }
          return response;
        },e=>{row.fetchError=String(e);report('core-fetch-error',row);throw e;});
      };
      window.c01QA=Promise.all([
        import('/src/state/observer-store.ts'),
        import('/src/state/observer-actions.ts'),
        import('/src/render/field-observer-renderer.ts'),
        import('/src/render/field-asset-atlas.ts'),
      ]).then(([{observerStore:s},{observerActions:a},{FieldObserverRenderer:F},{FieldSpriteAtlas:A}])=>{
        const original=F.prototype.draw, paint=A.prototype.draw;
        const qa={store:s,actions:a,options:null,renderer:null,mode:null,draws:[]};
        F.prototype.draw=function(o){
          const result=original.call(this,o);
          if(this.canvas.id==='worldCanvas'){qa.options=o;qa.renderer=this;}
          return result;
        };
        A.prototype.draw=function(ctx,name,x,y,w,h,variation){
          if(ctx.canvas!==qa.renderer?.canvas || (name!=='rock'&&name!=='cliff') || qa.mode===null)
            return paint.call(this,ctx,name,x,y,w,h,variation);
          const alpha=ctx.globalAlpha,t=ctx.getTransform();
          if(qa.mode==='silence') return true;
          const drawn=paint.call(this,ctx,name,x,y,w,h,variation);
          if(drawn && alpha>0){
            const ps=[[x,y],[x+w,y],[x,y+h],[x+w,y+h]].map(([x,y])=>t.transformPoint({x,y}));
            const W=ctx.canvas.width,H=ctx.canvas.height;
            const left=Math.max(0,Math.floor(Math.min(...ps.map(p=>p.x)))-1),
              right=Math.min(W,Math.ceil(Math.max(...ps.map(p=>p.x)))+1),
              top=Math.max(0,Math.floor(Math.min(...ps.map(p=>p.y)))-1),
              bottom=Math.min(H,Math.ceil(Math.max(...ps.map(p=>p.y)))+1);
            if(right>left&&bottom>top)qa.draws.push({name,left,right,top,bottom});
          }
          return drawn;
        };
        const pause=()=>{
          if(s.getSnapshot().runtime.status==='ready'&&s.getSnapshot().simulationSpeed!==0)
            a.setSimulationSpeed(0);
        };
        s.subscribe(pause); pause();
        return qa;
      });
    });
    // Playwright 1.62 treats the unresolved Promise from an async predicate
    // as truthy. Keep polling outside the page, on a monotonic deadline.
    const waitForResolved=async(evaluate,description,timeoutMs)=>{
      const deadline=performance.now()+timeoutMs;
      const fail=()=>new Error(description+' timeout after '+timeoutMs+' ms');
      while(performance.now()<deadline){
        let timer,result;
        try{
          result=await Promise.race([
            Promise.resolve().then(evaluate),
            new Promise((_,reject)=>{timer=setTimeout(()=>reject(fail()),Math.max(1,Math.ceil(deadline-performance.now())));}),
          ]);
        }catch(error){
          // Only re-observe an actual Vite document replacement.
          if(!/Execution context was destroyed|Cannot find context with specified id/i.test(String(error)))throw error;
        }finally{clearTimeout(timer);}
        if(performance.now()>=deadline)throw fail();
        if(result===true)return true;
        if(result?.ready===true)return result.proof;
        await new Promise(resolve=>setTimeout(resolve,Math.min(75,Math.max(1,Math.ceil(deadline-performance.now())))));
      }
      throw fail();
    };
    let boot;
    try{
      await page.goto(url.href,{waitUntil:'domcontentloaded'});
      boot=await waitForResolved(()=>page.evaluate(async ({seed,minute})=>{
        const t=window.c01CoreTrace,q=await window.c01QA;
        if(!t || !q?.options || q.store.getSnapshot().runtime.status!=='ready'
           || q.store.getSnapshot().simulationSpeed!==0 || !q.options.paused
           || !q.options.terrain?.available || document.querySelector('.field-observer-world #worldCanvas')!==q.renderer.canvas) return false;
        if(q.options.terrain.worldSeed!==seed || q.options.worldMinute!==minute) return false;
        const both=[['/runtime/lifelens_core.js','text'],['/runtime/lifelens_core.wasm','arrayBuffer']].map(([path,method])=>
          t.rows.find(row=>row.scope==='primary'&&row.path===path&&row.consumed===method&&typeof row.digest==='string'));
        if(both.some(row=>!row))return false;
        return {ready:true,proof:{generation:t.generation,navigation:t.navigation,rows:t.rows,both}};
      },{seed:fixture.worldSeed,minute:fixture.minute}),'same-document Core ready',45000);
    }finally{
      const activeDocument=await page.evaluate(()=>window.c01CoreTrace??null).catch(()=>null);
      await writeFile(resolve(out,label+'-boot-network.json'),JSON.stringify({boot,activeDocument,documents,wire,errors},null,2)+'\n',{flag:'wx'});
    }
    assert(boot.generation,'Core boot document identity missing');
    assert.equal(boot.both[0].digest,hash(js),'active document consumed different Core JS');
    assert.equal(boot.both[1].digest,hash(wasmBinary),'active document consumed different Core WASM');
    for(const item of boot.both){
      assert.equal(item.status,200);
      assert.equal(item.responded,item.path);assert.equal(item.respondedOrigin,url.origin);
    }
    assert(boot.rows.every(row=>row.scope==='primary'),'active document tried Core fallback');
    const move=()=>page.evaluate(async([x,y])=>{
      const q=await window.c01QA,v=q.store.getSnapshot().camera;
      q.actions.moveObserver(x-v.centerChunkX,y-v.centerChunkY);
    },center);
    await move();
    const before=await page.evaluate(async()=> (await window.c01QA).renderer.last.view.zoom);
    assert(Math.abs(before-zoom)>0.01,'trusted wheel must change zoom');
    const box=await page.locator('#worldCanvas').boundingBox(); assert(box);
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
    // Uses the actual canvas wheel handler, not an assignment to renderer state.
    await page.mouse.wheel(0,Math.round(Math.log(before/zoom)/0.001));
    await waitForResolved(()=>page.evaluate(async z=>Math.abs((await window.c01QA).renderer.last.view.zoom-z)<.002,zoom),'trusted wheel zoom',30000);
    await move(); // Production camera command also clears fractional pan from wheel anchoring.
    await waitForResolved(()=>page.evaluate(async([x,y])=>{
      const q=await window.c01QA,v=q.renderer.last?.view;
      return v?.centerChunkX===x && v.centerChunkY===y && q.options.terrain.centerChunkX===x
        && q.options.terrain.centerChunkY===y && (v.panX??0)===0 && (v.panZ??0)===0;
    },center),'camera and terrain center',30000);
    const capturePage=async (pixelDelta,phaseMs)=>{
      const q=await window.c01QA,o=q.options,r=q.renderer,c=r.canvas, ctx=c.getContext('2d');
      const rgba=()=>ctx.getImageData(0,0,c.width,c.height).data;
      const digest=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),b=>b.toString(16).padStart(2,'0')).join('');
      const png=()=>c.toDataURL('image/png').split(',')[1];
      // No await between redraws: no tick, input, or image arrival can interleave.
      // This is a renderer input, not Core time or the browser/watchdog clock. The
      // paused draw does not advance it. Never invent it if the contract changed.
      if(!o.paused || !Object.hasOwn(r,'motionTime') || !Number.isFinite(r.motionTime))
        throw Error('missing paused presentation phase');
      const nativePhase=r.motionTime;
      if(phaseMs!==null && (!Number.isFinite(phaseMs)||phaseMs<0))throw Error('invalid presentation phase');
      const renderPhase=phaseMs??nativePhase;
      let a,b,a2,orig,muted,box,view;
      try{
        r.motionTime=renderPhase;
        q.mode='record';q.draws=[];r.draw(o); a=rgba();orig=png();box=q.draws.slice();
        q.mode='silence';r.draw(o); b=rgba();muted=png();
      } finally{
        try{
          q.mode=null;r.draw(o);a2=rgba();view=r.last.view;
          if(r.motionTime!==renderPhase)throw Error('presentation phase advanced during paused capture');
        }finally{r.motionTime=nativePhase;}
      }
      const delta=pixelDelta(a,b,c.width,c.height,box);
      const w=q.store.getSnapshot();
      return {renderPhase,nativePhase,generation:window.c01CoreTrace.generation,seed:o.terrain.worldSeed,minute:o.worldMinute,living:w.residents.filter(r=>r.alive!==false).length,paused:o.paused,
        view,positiveCell:o.terrain.chunks.some(z=>z.x===27 && z.y===32 && z.rockCoverage01>=1/3 && !['Ocean','Lake'].includes(z.waterKind)),
        terrainSha:await digest(new TextEncoder().encode(JSON.stringify(o.terrain.chunks))),rockDraws:box,delta,
        normal:await digest(a),normalRepeat:await digest(a2),muted:await digest(b),png:[orig,muted]};
    };
    const capture=phase=>page.evaluate('('+capturePage.toString()+')('+pixelDelta.toString()+','+JSON.stringify(phase)+')');
    // Preserve the original, unaligned screenshot and render clock independently.
    const raw=await capture(null);
    await writeFile(resolve(out,label+'-unmatched-clock.json'),JSON.stringify({
      nativePhase:raw.nativePhase,renderPhase:raw.renderPhase,normal:raw.normal,muted:raw.muted,
      normalRepeat:raw.normalRepeat,minute:raw.minute},null,2)+'\n',{flag:'wx'});
    await writeFile(resolve(out,label+'-unmatched.png'),Buffer.from(raw.png[0],'base64'),{flag:'wx'});
    let got;
    for(let attempt=0;attempt<12;attempt++){
      got=await capture(1000);
      if(got.rockDraws.length>=2&&got.delta.meaningful>=8&&got.delta.outside===0&&got.normal===got.normalRepeat)break;
      await page.waitForTimeout(250); // bounded atlas convergence, not a timing sample
    }
    // Positive time control at a second phase: repeat both full, strict cross-arm
    // comparisons, not just the rock mask at a single selected phase.
    const alt=await capture(1450);
    assert.equal(alt.renderPhase,1450);assert.equal(alt.normal,alt.normalRepeat);
    assert(alt.delta.meaningful>=8&&alt.delta.outside===0);assert(alt.rockDraws.length>=2);
    assert.equal(alt.generation,got.generation);assert.equal(alt.minute,got.minute);
    assert.equal(got.renderPhase,1000);
    assert.equal(alt.nativePhase,got.nativePhase,'paused presentation phase was not restored');
    assert.notEqual(alt.normal,got.normal,'time control had no visible effect in this scene');
    await writeFile(resolve(out,label+'-phase1450.png'),Buffer.from(alt.png[0],'base64'),{flag:'wx'});
    await writeFile(resolve(out,label+'-phase1450-without-rock.png'),Buffer.from(alt.png[1],'base64'),{flag:'wx'});
    const {png,generation,nativePhase,...data}=got;
    const {png:_pixels,generation:_doc,nativePhase:_host,...second}=alt;
    data.secondPhase=second;
    await writeFile(resolve(out,label+'.json'),JSON.stringify({data,generation,boot,documents,wire,errors},null,2)+'\n',{flag:'wx'});
    assert.equal(generation,boot.generation,'document reloaded after Core proof; no cross-document evidence');
    for(const [j,p] of png.entries())
      await writeFile(resolve(out,label+(j?'-without-rock.png':'-normal.png')),Buffer.from(p,'base64'),{flag:'wx'});
    assert.equal(data.seed,'77'); assert.equal(data.minute,fixture.minute,'unexpected simulation advancement');
    assert.equal(data.living,4); assert(data.paused); assert(data.positiveCell,'fixture lacks a multi-rock center cell');
    assert.deepEqual([data.view.centerChunkX,data.view.centerChunkY],center);
    assert(Math.abs(data.view.zoom-zoom)<.002); assert.deepEqual([data.view.panX??0,data.view.panZ??0],[0,0]);
    assert(data.rockDraws.length>=2,'fewer than two in-frame rock/cliff draw calls');
    assert(data.delta.meaningful>=8 && data.delta.outside===0,'no isolated rock pixel contribution');
    assert.equal(data.normal,data.normalRepeat,'A/B/A normal repeat differed');
    assert.deepEqual(errors,[],'page error'); arms.push(data);
    await context.close();
  }
  const evidence={refSha,candSha,browser:browser.version(),sandbox,seed:'77',minute:fixture.minute,
    fixtureSha:hash(Buffer.from(fixture.snapshotBase64,'base64')),coreJS:hash(js),coreWasm:hash(wasmBinary),
    scope:'Vite QA product path, frozen Core, 390x844 DPR1 emulation, no mobile device or timing claim',arms};
  // Keep the captured pair even when the A/B equality gate fails.
  await writeFile(resolve(out,'result.json'),JSON.stringify(evidence,null,2)+'\n',{flag:'wx'});
  assert.deepEqual(arms[1],arms[0],'current vs candidate changed raw canvas, painted bounds, or Core state');
  console.log('#1554 exact controlled visual pair passed; this does not measure performance.');
}finally{await browser.close();}
