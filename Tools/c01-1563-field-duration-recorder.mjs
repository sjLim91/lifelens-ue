import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';

const SLOT = '__lifelensReleasedFieldTiming1563';
const CORE = 'e06f573cb96dead3933f35f837320498b9898cfd';
const LOADER = 'd2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642';
const WASM = '9e8f092ee492ce66b5a76f6afad1af9b2237589a9c86afce49f6cce06a314c79';
const RELEASES = {
  d10bf008bf4da73caff749f5f76521e04496abbe: 'index-D1lgVLoR.js',
  f5f4df9af40fc980369edb6681ac25c093f8b392: 'index-DTQs3GPn.js',
};
const DURATION = 600000;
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
  assert(/^[1-9][0-9]{0,19}$/.test(p.seed)&&[p.checkpointSha256,p.workloadSha256,p.cameraReceiptSha256,p.hostFingerprint].every(sha),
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
  const backing=[canvas.width,canvas.height];
  const started=performance.now(), end=started+duration;
  const raf=[],paint=[],errors=[], faults=[], listeners=[];
  let rafId, stopped=false, paintAvailable=false, restorePaint=()=>{};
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
        canvas.width===backing[0]&&canvas.height===backing[1],
      canvasBacking:backing, bundleInDocument, route:location.pathname+location.search, living,
      rafCount:raf.length, fieldPaintCount:paintAvailable?paint.length:null,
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
        pending=this===ctx&&fullscreen(x,y,w,h)&&now<=end ? now : null;
        return result;
      }
      function observedFill(x,y,w,h) {
        const start=pending; pending=null;
        const field=this===ctx&&start!==null&&fullscreen(x,y,w,h)&&String(ctx.fillStyle).toLowerCase()==='#89a885';
        const result=Reflect.apply(fill,this,arguments);
        if(field&&paint.length<120000)paint.push(start-started);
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
  for(const name of ['error','unhandledrejection'])listen(globalThis,name,eventError);
  for(const name of ['blur','pagehide','resize'])listen(globalThis,name,()=>fault(name));
  listen(document,'visibilitychange',()=>{if(document.visibilityState!=='visible')fault('not visible');});
  for(const name of ['pointerdown','touchstart','keydown','wheel'])listen(document,name,e=>{if(e.isTrusted)fault('unexpected input: '+name);});
  listen(document,'toggle',e=>{if(e.target?.tagName==='DIALOG'&&e.newState==='open')fault('modal opened');});
  function frame(stamp){
    if(stopped||stamp>end)return;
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
    restorePaint();
    const out={initial,last:status(),raf,paint:paintAvailable?paint:null};
    delete globalThis[key];
    return out;
  }
  Object.defineProperty(globalThis,key,{configurable:true,value:{status,stop}});
  return initial;
}

const intervals = xs=>xs.slice(1).map((x,i)=>x-xs[i]);
const coversWindow=xs=>Array.isArray(xs)&&xs.length>2&&xs.every((n,i)=>Number.isFinite(n)&&n>=0&&(!i||n>xs[i-1]))&&
   xs[0]<=2000&&xs.at(-1)<=DURATION+1000&&xs.at(-1)-xs[0]>=597000;
const summary=dir=>{
  const ascending=[...dir].sort((a,b)=>a-b);
  return Object.fromEntries([50,95,99].map(n=>['p'+n,ascending[Math.floor((ascending.length-1)*n/100)]]));
};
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
function finalize(raw,samples,heapComplete) {
  const last=checkedState(raw.last),first=checkedState(raw.initial);
  assert(last.nowMs>=DURATION&&last.renderedMinute>first.renderedMinute&&coversWindow(raw.raf),'Incomplete full-window live rAF evidence');
  const rafIntervalsMs=intervals(raw.raf);
  const fieldPaintStartedMs=coversWindow(raw.paint)?raw.paint:null;
  const fieldPaintIntervalsMs=fieldPaintStartedMs?intervals(fieldPaintStartedMs):null;
  return {durationMs:last.nowMs,beginMinute:first.renderedMinute,endMinute:last.renderedMinute,
    rafTimestampsMs:raw.raf,rafIntervalsMs,rafPms:summary(rafIntervalsMs),
    fieldPaintStartedMs,fieldPaintStartCount:fieldPaintStartedMs?.length??null,fieldPaintIntervalsMs,
    fieldPaintStartGapPms:fieldPaintIntervalsMs?summary(fieldPaintIntervalsMs):null,
    fieldPaintMeaning:'Count of actual full-surface field background paint starts; completed/GPU-presented frames unmeasured',
    memory:samples,memoryScope:{jsHeapSeriesComplete:heapComplete,browserRss:'UNMEASURED',
      canvasAndGpuBacking:'UNMEASURED',wasmLinearMemory:'UNMEASURED'},
    viewport:{width:390,height:844,dpr:1},canvasBacking:first.canvasBacking,
    route:'/?view=2.5d',renderMode:'field-canvas',renderModeUnchanged:true,foreground:true,
    visibleResidents:last.living,appErrors:last.pageErrors};
}

