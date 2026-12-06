import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
const api=await import(pathToFileURL(join(process.cwd(),'repo/web/src/render/field-g02-raster.worker.ts')));
let s=971;
const rng=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);
let count=0,clipped=0,guarded=0;
for(let z=0;z<360;z++){
 const w=4+Math.floor(rng()*66),h=5+Math.floor(rng()*71),n=2+Math.floor(rng()*29),k=2+Math.floor(rng()*23);
 const originX=(z%5===4?.25:0)-21,originY=(z%5===1?.125:0)-8;
 const texture=Uint8ClampedArray.from({length:n*k*4},()=>Math.floor(rng()*256));
 const faces=Float64Array.from({length:12*Math.floor(8+rng()*25)},(_,i)=>{
  if(i%12>=6)return rng()*2-.5;
  if(z%24===0)return i%4===0?NaN:0;
  return (i%2?h:w)*1.5*rng()-16;
 });
 const job={id:z,w,h,originX,originY,textureW:n,textureH:k,texture,faces};
 assert.deepEqual(api.qaRasterScalar(job),api.qaRasterReference(job),String(z));
 const x=z%Math.max(1,w-1),y=(z*3)%Math.max(1,h-1);
 const clip={x,y,w:Math.max(1,(w-x)>>1),h:Math.max(1,(h-y)>>1)};
 if(!Number.isInteger(originX)||!Number.isInteger(originY)){assert.throws(()=>api.qaRasterScalar(job,clip),/crop origin/);guarded++;count+=w*h;continue;}
 const base=api.qaRasterReference(job),got=api.qaRasterScalar(job,clip);clipped++;
 for(let i=0;i<clip.h;i++){
  const at=((y+i)*w+x)*4;
  assert.deepEqual(got.subarray(i*clip.w*4,(i+1)*clip.w*4),base.subarray(at,at+clip.w*4),'crop '+z);
 }
 count+=w*h;
}
assert.throws(()=>api.qaRasterScalar({w:0}),/invalid field raster input/);
console.log('G02_VISIBLE_WET_EXACT '+JSON.stringify({jobs:360,pixels:count,clipped,guarded}));
