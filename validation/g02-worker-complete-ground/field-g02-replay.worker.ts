import {replayCommands,restoreCanvas,type RawCanvas} from './field-g02-replay-shared';
const scope=globalThis as unknown as {onmessage:(e:MessageEvent)=>void;postMessage:(v:any,t?:Transferable[])=>void};
scope.onmessage=(e)=>{
 const {width,height,ops,images,canvasRaw,split}=e.data as {width:number;height:number;ops:any[][];images:(ImageBitmap|null)[];canvasRaw:(RawCanvas|null)[];split:number};
 let bitmap:ImageBitmap|undefined;
 try{
  const bg=new OffscreenCanvas(width,height),ctx=bg.getContext('2d');
  if(!ctx||split<=0||split>ops.length)throw Error('invalid worker layer or ordered boundary');
  const t=performance.now();replayCommands(ctx,ops.slice(0,split),canvasRaw.map((q,i)=>q?restoreCanvas(q):images[i]!));
  const paintMs=performance.now()-t,b=performance.now();
  bitmap=bg.transferToImageBitmap();
  scope.postMessage({ok:true,paintMs,bitmapMs:performance.now()-b,bitmap},[bitmap]);
 }catch(err){bitmap?.close();scope.postMessage({ok:false,error:String(err)});}
 finally{images.forEach(i=>i?.close());}
};
export {};
