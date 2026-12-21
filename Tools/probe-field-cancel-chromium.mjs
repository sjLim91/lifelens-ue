import assert from 'node:assert/strict';

// Optional CDP phase after the regular field-ready check on a clean LOCAL Vite
// dev tab. Caller supplies a sandboxed Chromium session and sets 390x844/DPR1.
// No launch, deps, game mutations, or synthetic DOM events here.
export async function probeCanceledFieldPinch(send, {capture,observe} = {}) {
  const evaluate = async expression => {
    const r = await send('Runtime.evaluate', {expression,awaitPromise:true,returnByValue:true});
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  const call = (name, value) => evaluate('window.__fieldCancelProbe.'+name+'('+JSON.stringify(value??null)+')');
  const change = (a,b) => JSON.stringify(a)!==JSON.stringify(b);
  const wait = async (cond, label) => {
    const expire=Date.now()+5000;
    do {
      const state=await call('read');
      if(cond(state))return state;
      await new Promise(resolve=>setTimeout(resolve,25));
    } while(Date.now()<expire);
    throw Error('D01 evidence unavailable: '+label);
  };
  const version = await send('Browser.getVersion');
  await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
  const installed = await evaluate('('+install.toString()+')()');
  assert.equal(installed,true);
  const event = (type, touchPoints=[]) => send('Input.dispatchTouchEvent',{type,touchPoints});
  let touched=false;
  try {
    const [a,b] = await call('points');
    await call('begin','calibration');
    // Boot/prototype identity cross-check: a real pinch must drive the live
    // field renderer, not just an independently imported component.
    const adjust = await call('calibrationDirection');
    await event('touchStart',[a,b]); touched=true;
    await event('touchMove',[{...a,x:a.x+adjust},{...b,x:b.x-adjust}]);
    await event('touchEnd'); touched=false;
    const baseline = await wait(s=>s.bound&&s.lastDraw&&s.cam
      &&s.events.some(e=>e.type==='pointerup'&&e.trusted),'trusted pinch did not bind real product instances');
    assert(change(baseline.firstCamera.zoom,baseline.cam.zoom),'calibration zoom must actually be presented');
    const results=[];
    for (const type of ['touchEnd','touchCancel']) {
      const expected = type==='touchEnd'?'pointerup':'pointercancel';
      const before=await call('begin',type);
      const [p,q]=await call('points');
      const delta=before.cam.zoom>1.2?18:-18;
      await event('touchStart',[p,q]); touched=true;
      await event('touchMove',[{...p,x:p.x+delta,y:p.y+10},q]);
      const pending=await wait(s=>s.held===1&&s.pending&&s.events.filter(e=>e.type==='pointerdown'&&e.trusted).length===2
        &&s.events.some(e=>e.type==='pointermove'&&e.trusted),'no actual two-touch frame pending before '+type);
      assert.deepEqual(pending.cam,before.cam,'camera changed before the pending frame');
      assert.deepEqual(pending.lastDraw,before.lastDraw,'renderer camera changed before the pending frame');
      assert.deepEqual(pending.callbacks,[],'callbacks fired early');
      await event(type); touched=false;
      const after=await wait(s=>!s.pending&&s.events.filter(e=>e.type===expected&&e.trusted).length===2,
        'browser did not deliver both trusted '+expected+' events');
      if(observe)await observe(type,{before,pending,after});
      if(capture)await capture(type);
      assert(after.events.every(e=>e.trusted),'synthetic DOM input is not admissible');
      assert.equal(after.minute,before.minute,'world clock was not held by normal pause');
      assert.equal(after.paused,true);
      assert.deepEqual(after.selection,before.selection,'pinch must not select anything');
      assert.equal(after.callbacks.filter(e=>e.kind==='tap').length,0);
      if (type==='touchCancel') {
        assert.deepEqual(after.cam,before.cam,'cancellation moved the live camera');
        assert.deepEqual(after.lastDraw,before.lastDraw,'cancellation changed drawn pan/zoom');
        assert.deepEqual(after.callbacks,[],'cancellation ran a camera callback');
      } else {
        assert(change(after.cam.zoom,before.cam.zoom),'normal release discarded the pending zoom');
        assert(change(after.lastDraw,before.lastDraw),'normal release must reach the field renderer');
        assert.equal(after.callbacks.filter(e=>e.kind==='zoom').length,1,'normal release should publish one zoom');
        assert.equal(after.callbacks.filter(e=>e.kind==='pan').length,1,'normal release should publish one pan');
      }
      results.push({type,before,pending,after});
    }
    const taps=await call('begin','freshTap');
    const [point]=await call('points');
    await event('touchStart',[point]);touched=true;
    await event('touchEnd');touched=false;
    const afterTap=await wait(s=>s.callbacks.filter(e=>e.kind==='tap').length===1,'fresh touch could not reach actual tap handler');
    assert(afterTap.events.some(e=>e.type==='pointerup'&&e.trusted));
    assert.deepEqual(afterTap.cam,taps.cam,'tap unexpectedly moved the camera');
    return {version, viewport:[390,844,1], method:'Chromium CDP trusted touch (not physical/OS cancellation)', results,
      freshTap:{events:afterTap.events,callbacks:afterTap.callbacks}};
  } finally {
    if(touched)await event('touchCancel').catch(()=>{});
    await call('close');
  }
}

async function install(){
  if (!['localhost','127.0.0.1','[::1]'].includes(location.hostname)||window.__fieldCancelProbe)
    throw Error('Use a fresh local Vite app tab only (not production or a user tab).');
  if (innerWidth!==390||innerHeight!==844||devicePixelRatio!==1) throw Error('Expected 390x844 DPR1');
  const {CameraInput}=await import('/src/input/camera-input.ts');
  const {FieldObserverRenderer}=await import('/src/render/field-observer-renderer.ts');
  const {observerStore}=await import('/src/state/observer-store.ts');
  const canvas=document.querySelector('#worldCanvas');
  const initial=observerStore.getSnapshot();
  if(!canvas||initial.runtime.status!=='ready'||initial.simulationSpeed!==0)throw Error('Field/Core is not ready and paused through product controls');
  const firstCamera={...initial.camera};
  const originalSnapshot=CameraInput.prototype.snapshot, originalDraw=FieldObserverRenderer.prototype.draw;
  const raf=window.requestAnimationFrame;
  let camera, oldCallbacks, lastDraw, phase, held=0, events=[], callbacks=[];
  const options=['onChange','onPan','onTap'], eventTypes=['pointerdown','pointermove','pointerup','pointercancel','gotpointercapture','lostpointercapture'];
  const log=e=>{if(e.pointerType==='touch')events.push({type:e.type,id:e.pointerId,x:e.clientX,y:e.clientY,trusted:e.isTrusted});};
  for(const type of eventTypes)canvas.addEventListener(type,log,{capture:true,passive:true});
  CameraInput.prototype.snapshot=function(){
    const snap=originalSnapshot.call(this);
    if(!camera&&this.canvas===canvas&&this.options?.touchDragMode==='pan'){
      if(typeof this.flushGesture!=='function'||!('gestureFrame' in this))throw Error('Camera testing seam did not resolve');
      camera=this;oldCallbacks=options.map(key=>camera.options[key]);
      const kinds=['zoom','pan','tap'];
      options.forEach((key,i)=>{const fn=oldCallbacks[i];if(typeof fn!=='function')throw Error('Actual camera callback absent');
        camera.options[key]=function(...args){callbacks.push({kind:kinds[i],args});return fn.apply(this,args);};});
    }
    return snap;
  };
  FieldObserverRenderer.prototype.draw=function(o){
    const value=originalDraw.call(this,o);
    if(this.canvas===canvas)lastDraw=[o.centerX,o.centerY,o.zoom,o.panX,o.panZ];
    return value;
  };
  window.requestAnimationFrame=function(cb){
    if((phase==='touchCancel'||phase==='touchEnd')&&camera&&cb===camera.flushGesture&&held===0){
      held++;
      // The other paints and app RAFs remain normal. The real CameraInput
      // still stores and cancels this frame id and sees an outstanding frame.
      return raf.call(window,()=>{});
    }
    return raf.call(window,cb);
  };
  const read=()=>{
    const s=observerStore.getSnapshot();
    return {bound:!!camera,cam:camera?originalSnapshot.call(camera):null,lastDraw,firstCamera,held,
      pending:!!camera&&camera.gestureFrame!==null,paused:s.simulationSpeed===0,minute:s.world.minute,
      selection:[s.selectedResidentId,s.selectedHumanTraceId,s.selectedSettlementId],events:[...events],callbacks:[...callbacks]};
  };
  window.__fieldCancelProbe={
    begin(next){phase=next;held=0;events=[];callbacks=[];return read();},read,
    calibrationDirection(){return firstCamera.zoom>1.2?12:-12;},
    points(){
      const rect=canvas.getBoundingClientRect(),x=Math.round(rect.left+rect.width/2),y=Math.round(rect.top+rect.height*.52);
      const list=[{x:x-53,y,id:1},{x:x+53,y,id:2}];
      for(const p of [...list,{...list[0],x:list[0].x+18,y:y+10},{...list[0],x:list[0].x-18,y:y+10},
        {...list[1],x:list[1].x+15},{...list[1],x:list[1].x-15}]){
        if(document.elementFromPoint(p.x,p.y)!==canvas)throw Error('HUD covers touch points; do not bypass it.');
      }
      return list;
    },
    close(){
      window.requestAnimationFrame=raf;CameraInput.prototype.snapshot=originalSnapshot;FieldObserverRenderer.prototype.draw=originalDraw;
      if(camera&&oldCallbacks)options.forEach((key,i)=>{camera.options[key]=oldCallbacks[i];});
      for(const type of eventTypes)canvas.removeEventListener(type,log,true);
      delete window.__fieldCancelProbe;
    },
  };
  return true;
}
