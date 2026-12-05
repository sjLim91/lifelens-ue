import {replayCommands,restoreCanvas,type RawCanvas} from './field-g02-replay-shared';
const scope=globalThis as unknown as {onmessage:(e:MessageEvent)=>void;postMessage:(v:any,t?:Transferable[])=>void};
// QA only: isolate image type, backing surface and transfer exactness without changing the live canvas.
scope.onmessage=(e)=>{
 const {width,height,ops,images,canvasRaw}=e.data as {width:number;height:number;ops:any[][];images:ImageBitmap[];canvasRaw:(RawCanvas|null)[]};
 const owned:ImageBitmap[]=[];
 try{
  const sources=canvasRaw.map((q,i)=>q?restoreCanvas(q):images[i]);
  const draw=(inputs:CanvasImageSource[],readOften=false)=>{
   const bg=new OffscreenCanvas(width,height),ctx=bg.getContext('2d',{willReadFrequently:readOften});
   if(!ctx)throw Error('no worker canvas2d');
   const t=performance.now();replayCommands(ctx,ops,inputs);
   return {bg,ctx,paintMs:performance.now()-t};
  };
  const snap=(c:OffscreenCanvas)=>{const bitmap=c.transferToImageBitmap();owned.push(bitmap);return bitmap;};
  const {bg,paintMs}=draw(sources);
  const b=performance.now(),bitmap=snap(bg),bitmapMs=performance.now()-b;
  const alternates:Record<string,ImageBitmap>={};
  let raw:ArrayBuffer|undefined;
  if(canvasRaw.some(Boolean)){
   // This readback is a diagnostic only. Do not add it to the production hot path.
   raw=draw(sources).ctx.getImageData(0,0,width,height).data.buffer as ArrayBuffer;
   alternates.bitmapInputs=snap(draw(images).bg);
   alternates.softwareSurface=snap(draw(sources,true).bg);
   alternates.softwareBitmapInputs=snap(draw(images,true).bg);
  }
  scope.postMessage({ok:true,paintMs,bitmapMs,bitmap,alternates,raw},raw?[...owned,raw]:owned);
 }catch(err){owned.forEach(i=>i.close());scope.postMessage({ok:false,error:String(err)});}
 finally{images.forEach(i=>i.close());}
};
export {};
