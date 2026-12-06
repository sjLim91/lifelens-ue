import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
const api=await import(pathToFileURL(join(process.cwd(),'repo/web/src/render/field-g02-raster.worker.ts')));
let seed=213;
const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
let px=0;
function job(id,w,h,n,k,count,align=true){
 const originX=-(id%very)+((id%19===0)?-.125:0),originY=-9;
 const storage=new Uint8ClampedArray(n*k*4+(align?0:1));
 const tex=storage.subarray(align?0:1);
 for(let i=0;i<tex.length;i++)tex[i]=Math.floor(rng()*256);
 const faces=new Float64Array(12*count);
 for(let p=0;p<faces.length;p+=12){
  const col=(p/12)%18,row=Math.floor(p/12/18);
  const sx=originX+(col/18)*w+(rng()-.5)*18,sy=originY+(row/18)*h+(rng()-.5)*18;
  const tw=w*.14*rng(),th=h*.14*rng();
  faces.set([sx,sy,sx+tw,sy+(rng()-.5)*th,sx+(rng()-.5)*tw,sy+th,
   (col%16)/16,(row%16)/16,rng(),rng(),rng(),rng()],p);
 }
 return {id,w,h,textureW:n,textureH:k,originX,originY,texture:tex,faces};
}
const very=13;
for(let i=0;i<540;i++){
 const w=8+Math.floor(rng()*258),h=9+Math.floor(rng()*220);
 const j=job(i,w,h,2+Math.floor(rng()*80),2+Math.floor(rng()*43),44+i%96,i%11!==0);
 const a=api.qaRasterReference(j);
 for(const packed of [false,true]){
  const t=new Uint8ClampedArray(w*h*4+(i%11===1?1:0)).fill(231).subarray(i%11===1?1:0);
  assert.equal(api.qaRasterWords(j,t,packed),t);
  assert.deepEqual(t,a,`RGBA difference in job ${i} with packed=${packed}`);
 }
 px+=w*h;
}
console.log('G02_WET_WORDS_EXACT '+JSON.stringify({jobs:540,pixels:px}));
const large=Array.from({length:18},(_,i)=>job(i+1,500+i*14,240+17*i,80,80,395));
const buffers=large.map(j=>new Uint8ClampedArray(j.w*j.h*4));
const f={scalar:api.qaRasterScalar,texel:(j,t)=>api.qaRasterWords(j,t),rgba:(j,t)=>api.qaRasterWords(j,t,true)};
for(let i=0;i<8;i++)for(const name of Object.keys(f))for(let j=0;j<large.length;j++)f[name](large[j],buffers[j]);
const results={scalar:[],texel:[],rgba:[]};
for(let run=0;run<9;run++){
 const order=run%3===0?['texel','rgba','scalar']:run%3===1?['scalar','texel','rgba']:['rgba','scalar','texel'];
 for(const name of order){
   const start=performance.now();for(let j=0;j<large.length;j++)f[name](large[j],buffers[j]);
   results[name].push(performance.now()-start);
 }
}
console.log('G02_WET_WORDS_LOCAL '+JSON.stringify(Object.fromEntries(Object.entries(results).map(([k,v])=>[k,v.sort((a,b)=>a-b)[4]]))));
