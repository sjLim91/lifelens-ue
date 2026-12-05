import {replayCommands,restoreCanvas,type RawCanvas} from './field-g02-replay-shared';
const scope=globalThis as unknown as {onmessage:(e:MessageEvent)=>void;postMessage:(v:any,t?:Transferable[])=>void};
scope.onmessage=(e)=>{
 const {width,height,ops,images,canvasRaw,tiles}=e.data as {width:number;height:number;ops:any[][];images:ImageBitmap[];canvasRaw:(RawCanvas|null)[];tiles:RawCanvas[]};
 try{
  const bg=new OffscreenCanvas(width,height),ctx=bg.getContext('2d');
  if(!ctx)throw Error('no worker canvas2d');
  const t=performance.now();replayCommands(ctx,ops,canvasRaw.map((q,i)=>q?restoreCanvas(q):images[i]),tiles.map(q=>restoreCanvas(q)));
  const paintMs=performance.now()-t,buffer=ctx.getImageData(0,0,width,height).data.buffer;
  scope.postMessage({ok:true,paintMs,buffer},[buffer]);
 }catch(err){scope.postMessage({ok:false,error:String(err)});}
 finally{images.forEach(i=>i.close());}
};
export {};
