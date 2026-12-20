import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {reduceWindow,WINDOW} from './released-field-analysis.mjs';

const SLOT = '__lifelensReleasedFieldTiming3930';
const CORE = 'e79ea98dc8fe2aeced74cd89995a214d728b18d9';
const LOADER = 'd2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642';
const WASM = '5a21656c426345d0fb33a432672470a3a385989d6c6ef88f309446bf4418f2a7';
const RELEASES = {
  '46f4c9e4aca2749edf385b7a79624e2304e113bd': 'index-CLIP2NQJ.js',
};
const DURATION = WINDOW;
const SAMPLE = 15000;
const sha = x => /^[a-f0-9]{64}$/.test(x ?? '');

export function parseWorldMinute(raw) {
  const match = String(raw).trim().match(/^(\d+)일차\s*·\s*(\d{2}):(\d{2})$/u);
  if (!match) return null;
  const [day,hour,minute] = match.slice(1).map(Number);
  const result=(day-1)*1440+hour*60+minute;
  return Number.isSafeInteger(result)&&day>0&&hour<24&&minute<60 ? result : null;
}
function proveInput(p,browser,attestation) {
  assert(RELEASES[p.pages]===p.webBundle && Object.hasOwn(RELEASES,p.pages), 'Unapproved immutable Web arm');
  assert.deepEqual([p.core,p.loader,p.wasm],[CORE,LOADER,WASM],'Wrong exact Core pin');
  assert.equal(p.sourceMain,'3930e399ba382917799cf55b2709518bb4694708','wrong historical product source');
  assert.equal(p.checkpointSha256,'05a37413126b128392917fcbd907c64a6f2fb3cde607a0bacde03bd2f84f8ece','wrong fresh e79 save');
  assert(p.seed==='2'&&[p.checkpointSha256,p.workloadSha256,p.cameraReceiptSha256,p.hostFingerprint].every(sha),
    'Missing independently verified fixture, camera, workload or common host');
  assert(browser.standardLaunch===true&&sha(browser.receiptSha256)&&typeof browser.version==='string'&&
    typeof browser.backend==='string'&&browser.backend.trim()&&browser.backend!=='unknown','Missing existing Chrome launcher receipt/backend');
  const yes = label => attestation.rows?.some(row=>String(row[0]).toLowerCase()===label&&/^yes$/i.test(String(row[1])));
  assert(attestation.body?.includes('You are adequately sandboxed.')&&yes('pid namespaces')&&yes('seccomp-bpf sandbox'),
    'Normal Chrome sandbox attestation missing; no capture');
}

