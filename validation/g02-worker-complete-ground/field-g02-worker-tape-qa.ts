import {replayCommands,restoreCanvas,type RawCanvas} from './field-g02-replay-shared';
// QA only, explicit still frame request. No runtime order, rendering, or hit map changes.
type Cmd=any[];
const setters=['direction','fillStyle','filter','font','fontKerning','globalAlpha','globalCompositeOperation',
 'imageSmoothingEnabled','imageSmoothingQuality','letterSpacing','lineCap','lineDashOffset','lineJoin','lineWidth','miterLimit',
 'shadowBlur','shadowColor','shadowOffsetX','shadowOffsetY','strokeStyle','textAlign','textBaseline','wordSpacing'];
const commands=new Set(['arc','arcTo','beginPath','bezierCurveTo','clearRect','clip','closePath',
 'ellipse','fill','fillRect','fillText','lineTo','moveTo','quadraticCurveTo','rect','resetTransform','restore',
 'rotate','roundRect','save','scale','setLineDash','setTransform','stroke','strokeRect','strokeText','transform','translate']);
const getters=new Set(['getContextAttributes','getImageData','getLineDash','getTransform','isContextLost',
 'isPointInPath','isPointInStroke','measureText']);
export function qaCaptureFieldWorld<T>(ctx:CanvasRenderingContext2D,paint:(q:CanvasRenderingContext2D)=>T):T{
 const g=globalThis as any;
 if(!g.__qaCaptureWorld)return paint(ctx);
 g.__qaCaptureWorld=false;
 let failed='',size=0;
 const width=ctx.canvas.width,height=ctx.canvas.height;
 const originalMirror=document.createElement('canvas');originalMirror.width=width;originalMirror.height=height;
 const mirror=originalMirror.getContext('2d') as CanvasRenderingContext2D;
 const gradMirror=new WeakMap<object,CanvasGradient>();
 const ops:Cmd[]=[],imgs:Promise<ImageBitmap|undefined>[]=[],input:CanvasImageSource[]=[],canvasRaw:(RawCanvas|null)[]=[];
 let canvasBytes=0;
 const regions=new WeakMap<object,number>(),gradients=new WeakMap<object,number>();
 let nextGrad=0;
 const add=(q:Cmd)=>{if(ops.length<16000)ops.push(q);else failed='command budget';};
 const args=(a:any[])=>{
  if(a.some(i=>typeof i==='object'&&i!==null&&!Array.isArray(i)))failed='non-primitive path argument';
  return a;
 };
 const set=(k:string,v:any)=>{
  const id=v&&typeof v==='object'?gradients.get(v):undefined;
  if(v&&typeof v==='object'&&id===undefined){failed='unsupported paint object '+k;return;}
  add(['s',k,id===undefined?v:['gradient',id]]);
 };
 const alloc=(src:CanvasImageSource)=>{
  const fixed=!(src instanceof HTMLCanvasElement)||((globalThis as any).__qaWorkerImmutable?.has(src)??false);
  if(fixed&&regions.has(src))return regions.get(src)!;
  const dim=src instanceof HTMLImageElement?[src.naturalWidth,src.naturalHeight]:
   [Number((src as any).width),Number((src as any).height)];
  const bytes=dim[0]*dim[1]*4;
  if(!(bytes>0)||size+bytes>96*1024*1024||imgs.length>=180){failed='source budget or dimension';return -1;}
  const n=imgs.length;size+=bytes;input.push(src);
  let raw:RawCanvas|null=null;
  if(src instanceof HTMLCanvasElement){
   const c=src.getContext('2d');
   if(c){
    const pixels=c.getImageData(0,0,src.width,src.height).data;
    raw={width:src.width,height:src.height,pixels:pixels.buffer as ArrayBuffer};
    canvasBytes+=raw.pixels.byteLength;
    if(canvasBytes+size>96*1024*1024)failed='combined source budget';
   }
  }
  canvasRaw.push(raw);
  if(fixed)regions.set(src,n);
  imgs.push(createImageBitmap(src).catch(e=>{failed=String(e);return undefined;}));
  return n;
 };
 for(const k of setters)if(k in ctx){const value=(ctx as any)[k];set(k,value);(mirror as any)[k]=value;}
 const m=ctx.getTransform();mirror.setTransform(m);mirror.setLineDash(ctx.getLineDash());add(['c','setTransform',[m.a,m.b,m.c,m.d,m.e,m.f]]);add(['c','setLineDash',[ctx.getLineDash()]]);
 const proxy=new Proxy(ctx,{
  get(c,property){
   const k=String(property),v=(c as any)[k];
   if(typeof v!=='function')return v;
   return (...a:any[])=>{
    if(k==='createLinearGradient'||k==='createRadialGradient'||k==='createConicGradient'){
     const gd=v.apply(c,a) as CanvasGradient,id=nextGrad++,original=gd.addColorStop.bind(gd);
     const other=(mirror as any)[k](...a) as CanvasGradient;
     gradMirror.set(gd,other);gradients.set(gd,id);add(['g',id,k,args(a)]);
     gd.addColorStop=(off,col)=>{original(off,col);other.addColorStop(off,col);add(['z',id,off,col]);};
     return gd;
    }
    if(k==='drawImage'){
     if(a[0]===ctx.canvas)failed='self source not supported';
     (mirror as any)[k](...a);
     const id=alloc(a[0]);
     if(id>=0)add(['i',id,args(a.slice(1))]);
    }else if(commands.has(k)){(mirror as any)[k](...a);add(['c',k,args(a)]);}
    else if(!getters.has(k))failed='unknown draw command '+k;
    return v.apply(c,a);
   };
  },
  set(c,k,v){(c as any)[k]=v;if(setters.includes(String(k))){const q=(c as any)[k];set(String(k),q);(mirror as any)[k]=q&&typeof q==='object'?gradMirror.get(q):q;}else failed='unknown draw state '+String(k);return true;}
 });
 const result=paint(proxy);
 const source=ctx.getImageData(0,0,width,height).data,originalComp=mirror.getImageData(0,0,width,height).data;
 const diff=(source:Uint8ClampedArray,dest:Uint8ClampedArray)=>{
  const first:number[][]=[];
  let changed=0,alpha=0,covered=0,max=0;
  for(let i=0;i<source.length;i+=4){
   if(source[i+3])covered++;
   if(source[i+3]!==dest[i+3])alpha++;
   let d=0;for(let j=0;j<4;j++)d=Math.max(d,Math.abs(source[i+j]-dest[i+j]));
   if(d){changed++;max=Math.max(max,d);if(first.length<8)first.push([(i/4)%width,Math.floor(i/4/width),d]);}
  }
  return {changed,alpha,covered,max,first};
 };
 const originalTypeMirror=diff(source,originalComp);
 g.__qaFieldWorkerReplay=async()=>{
  let bitmaps:ImageBitmap[]=[];
  let worker:Worker|undefined;
  try{
   const images=await Promise.all(imgs);bitmaps=images.filter((s):s is ImageBitmap=>!!s);
   if(failed||bitmaps.length!==images.length)return {ok:false,error:failed||'missing bitmap',ops:ops.length,images:images.length,size};
   const staging=document.createElement('canvas');staging.width=width;staging.height=height;
   const staged=staging.getContext('2d')!;
   replayCommands(staged,ops,bitmaps);
   const stagedPixels=staged.getImageData(0,0,width,height).data;
   const snapshotMain=diff(source,stagedPixels);
   const typed=canvasRaw.map((q,i)=>q?restoreCanvas(q):bitmaps[i]);
   const canvasOnly=canvasRaw.map((q,i)=>q?restoreCanvas(q,true):input[i]);
   staging.width=width;staging.height=height;
   replayCommands(staged,ops,canvasOnly);
   const restoredCanvasOriginalImages=diff(source,staged.getImageData(0,0,width,height).data);
   staging.width=width;staging.height=height;
   replayCommands(staged,ops,typed);
   const typedMainPixels=staged.getImageData(0,0,width,height).data;
   const typedMain=diff(source,typedMainPixels);
   const offscreen=new OffscreenCanvas(width,height),offCtx=offscreen.getContext('2d')!;
   replayCommands(offCtx,ops,typed);
   const offscreenMain=diff(source,offCtx.getImageData(0,0,width,height).data);
   let prefixDiagnostic:Record<string,unknown>|null=null;
   if(typedMain.changed===0&&offscreenMain.changed>0){
    // A full-frame oracle at checkpoints. First divergent bracket is diagnostic, not
    // a claim of globally monotone compositing: many intermediate pixels are later overwritten.
    const dom=document.createElement('canvas'),off=new OffscreenCanvas(width,height);
    const d=dom.getContext('2d')!,o=off.getContext('2d')!;
    const checked=new Map<number,ReturnType<typeof diff>>();
    const compare=(end:number)=>{
     const existing=checked.get(end);if(existing)return existing;
     dom.width=width;dom.height=height;off.width=width;off.height=height;
     const prefix=ops.slice(0,end);
     replayCommands(d,prefix,typed);replayCommands(o,prefix,typed);
     const r=diff(d.getImageData(0,0,width,height).data,o.getImageData(0,0,width,height).data);
     checked.set(end,r);return r;
    };
    let low=0,high=ops.length;
    for(let end=1;end<=ops.length;end+=Math.max(1,Math.floor(ops.length/16))){
     if(compare(end).changed>0){high=end;break;}low=end;
    }
    while(high-low>1){const mid=Math.floor((low+high)/2);if(compare(mid).changed>0)high=mid;else low=mid;}
    const summarize=(q:Cmd,index:number)=>{
     const src=q[0]==='i'?typed[q[1]]:null;
     return {at:index,op:q,source:src?{kind:src.constructor.name,width:(src as any).width,height:(src as any).height,rawCanvas:!!canvasRaw[q[1]]}:null};
    };
    // Compare the linked representation offscreen, independent of worker messaging.
    const placeholder=document.createElement('canvas');placeholder.width=width;placeholder.height=height;
    const linked=placeholder.transferControlToOffscreen(),linkContext=linked.getContext('2d')!;
    replayCommands(linkContext,ops,typed);
    prefixDiagnostic={low,high,before:compare(low),after:compare(high),checks:checked.size,
      priorState:ops.slice(0,high).map((r,i)=>({r,i})).filter(({r})=>r[0]==='s'||r[0]==='c'&&['clip','scale','setTransform','translate','rotate','transform','save','restore'].includes(r[1])).slice(-16),
      neighborhood:ops.slice(Math.max(0,high-5),high+3).map((q,i)=>summarize(q,Math.max(0,high-5)+i)),
      linkedOffscreen:diff(source,linkContext.getImageData(0,0,width,height).data)};
   }
   const offscreenImage=offscreen.transferToImageBitmap();
   staging.width=width;staged.drawImage(offscreenImage,0,0);offscreenImage.close();
   const offscreenMainTransferred=diff(source,staged.getImageData(0,0,width,height).data);
   worker=new Worker(new URL('./field-g02-replay.worker.ts',import.meta.url),{type:'module'});
   const tag=performance.now();const ack=await new Promise<any>((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(Error('worker draw timeout')),15000);
    worker!.onmessage=e=>{clearTimeout(timeout);resolve(e.data);};
    worker!.onerror=e=>{clearTimeout(timeout);reject(Error(e.message));};
    worker!.postMessage({width,height,ops,images:bitmaps,canvasRaw},[...bitmaps,...canvasRaw.flatMap(q=>q?[q.pixels]:[])]);
   });
   if(!ack.ok)return ack;
   const out=ack.bitmap as ImageBitmap;
   const proofCanvas=document.createElement('canvas');proofCanvas.width=width;proofCanvas.height=height;
   const proof=proofCanvas.getContext('2d')!;
   let dest:Uint8ClampedArray;
   try{proof.drawImage(out,0,0);dest=proof.getImageData(0,0,width,height).data;}
   finally{out.close();}
   const alternates:Record<string,ReturnType<typeof diff>>={};
   for(const [name,bitmap] of Object.entries(ack.alternates) as [string,ImageBitmap][]){
    try{proofCanvas.width=width;proof.drawImage(bitmap,0,0);alternates[name]=diff(source,proof.getImageData(0,0,width,height).data);}
    finally{bitmap.close();}
   }
   const workerReadback=ack.raw?diff(source,new Uint8ClampedArray(ack.raw)):null;
   return {ok:true,...diff(source,dest),offscreenMain,offscreenMainTransferred,prefixDiagnostic,workerReadback,alternates,originalTypeMirror,snapshotMain,restoredCanvasOriginalImages,typedMain,workerVsTypedMain:diff(typedMainPixels,dest),ops:ops.length,images:images.length,size,canvasCount:canvasRaw.filter(Boolean).length,canvasBytes,width,height,
      workerPaintMs:ack.paintMs,workerBitmapMs:ack.bitmapMs,workerTransfers:1,replayRoundtripMs:performance.now()-tag};
  }catch(e){return {ok:false,error:String(e),ops:ops.length};}
  finally{worker?.terminate();bitmaps.forEach(b=>b.close());}
 };
 return result;
}
