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
 const ops:Cmd[]=[],imgs:Promise<ImageBitmap|undefined>[]=[],canvasRaw:(RawCanvas|null)[]=[];
 const recipes=new Map<number,{pieces:any[];l:number;t:number;w:number;h:number;bw:number;bh:number;smooth:boolean}>();
 let canvasBytes=0;
 const lane=g.__qaForcePendingGround?'pending':'warm';
 const regions=new WeakMap<object,number>(),gradients=new WeakMap<object,number>();
 let nextGrad=0;
 const add=(q:Cmd)=>{if(ops.length<96000)ops.push(q);else failed='command budget';};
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
  const n=imgs.length;size+=bytes;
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
  const recipe=g.__qaGroundNativeRecipes?.get(src);
  if(recipe)recipes.set(n,recipe);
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
 let result:T;
 g.__qaGroundRecipeCapture=true;
 try{result=paint(proxy);}finally{g.__qaGroundRecipeCapture=false;g.__qaGroundNativeRecipes=undefined;}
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
  let outbound:(ImageBitmap|null)[]=[];
  let worker:Worker|undefined;
  try{
   const images=await Promise.all(imgs);bitmaps=images.filter((s):s is ImageBitmap=>!!s);
   if(failed||bitmaps.length!==images.length)return {ok:false,error:failed||'missing bitmap',lane,capturedRecipes:recipes.size,ops:ops.length,images:images.length,size};
   const staging=document.createElement('canvas');staging.width=width;staging.height=height;
   const staged=staging.getContext('2d')!;
   const typed=canvasRaw.map((q,i)=>q?restoreCanvas(q):bitmaps[i]);
   replayCommands(staged,ops,typed);
   const typedMain=diff(source,staged.getImageData(0,0,width,height).data);
   // Keep clipped affine terrain triangles on the existing DOM destination.
   // A camera frame can offload its initial contiguous batch, without reordering a draw.
   const firstClip=ops.findIndex(r=>r[0]==='c'&&r[1]==='clip');
   let split=ops.length;
   if(firstClip>=0){
    split=-1;
    for(let i=firstClip-1;i>=0;i--)if(ops[i][0]==='c'&&ops[i][1]==='save'){split=i;break;}
    if(split<0)throw Error('clipped triangle missing save boundary');
    if(ops.slice(0,split).some(r=>r[0]==='c'&&!['setTransform','setLineDash','clearRect'].includes(r[1])))throw Error('native boundary is preceded by a path or state stack');
   }
   const segments:{from:number;to:number;draws:Cmd[];left:number;top:number;width:number;height:number}[]=[];
   if(lane==='pending'){
    let at=0,bytes=0;
    while(at<ops.length){
     if(ops[at][0]!=='i'||!recipes.has(ops[at][1])){at++;continue;}
     const from=at,draws:Cmd[]=[];
     let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity;
     while(at<ops.length&&ops[at][0]==='i'&&recipes.has(ops[at][1])){
      const row=ops[at++],q=row[2];
      if(q.length!==8||q[0]!==0||q[1]!==0||q[2]!==q[6]||q[3]!==q[7]||q.some((v:number)=>!Number.isSafeInteger(v)))throw Error('non-native geometry placement');
      l=Math.min(l,q[4]);t=Math.min(t,q[5]);r=Math.max(r,q[4]+q[6]);b=Math.max(b,q[5]+q[7]);
      draws.push(row);
     }
     const left=Math.max(0,l),top=Math.max(0,t),w=Math.min(width,r)-left,h=Math.min(height,b)-top;
     if(w<=0||h<=0)throw Error('empty segment');
     bytes+=w*h*4;
     if(segments.length>=48||bytes>100663296)throw Error('segment output budget');
     segments.push({from,to:at,draws,left,top,width:w,height:h});
    }
   }
   const segmentMode=segments.length>0;
   const prefixDraws=segmentMode?segments.reduce((n,x)=>n+x.draws.length,0):ops.slice(0,split).filter(r=>r[0]==='i').length;
   if(prefixDraws===0)throw Error('no work to offload');
   const required=new Set<number>((segmentMode?segments.flatMap(x=>x.draws):ops.slice(0,split)).filter(r=>r[0]==='i').map(r=>r[1]));
   // This prefix receives real submitted B2 pieces in place of their already-rendered bitmaps.
   const geometryInputs:{width:number;height:number;pixels:ArrayBuffer}[]=[],materials=new Map<HTMLCanvasElement,number>();
   let projectedFaces=0,geometryBytes=0,skippedBitmapBytes=0;
   const geometry=[...recipes].filter(([id])=>required.has(id)).map(([id,t])=>{
    const pieces=t.pieces.map(p=>{
     let k=materials.get(p.image);
     if(k===undefined){
      const c=p.image.getContext('2d');if(!c)throw Error('no original material');
      const {width,height}=p.image,pixels=c.getImageData(0,0,width,height).data.buffer as ArrayBuffer;
      k=geometryInputs.length;materials.set(p.image,k);geometryInputs.push({width,height,pixels});geometryBytes+=pixels.byteLength;
     }
     projectedFaces+=p.faces.length;
     return {image:k,faces:p.faces,edgeMask:p.edgeMask};
    });
    if(t.w*t.h<=0||t.w*t.h*4>12*1024*1024)throw Error('invalid original raster extent');
    skippedBitmapBytes+=bitmaps[id].width*bitmaps[id].height*4;
    return {id,pieces,l:t.l,t:t.t,w:t.w,h:t.h,bw:t.bw,bh:t.bh,smooth:t.smooth};
   });
   if(geometryBytes>4*1024*1024||projectedFaces>48000||geometry.length>64)throw Error('original geometry diagnostic budget');
   const geometryIds=new Set(geometry.map(x=>x.id));
   const tail=segmentMode||split<ops.length?canvasRaw.map((q,i)=>q?restoreCanvas(q,true):bitmaps[i]):[];
   // Original native ImageBitmaps can be closed after their original draw; keep the capture clone here.
   const rawPrefix=canvasRaw.map((q,i)=>required.has(i)?q:null);
   for(let i=0;i<bitmaps.length;i++)outbound.push(required.has(i)&&!rawPrefix[i]&&!geometryIds.has(i)?(segmentMode||split<ops.length?await createImageBitmap(bitmaps[i]):bitmaps[i]):null);
   worker=new Worker(new URL('./field-g02-replay.worker.ts',import.meta.url),{type:'module'});
   const benchmarkRows:{method:string;sample:number;roundtripMs:number;snapshotMs:number;geometryMs:number;compositeMs:number;tranfers:number;bytes:number}[]=[];
   if(g.__qaGroundTime&&segmentMode){
    const bench=(method:'atlas'|'direct')=>new Promise<any>((resolve,reject)=>{
     const raw=geometryInputs.map(q=>({...q,pixels:q.pixels.slice(0)}));
     const keys=Array(bitmaps.length).fill(null);
     const timeout=setTimeout(()=>reject(Error('warm worker timing timeout')),15000);
     worker!.onmessage=e=>{clearTimeout(timeout);resolve(e.data);};
     worker!.onerror=e=>{clearTimeout(timeout);reject(Error(e.message));};
     worker!.postMessage({width,height,ops:[],images:keys,canvasRaw:keys,split:0,geometry,geometryInputs:raw,segments,benchmark:method},raw.map(q=>q.pixels));
    });
    // Two unreported warm-ups, then six pairs in reverse-alternating order.
    for(let sample=-1;sample<6;sample++){
     const order:(('atlas'|'direct'))[]=sample%2===0?['atlas','direct']:['direct','atlas'];
     for(const method of order){
      const start=performance.now(),q=await bench(method),roundtripMs=performance.now()-start;
      if(!q.ok)throw Error(q.error);
      const bytes=q.atlas?.bytes??q.nativeBitmaps.reduce((n:number,x:any)=>n+x.bitmap.width*x.bitmap.height*4,0);
      q.atlas?.bitmap.close();
      q.nativeBitmaps?.forEach((x:any)=>x.bitmap.close());
      if(method==='atlas'&&!q.atlas)continue;
      if(sample>=0)benchmarkRows.push({method,sample,roundtripMs,snapshotMs:q.snapshotMs,geometryMs:q.geometryMs,compositeMs:q.paintMs,tranfers:q.snapshotCount,bytes});
     }
    }
   }
   const tag=performance.now();const ack=await new Promise<any>((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(Error('worker draw timeout')),15000);
    worker!.onmessage=e=>{clearTimeout(timeout);resolve(e.data);};
    worker!.onerror=e=>{clearTimeout(timeout);reject(Error(e.message));};
    worker!.postMessage({width,height,ops:ops.slice(0,split),images:outbound,canvasRaw:rawPrefix,split,geometry,geometryInputs,segments},[...geometryInputs.map(r=>r.pixels),...outbound.flatMap(i=>i?[i]:[]),...rawPrefix.flatMap(q=>q?[q.pixels]:[])]);
   });
   if(!ack.ok)return ack;
   const mixedCanvas=document.createElement('canvas');mixedCanvas.width=width;mixedCanvas.height=height;
   const mixed=mixedCanvas.getContext('2d')!;
   let nativeRasterChecks:{id:number;originalW:number;originalH:number;receivedW:number;receivedH:number;changed:number;alpha:number;max:number}[]=[];
   if(segmentMode&&ack.atlas){
    const atlas=ack.atlas as {width:number;height:number;bytes:number;slots:{id:number;x:number;y:number;w:number;h:number}[];bitmap:ImageBitmap};
    try{
     if(atlas.bitmap.width!==atlas.width||atlas.bitmap.height!==atlas.height||atlas.slots.length!==geometry.length)throw Error('incorrect GPU atlas output');
     const slots=new Map(atlas.slots.map(s=>[s.id,s]));
     const renderOps=ops.map(row=>{
      if(row[0]!=='i'||!geometryIds.has(row[1]))return row;
      const s=slots.get(row[1]),q=row[2].slice();
      if(!s||s.w!==q[2]||s.h!==q[3])throw Error('incorrect atlas region');
      q[0]+=s.x;q[1]+=s.y;
      return ['i',tail.length,q];
     });
     replayCommands(mixed,renderOps,[...tail,atlas.bitmap]);
    }finally{atlas.bitmap.close();}
   }else if(segmentMode){
    const output=ack.nativeBitmaps as {id:number;bitmap:ImageBitmap}[];
    try{
     if(output.length!==geometry.length)throw Error('ordered native bitmap length mismatch');
     const nativeTable=tail.slice(),seen=new Set<number>();
     const p=document.createElement('canvas'),q=p.getContext('2d')!;
     const differences=(before:Uint8ClampedArray,after:Uint8ClampedArray)=>{
      let changed=0,alpha=0,max=0;
      for(let i=0;i<before.length;i+=4){
       const d=Math.max(Math.abs(before[i]-after[i]),Math.abs(before[i+1]-after[i+1]),Math.abs(before[i+2]-after[i+2]),Math.abs(before[i+3]-after[i+3]));
       if(d){changed++;max=Math.max(max,d);}
       if(before[i+3]!==after[i+3])alpha++;
      }
      return {changed,alpha,max};
     };
     for(const {id,bitmap} of output){
      if(!geometryIds.has(id)||seen.has(id))throw Error('stale or extra geometry bitmap ID');
      seen.add(id);nativeTable[id]=bitmap;
      const recipe=geometry.find(x=>x.id===id)!;
      const pixels=(image:ImageBitmap)=>{
       p.width=recipe.w;p.height=recipe.h;q.drawImage(image,0,0,recipe.w,recipe.h,0,0,recipe.w,recipe.h);
       return q.getImageData(0,0,recipe.w,recipe.h).data;
      };
      if(bitmap.width!==recipe.bw||bitmap.height!==recipe.bh||bitmaps[id].width!==recipe.bw||bitmaps[id].height!==recipe.bh)throw Error('native GPU canvas dimensions changed');
      nativeRasterChecks.push({id,originalW:recipe.bw,originalH:recipe.bh,receivedW:bitmap.width,receivedH:bitmap.height,...differences(pixels(bitmaps[id]),pixels(bitmap))});
     }
     // Exactly the original image sources' positions and crop, no extra 2D color blend.
     replayCommands(mixed,ops,nativeTable);
    }finally{output.forEach(v=>v.bitmap.close());}
   }else{
    const output=ack.bitmap as ImageBitmap;
    try{
     mixed.drawImage(output,0,0);
     if(split<ops.length)replayCommands(mixed,[...ops.slice(0,split).filter(r=>r[0]==='s'||r[0]==='c'&&['setTransform','setLineDash'].includes(r[1])),...ops.slice(split)],tail);
    }finally{output.close();}
   }
   const hybrid=diff(source,mixed.getImageData(0,0,width,height).data);
   return {ok:true,...hybrid,lane,capturedRecipes:recipes.size,hybrid,split,prefixDraws,remainingOps:ops.length-split,
    originalTypeMirror,typedMain,ops:ops.length,images:images.length,size,
    canvasCount:canvasRaw.filter(Boolean).length,canvasBytes,width,height,workerTransfers:1,segments:segments.length,benchmarkRows,atlasUsed:!!ack.atlas,atlasBytes:ack.atlas?.bytes??0,resultBitmaps:segmentMode&&!ack.atlas?geometry.length:1,nativeRasterChecks,originalGroups:geometry.length,projectedFaces,geometryBytes,skippedBitmapBytes,workerGeometryMs:ack.geometryMs,replayRoundtripMs:performance.now()-tag,
    workerPaintMs:ack.paintMs,workerBitmapMs:ack.bitmapMs};

  }catch(e){return {ok:false,error:String(e),ops:ops.length};}
  finally{worker?.terminate();bitmaps.forEach(b=>b.close());outbound.forEach(b=>b?.close());}
 };
 return result;
}
