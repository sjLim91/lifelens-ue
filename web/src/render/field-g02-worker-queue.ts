export type FieldRasterRequest={w:number;h:number;originX:number;originY:number;textureW:number;textureH:number;faces:Float64Array;texture:Uint8ClampedArray;bitmap?:boolean};
type Reply={id:number;ms:number;rgba?:Uint8ClampedArray;bitmap?:ImageBitmap;error?:string};
type Job={key:string;generation:number;request:FieldRasterRequest;id:number;revision?:object};
type Ready={w:number;h:number;rgba?:Uint8ClampedArray;bitmap?:ImageBitmap};
const maxFrameBytes=8*1024*1024,maxQueueBytes=24*1024*1024,maxReadyBytes=24*1024*1024,cap=3;
export class FieldG02WorkerQueue {
 private worker?:Worker;
 private current?:{pose:string;revision:object};
 private generation=0;
 private next=0;
 private busy?:Job;
 private pending:Job[]=[];
 private ready=new Map<string,Ready>();
 private readyBytes=0;
 // Review only: retain exact same-input work from a prior camera pose.
 private readonly reuseLate=typeof location!=='undefined'
   &&new URLSearchParams(location.search).get('g02workerlate')==='1';
 private readonly saved=new Map<string,Ready>();
 private savedBytes=0;
 private savedMarks=0;
 private usedMarks=0;
 private raf?:number;
 private stopped=false;
 private deferredUntil=0;
 private wake?:number;
 private failed=false;
 private callback?:()=>void;
 private readonly totals={submitted:0,applied:0,stale:0,skipped:0,failed:0,deferred:0,bitmaps:0,maxBytes:0,jobMs:[] as number[]};
 constructor(private readonly quietMs=0) {}
 connect(cb:()=>void){this.callback=cb;}
 stats(){
  return {...this.totals,jobMs:this.totals.jobMs.slice(-24),generation:this.generation,
    busy:!!this.busy,pending:this.pending.length,ready:this.ready.size,readyBytes:this.readyBytes,unavailable:this.failed};
 }
 private disable(){
  this.failed=true;this.totals.failed++;this.worker?.terminate();this.worker=undefined;
  this.busy=undefined;this.clearGeneration();this.clearSaved();this.notify();
 }
 private ensure(){
  if(this.stopped||this.failed)return false;
  if(this.worker)return true;
  if(typeof Worker!=='function'){this.disable();return false;}
  try{
   this.worker=new Worker(new URL('./field-g02-raster.worker.ts',import.meta.url),{type:'module'});
   this.worker.onmessage=(e:MessageEvent<Reply>)=>this.complete(e.data);
   this.worker.onerror=()=>this.disable();
   this.worker.onmessageerror=()=>this.disable();
   return true;
  }catch{this.disable();return false;}
 }
 private trimSaved(){
  const old=this.saved.keys().next().value;if(old===undefined)return;
  const image=this.saved.get(old)!;
  this.savedBytes-=image.w*image.h*4;image.bitmap?.close();this.saved.delete(old);
 }
 private clearSaved(){while(this.saved.size)this.trimSaved();}
 private saveExact(key:string,r:Ready){
  const bytes=r.w*r.h*4;
  if(bytes>6*1024*1024||this.saved.has(key)||this.ready.has(key)){
   r.bitmap?.close();return;
  }
  while(this.saved.size&&(this.saved.size>=10||this.savedBytes+bytes>6*1024*1024
      ||this.readyBytes+this.savedBytes+bytes>maxReadyBytes))this.trimSaved();
  if(this.readyBytes+this.savedBytes+bytes>maxReadyBytes){r.bitmap?.close();return;}
  this.saved.set(key,r);this.savedBytes+=bytes;
  if(this.savedMarks++<64)performance.mark('g02-worker-exact-saved');
 }
 private clearGeneration(preserve=false){
  this.generation++;this.pending=[];
  for(const [key,r] of this.ready){
   this.ready.delete(key);this.readyBytes-=r.w*r.h*4;
   if(preserve)this.saveExact(key,r);else r.bitmap?.close();
  }
  this.readyBytes=0;
  if(this.raf!==undefined){cancelAnimationFrame(this.raf);this.raf=undefined;}
  if(this.wake!==undefined){clearTimeout(this.wake);this.wake=undefined;}
 }
 setFrame(pose:string,revision:object){
  if(this.current?.pose===pose&&this.current.revision===revision)return;
  const moved=!!this.current;
  const preserve=this.reuseLate&&this.current?.revision===revision;
  if(!preserve)this.clearSaved();
  this.clearGeneration(preserve);this.current={pose,revision};
  this.deferredUntil=moved?performance.now()+this.quietMs:0;
 }
 private notify(){
  if(this.stopped||!this.callback||this.raf!==undefined)return;
  this.raf=requestAnimationFrame(()=>{this.raf=undefined;if(!this.stopped)this.callback?.();});
 }
 take(key:string){
  // Present the accepted visible batch together at the next draw.
  if(this.busy||this.pending.length)return undefined;
  const r=this.ready.get(key);
  if(r){this.ready.delete(key);this.readyBytes-=r.w*r.h*4;return r;}
  const earlier=this.saved.get(key);
  if(earlier){
   this.saved.delete(key);this.savedBytes-=earlier.w*earlier.h*4;
   if(this.usedMarks++<64)performance.mark('g02-worker-exact-used');
  }
  return earlier;
 }
 offer(key:string,w:number,h:number,build:()=>FieldRasterRequest){
  if(!this.current||this.stopped||this.failed||this.ready.has(key)||this.saved.has(key)||this.busy?.key===key&&this.busy.generation===this.generation
    ||this.pending.some(p=>p.key===key))return;
  const wait=this.deferredUntil-performance.now();
  if(wait>0){
   this.totals.deferred++;
   if(this.wake===undefined)this.wake=window.setTimeout(()=>{this.wake=undefined;this.notify();},Math.ceil(wait));
   return;
  }
  const bytes=w*h*4;
  if(bytes>maxFrameBytes||bytes<4||this.pending.length>=cap||
     bytes+this.pending.reduce((n,p)=>n+p.request.w*p.request.h*4+p.request.texture.byteLength+p.request.faces.byteLength,0)>maxQueueBytes){this.totals.skipped++;return;}
  if(!this.ensure())return;
  const pending={key,generation:this.generation,id:++this.next,request:build(),revision:this.reuseLate?this.current.revision:undefined};
  this.pending.push(pending);
  this.totals.maxBytes=Math.max(this.totals.maxBytes,bytes);
  this.pump();
 }
 private pump(){
  if(!this.worker||this.busy||!this.pending.length)return;
  const j=this.pending.shift()!;this.busy=j;this.totals.submitted++;
  const q=j.request;
  try{this.worker.postMessage({id:j.id,...q},[q.texture.buffer,q.faces.buffer]);}
  catch{this.disable();}
 }
 private complete(r:Reply){
  const j=this.busy;
  if(!j||j.id!==r.id||this.stopped){r.bitmap?.close();return;}
  this.busy=undefined;
  if(j.generation!==this.generation){
   this.totals.stale++;
   if(this.reuseLate&&j.revision===this.current?.revision
       &&!r.error&&(r.rgba?.length===j.request.w*j.request.h*4||r.bitmap?.width===j.request.w&&r.bitmap.height===j.request.h)){
    this.saveExact(j.key,{w:j.request.w,h:j.request.h,rgba:r.rgba,bitmap:r.bitmap});
   }else r.bitmap?.close();
  }
  else if(!(r.rgba?.length===j.request.w*j.request.h*4||r.bitmap?.width===j.request.w&&r.bitmap.height===j.request.h)){r.bitmap?.close();this.disable();return;}
  else{
   const size=j.request.w*j.request.h*4;
   while(this.saved.size&&this.readyBytes+this.savedBytes+size>maxReadyBytes)this.trimSaved();
   while(this.readyBytes+size>maxReadyBytes&&this.ready.size){
    const k=this.ready.keys().next().value;if(k===undefined)break;
    const old=this.ready.get(k)!;this.readyBytes-=old.w*old.h*4;old.bitmap?.close();this.ready.delete(k);
   }
   this.ready.set(j.key,{w:j.request.w,h:j.request.h,rgba:r.rgba,bitmap:r.bitmap});this.readyBytes+=size;if(r.bitmap)this.totals.bitmaps++;
   this.totals.applied++;this.totals.jobMs.push(r.ms);if(this.totals.jobMs.length>96)this.totals.jobMs.shift();
  }
  this.pump();
  if(!this.busy&&this.pending.length===0&&(this.ready.size>0||this.saved.size>0))this.notify();
 }
 dispose(){this.stopped=true;this.callback=undefined;this.worker?.terminate();this.worker=undefined;this.busy=undefined;this.clearGeneration();this.clearSaved();this.current=undefined;}
}
