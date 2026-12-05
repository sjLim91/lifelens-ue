type Raw={w:number;h:number;rgba:ArrayBuffer};
type InPiece=Omit<QaDrawPiece,'image'>&{image:number};
type Tape={pieces:InPiece[];l:number;t:number;w:number;h:number;smooth:boolean};
const scope=globalThis as unknown as {onmessage:(e:MessageEvent)=>void;postMessage:(v:any,t?:Transferable[])=>void};
let target:QaDryTriangleTarget|undefined,mats:OffscreenCanvas[]=[];
scope.onmessage=e=>{
 try{
  if(e.data.init===true){
   if(target)throw Error('worker initialized twice');
   mats=(e.data.raw as Raw[]).map(r=>{
    const c=new OffscreenCanvas(r.w,r.h),g=c.getContext('2d');if(!g)throw Error('worker texture canvas');
    g.putImageData(new ImageData(new Uint8ClampedArray(r.rgba),r.w,r.h),0,0);return c;
   });
   target=new QaDryTriangleTarget(24*1024*1024);
   scope.postMessage({ok:true,initialized:true});return;
  }
  if(!target)throw Error('worker not initialized');
  const {tape:t,meta}=e.data as {tape:Tape;meta:unknown};
  if(!target.paint(t.pieces.map(p=>({...p,image:mats[p.image]})),t.l,t.t,t.w,t.h,t.smooth,true))throw Error('worker B2 render');
  if(target.canvas.width*target.canvas.height*4>12*1024*1024)throw Error('worker backing cap');
  const bitmap=target.canvas.transferToImageBitmap();
  scope.postMessage({ok:true,meta,bitmap},[bitmap]);
 }catch(err){scope.postMessage({ok:false,error:String(err)});}
};
export {};