// This function is serialized into the existing isolated app target. It is not
// a launcher, focus controller, view switch, fixture writer or app initializer.
function pageInstall(key, duration, pin, readMinute) {
  if (Object.hasOwn(globalThis,key)) throw Error('Timing recorder already installed');
  const canvas = document.querySelector('.field-observer-world #worldCanvas');
  if (!canvas || !canvas.isConnected) throw Error('Active field Canvas missing');
  const viewport={width:innerWidth,height:innerHeight,dpr:devicePixelRatio};
  const backing=[canvas.width,canvas.height], bounds0=canvas.getBoundingClientRect();
  const cssScale=[bounds0.width/backing[0],bounds0.height/backing[1]];
  const started=performance.now(), end=started+duration;
  const raf=[],paint=[],bodies=[],errors=[], faults=[], listeners=[],scanTimes=[];
  let rafId, stopped=false, paintAvailable=false, bodyHookAvailable=false, restorePaint=()=>{}, restoreBody=()=>{};
  let paintSequence=-1;
  const bodyDimensions=(v)=>v instanceof HTMLCanvasElement&&v.width===192&&v.height===224;
  const clock=()=>performance.now()-started;
  const eventError=event=>{
    if(errors.length<12)errors.push(event.type+': '+String(event.message ?? event.reason?.message ?? '').slice(0,180));
  };
  const fault=label=>{if(!faults.includes(label))faults.push(label);};
  const listen=(obj,name,fn)=>{
    obj.addEventListener(name,fn,true); listeners.push(()=>obj.removeEventListener(name,fn,true));
  };
  function status(){
    const bounds=canvas.getBoundingClientRect();
    const style=getComputedStyle(canvas);
    const bundleInDocument=Array.from(document.scripts).some(s=>s.type==='module'&&s.src.endsWith('/assets/'+pin.webBundle));
    const population=String(document.querySelector('#livingOverlay')?.textContent).match(/인구\s*([0-9,]+)/u);
    const living=population?Number(population[1].replaceAll(',','')):null;
    return { nowMs:performance.now()-started,
      renderedMinute:readMinute(document.querySelector('#timeLabel')?.textContent),
      fieldActive:canvas.isConnected&&canvas.closest('.field-observer-world')!==null&&style.display!=='none'&&
        style.visibility==='visible'&&Number(style.opacity)>0&&bounds.width>0&&bounds.height>0&&
        !document.querySelector('.render-fallback-banner,.error-card:not(.hidden) #errorText')&&
        String(document.querySelector('#status')?.textContent).includes('시뮬레이션 코어 연결됨'),
      focused:document.visibilityState==='visible'&&document.hasFocus(),
      noModal:!document.querySelector('dialog[open]'),
      noSelectedResident:!document.querySelector('.mobile-resident-observation'),
      viewportUnchanged:innerWidth===viewport.width&&innerHeight===viewport.height&&devicePixelRatio===viewport.dpr&&
        canvas.width===backing[0]&&canvas.height===backing[1]&&bounds.width===bounds0.width&&bounds.height===bounds0.height,
      canvasBacking:backing, bundleInDocument, route:location.pathname+location.search, living,
      rafCount:raf.length, fieldPaintCount:paintAvailable?paint.length:null,
      taggedBodyCount:bodyHookAvailable?bodies.length:null, rasterEnsuredUpdates:scanTimes.length,
      faults:[...faults],pageErrors:[...errors] };
  }
  const initial=status();
  if(!(initial.fieldActive&&initial.focused&&initial.noModal&&initial.noSelectedResident&&initial.bundleInDocument&&
     initial.route==='/?view=2.5d'&&viewport.width===390&&viewport.height===844&&viewport.dpr===1&&
     initial.renderedMinute!==null&&initial.living>0))throw Error('Exact visible, unoccluded live field was not ready');
  // Known exact field renderer starts a draw with full clearRect followed by a
  // full #89a885 fill. Observe just the existing world context, not all canvases.
  try {
    const ctx=canvas.getContext('2d');
    if(ctx){
      const clear=ctx.clearRect,fill=ctx.fillRect;
      const ownClear=Object.getOwnPropertyDescriptor(ctx,'clearRect'),ownFill=Object.getOwnPropertyDescriptor(ctx,'fillRect');
      let pending=null;
      const fullscreen=(x,y,w,h)=>x===0&&y===0&&w===backing[0]&&h===backing[1];
      function observedClear(x,y,w,h) {
        const result=Reflect.apply(clear,this,arguments);
        const now=performance.now();
        if(this===ctx&&fullscreen(x,y,w,h))paintSequence=-1;
        pending=this===ctx&&fullscreen(x,y,w,h)&&now<end ? now : null;
        return result;
      }
      function observedFill(x,y,w,h) {
        const start=pending; pending=null;
        const field=this===ctx&&start!==null&&fullscreen(x,y,w,h)&&String(ctx.fillStyle).toLowerCase()==='#89a885';
        const result=Reflect.apply(fill,this,arguments);
        if(field&&paint.length<96000){paintSequence=paint.length;paint.push([start-started,null]);}
        else if(field)fault('field paint trace exceeded cap');
        return result;
      }
      function restore(name,wrapped,own) {
        if (ctx[name]!==wrapped){fault('external Canvas hook change: '+name);return;}
        if(own)Object.defineProperty(ctx,name,own);else delete ctx[name];
      }
      Object.defineProperty(ctx,'clearRect',{configurable:true,writable:true,value:observedClear});
      try{Object.defineProperty(ctx,'fillRect',{configurable:true,writable:true,value:observedFill});}
      catch(e){restore('clearRect',observedClear,ownClear);throw e;}
      restorePaint=()=>{restore('fillRect',observedFill,ownFill);restore('clearRect',observedClear,ownClear);};
      paintAvailable=true;
    }
  } catch { paintAvailable=false; } // lack of Canvas data is not zero frames
  // Published runtime labels its actual figure body surface but not its
  // shade, world background or sprite. Use its true affine draw, not DOM
  // population, independent RAF, imaginary stock pose, or test animation.
  if(paintAvailable)try{
    const ctx=canvas.getContext('2d'), proto=CanvasRenderingContext2D.prototype;
    const clearOwn=Object.getOwnPropertyDescriptor(proto,'clearRect'), drawOwn=Object.getOwnPropertyDescriptor(ctx,'drawImage');
    const clearOriginal=clearOwn.value,draw=ctx.drawImage;
    const revisions=new WeakMap(),certified=new WeakMap(), terrainIds=new WeakMap();
    const terrainMargin=Math.floor(Math.min(160,backing[0]*.20,backing[1]*.20,500000/(backing[0]+backing[1]+320),(4096-Math.max(...backing))/2));
    let nextRasterMs=0,terrainSeq=0;
    function watchedPaint(x,y,w,h){
      const result=Reflect.apply(clearOriginal,this,arguments),s=this.canvas;
      if(bodyDimensions(s)&&x===0&&y===0&&w===192&&h===224){
        revisions.set(s,(revisions.get(s)??0)+1);certified.delete(s);
      }
      return result;
    }
    function raster(s){
      const at=clock(),rev=revisions.get(s)??0,old=certified.get(s);
      if(old?.rev===rev)return [old.hex,rev];
      if(at<nextRasterMs||at>=duration)return [null,rev];
      nextRasterMs=at+250;
      try{
        const data=s.getContext('2d').getImageData(0,0,192,224).data;
        let xl=192,xh=-1,yl=224,yh=-1;
        // Coarse certified alpha + cropped normalized 12x16 sample. This is
        // not a proof that every pixel in two poses does or does not differ.
        for(let y=0;y<224;y+=2)for(let x=0;x<192;x+=2)if(data[(y*192+x)*4+3]>=16){
          xl=Math.min(xl,x);xh=Math.max(xh,x);yl=Math.min(yl,y);yh=Math.max(yh,y);
        }
        let hex=null;
        if(xh>xl&&yh>yl){
          let h1=0x811c9dc5,h2=0x9e3779b9;
          for(let y=0;y<16;y++)for(let x=0;x<12;x++){
            const i=(Math.round(yl+(yh-yl)*y/15)*192+Math.round(xl+(xh-xl)*x/11))*4;
            for(let c=0;c<4;c++){h1=Math.imul(h1^data[i+c],16777619);h2=Math.imul(h2+data[i+c],2246822519);}
          }
          hex=(h1>>>0).toString(16).padStart(8,'0')+(h2>>>0).toString(16).padStart(8,'0');
        }
        certified.set(s,{rev,hex});
        scanTimes.push(clock()-at);
        return [hex,rev];
      }catch(error){fault('body source raster unreadable');return [null,rev];}
    }
    function watchedDraw(s,x,y,w,h){
      const applied=Reflect.apply(draw,this,arguments);
      if(this!==ctx||paintSequence<0||clock()>=duration)return applied;
      if(terrainMargin>0&&arguments.length===3&&s instanceof HTMLCanvasElement
        &&s.width===backing[0]+2*terrainMargin&&s.height===backing[1]+2*terrainMargin
        &&Number.isFinite(x)&&Number.isFinite(y)&&paint[paintSequence][1]===null){
        if(!terrainIds.has(s))terrainIds.set(s,++terrainSeq);
        paint[paintSequence][1]=[terrainIds.get(s),x,y].join('/');
      }
      if(arguments.length!==5||!bodyDimensions(s)||!['male','female'].includes(s.dataset.figureSource)
        ||![x,y,w,h,this.globalAlpha].every(Number.isFinite)||w<=0||h<=0||this.globalAlpha<=0)return applied;
      const {a,b,c,d,e,f}=this.getTransform();
      const ax=x+w/2,ay=y+95*h/112;
      const px=(a*ax+c*ay+e)*cssScale[0],py=(b*ax+d*ay+f)*cssScale[1];
      if(!Number.isFinite(px)||!Number.isFinite(py)||px<0||py<0||px>=bounds0.width||py>=bounds0.height)return applied;
      if(bodies.length>=84000){fault('body draw trace exceeded cap');return applied;}
      const ms=clock();if(ms>=duration)return applied;
      const [hex,rev]=raster(s);
      bodies.push([paintSequence,ms,px,py,s.dataset.figureSource,hex,this.globalAlpha,rev]);return applied;
    }
    Object.defineProperty(proto,'clearRect',{...clearOwn,value:watchedPaint});
    try{Object.defineProperty(ctx,'drawImage',{configurable:true,writable:true,value:watchedDraw});}
    catch(e){Object.defineProperty(proto,'clearRect',clearOwn);throw e;}
    restoreBody=()=>{
      if(proto.clearRect!==watchedPaint||ctx.drawImage!==watchedDraw){fault('Body observer overwritten');return;}
      Object.defineProperty(proto,'clearRect',clearOwn);
      if(drawOwn)Object.defineProperty(ctx,'drawImage',drawOwn);else delete ctx.drawImage;
    };
    bodyHookAvailable=true;
  }catch{bodyHookAvailable=false;}

  for(const name of ['error','unhandledrejection'])listen(globalThis,name,eventError);
  for(const name of ['blur','pagehide','resize'])listen(globalThis,name,()=>fault(name));
  listen(document,'visibilitychange',()=>{if(document.visibilityState!=='visible')fault('not visible');});
  for(const name of ['pointerdown','touchstart','keydown','wheel'])listen(document,name,e=>{if(e.isTrusted)fault('unexpected input: '+name);});
  listen(document,'toggle',e=>{if(e.target?.tagName==='DIALOG'&&e.newState==='open')fault('modal opened');});
  function frame(stamp){
    if(stopped||stamp>=end)return;
    if(stamp>=started&&(raf.length===0||stamp-started>raf.at(-1))){
       if(raf.length>=240000){fault('rAF trace exceeded cap');return;}
       raf.push(stamp-started);
    }
    rafId=requestAnimationFrame(frame);
  }
  rafId=requestAnimationFrame(frame);
  function stop(){
    stopped=true;cancelAnimationFrame(rafId);
    for(const remove of listeners.reverse())remove();
    restoreBody();restorePaint();
    const last=status();
    const out={initial,last,elapsedMs:last.nowMs,raf,paints:paintAvailable?paint:null,bodyHookAvailable,bodies,alphaScanWallMs:scanTimes};
    delete globalThis[key];
    return out;
  }
  Object.defineProperty(globalThis,key,{configurable:true,value:{status,stop}});
  return initial;
}

