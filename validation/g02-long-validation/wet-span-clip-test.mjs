import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
const {qaRasterScalar:r}=await import(pathToFileURL(join(process.cwd(),'repo/web/src/render/field-g02-raster.worker.ts')));
let seed=8418;
const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const n=32,k=29,texture=Uint8ClampedArray.from({length:n*k*4},()=>rnd()*255);
let pixels=0;
const tape=[];
for(let i=0;i<450;i++){
 const w=i<10?4200:27+Math.floor(rnd()*207),h=i<10?8:12+Math.floor(rnd()*116),originX=(i%3===0?.25:0)-30,originY=(i%7===0?.125:0)-27;
 const faces=Float64Array.from({length:12*(9+i%9)},(_,j)=>j%12>=6?rnd()*1.4-.2:j%2===1?(rnd()*1.5-.3)*h:(rnd()*1.5-.3)*w);
 if(i%8===0)faces.set([0,0,w,w/9,w/2,w/18+.00000003]);
 if(i%11===0)faces.set([0,0,w,0,0,h]);
 if(i%13===0)faces.set([0,0,w,0,w,h],12);
 const job={id:i,w,h,originX,originY,textureW:n,textureH:k,faces,texture};
 const target=new Uint8ClampedArray(w*h*4).fill(187);
 assert.deepEqual(r(job,target,true),r(job),`exact clipped rows ${i}`);
 pixels+=w*h;
 if(i>380)tape.push([job,target]);
}
const tries={};
for(const b of [true,false,false,true,true,false,false,true]){
 const start=performance.now();
 for(let rep=0;rep<2;rep++)for(const [job,target] of tape)r(job,target,b);
 (tries[b]??=[]).push(Math.round((performance.now()-start)*10)/10);
}
console.log('G02_WET_SPAN_EXACT '+JSON.stringify({jobs:450,pixels,scalarMs:tries.false,clipMs:tries.true}));
