type Raw={w:number;h:number;rgba:ArrayBuffer};
type InPiece=Omit<QaDrawPiece,'image'>&{image:number};
type Tape={pieces:InPiece[];l:number;t:number;w:number;h:number;smooth:boolean};
const scope=globalThis as unknown as {onmessage:(e:MessageEvent)=>void;postMessage:(v:any)=>void};
scope.onmessage=async e=>{
 const {raw,packed}=e.data as {raw:Raw[];packed:Tape[]};
 let target:QaDryTriangleTarget|undefined;
 try{
  const mats=raw.map(r=>{
   const c=new OffscreenCanvas(r.w,r.h),g=c.getContext('2d');
   if(!g)throw Error('worker source canvas');
   g.putImageData(new ImageData(new Uint8ClampedArray(r.rgba),r.w,r.h),0,0);return c;
  });
  target=new QaDryTriangleTarget(24*1024*1024,true);
  const rows=[];
  for(const t of packed){
   if(!target.paint(t.pieces.map(p=>({...p,image:mats[p.image]})),t.l,t.t,t.w,t.h,t.smooth,true))throw Error('worker B2 render');
   const g=target.gl,p=new Uint8Array(t.w*t.h*4);
   g.readPixels(0,target.canvas.height-t.h,t.w,t.h,g.RGBA,g.UNSIGNED_BYTE,p);
   if(g.getError()!==g.NO_ERROR)throw Error('worker B2 GL read');
   let covered=0;for(let i=3;i<p.length;i+=4)if(p[i])covered++;
   const b=await crypto.subtle.digest('SHA-256',p.buffer as ArrayBuffer);
   rows.push({covered,digest:Array.from(new Uint8Array(b)).map(v=>v.toString(16).padStart(2,'0')).join('')});
  }
  scope.postMessage({ok:true,rows});
 }catch(err){scope.postMessage({ok:false,error:String(err)});}
 finally{target?.dispose();}
};
export {};
