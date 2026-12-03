// Presentation only. A job contains projected triangles and RGBA texture, never simulation or saves.
type Job={id:number;w:number;h:number;originX:number;originY:number;textureW:number;textureH:number;faces:Float64Array;texture:Uint8ClampedArray;bitmap?:boolean};
const clamp=(v:number,a:number,b:number)=>Math.min(b,Math.max(a,v));
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
export function rasterizeGround(job:Job){
 const {w,h,originX,originY,textureW:n,textureH:k,faces,texture}=job;
 if(!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||w<=0||h<=0||w*h>2*1024*1024||n<2||k<2||
   ![originX,originY].every(Number.isFinite)||texture.length!==n*k*4||faces.length%12)throw Error('invalid field raster input');
 const out=new Uint8ClampedArray(w*h*4);
 for(let p=0;p<faces.length;p+=12){
  const ax=faces[p],ay=faces[p+1],bx=faces[p+2],by=faces[p+3],cx=faces[p+4],cy=faces[p+5];
  const A=faces.subarray(p+6,p+8),B=faces.subarray(p+8,p+10),C=faces.subarray(p+10,p+12);
  const area=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
  if(!Number.isFinite(area)||Math.abs(area)<1e-5)continue;
  const l=Math.max(originX,Math.ceil(Math.min(ax,bx,cx)-.5)),r=Math.min(originX+w-1,Math.floor(Math.max(ax,bx,cx)-.5));
  const top=Math.max(originY,Math.ceil(Math.min(ay,by,cy)-.5)),bot=Math.min(originY+h-1,Math.floor(Math.max(ay,by,cy)-.5));
  const du=(by-cy)/area,dv=(cy-ay)/area;
  for(let y=top;y<=bot;y++){
   const x0=l+.5,y0=y+.5;
   let u=((bx-x0)*(cy-y0)-(by-y0)*(cx-x0))/area,v=((x0-ax)*(cy-ay)-(y0-ay)*(cx-ax))/area;
   for(let x=l;x<=r;x++,u+=du,v+=dv){
    const ww=1-u-v;if(u< -1e-8||v< -1e-8||ww< -1e-8)continue;
    const TU=clamp((A[0]*u+B[0]*v+C[0]*ww)*n-.5,0,n-1),TV=clamp((A[1]*u+B[1]*v+C[1]*ww)*k-.5,0,k-1);
    const tx=Math.min(n-2,Math.floor(TU)),ty=Math.min(k-2,Math.floor(TV)),fx=TU-tx,fy=TV-ty;
    const input=(ty*n+tx)*4,output=((y-originY)*w+x-originX)*4;
    for(let c=0;c<3;c++)out[output+c]=mix(mix(texture[input+c],texture[input+c+4],fx),
      mix(texture[input+c+n*4],texture[input+c+n*4+4],fx),fy);
    out[output+3]=255;
   }
  }
 }
 return out;
}
const worker=globalThis as typeof globalThis&{postMessage?:(x:unknown,t?:Transferable[])=>void};
if(typeof document==='undefined'&&typeof worker.postMessage==='function'){
 worker.addEventListener('message',(e:MessageEvent<Job>)=>{
  try{
    const start=performance.now(),rgba=rasterizeGround(e.data);
    if(e.data.bitmap&&typeof OffscreenCanvas==='function'){
      const off=new OffscreenCanvas(e.data.w,e.data.h),g=off.getContext('2d');
      if(g){
       const data=g.createImageData(e.data.w,e.data.h);data.data.set(rgba);g.putImageData(data,0,0);
       const bitmap=off.transferToImageBitmap();
       worker.postMessage?.({id:e.data.id,ms:performance.now()-start,bitmap},[bitmap]);
       return;
      }
    }
    worker.postMessage?.({id:e.data.id,ms:performance.now()-start,rgba},[rgba.buffer]);
  }catch(error){worker.postMessage?.({id:e.data.id,error:error instanceof Error?error.message:String(error)});}
 });
}
