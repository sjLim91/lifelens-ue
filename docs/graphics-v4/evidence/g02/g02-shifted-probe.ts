import fs from 'node:fs';
import assert from 'node:assert/strict';
import { adaptiveMesh } from './g02-adaptive-mesh.mjs';
import { createIsometricProjection } from './repo/web/src/render/isometric-projection';
const inputs=JSON.parse(fs.readFileSync('results/g02-shifted-fixture-local.json','utf8'));
const digest=(m:any, x:number,y:number)=>JSON.stringify(m.faces.filter(f=>f.chunk.x===x&&f.chunk.y===y).map(f=>f.t));
const rows=[];
for(const f of inputs){
 const a=adaptiveMesh(f.terrain.chunks,.0015);
 for(const [axis,other,deltaX,deltaY] of [['east',f.terrainEast,1,0],['south',f.terrainSouth,0,1]]){
   assert(other.available&&other.worldSeed===f.terrain.worldSeed);
   const b=adaptiveMesh(other.chunks,.0015), keys=new Set(other.chunks.map(c=>c.x+':'+c.y));
   const overlap=f.terrain.chunks.filter(c=>keys.has(c.x+':'+c.y));
   assert.equal(overlap.length,20);
   let samples=0,exactHeight=0,maxCoordinatePx=0,faces=0;
   for(const c of overlap){
     const second=other.chunks.find(v=>v.x===c.x&&v.y===c.y);
     assert.deepEqual(second,c);
     const one=digest(a,c.x,c.y),two=digest(b,c.x,c.y);
     assert.equal(one,two);
     faces+=JSON.parse(one).length;
     for(let v=0;v<=16;v++)for(let u=0;u<=16;u++){
       const x=c.x*16+u,y=c.y*16+v,h=a.read(x,y),j=b.read(x,y);
       assert.notEqual(h,null);
       assert.equal(h,j);
       samples++;
       if(h===c.elevationSamples[v*17+u])exactHeight++;
       for(const [width,height,zoom] of [[360,800,.85],[412,915,3.2],[915,412,1.7],[1440,900,3.2]]){
         const original=createIsometricProjection({width,height,extent:5,zoom,centerChunkX:f.x,centerChunkY:f.y});
         const rebased=createIsometricProjection({width,height,extent:5,zoom,centerChunkX:f.x+deltaX,centerChunkY:f.y+deltaY,panX:-8*deltaX,panZ:-8*deltaY});
         const pa=original.project(x/16-f.x-.5,y/16-f.y-.5,h);
         const pb=rebased.project(x/16-f.x-deltaX-.5,y/16-f.y-deltaY-.5,j);
         maxCoordinatePx=Math.max(maxCoordinatePx,Math.hypot(pa.x-pb.x,pa.y-pb.y));
       }
     }
   }
   assert(maxCoordinatePx<1e-8);
   rows.push({seed:f.seed,core:f.coreCommit,sha:f.sha,axis,overlap:overlap.length,added:other.chunks.length-overlap.length,faces,samples,exactHeight,maxCoordinatePx});
 }
}
fs.writeFileSync('results/g02-shifted-local.json',JSON.stringify({rows},null,2)+'\n');console.log(rows);
