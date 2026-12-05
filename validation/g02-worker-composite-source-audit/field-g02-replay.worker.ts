import {replayCommands} from './field-g02-replay-shared';
const scope=globalThis as unknown as {onmessage:(e:MessageEvent)=>void;postMessage:(v:any,t?:Transferable[])=>void};
scope.onmessage=(e)=>{
 const {width,height,ops,images}=e.data as {width:number;height:number;ops:any[][];images:ImageBitmap[]};
 try{
  const bg=new OffscreenCanvas(width,height),ctx=bg.getContext('2d');
  if(!ctx)throw Error('no worker canvas2d');
  const t=performance.now();replayCommands(ctx,ops,images);
  const paintMs=performance.now()-t,buffer=ctx.getImageData(0,0,width,height).data.buffer;
  scope.postMessage({ok:true,paintMs,buffer},[buffer]);
 }catch(err){scope.postMessage({ok:false,error:String(err)});}
 finally{images.forEach(i=>i.close());}
};
export {};
