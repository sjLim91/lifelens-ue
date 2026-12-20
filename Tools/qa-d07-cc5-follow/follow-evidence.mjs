// Diagnostic source only; no product calls, mutation of snapshots, or Puppeteer.
export const PIN=Object.freeze({
 main:'cc5b3a0d6725eb95e682e8c06fdd16294e380c82',pages:'53cc1484aa649c374b4f729d0d416c1bd241bc2e',
 pagesTree:'d77e09552e202afd0d6984690a745a3e9cfc54b0',htmlBlob:'8ff97fb52ab536ab09f096e048674677b017ea97',
 web:'index-BApYeMU4.js',webBlob:'7d6dee05d4f005deac1ea999e50e46a437204c16',
 wasm:'5a21656c426345d0fb33a432672470a3a385989d6c6ef88f309446bf4418f2a7',
 loader:'d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642',
 core:'e79ea98dc8fe2aeced74cd89995a214d728b18d9',seed:'2',windowMs:12000,width:390,height:844,dpr:1,zoom:3.6,
});
export function readCommittedDiagnostic(element,prop) {
 // Exact bundle diagnostics only. React's DOM Fiber is NOT a stable public API.
 // Absence or ambiguity is evidence unavailable; never consult stale alternates.
 const keys=Object.keys(element??{}).filter(k=>k.startsWith('__reactFiber$'));
 if(keys.length!==1)return null;
 const host=element[keys[0]];
 const results=[];
 function chain(start){
  const out=[];
  for(let f=start;f&&out.length<40;f=f.return){if(out.includes(f))return [];out.push(f);}
  return out;
 }
 for(const h of [host,host?.alternate]){
  if(!h||h.stateNode!==element)continue;
  const ancestors=chain(h),last=ancestors.at(-1);
  if(last?.stateNode?.current!==last)continue;
  for(const participant of ancestors){
   if(Object.hasOwn(participant.memoizedProps??{},prop)){
    results.push(participant.memoizedProps[prop]);break;
   }
  }
 }
 return results.length===1?results[0]:null;
}
export function parseTime(s){
 const m=String(s??'').trim().match(/^([1-9]\d*)일차\s*·\s*([0-2]\d):([0-5]\d)$/u);
 if(!m||Number(m[2])>23)return null;
 const n=(Number(m[1])-1)*1440+Number(m[2])*60+Number(m[3]);
 return Number.isSafeInteger(n)?n:null;
}
export function adultCloseupRing(frame) {
 // Exact cc5 DPR1, 390px field; FieldObserverRenderer closeup size:
 // min(width*.33,146)/1.35 at YoungAdult or Adult scale 1.
 // Ordinary-mode upper radius is only 86/1.35*.54 = 34.4 pixels.
 const center=frame?.selectedRing, actual=frame?.ringRadii;
 if(!Array.isArray(center)||center.length!==2||!center.every(Number.isFinite)
    ||!Array.isArray(actual)||actual.length!==2||!actual.every(Number.isFinite))return false;
 const wide=Math.min(PIN.width*.33,146)/1.35;
 return Math.abs(center[0]-PIN.width*.5)<=1.0&&Math.abs(actual[0]-wide*.54)<=.75
    &&Math.abs(actual[1]-wide*.18)<=.5;
}
export function frameBackedStamp(sample, frames) {
 const n=sample?.frame;
 if(!Number.isSafeInteger(n)||n<0||n>=frames.length||!Number.isFinite(sample?.t))return null;
 const f=frames[n],dt=sample.t-f?.t;
 if(!(dt>=0&&dt<=120)||!adultCloseupRing(f)||(frames[n+1]?.t<=sample.t))return null;
 const v=f.terrain;
 if(!v||typeof v!=='object'||!Number.isSafeInteger(v.id)||v.id<1||!Number.isSafeInteger(v.revision)||v.revision<0
   ||![v.x,v.y,v.tile].every(Number.isFinite)||v.tile<=0)return null;
 return v;
}
export function readVisibleDiagnostic(doc,asTrackedId=null){
 const root=doc.querySelector('.field-observer-world .world-overlay');
 const shot=readCommittedDiagnostic(root,'snapshot');
 if(!shot||!Array.isArray(shot.residents)||!shot.terrain?.available||!shot.camera)return null;
 const minute=parseTime(doc.querySelector('#timeLabel')?.textContent);
 if(minute===null||shot.world?.minute!==minute||String(shot.world?.worldSeed)!==PIN.seed
    ||shot.runtime?.status!=='ready'||!Number.isSafeInteger(shot.revision))return null;
 const id=String(shot.selectedResidentId??'');
 const target=shot.residents.filter(r=>String(r.id)===id);
 const t=target[0],camera=[shot.camera.centerChunkX,shot.camera.centerChunkY];
 const terrain=[shot.terrain.centerChunkX,shot.terrain.centerChunkY,shot.terrain.radiusChunks];
 if(terrain.some(v=>!Number.isSafeInteger(v))||terrain[2]<1||camera.some(v=>!Number.isSafeInteger(v))
    ||camera[0]!==terrain[0]||camera[1]!==terrain[1]||String(shot.terrain.worldSeed)!==PIN.seed
    ||!Array.isArray(shot.terrain.chunks))return null;
 const banner=doc.querySelector('.mobile-resident-observation[aria-label="선택한 주민"] strong');
 const selected=asTrackedId===null?null:
   (target.length===1&&id===asTrackedId&&t.alive===true&&t.hasPosition===true&&Number.isSafeInteger(t.gridX)&&Number.isSafeInteger(t.gridY)
     &&['YoungAdult','Adult'].includes(t.lifeStage)&&banner?.textContent?.trim()?{id,x:t.gridX,y:t.gridY,sex:t.sex,lifeStage:t.lifeStage,nameShown:banner.textContent.trim()}:null);
 if(asTrackedId!==null&&!selected)return null;
 const inside=selected?shot.terrain.chunks.some(ch=>ch.x===Math.floor(selected.x/32)&&ch.y===Math.floor(selected.y/32)):null;
 return {minute,revision:shot.revision,speed:shot.simulationSpeed,selected,
  camera,terrain,chunkCount:shot.terrain.chunks.length,selectedChunkObserved:inside,
  modalOpen:!!doc.querySelector('dialog[open]'),foreground:doc.visibilityState==='visible'&&doc.hasFocus()};
}
export function cardsInActualPopup(doc) {
 return [...doc.querySelectorAll('dialog[open] button.resident-card-button')].map(el=>{
  const prop=readCommittedDiagnostic(el,'resident'), rect=el.getBoundingClientRect();
  const name=el.querySelector('.resident-title strong')?.textContent?.trim();
  const xy=el.querySelector('.resident-card-footer span')?.textContent?.match(/^좌표 (-?\d+), (-?\d+)$/u);
  if(!prop||!xy||!name||prop.alive!==true||prop.hasPosition!==true||prop.gridX!==Number(xy[1])||prop.gridY!==Number(xy[2])
     ||rect.width<=0||rect.height<=0)return null;
  return {id:String(prop.id),x:prop.gridX,y:prop.gridY,name,buttonCenter:[rect.x+rect.width*.5,rect.y+rect.height*.5]};
 }).filter(Boolean);
}
export function startRasterProbe(canvas, expectedSex) {
 // Called only after observed normal setup, no selected popup remains open.
 if(!canvas||canvas.width!==390||canvas.height===0)throw Error('Missing pinned field canvas');
 const ctx=canvas.getContext('2d');
 if(!ctx)throw Error('No visible field 2D context');
 const cs=canvas.getBoundingClientRect();
 if(cs.width!==390||cs.height<200)throw Error('Bad field canvas CSS dimensions');
 const sx=cs.width/canvas.width,sy=cs.height/canvas.height;
 const margin=Math.floor(Math.min(160,canvas.width*.2,canvas.height*.2,500000/(canvas.width+canvas.height+320),(4096-Math.max(canvas.width,canvas.height))/2));
 const expectedSource=expectedSex==='Female'?'female':expectedSex==='Male'?'male':null;
 if(!expectedSource)throw Error('Unsupported selected resident sex receipt');
 const tile=Math.max(16,Math.min(canvas.width*.49,canvas.height*.35)*3.6);
 const frames=[], body=[], restore=[], errors=[], centers=new WeakMap();
 let generationCounter=0,saveDepth=0,frame=null,nextAlphaAt=0,pending=null,started=performance.now(),ended=false;
 const clock=()=>performance.now()-started;
 function entry(nativeCanvas){
  if(!centers.has(nativeCanvas))centers.set(nativeCanvas,{id:++generationCounter,revision:0});
  return centers.get(nativeCanvas);
 }
 const own=Object.getOwnPropertyDescriptor;
 function wrap(obj,key,make){
  const descriptor=own(obj,key), original=obj[key];
  if(typeof original!=='function')throw Error('Native observation hook unavailable: '+key);
  const replacement=make(original);Object.defineProperty(obj,key,{value:replacement,configurable:true,writable:true});
  restore.push(()=>{if(obj[key]!==replacement)errors.push('observation hook replaced: '+key);else if(descriptor)Object.defineProperty(obj,key,descriptor);else delete obj[key];});
 }
 const timeOver=()=>ended||clock()>12500;
 function pos(x,y,m){
  return [(m.a*x+m.c*y+m.e)*sx,(m.b*x+m.d*y+m.f)*sy];
 }
 function alpha(source){
  const s=source.getContext('2d');
  if(!s)return null;
  const pixels=s.getImageData(0,0,192,224).data;
  let alive=0,hash=0x811c9dc5;
  for(let i=3;i<pixels.length;i+=8){const a=pixels[i];if(a>=16)alive++;hash=Math.imul(hash^a,16777619);}
  return alive>0?{nonTransparentSamples:alive,digest:(hash>>>0).toString(16).padStart(8,'0')}:null;
 }
 try{
  for(const key of ['width','height']){
   const p=HTMLCanvasElement.prototype,d=own(p,key);
   if(!d?.set||!d.configurable)throw Error('Cannot attest cache reset boundary');
   const replacement=function(value){const v=Reflect.apply(d.set,this,[value]);entry(this).revision++;return v;};
   Object.defineProperty(p,key,{...d,set:replacement});
   restore.push(()=>{if(own(p,key)?.set!==replacement)errors.push('canvas generation observer replaced: '+key);else Object.defineProperty(p,key,d);});
  }
  wrap(ctx,'clearRect',old=>function(x,y,w,h){
   const v=Reflect.apply(old,this,arguments);
   if(!timeOver()&&x===0&&y===0&&w===canvas.width&&h===canvas.height){
    if(frames.length>1200){errors.push('field paint evidence cap');return v;}
    frame={t:clock(),terrain:null,selectedRing:null,ringRadii:null};frames.push(frame);pending=null;
   }
   return v;
  });
  wrap(ctx,'ellipse',old=>function(x,y,rx,ry,rot,start,end){
   const v=Reflect.apply(old,this,arguments);
   if(!timeOver()&&frame&&this.strokeStyle==='#f6e9b1'&&Math.abs(this.lineWidth-2.4)<1e-6
      &&rot===0&&start===0&&Math.abs(end-2*Math.PI)<1e-8&&Math.abs(rx/ry-3)<1e-6){
    if(frame.selectedRing!==null){frame.selectedRing='AMBIGUOUS';frame.ringRadii=null;pending=null;return v;}
    const m=this.getTransform(), xy=pos(x,y,m), px=pos(x+rx,y,m), py=pos(x,y+ry,m);
    pending={xy,stroked:false,entryDepth:null};
    frame.selectedRing=xy;
    frame.ringRadii=[Math.hypot(px[0]-xy[0],px[1]-xy[1]),Math.hypot(py[0]-xy[0],py[1]-xy[1])];
   }
   return v;
  });
  wrap(ctx,'stroke',old=>function(){
   const v=Reflect.apply(old,this,arguments);
   if(pending)pending.stroked=true;
   return v;
  });
  wrap(ctx,'save',old=>function(){
   const v=Reflect.apply(old,this,arguments);saveDepth++;
   if(pending?.stroked&&pending.entryDepth===null)pending.entryDepth=saveDepth;
   return v;
  });
  wrap(ctx,'restore',old=>function(){
   const v=Reflect.apply(old,this,arguments);saveDepth--;
   if(pending?.entryDepth!=null&&saveDepth<pending.entryDepth)pending=null;
   return v;
  });
  wrap(ctx,'drawImage',old=>function(s,x,y,w,h){
   const v=Reflect.apply(old,this,arguments);if(timeOver()||!frame)return v;
   if(arguments.length===3&&margin>0&&s instanceof HTMLCanvasElement&&s.width===canvas.width+2*margin
      &&s.height===canvas.height+2*margin&&[x,y].every(Number.isFinite)){
    const g=entry(s), stamp={id:g.id,revision:g.revision,x,y,tile};
    if(frame.terrain!==null)frame.terrain='AMBIGUOUS';else frame.terrain=stamp;
   }
   if(pending?.stroked&&pending.entryDepth!==null&&saveDepth>=pending.entryDepth&&arguments.length===5&&s instanceof HTMLCanvasElement&&s.width===192&&s.height===224
      &&['male','female'].includes(s.dataset.figureSource)&&[x,y,w,h,this.globalAlpha].every(Number.isFinite)&&w>0&&h>0&&this.globalAlpha>0){
    const [px,py]=pos(x+w*.5,y+95*h/112,this.getTransform()), [rx,ry]=pending.xy;
    // A same-sex nearby resident cannot pass linking unless the ring's
    // immediately painted source and projected affine ground anchor agree.
    const nearby=Math.hypot(px-rx,py-ry)<=2.5&&px>=0&&px<cs.width&&py>=0&&py<cs.height;
    const same=s.dataset.figureSource===expectedSource;
    const t=clock(), row={t,frame:frames.length-1,anchor:[px,py],ring:[rx,ry],nearby,same,raster:null};
    if(adultCloseupRing(frame)&&nearby&&same&&t>=nextAlphaAt){nextAlphaAt=t+250;try{row.raster=alpha(s);}catch{errors.push('untagged/unreadable source alpha');}}
    if(body.length<1200)body.push(row);else errors.push('selected source evidence cap');
    pending=null;
   }
   return v;
  });
  const onOutsideControl=e=>{if(e.isTrusted&&!timeOver())errors.push('trusted input inside no-input observation: '+e.type);};
  for(const kind of ['pointerdown','touchstart','wheel','keydown','click']){
   canvas.ownerDocument.addEventListener(kind,onOutsideControl,true);
   restore.push(()=>canvas.ownerDocument.removeEventListener(kind,onOutsideControl,true));
  }
 }catch(err){for(const undo of restore.reverse())undo();throw err;}
 started=performance.now();
 return {sample(asTrackedId){
   if(timeOver())return null;
   const current=readVisibleDiagnostic(canvas.ownerDocument,asTrackedId);
   return current?{...current,t:clock(),frame:frames.length-1}:null;
 },stop(){
   if(ended)throw Error('Only one stop allowed');
   ended=true;const elapsedMs=clock();for(const undo of restore.reverse())undo();
   return {elapsedMs,frames,body,errors,scope:'short selected-source alpha, not a final composited pixel or mobile cadence claim'};
 }};
}
export function corePositionRows(runtime,times,chosen){
 const c=new runtime.LifeLensWebClient();
 try{
  if(!c.newGame(PIN.seed,'',4))throw Error('Expected existing exact public seed2');
  let at=JSON.parse(c.worldOverviewJson()).minute;
  if(at!==480)throw Error('Unexpected initial natural minute');
  return [...new Set(times)].sort((a,b)=>a-b).map(time=>{
   if(!Number.isSafeInteger(time)||time<at||time>4000)throw Error('Unbounded oracle interval');
   if(time!==at)c.runMinutes(time-at);
   at=JSON.parse(c.worldOverviewJson()).minute;
   if(at!==time)throw Error('Wrong oracle minute');
   const state=JSON.parse(c.residentRuntimeJson()), resident=state.residents.filter(r=>String(r.id)===chosen);
   if(state.available!==true||resident.length!==1||resident[0].alive!==true||resident[0].hasPosition!==true)throw Error('Missing independent Core position');
   const [r]=resident;
   return {minute:at,id:String(r.id),x:r.gridX,y:r.gridY,sex:r.sex,lifeStage:r.lifeStage};
  });
 }finally{c.delete();}
}
export function analyzeObservedFollow({tracked,firstName,samples,raw,oracle,attestation,inputReceipt}){
 const faults=[];
 if(!attestation?.normalSandbox||attestation?.appErrors!==0||attestation?.sourceVerified!==true
    ||attestation?.viewport?.join(',')!=='390,844,1'||inputReceipt?.directStateInjections!==0||inputReceipt?.trustedSelection!==true)faults.push('no normal browser/current bytes/trusted input receipt');
 if(raw.elapsedMs<12000||raw.elapsedMs>14000||raw.errors.length||samples.length<15)faults.push('insufficient short source coverage');
 const by=new Map(oracle.map(r=>[r.minute,r]));
 let identity=0,contacts=0,coreChanges=0,comparablePan=0,agreePan=0,contradictPan=0,unknown=0,provenSampleFrames=0;
 for(let i=0;i<samples.length;i++){
  const s=samples[i],p=s?.selected, o=by.get(s?.minute);
  if(s?.foreground!==true||s.modalOpen||s.speed!==1||!p||p.id!==tracked||p.nameShown!==firstName||!o
      ||!['YoungAdult','Adult'].includes(p.lifeStage)||['id','x','y','sex','lifeStage'].some(k=>p[k]!==o[k]))faults.push('product/raw-Core selected observation mismatch');
  else identity++;
  if(s?.selectedChunkObserved===true)contacts++;else unknown++;
  if(frameBackedStamp(s,raw.frames))provenSampleFrames++;
  if(i===0)continue;
  const a=samples[i-1], b=s;
  if(!a?.selected||!b?.selected||b.t-a.t>1500||b.t<=a.t){faults.push('observation time gap');continue;}
  const dx=b.selected.x-a.selected.x,dy=b.selected.y-a.selected.y;
  if(dx||dy)coreChanges++;
  const t0=frameBackedStamp(a,raw.frames),t1=frameBackedStamp(b,raw.frames);
  if(!t0||!t1||t0.id!==t1.id||t0.revision!==t1.revision||t0.tile!==t1.tile)continue;
  const mx=-(t1.x-t0.x)*32/t0.tile,my=-(t1.y-t0.y)*32/(.77*t0.tile);
  if(Math.hypot(mx,my)<.1||!(dx||dy))continue;
  comparablePan++;
  if(mx*dx+my*dy>0)agreePan++;else contradictPan++;
 }
 const positive=raw.body.filter(r=>{
  const f=raw.frames[r.frame];
  return r.nearby&&r.same&&r.raster?.nonTransparentSamples>0&&adultCloseupRing(f)
    &&Array.isArray(r.anchor)&&r.anchor.length===2&&r.anchor.every(Number.isFinite)
    &&Math.hypot(r.anchor[0]-f.selectedRing[0],r.anchor[1]-f.selectedRing[1])<=2.5
    &&Number.isFinite(r.t)&&r.t>=f.t&&r.t-f.t<40&&r.t>=0&&r.t<12000;
 });
 const series=[0,1,2].map(k=>positive.filter(v=>Math.floor(v.t/4000)===k).length);
 if(series.some(n=>n<2))faults.push('incomplete selected alpha source in a 4-second bin');
 if(unknown>0)faults.push('selected ground chunk unavailable in actual observer window');
 if(provenSampleFrames<Math.ceil(samples.length*.8))faults.push('missing bounded raw 3.6x adult ring and camera observation at Core sample times');
 if(coreChanges<2||agreePan<2||contradictPan!==0)faults.push('no independent consistent cache pan/selected Core association');
 if(samples[0]?.t>800||samples.at(-1)?.t<11000)faults.push('Core coverage excludes window boundary');
 return {disposition:faults.length?'INCONCLUSIVE_OR_STOP':'SHORT_SELECTED_FOLLOW_FEASIBLE',
  scope:'source witness only, not frame cadence, physical-phone, unchanged fixed camera acceptance, or final composited pixel identity',
  identity,contacts,coreChanges,comparablePan,agreePan,contradictPan,rasterLinkedByFourSeconds:series,unknown,provenSampleFrames,
  reasons:[...new Set(faults)]};
}