function checkedState(r){
  assert(r?.fieldActive&&r.focused&&r.noModal&&r.noSelectedResident&&r.viewportUnchanged&&r.bundleInDocument&&
    r.route==='/?view=2.5d'&&r.living>0&&r.renderedMinute!==null&&r.faults.length===0&&r.pageErrors.length===0,
    'Interrupted field, app error, or view not comparable');
  return r;
}

// Deliberately separate limits: these are target JS heap metrics, not Chrome
// RSS, WASM linear high water, layer/Canvas buffers, decoder memory or GPU.
export function parseHeap(r) {
  if(!Number.isFinite(r?.usedSize)||r.usedSize<=0||!Number.isFinite(r.totalSize)||r.totalSize<r.usedSize)return null;
  const opt=x=>Number.isFinite(x)&&x>=0?x:null;
  return {jsHeapBytes:r.usedSize,jsHeapAllocatedBytes:r.totalSize,
    cdpEmbedderHeapUsedBytes:opt(r.embedderHeapUsedSize),cdpBackingStorageBytes:opt(r.backingStorageSize),
    browserRssBytes:null};
}
function finalize(raw,samples,heapComplete){
  const last=checkedState(raw.last),first=checkedState(raw.initial);
  assert(last.nowMs>=DURATION&&last.renderedMinute>first.renderedMinute,'Incomplete 600-second live world');
  const visual=reduceWindow(raw);
  return {...visual,beginMinute:first.renderedMinute,endMinute:last.renderedMinute,
   canvasBacking:first.canvasBacking,viewport:{width:390,height:844,dpr:1},foreground:true,
   aliveCountLast:last.living,appErrors:last.pageErrors,
   alphaSampling:{maxFrequencyHz:4,captured:raw.alphaScanWallMs.length,
    measuredCallbackWorkMs:raw.alphaScanWallMs.reduce((a,b)=>a+b,0),maxCallbackMs:raw.alphaScanWallMs.length?Math.max(...raw.alphaScanWallMs):null},
   memory:samples,memoryScope:{jsHeapSeriesComplete:heapComplete,
    chromeRss:'UNMEASURED',gpuCanvasBacking:'UNMEASURED',wasmLinearMemory:'UNMEASURED'}};
}
// One already-attested arm. Call only after the approved runner sets the same
// fresh fixture, ground focus/camera and real 1x via existing controls, then
// closes all panels. This *does not* set speed or claim to read hidden state.
export async function recordReleasedFieldArm({send,sessionId,getLauncherErrors,pin,browser,attestation,persistRaw}) {
  proveInput(pin,browser,attestation);
  assert(typeof send==='function'&&typeof getLauncherErrors==='function'&&sessionId&&pin.attestedSpeed===1,
    'Existing app target/error stream and actual 1x arm setup required');
  function launcherClean(){const r=getLauncherErrors();assert(Array.isArray(r)&&r.length===0,'Existing launcher reports an app error');}
  const evaluate=async expression=>{
    const r=await send('Runtime.evaluate',{expression,returnByValue:true},sessionId);
    assert(!r.exceptionDetails&&r.result?.value!==undefined,'Field recorder target/evaluation failed');
    return r.result.value;
  };
  const name='globalThis['+JSON.stringify(SLOT)+']';
  const samples=[];let heapComplete=true,raw,installed=false,failure;
  launcherClean();
  try{
    await evaluate('('+pageInstall.toString()+')('+JSON.stringify(SLOT)+','+DURATION+','+JSON.stringify(pin)+','+parseWorldMinute.toString()+')');
    installed=true;
    while(true){
      launcherClean();
      const state=checkedState(await evaluate(name+'.status()'));
      if (heapComplete){
        let heap=null;
        try { heap=parseHeap(await send('Runtime.getHeapUsage',{},sessionId)); } catch {}
        if(heap)samples.push({atMs:state.nowMs,...heap});else heapComplete=false;
      }
      if(state.nowMs>=DURATION)break;
      await delay(Math.min(SAMPLE,Math.max(1,DURATION-state.nowMs)));
    }
  } catch(error){failure=error;} finally {
    if(installed)try{raw=await evaluate(name+'.stop()');}catch(error){failure??=error;}
  }
  if(raw&&typeof persistRaw==='function')await persistRaw({...raw,heap:samples});
  if(failure)throw failure;
  launcherClean();
  const result=finalize(raw,samples,heapComplete);
  return {...pin,browser:{...browser,sandbox:{pidNamespace:true,seccompBpf:true}},speed:pin.attestedSpeed,...result};
}

