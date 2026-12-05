import {QaDryTriangleTarget} from './field-g02-b2-shared-qa';
import {replayCommands,restoreCanvas,type RawCanvas} from './field-g02-replay-shared';
const scope=globalThis as unknown as {onmessage:(e:MessageEvent)=>void;postMessage:(v:any,t?:Transferable[])=>void};
scope.onmessage=(e)=>{
 const {width,height,ops,images,canvasRaw,split,geometry,geometryInputs,segments}=e.data as {
  width:number;height:number;ops:any[][];images:(ImageBitmap|null)[];canvasRaw:(RawCanvas|null)[];split:number;
  geometry:{id:number;pieces:{image:number;faces:any[];edgeMask:number}[];l:number;t:number;w:number;h:number;bw:number;bh:number;smooth:boolean}[];
  geometryInputs:RawCanvas[];
  segments:{draws:any[][];left:number;top:number;width:number;height:number}[];
 };
 let bitmap:ImageBitmap|undefined;
 let target:QaDryTriangleTarget|undefined;
 const internal:ImageBitmap[]=[];
 let transferred=false;
 try{
  const bg=new OffscreenCanvas(width,height),ctx=bg.getContext('2d');
  if(!ctx||split<=0||split>ops.length)throw Error('invalid worker layer or ordered boundary');
  const buffer=canvasRaw.map((q,i)=>q?restoreCanvas(q):images[i]!) as CanvasImageSource[];
  const materials=geometryInputs.map(r=>restoreCanvas(r) as OffscreenCanvas);
  const startGeometry=performance.now();
  if(geometry.length)target=new QaDryTriangleTarget(12*1024*1024);
  for(const recipe of geometry){
   const {id,pieces,l,t,w,h,bw,bh,smooth}=recipe;
   if(!target||bw<w||bh<h||bw*bh*4>12582912)throw Error('invalid original GPU target bounds');
   if(target.canvas.width!==bw)target.canvas.width=bw;
   if(target.canvas.height!==bh)target.canvas.height=bh;
   if(!target?.paint(pieces.map(p=>({...p,image:materials[p.image]})),l,t,w,h,smooth,false))throw Error('worker original B2 geometry failed');
   const rendered=target.canvas.transferToImageBitmap();internal.push(rendered);buffer[id]=rendered;
  }
  const geometryMs=performance.now()-startGeometry;
  const t=performance.now();
  if(segments.length){
   const nativeBitmaps=geometry.map(({id})=>({id,bitmap:buffer[id] as ImageBitmap}));
   const bytes=nativeBitmaps.reduce((n,b)=>n+b.bitmap.width*b.bitmap.height*4,0);
   if(bytes>100663296||nativeBitmaps.length>48)throw Error('native output budget');
   scope.postMessage({ok:true,geometryMs,paintMs:performance.now()-t,bitmapMs:null,nativeBitmaps},internal);
   transferred=true;
   return;
  }
  replayCommands(ctx,ops.slice(0,split),buffer);
  const paintMs=performance.now()-t,b=performance.now();
  bitmap=bg.transferToImageBitmap();
  scope.postMessage({ok:true,paintMs,geometryMs,bitmapMs:performance.now()-b,bitmap},[bitmap]);
 }catch(err){bitmap?.close();scope.postMessage({ok:false,error:String(err)});}
 finally{images.forEach(i=>i?.close());if(!transferred)internal.forEach(i=>i.close());target?.dispose();}
};
export {};
