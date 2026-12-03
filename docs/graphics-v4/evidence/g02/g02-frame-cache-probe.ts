import {createGeometry,createTextureCache} from './g02-integrated-renderer';
import {createTerrainFrameCache} from './g02-frame-cache';
const eq=(a:Uint8ClampedArray,b:Uint8ClampedArray)=>a.every((v,i)=>b[i]===v);
const check=(p:unknown,label:string)=>{if(!p)throw Error(label);};
const q=(a:number[],t:number)=>[...a].sort((x,y)=>x-y)[Math.ceil(a.length*t)-1];
(globalThis as any).probe=async()=>{
 const inputs=await fetch('./fixture.json').then(r=>r.json()),rows=[];
 for(const f of inputs){
  const textureCache=createTextureCache(),fc=createTerrainFrameCache();
  const shrink=(s:any)=>({...s,radiusChunks:2,chunks:s.chunks.filter(c=>Math.abs(c.x-s.centerChunkX)<=2&&Math.abs(c.y-s.centerChunkY)<=2)});
  const geo=createGeometry(f.seed,shrink(f.terrain),f.terrain,textureCache);
  const moved=createGeometry(f.seed,shrink(f.terrainEast),f.terrainEast,textureCache);
  const original={width:412,height:915,zoom:1.5,panX:0,panZ:0,worldRevision:'initial'};
  const cases=[original,{...original,panX:.35,panZ:-.2},{...original,zoom:3.2},{...original,width:915,height:412},{...original,worldRevision:'east'}];
  const timings=[],hot=[];
  for(const p of cases){
   const dst=document.createElement('canvas'), ref=document.createElement('canvas');
   for(const c of [dst,ref]){c.width=p.width;c.height=p.height;}
   const target=dst.getContext('2d',{willReadFrequently:true})!,reference=ref.getContext('2d',{willReadFrequently:true})!;
   const source=p.worldRevision==='east'?moved:geo;
   const view=source.makeView(p.width,p.height,p.zoom,p.panX,p.panZ);
   view.rasterFast(reference);
   let t=performance.now();
   fc.draw(target,p,()=>view);target.getImageData(0,0,1,1);
   timings.push(performance.now()-t);
   const bytes=reference.getImageData(0,0,p.width,p.height).data;
   check(eq(bytes,target.getImageData(0,0,p.width,p.height).data),'cold full surface changed');
   for(let i=0;i<12;i++){
    t=performance.now();fc.draw(target,p,()=>{throw Error('cache missed identical pose');});target.getImageData(0,0,1,1);hot.push(performance.now()-t);
   }
   check(eq(bytes,target.getImageData(0,0,p.width,p.height).data),'hot full surface changed');
  }
  const stats=fc.stats();check(stats.draws===5&&stats.hit===60&&stats.invalidated===4,'invalidations');
  fc.dispose();textureCache.dispose();check(!fc.stats().active&&!textureCache.stats().size,'dispose resource bookkeeping');
  rows.push({seed:f.seed,poses:cases,stats,coldP95:q(timings,.95),hotP95:q(hot,.95),hotMax:Math.max(...hot),allBytesEqual:true});
 }
 return {rows};
};
