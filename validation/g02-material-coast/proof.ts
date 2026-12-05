import {FieldG02WorkerQueue,type FieldRasterRequest} from './render/field-g02-worker-queue';
const sleep=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));
(globalThis as any).__qaMaterialWorkerProof=async(retiring:boolean)=>{
 const q=new FieldG02WorkerQueue(0);
 const old=JSON.stringify(["-36:-31",57,58,0,0,16,0,0,16,0,0,16,16]);
 const current=JSON.stringify(["-36:-31",136,58,0,0,16,0,0,16,0,0,16,16]);
 const otherMesh=JSON.stringify(["-36:-31",57,59,0,0,16,0,0,16,0,0,16,16]);
 const otherBounds=JSON.stringify(["-36:-31",57,58,0,0,16,0,0,16,0,0,12,16]);
 const otherChunk=JSON.stringify(["-35:-31",57,58,0,0,16,0,0,16,0,0,16,16]);
 const draw=(r:ReturnType<FieldG02WorkerQueue['take']>)=>{
  if(!r?.bitmap)throw Error('real worker bitmap missing');
  const c=new OffscreenCanvas(16,16),ctx=c.getContext('2d',{willReadFrequently:true})!;
  ctx.drawImage(r.bitmap,0,0);
  const px=Array.from(ctx.getImageData(4,4,1,1).data);
  r.bitmap.close();
  return px;
 };
 const stats=()=>{const s=q.stats();return {ready:s.qaReadyKeys,bytes:s.readyBytes,failed:s.failed,busy:s.busy,pending:s.pending};};
 const offer=(key:string,rgb:number[],width:number)=>{
  const rgba=[...rgb,255], data=new Uint8ClampedArray([...rgba,...rgba,...rgba,...rgba]);
  q.offer(key,width,16,():FieldRasterRequest=>({w:width,h:16,originX:0,originY:0,textureW:2,textureH:2,texture:data,bitmap:true,
    faces:new Float64Array([0,0,16,0,0,16,0,0,1,0,0,1, 16,0,16,16,0,16,1,0,1,1,0,1])}));
 };
 try{
  q.setFrame('same-view',{}); 
  const cases:[[string,number[],number],[string,number[],number],[string,number[],number],[string,number[],number],[string,number[],number]]=[
   [old,[150,26,22],16],[current,[21,148,45],16],[otherMesh,[20,32,180],16],[otherBounds,[171,139,34],12],[otherChunk,[100,50,140],16]];
  // Five actual worker requests completed in the same generation. Do not consume until they are all visible in queue stats.
  for(const [key,color,w] of cases){
   offer(key,color,w);
   for(let i=0;i<130&&!q.stats().qaReadyKeys.includes(key);i++)await sleep(15);
   if(!q.stats().qaReadyKeys.includes(key))throw Error('worker did not stage '+key);
  }
  const before=stats();
  const replacement=draw(q.take(current));
  q.retireOtherMaterialQa(current);
  const after=stats();
  const controls=[draw(q.take(otherMesh)),draw(q.take(otherBounds)),draw(q.take(otherChunk))];
  const last=retiring?null:draw(q.take(old));
  return {before,after,replacement,controls,last,final:stats(),keys:{old,current,otherMesh,otherBounds,otherChunk}};
 }finally{q.dispose();}
};