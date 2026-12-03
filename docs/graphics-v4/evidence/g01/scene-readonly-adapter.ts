// G01 격리 시험. 제품 초기화에서 불러오지 않습니다.
import type { WorldSessionSnapshot } from '../runtime/world-session';
import { WORLD_GRID_CONTRACT as grid } from '../runtime/lifelens-contract';
type DeepConst<T> = T extends readonly (infer U)[] ? readonly DeepConst<U>[] :
  T extends object ? {readonly [K in keyof T]:DeepConst<T[K]>} : T;
type SceneInput=Pick<WorldSessionSnapshot,'overview'|'centerX'|'centerY'|'terrain'|'residents'|'environment'|'civilization'|'worldObjects'>;
type CameraInput={zoom:number; panX:number; panZ:number};
type RejectionCode='core-metadata'|'camera'|'terrain-window'|'terrain-coordinate'|'terrain-duplicate'|'terrain-height';
const size=grid.worldUnitsPerChunk, cells=grid.gridCellsPerChunk;
const cellSize=size/cells;
function deepFreeze<T>(value:T):DeepConst<T>{
  if(value&&typeof value==='object'){
    for(const field of Object.values(value))deepFreeze(field);
    Object.freeze(value);
  }
  return value as DeepConst<T>;
}
function independent<T>(data:T){ return deepFreeze(structuredClone(data)); }
function place(gridX:number|undefined,gridY:number|undefined,centerX:number,centerY:number){
  if(typeof gridX!=='number'||typeof gridY!=='number'||!Number.isFinite(gridX)||!Number.isFinite(gridY))return null;
  const x=gridX*cellSize,z=gridY*cellSize;
  return {gridX,gridY,x,z,localX:x-(centerX+.5)*size,localZ:z-(centerY+.5)*size};
}
export function adaptG01Scene(input:SceneInput,camera:CameraInput){
  const rejected=(reason:RejectionCode)=>({available:false as const,reason});
  const {centerX,centerY,overview,terrain}=input;
  if(!/^[1-9]\d*$/.test(String(overview.worldSeed??''))||
     typeof overview.minute!=='number'||!Number.isSafeInteger(overview.minute)||overview.minute<0||
     !Number.isSafeInteger(centerX)||!Number.isSafeInteger(centerY))return rejected('core-metadata');
  if(![camera.zoom,camera.panX,camera.panZ].every(Number.isFinite)||camera.zoom<=0)return rejected('camera');
  if(!terrain.available||!terrain.chunks.length||terrain.centerChunkX!==centerX||terrain.centerChunkY!==centerY||
    (terrain.worldSeed!==undefined&&String(terrain.worldSeed)!==String(overview.worldSeed)))return rejected('terrain-window');
  const seen=new Set<string>();
  for(const chunk of terrain.chunks){
    if(!Number.isSafeInteger(chunk.x)||!Number.isSafeInteger(chunk.y))return rejected('terrain-coordinate');
    const key=chunk.x+':'+chunk.y;
    if(seen.has(key))return rejected('terrain-duplicate');
    seen.add(key);
    if(!Number.isFinite(chunk.elevation01)||chunk.elevationSamples?.some(x=>!Number.isFinite(x)))return rejected('terrain-height');
  }
  const residents=input.residents.map(r=>({observation:independent(r),
    position:r.hasPosition?place(r.gridX,r.gridY,centerX,centerY):null}));
  const wildlife=(terrain.wildlife?.animals??[]).map(r=>({observation:independent(r),
    position:place(r.gridX,r.gridY,centerX,centerY)}));
  return deepFreeze({
    available:true as const,worldSeed:String(overview.worldSeed),minute:overview.minute,
    coordinate:{cellSize,worldUnitsPerChunk:size,gridCellsPerChunk:cells,originChunkX:centerX,originChunkY:centerY,
      originWorldX:(centerX+.5)*size,originWorldZ:(centerY+.5)*size},
    camera:{...camera},terrain:independent(terrain),residents,wildlife,
    environment:independent(input.environment),civilization:independent(input.civilization),worldObjects:independent(input.worldObjects),
  });
}
