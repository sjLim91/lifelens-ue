// G01 격리용: 그리기와 좌표 읽기가 같은 공유 삼각형을 소비합니다.
import { createFieldSurfaceMesh } from './field-surface-mesh.mjs';
import { createIsometricProjection } from './isometric-projection';
export function buildG01TriangleView(scene,{width,height}){
  if(!scene.available||!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)return null;
  const {originChunkX,originChunkY,worldUnitsPerChunk}=scene.coordinate;
  const chunks=scene.terrain.chunks.filter(c=>c.elevationSamples?.length===289);
  if(!chunks.length)return null;
  let mesh;
  try{mesh=createFieldSurfaceMesh(chunks,[originChunkX,originChunkY]);}
  catch{return null;}
  const extent=(scene.terrain.radiusChunks??2)*2+1;
  const projection=createIsometricProjection({width,height,extent,zoom:scene.camera.zoom,
    centerChunkX:originChunkX,centerChunkY:originChunkY,panX:scene.camera.panX,panZ:scene.camera.panZ});
  const projected=[...mesh.vertices.values()].map(p=>projection.project(p.x,p.y,p.h));
  const faces=mesh.cells.flatMap(({chunk,triangles})=>triangles.map(face=>({
    chunk,face,screen:face.map(p=>projected[p.index]),order:face.reduce((s,p)=>s+p.x+p.y,0)
  }))).sort((a,b)=>a.order-b.order);
  const cross=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
  function read(x,y){
    if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||x>=width||y>=height)return null;
    const p={x,y};
    for(let i=faces.length-1;i>=0;i--){
      const {screen:[a,b,c],face}=faces[i], area=cross(a,b,c);
      if(Math.abs(area)<1e-10)continue;
      const u=cross(p,b,c)/area,v=cross(a,p,c)/area,w=1-u-v;
      if(Math.min(u,v,w)<-1e-8)continue;
      const localX=(u*face[0].x+v*face[1].x+w*face[2].x)*worldUnitsPerChunk;
      const localZ=(u*face[0].y+v*face[1].y+w*face[2].y)*worldUnitsPerChunk;
      return {faceIndex:i,localX,localZ,worldX:localX+scene.coordinate.originWorldX,
        worldZ:localZ+scene.coordinate.originWorldZ,elevation:u*face[0].h+v*face[1].h+w*face[2].h};
    }
    return null;
  }
  function paint(context){
    context.fillStyle='#172a31';context.fillRect(0,0,width,height);
    for(const {screen:[a,b,c],chunk} of faces){
      context.fillStyle=chunk.waterKind==='Lake'||chunk.waterKind==='Ocean'?'#3e7395':'#788a55';
      context.beginPath();context.moveTo(a.x,a.y);context.lineTo(b.x,b.y);context.lineTo(c.x,c.y);context.closePath();context.fill();
    }
  }
  return {width,height,faces,read,paint,vertices:mesh.vertices.size,omitted:scene.terrain.chunks.length-chunks.length};
}
