const scope=globalThis as unknown as {onmessage:(e:MessageEvent)=>void;postMessage:(v:any,t?:Transferable[])=>void};
scope.onmessage=(e)=>{
 const {width,height,ops,images}=e.data as {width:number;height:number;ops:any[][];images:ImageBitmap[]};
 try{
  const bg=new OffscreenCanvas(width,height),ctx=bg.getContext('2d');
  if(!ctx)throw Error('no worker canvas2d');
  const gradients=new Map<number,CanvasGradient>(),c=ctx as any,t=performance.now();
  for(const r of ops){
   switch(r[0]){
    case 's': c[r[1]]=Array.isArray(r[2])?gradients.get(r[2][1]):r[2];break;
    case 'c': c[r[1]](...r[2]);break;
    case 'i': c.drawImage(images[r[1]],...r[2]);break;
    case 'g': gradients.set(r[1],c[r[2]](...r[3]));break;
    case 'z': gradients.get(r[1])!.addColorStop(r[2],r[3]);break;
    default: throw Error('unknown replay command '+r[0]);
   }
  }
  const paintMs=performance.now()-t,buffer=ctx.getImageData(0,0,width,height).data.buffer;
  scope.postMessage({ok:true,paintMs,buffer},[buffer]);
 }catch(err){scope.postMessage({ok:false,error:String(err)});}
 finally{images.forEach(i=>i.close());}
};
export {};
