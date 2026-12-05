 private async qaWorkerB2Proof(tapes:{pieces:QaDrawPiece[];l:number;t:number;w:number;h:number;smooth:boolean}[]){
  if(!tapes?.length)return {ok:false,error:'empty real draw tape'};
  const target=new QaDryTriangleTarget(24*1024*1024,true);
  const srcs=new Map<HTMLCanvasElement,number>(),raw:{w:number;h:number;rgba:ArrayBuffer}[]=[];
  const ref:{digest:string;covered:number}[]=[];
  let worker:Worker|undefined,sourceBytes=0,faces=0;
  const digest=async(a:Uint8Array)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',a.buffer as ArrayBuffer))).map(v=>v.toString(16).padStart(2,'0')).join('');
  try{
   const packed=tapes.map(t=>{
    const pieces=t.pieces.map(p=>{
     let image=srcs.get(p.image);
     if(image===undefined){
      const ctx=p.image.getContext('2d');
      if(!ctx)throw Error('source lacks 2D context');
      const w=p.image.width,h=p.image.height,rgba=ctx.getImageData(0,0,w,h).data.buffer as ArrayBuffer;
      image=raw.length;srcs.set(p.image,image);raw.push({w,h,rgba});sourceBytes+=rgba.byteLength;
     }
     faces+=p.faces.length;
     return {...p,image};
    });
    return {...t,pieces};
   });
   if(sourceBytes>8*1024*1024||faces>24000)throw Error('worker tape cap');
   const raw2D=async(bitmap:ImageBitmap,w:number,h:number)=>{
    const c=document.createElement('canvas');c.width=w;c.height=h;
    const g=c.getContext('2d')!;
    g.drawImage(bitmap,0,0,w,h,0,0,w,h);
    const p=g.getImageData(0,0,w,h).data;
    let covered=0;for(let i=3;i<p.length;i+=4)if(p[i])covered++;
    return {covered,digest:await digest(new Uint8Array(p.buffer))};
   };
   for(const t of tapes){
    if(!target.paint(t.pieces,t.l,t.t,t.w,t.h,t.smooth,false)||!(target.canvas instanceof OffscreenCanvas))
     throw Error('main B2 reference unavailable');
    const bitmap=target.canvas.transferToImageBitmap();
    try{ref.push(await raw2D(bitmap,t.w,t.h));}finally{bitmap.close();}
   }
   worker=new Worker(new URL('./field-g02-b2-qa.worker.ts',import.meta.url),{type:'module'});
   const call=(data:any,trans:Transferable[]=[])=>new Promise<any>((res,rej)=>{
    const timeout=setTimeout(()=>rej(Error('worker bitmap timeout')),15000);
    worker!.onmessage=e=>{clearTimeout(timeout);if(e.data.ok)res(e.data);else rej(Error(e.data.error));};
    worker!.onerror=e=>{clearTimeout(timeout);rej(Error(e.message));};
    worker!.postMessage(data,trans);
   });
   await call({init:true,raw},raw.map(p=>p.rgba));
   const rows=[];
   let bitmapSize=[0,0];
   for(let i=0;i<packed.length;i++){
    const t=packed[i],out=await call({tape:t,meta:{pos:i}}),bitmap=out.bitmap as ImageBitmap;
    try{
     if(out.meta.pos!==i)throw Error('worker metadata mismatch');
     bitmapSize=[bitmap.width,bitmap.height];
     const r=await raw2D(bitmap,t.w,t.h);
     rows.push({match:r.digest===ref[i].digest,refCovered:ref[i].covered,workerCovered:r.covered,bitmapBytes:bitmap.width*bitmap.height*4});
    }finally{bitmap.close();}
   }
   const owned:any[]=[];
   const q=qaFrameQueue({send:r=>owned.push(r),softDeadline:20000,maxOutput:12*1024*1024});
   const spec=(key:string)=>({key,width:bitmapSize[0],height:bitmapSize[1],materialVersion:1,geometryVersion:1,payload:null,payloadBytes:16});
   const A=spec('camera-a'),B=spec('camera-b');
   q.request(A,performance.now());const serving=call({tape:packed[0],meta:owned[0]});
   q.request(B,performance.now());const Aready=await serving;
   q.receive({...Aready.meta,bitmap:Aready.bitmap},performance.now());
   const lateClosed=Aready.bitmap.width===0&&q.get(B)===null;
   const Bready=await call({tape:packed[1],meta:owned[1]});
   q.receive({...Bready.meta,bitmap:Bready.bitmap},performance.now());
   const guard=lateClosed&&q.get(A)===null&&q.get(B)===Bready.bitmap;
   q.close();
   return {ok:true,rows,ownership:{guard,lateClosed,acceptedClosed:Bready.bitmap.width===0,...q.stats()},sourceBytes,faces,sources:raw.length};
  }catch(err){return {ok:false,error:String(err)};}
  finally{worker?.terminate();target.dispose();}
 }
