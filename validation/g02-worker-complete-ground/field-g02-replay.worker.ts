import {planGroundAtlas} from './atlas-layout.mjs';
import {QaDryTriangleTarget} from './field-g02-b2-shared-qa';
import {replayCommands,restoreCanvas,type RawCanvas} from './field-g02-replay-shared';
const scope=globalThis as unknown as {onmessage:(e:MessageEvent)=>void;postMessage:(v:any,t?:Transferable[])=>void};
let retainedTarget:QaDryTriangleTarget|undefined;
scope.onmessage=(e)=>{
 const {width,height,ops,images,canvasRaw,split,geometry,geometryInputs,segments,benchmark}=e.data as {
  width:number;height:number;ops:any[][];images:(ImageBitmap|null)[];canvasRaw:(RawCanvas|null)[];split:number;
  geometry:{id:number;pieces:{image:number;faces:any[];edgeMask:number}[];l:number;t:number;w:number;h:number;bw:number;bh:number;smooth:boolean}[];
  geometryInputs:RawCanvas[];
  segments:{draws:any[][];left:number;top:number;width:number;height:number}[];
  benchmark?:'atlas'|'direct';
 };
 let bitmap:ImageBitmap|undefined;
 let target:QaDryTriangleTarget|undefined;
 const internal:ImageBitmap[]=[];
 let transferred=false;
 let atlasTexture:WebGLTexture|null=null,atlasFramebuffer:WebGLFramebuffer|null=null;
 try{
  const bg=new OffscreenCanvas(width,height),ctx=bg.getContext('2d');
  if(!ctx||(!benchmark&&(split<=0||split>ops.length)))throw Error('invalid worker layer or ordered boundary');
  const buffer=canvasRaw.map((q,i)=>q?restoreCanvas(q):images[i]!) as CanvasImageSource[];
  const materials=geometryInputs.map(r=>restoreCanvas(r) as OffscreenCanvas);
  const startGeometry=performance.now();
  if(geometry.length)target=benchmark?(retainedTarget??=new QaDryTriangleTarget(12*1024*1024)):new QaDryTriangleTarget(12*1024*1024);
  let snapshotMs=0,snapshotCount=0;
  const gl=target?.gl;
  const plan=benchmark!=='direct'&&segments.length&&gl?planGroundAtlas(geometry.map(({id,w,h})=>({id,w,h})),{maxSide:Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),4096),maxBytes:32*1024*1024}):null;
  const slots=new Map(plan?.slots.map(v=>[v.id,v]));
  if(plan&&gl){
   atlasTexture=gl.createTexture();
   if(!atlasTexture)throw Error('missing atlas texture');
   gl.bindTexture(gl.TEXTURE_2D,atlasTexture);
   gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,plan.width,plan.height);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
   gl.bindTexture(gl.TEXTURE_2D,null);
   if(gl.getError()!==gl.NO_ERROR)throw Error('GPU atlas allocation failed');
  }
  for(const recipe of geometry){
   const {id,pieces,l,t,w,h,bw,bh,smooth}=recipe;
   if(!target||bw<w||bh<h||bw*bh*4>12582912)throw Error('invalid original GPU target bounds');
   if(target.canvas.width!==bw)target.canvas.width=bw;
   if(target.canvas.height!==bh)target.canvas.height=bh;
   if(!target?.paint(pieces.map(p=>({...p,image:materials[p.image]})),l,t,w,h,smooth,false))throw Error('worker original B2 geometry failed');
   if(plan&&gl&&atlasTexture){
    const slot=slots.get(id);
    if(!slot)throw Error('missing atlas slot');
    gl.bindTexture(gl.TEXTURE_2D,atlasTexture);
    // WebGL origin is bottom-left; the original browser crop is top-left.
    gl.copyTexSubImage2D(gl.TEXTURE_2D,0,slot.x,plan.height-slot.y-h,0,target.canvas.height-h,w,h);
    gl.bindTexture(gl.TEXTURE_2D,null);
    if(gl.getError()!==gl.NO_ERROR)throw Error('GPU region copy failed');
   }else{
    const p=performance.now(),rendered=target.canvas.transferToImageBitmap();
    snapshotMs+=performance.now()-p;snapshotCount++;
    internal.push(rendered);buffer[id]=rendered;
   }
  }
  const geometryMs=performance.now()-startGeometry;
  const t=performance.now();
  if(plan&&gl&&atlasTexture&&target){
   target.canvas.width=plan.width;target.canvas.height=plan.height;
   atlasFramebuffer=gl.createFramebuffer();
   if(!atlasFramebuffer)throw Error('no atlas framebuffer');
   gl.bindFramebuffer(gl.READ_FRAMEBUFFER,atlasFramebuffer);
   gl.framebufferTexture2D(gl.READ_FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,atlasTexture,0);
   if(gl.checkFramebufferStatus(gl.READ_FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('invalid atlas framebuffer');
   gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,null);
   gl.disable(gl.SCISSOR_TEST);
   gl.blitFramebuffer(0,0,plan.width,plan.height,0,0,plan.width,plan.height,gl.COLOR_BUFFER_BIT,gl.NEAREST);
   gl.bindFramebuffer(gl.READ_FRAMEBUFFER,null);
   if(gl.getError()!==gl.NO_ERROR)throw Error('GPU atlas present failed');
   const p=performance.now();
   bitmap=target.canvas.transferToImageBitmap();
   scope.postMessage({ok:true,geometryMs,paintMs:p-t,bitmapMs:performance.now()-p,snapshotMs:performance.now()-p,snapshotCount:1,atlas:{...plan,bitmap}},[bitmap]);
   return;
  }
  if(segments.length){
   const nativeBitmaps=geometry.map(({id})=>({id,bitmap:buffer[id] as ImageBitmap}));
   const bytes=nativeBitmaps.reduce((n,b)=>n+b.bitmap.width*b.bitmap.height*4,0);
   if(bytes>100663296||nativeBitmaps.length>48)throw Error('native output budget');
   scope.postMessage({ok:true,geometryMs,paintMs:performance.now()-t,bitmapMs:null,snapshotMs,snapshotCount,nativeBitmaps},internal);
   transferred=true;
   return;
  }
  replayCommands(ctx,ops.slice(0,split),buffer);
  const paintMs=performance.now()-t,b=performance.now();
  bitmap=bg.transferToImageBitmap();
  scope.postMessage({ok:true,paintMs,geometryMs,bitmapMs:performance.now()-b,bitmap},[bitmap]);
 }catch(err){bitmap?.close();scope.postMessage({ok:false,error:String(err)});}
 finally{images.forEach(i=>i?.close());if(!transferred)internal.forEach(i=>i.close());if(atlasFramebuffer)target?.gl.deleteFramebuffer(atlasFramebuffer);if(atlasTexture)target?.gl.deleteTexture(atlasTexture);if(!benchmark)target?.dispose();}
};
export {};
