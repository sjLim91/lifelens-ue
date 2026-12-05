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
   for(const t of tapes){
    if(!target.paint(t.pieces,t.l,t.t,t.w,t.h,t.smooth,false))throw Error('main B2 reference');
    const g=target.gl,p=new Uint8Array(t.w*t.h*4);
    g.readPixels(0,target.canvas.height-t.h,t.w,t.h,g.RGBA,g.UNSIGNED_BYTE,p);
    if(g.getError()!==g.NO_ERROR)throw Error('main B2 GL read');
    let covered=0;for(let i=3;i<p.length;i+=4)if(p[i])covered++;
    ref.push({covered,digest:await digest(p)});
   }
   worker=new Worker(new URL('./field-g02-b2-qa.worker.ts',import.meta.url),{type:'module'});
   const reply=await new Promise<any>((res,rej)=>{
    const timeout=setTimeout(()=>rej(Error('B2 replay timeout')),15000);
    worker!.onmessage=e=>{clearTimeout(timeout);res(e.data);};
    worker!.onerror=e=>{clearTimeout(timeout);rej(Error(e.message));};
    worker!.postMessage({raw,packed},raw.map(p=>p.rgba));
   });
   if(!reply.ok)return reply;
   return {ok:true,rows:ref.map((r,i)=>({match:r.digest===reply.rows[i]?.digest,refCovered:r.covered,
     workerCovered:reply.rows[i]?.covered})),sourceBytes,faces,sources:raw.length};
  }catch(err){return {ok:false,error:String(err)};}
  finally{worker?.terminate();target.dispose();}
 }
