import fs from 'node:fs';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createFieldProjection} from './repo/web/src/render/field-projection';
import {createIsometricProjection} from './repo/web/src/render/isometric-projection';
import {createWorldProjector} from './repo/web/src/render/world-projection';
import {CameraGroundProjection} from './repo/web/src/render/camera-ground-projection';
import {createTerrainElevationSampler} from './repo/web/src/render/terrain-geometry';
import {WORLD_GRID_CONTRACT} from './repo/web/src/runtime/lifelens-contract';

const fixtures=JSON.parse(fs.readFileSync('results/g01-core-projection-input.json','utf8'));
const contract=WORLD_GRID_CONTRACT;
const viewports=[[360,800],[412,915],[915,412],[1440,900]];
const zooms=[.88,1.65,3.6];
const pans=[[0,0],[2.375,-3.125],[-1.5,4.625]];
const subdivisions=[0,4,8,12,16];
// No production import of this adapter. It only establishes shared input units.
function normalize(f:any,chunk:any,i:number,j:number){
 const u=i/16,v=j/16;
 const gridX=(chunk.x+u)*contract.gridCellsPerChunk;
 const gridY=(chunk.y+v)*contract.gridCellsPerChunk;
 return {gridX,gridY,
  localX:gridX/contract.gridCellsPerChunk-f.x-.5,
  localZ:gridY/contract.gridCellsPerChunk-f.y-.5,
  localWorldX:(gridX/contract.gridCellsPerChunk-f.x-.5)*contract.worldUnitsPerChunk,
  localWorldZ:(gridY/contract.gridCellsPerChunk-f.y-.5)*contract.worldUnitsPerChunk,
  elevation:chunk.elevationSamples[j*17+i],
 };
}
const summaries=[];
for(const f of fixtures){
 const input=JSON.stringify(f);
 const sample=createTerrainElevationSampler(f.terrain);
 const points=f.terrain.chunks.flatMap((q:any)=>subdivisions.flatMap(i=>subdivisions.map(j=>{
  const p=normalize(f,q,i,j);
  assert(Number.isFinite(p.elevation));
  assert(Math.abs(p.elevation-sample(q.x,q.y,i/16,j/16))<1e-12);
  return p;
 })));
 const roles=Object.fromEntries([...new Set(f.terrain.chunks.map((c:any)=>c.waterKind))].sort().map(k=>[String(k),f.terrain.chunks.filter((c:any)=>c.waterKind===k).length]));
 let fieldMax=0,regionMax=0,planeMax=0,zoomAnchorMax=0,legacyExpected=0;
 for(const [width,height] of viewports){
  for(const [panX,panZ] of pans){
   const neutral={width,height,extent:5,centerChunkX:f.x,centerChunkY:f.y,panX,panZ};
   for(const zoom of zooms){
    const field=createFieldProjection({...neutral,zoom});
    const region=createIsometricProjection({...neutral,zoom});
    const old=createWorldProjector({width,height,extent:5,zoom,angle:Math.PI/4});
    const camera=new THREE.PerspectiveCamera(38,width/height,.1,1500);
    camera.position.set(41+panX,150,83+panZ);
    camera.lookAt(panX,22,panZ);camera.updateMatrixWorld();camera.updateProjectionMatrix();
    const ray=new CameraGroundProjection();
    for(const p of points){
     for(const [name,P] of [['field',field],['region',region]] as const){
      const screen=P.project(p.localX,p.localZ,p.elevation);
      const grid=P.gridPoint(p.gridX,p.gridY,p.elevation);
      assert.deepEqual(screen,grid);
      const back=P.inverse(screen.x,screen.y,p.elevation);
      const error=Math.hypot(back.x-p.localWorldX,back.z-p.localWorldZ);
      if(name==='field')fieldMax=Math.max(fieldMax,error);else regionMax=Math.max(regionMax,error);
      const newZoom=zoom===3.6?1.65:3.6;
      // Compute the ground point under the same CSS pixel in the new zoom;
      // pan compensates by old anchor minus shifted anchor, in world units.
      const make=name==='field'?createFieldProjection:createIsometricProjection;
      const shifted=make({...neutral,zoom:newZoom}).inverse(screen.x,screen.y,p.elevation);
      const final=make({...neutral,zoom:newZoom,panX:panX+p.localWorldX-shifted.x,panZ:panZ+p.localWorldZ-shifted.z}).project(p.localX,p.localZ,p.elevation);
      zoomAnchorMax=Math.max(zoomAnchorMax,Math.hypot(final.x-screen.x,final.y-screen.y));
     }
     const oldPx=old.project(p.localX,p.localZ,p.elevation);
     assert(oldPx.every(Number.isFinite));
     legacyExpected++;
     // Ray inverse only on the plane at this known real height, not triangle picking.
     const y=p.elevation*contract.elevationScale;
     const ndc=new THREE.Vector3(p.localWorldX,y,p.localWorldZ).project(camera);
     const restore=ray.point(camera,ndc.x,ndc.y,y);
     assert(restore);
     planeMax=Math.max(planeMax,Math.hypot(restore.x-p.localWorldX,restore.z-p.localWorldZ));
    }
   }
  }
 }
 const all=points.length*viewports.length*zooms.length*pans.length;
 assert(fieldMax<1e-10&&regionMax<1e-10&&planeMax<1e-8&&zoomAnchorMax<1e-7);
 assert.equal(legacyExpected,all);
 assert.equal(JSON.stringify(f),input);
 summaries.push({seed:f.seed,center:[f.x,f.y],minute:f.minute,sha256:f.sha,chunks:f.terrain.chunks.length,roles,points:points.length,checksPerProjection:all,fieldMaxWorldError:fieldMax,regionMaxWorldError:regionMax,knownPlaneRayMaxWorldError:planeMax,zoomAnchorMaxCssPxError:zoomAnchorMax,legacyForwardOnly:legacyExpected});
}
const run={productCommit:process.env.PRODUCT_COMMIT,coreCommit:fixtures[0].coreCommit,contract,viewports,zooms,pans,subdivisions,summaries};
fs.writeFileSync('results/g01-current-coordinate-comparison.json',JSON.stringify(run,null,2)+'\n');
console.log(JSON.stringify(run));
