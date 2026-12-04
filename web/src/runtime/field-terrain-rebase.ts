import type {HumanTracesWindowPayload,TerrainWindow} from './core-types';
type WindowQuery=(x:number,y:number,r:number)=>TerrainWindow;
type TracesQuery=(x:number,y:number,r:number)=>HumanTracesWindowPayload;

const shapeKeys=new Set(['available','centerChunkX','centerChunkY','radiusChunks','worldSeed','chunks','humanTraces','wildlife']);
const key=(x:number,y:number)=>x+':'+y;
function contains(x:number,y:number,cx:number,cy:number,r:number):boolean{
 return Number.isSafeInteger(x)&&Number.isSafeInteger(y)&&Math.abs(x-cx)<=r&&Math.abs(y-cy)<=r;
}

/** Returns null when the certified rectangular same-snapshot contract is absent.
 * Keeps the existing full Core path for unknown shape, radius or any missing row. */
export function readAdjacentFieldTerrain(prior:TerrainWindow,x:number,y:number,r:number,seed:string,
  read:WindowQuery,traces:TracesQuery):TerrainWindow|null{
 if(prior.available!==true||!seed||prior.worldSeed!==seed||prior.radiusChunks!==r||
   !Number.isInteger(r)||r<8||r>16||![x,y,prior.centerChunkX,prior.centerChunkY].every(Number.isSafeInteger)||
   !Array.isArray(prior.chunks)||prior.chunks.length!==(2*r+1)**2||Object.keys(prior).some(k=>!shapeKeys.has(k)))return null;
 const dx=x-prior.centerChunkX,dy=y-prior.centerChunkY;
 if((!dx&&!dy)||Math.abs(dx)>1||Math.abs(dy)>1)return null;
 const next=new Map<string,TerrainWindow['chunks'][number]>();
 const seen=new Set<string>();
 for(const chunk of prior.chunks){
   const k=key(chunk.x,chunk.y);
   if(seen.has(k)||!contains(chunk.x,chunk.y,prior.centerChunkX,prior.centerChunkY,r))return null;
   seen.add(k);
   if(contains(chunk.x,chunk.y,x,y,r))next.set(k,chunk);
 }
 let calls=0;
 for(let j=y-r;j<=y+r;j++)for(let i=x-r;i<=x+r;i++){
   if(next.has(key(i,j)))continue;
   if(++calls>24)return null;
   const sx=i+(dy!==0?1:0),sy=j+(dx!==0&&dy===0?1:0),part=read(sx,sy,1);
   if(part.available!==true||part.worldSeed!==seed||part.centerChunkX!==sx||part.centerChunkY!==sy||
     part.radiusChunks!==1||!Array.isArray(part.chunks)||part.chunks.length!==9||Object.keys(part).some(k=>!shapeKeys.has(k)))return null;
   const subset=new Set<string>();
   for(const c of part.chunks){
     const k=key(c.x,c.y);
     if(subset.has(k)||!contains(c.x,c.y,sx,sy,1))return null;
     subset.add(k);
     if(contains(c.x,c.y,x,y,r)&&!next.has(k))next.set(k,c);
   }
 }
 if(!calls||next.size!==(2*r+1)**2)return null;
 const dynamic=traces(x,y,r);
 if(dynamic.available!==true||dynamic.centerChunkX!==x||dynamic.centerChunkY!==y||
   dynamic.radiusChunks!==r||!dynamic.humanTraces||!dynamic.wildlife)return null;
 return {available:true,centerChunkX:x,centerChunkY:y,radiusChunks:r,worldSeed:seed,
   chunks:[...next.values()].sort((a,b)=>a.y-b.y||a.x-b.x),
   humanTraces:dynamic.humanTraces,wildlife:dynamic.wildlife};
}