// One already-attested arm. Call only after the approved runner sets the same
// fresh fixture, ground focus/camera and real 1x via existing controls, then
// closes all panels. This *does not* set speed or claim to read hidden state.
export async function recordReleasedFieldArm({send,sessionId,getLauncherErrors,pin,browser,attestation}) {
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
  if(failure)throw failure;
  launcherClean();
  const result=finalize(raw,samples,heapComplete);
  return {...pin,browser:{...browser,sandbox:{pidNamespace:true,seccompBpf:true}},speed:pin.attestedSpeed,...result};
}

export function metricDelta(before,after) {
  const scalar=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)?b-a:null;
  const rate=x=>Number.isFinite(x.fieldPaintStartCount)&&Number.isFinite(x.durationMs)&&x.durationMs>0
    ? x.fieldPaintStartCount/(x.durationMs/1000):null;
  const heap=x=>x.memoryScope?.jsHeapSeriesComplete&&x.memory?.length>=38
    ? Math.max(...x.memory.map(v=>v.jsHeapBytes)) : null;
  return {rafP95CandidateMinusBaselineMs:scalar(before.rafPms?.p95,after.rafPms?.p95),
    fieldPaintStartRateCandidateMinusBaselinePerSecond:scalar(rate(before),rate(after)),
    jsHeapPeakCandidateMinusBaselineBytes:scalar(heap(before),heap(after)),browserRssDeltaBytes:null};
}

function selfTest() {
  assert.equal(parseWorldMinute('2일차 · 08:00'),1920);
  assert.equal(parseWorldMinute('1일차 · 24:00'),null);
  assert.equal(parseHeap({usedSize:10,totalSize:20}).browserRssBytes,null);
  assert.equal(parseHeap({usedSize:20,totalSize:10}),null);
  const state={fieldActive:true,focused:true,noModal:true,noSelectedResident:true,viewportUnchanged:true,
    bundleInDocument:true,route:'/?view=2.5d',living:4,faults:[],pageErrors:[],canvasBacking:[390,784]};
  const raw={initial:{...state,renderedMinute:480},last:{...state,renderedMinute:990,nowMs:DURATION+12},
    raf:Array.from({length:37500},(_,i)=>i*16),paint:Array.from({length:6000},(_,i)=>i*100)};
  const a=finalize(raw,[],false);
  assert.equal(a.rafPms.p95,16);assert.equal(a.fieldPaintStartCount,6000);assert.equal(a.fieldPaintStartGapPms.p95,100);
  assert.equal(finalize({...raw,paint:[0,100,200]},[],false).fieldPaintStartCount,null);
  assert.equal(finalize({...raw,paint:null},[],false).memoryScope.browserRss,'UNMEASURED');
  assert.throws(()=>finalize({...raw,raf:[0,16,32,48]},[],false),/full-window/);
  assert.throws(()=>finalize({...raw,last:{...raw.last,focused:false}},[],false),/Interrupted/);
  assert.throws(()=>finalize({...raw,last:{...raw.last,pageErrors:['console']}},[],false),/Interrupted/);
  assert.throws(()=>finalize({...raw,last:{...raw.last,renderedMinute:480}},[],false),/full-window/);
  const later={...a,rafPms:{...a.rafPms,p95:20},fieldPaintStartCount:5900};
  assert.deepEqual(metricDelta(a,later),{rafP95CandidateMinusBaselineMs:4,
    fieldPaintStartRateCandidateMinusBaselinePerSecond:5900/(a.durationMs/1000)-6000/(a.durationMs/1000),
    jsHeapPeakCandidateMinusBaselineBytes:null,browserRssDeltaBytes:null});
  assert.equal(metricDelta(a,{...later,fieldPaintStartCount:null}).fieldPaintStartRateCandidateMinusBaselinePerSecond,null);
  console.log('PASS 15 synthetic recorder shape/metric controls; no Chrome or runtime');
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url&&process.argv.includes('--self-test'))selfTest();
