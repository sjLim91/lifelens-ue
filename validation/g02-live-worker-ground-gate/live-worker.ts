type Raw={width:number;height:number;rgba:ArrayBuffer};
type InPiece=Omit<QaDrawPiece,'image'|'world'>&{image:number;world?:Omit<QaWorldPiece,'key'>&{key:number}};
type Tape={pieces:InPiece[];l:number;t:number;w:number;h:number;smooth:boolean};
const scope=globalThis as unknown as {onmessage:(e:MessageEvent)=>void;postMessage:(v:any,t?:Transferable[])=>void};
let target:QaDryTriangleTarget|undefined;
const keys=new Map<number,object>();
scope.onmessage=async e=>{
 try{
  const {materials,tape,meta}=e.data as {materials:Raw[];tape:Tape;meta:unknown};
  const source=materials.map(r=>{
   const c=new OffscreenCanvas(r.width,r.height),ctx=c.getContext('2d');
   if(!ctx)throw Error('worker texture canvas');
   ctx.putImageData(new ImageData(new Uint8ClampedArray(r.rgba),r.width,r.height),0,0);
   return c;
  });
  target??=new QaDryTriangleTarget(8*1024*1024);
  const pieces=tape.pieces.map(p=>{
   let world:QaWorldPiece|undefined;
   if(p.world){
    const k=p.world.key;
    let key=keys.get(k);
    if(!key){key={};if(keys.size>=256)keys.delete(keys.keys().next().value!);keys.set(k,key);}
    world={...p.world,key};
   }
   return {...p,image:source[p.image],world};
  });
  if(!target.paint(pieces,tape.l,tape.t,tape.w,tape.h,tape.smooth,true))throw Error('worker live target');
  if(target.canvas.width*target.canvas.height*4>12*1024*1024)throw Error('worker backing over budget');
  let img=target.canvas.transferToImageBitmap();
  if(img.width!==tape.w||img.height!==tape.h){
   const old=img;
   try{img=await createImageBitmap(old,0,0,tape.w,tape.h);}
   finally{old.close();}
  }
  scope.postMessage({meta,bitmap:img},[img]);
 }catch(err){scope.postMessage({error:String(err)});}
};
export {};
