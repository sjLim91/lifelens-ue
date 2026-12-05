import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const bundle=JSON.parse(await fs.readFile('results/volume-layout.json','utf8'));
const k=(x,y)=>x+':'+y;
const result=[];
for(const shot of bundle.viewports){
 const {width:w,height:h,faces,materials}=shot.faceOrder;
 assert(w>200&&h>200&&faces.length>100);
 const byChunk=new Map(materials.map(([x,y,water,footprint,linear])=>[k(x,y),water==='None'&&!footprint&&!linear]));
 const n=w*h,paintY=new Float64Array(n).fill(-Infinity),maxY=new Float64Array(n).fill(-Infinity);
 const sampleCount=new Uint16Array(n),wet=new Uint8Array(n);
 let rearFaces=0,wetFaces=0;
 for(const [x,y,ax,ay,au,av,bx,by,bu,bv,cx,cy,cu,cv] of faces){
  const ux=bx-ax,uy=by-ay,vx=cx-ax,vy=cy-ay;
  const area=ux*vy-uy*vx;if(Math.abs(area)<1e-8)continue;
  if(area<0)rearFaces++;
  const protectedWater=byChunk.get(k(x,y))!==true;if(protectedWater)wetFaces++;
  const left=Math.max(0,Math.ceil(Math.min(ax,bx,cx)-.5)),right=Math.min(w-1,Math.floor(Math.max(ax,bx,cx)-.5));
  const top=Math.max(0,Math.ceil(Math.min(ay,by,cy)-.5)),bottom=Math.min(h-1,Math.floor(Math.max(ay,by,cy)-.5));
  for(let sy=top;sy<=bottom;sy++)for(let sx=left;sx<=right;sx++){
   const dx=sx+.5-ax,dy=sy+.5-ay;
   const b=(dx*vy-dy*vx)/area,c=(ux*dy-uy*dx)/area,a=1-b-c;
   if(Math.min(a,b,c)<-1e-8)continue;
   const i=sy*w+sx,gy=y-.5+a*av+b*bv+c*cv;
   sampleCount[i]++;paintY[i]=gy;if(gy>maxY[i])maxY[i]=gy;
   if(protectedWater)wet[i]=1;
  }
 }
 let covered=0,dry=0,ambiguousDry=0,differentDry=0,wetCovered=0,maxGapCells=0;
 const diff=new Uint8Array(n),reg=new Uint8Array(n*3);
 for(let i=0;i<n;i++){
  if(!sampleCount[i])continue;
  covered++;const gap=(maxY[i]-paintY[i])*32;
  if(wet[i]){wetCovered++;reg[i*3+2]=140;continue;}
  dry++;if(sampleCount[i]>1)ambiguousDry++;
  if(gap>.25){
   diff[i]=1;differentDry++;maxGapCells=Math.max(gap,maxGapCells);
   reg[i*3]=255;reg[i*3+1]=Math.min(255,80+Math.round(gap*50));reg[i*3+2]=165;
  }else if(sampleCount[i]>1)reg[i*3+1]=105;
 }
 let islands=0,largest=0;
 for(let i=0;i<n;i++){
  if(!diff[i])continue;diff[i]=0;islands++;
  const stack=[i];let count=0;
  while(stack.length){
   const p=stack.pop();count++;
   for(const q of [p%w?p-1:-1,p%w<w-1?p+1:-1,p-w,p+w]){
    if(q<0||q>=n||!diff[q])continue;diff[q]=0;stack.push(q);
   }
  }
  largest=Math.max(largest,count);
 }
 const filename='depth-'+shot.viewport[0]+'-'+shot.testZoom+'.ppm';
 await fs.writeFile('results/'+filename,Buffer.concat([Buffer.from('P6\n'+w+' '+h+'\n255\n'),reg]));
 result.push({viewport:shot.viewport,zoom:shot.testZoom,buffer:[w,h],faceCount:faces.length,rearFaces,wetFaces,covered,dry,
  ambiguousDry,differentDry,wetCovered,islands,largest,maxGapCells,core:shot.core,minute:shot.minute,filename});
 delete shot.faceOrder;
}
await fs.writeFile('results/depth-readout.json',JSON.stringify({source:bundle.source,criterion:'stock reverse-pick order vs highest interpolated world-Y at affine oblique view; dry gap >0.25 grid cell; wet excluded',views:result},null,2));
await fs.writeFile('results/volume-layout.json',JSON.stringify(bundle,null,2));
console.log(JSON.stringify(result));
