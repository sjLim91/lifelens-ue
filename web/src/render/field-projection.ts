import { WORLD_GRID_CONTRACT } from '../runtime/lifelens-contract';

/**
 * Observer-first near-top-down field. Authored environment sprites already
 * show their own sides, so imposing a diamond rotation double-tilts them.
 * Keep the Core grid axes aligned, compress ground depth moderately, and use
 * observed elevation for vertical relief. Input/selection invert this exactly.
 */
export interface FieldView {
  width: number;
  height: number;
  zoom: number;
  centerChunkX: number;
  centerChunkY: number;
  panX?: number;
  panZ?: number;
}
export function createFieldProjection(view: FieldView) {
  const zoom = Number.isFinite(view.zoom) ? Math.max(.6, Math.min(3.6, view.zoom)) : 1;
  const tile = Math.max(16, Math.min(view.width * .49, view.height * .35) * zoom);
  // Ground is an illustrated field, not a rotated rectangular tile map.
  const depth = .77;
  const recede = tile * depth;
  const heightScale = tile * 1.30;
  const panX = (view.panX ?? 0) / WORLD_GRID_CONTRACT.worldUnitsPerChunk;
  const panZ = (view.panZ ?? 0) / WORLD_GRID_CONTRACT.worldUnitsPerChunk;
  const ox = view.width * .5, oy = view.height * .51;
  const project = (localX: number, localY: number, elevation = .5) => {
    const x = localX - panX, y = localY - panZ;
    return {
      x: ox + x * tile,
      y: oy + y * recede
        - (Number.isFinite(elevation) ? elevation - .5 : 0) * heightScale,
    };
  };
  const gridPoint = (gridX: number, gridY: number, elevation: number) =>
    project(
      gridX / WORLD_GRID_CONTRACT.gridCellsPerChunk - view.centerChunkX - .5,
      gridY / WORLD_GRID_CONTRACT.gridCellsPerChunk - view.centerChunkY - .5,
      elevation,
    );
  const inverse = (screenX: number, screenY: number, elevation = .5) => {
    return {
      x: ((screenX - ox) / tile + panX) * WORLD_GRID_CONTRACT.worldUnitsPerChunk,
      z: ((screenY - oy + (elevation - .5) * heightScale) / recede + panZ)
        * WORLD_GRID_CONTRACT.worldUnitsPerChunk,
    };
  };
  return { tile, depth, heightScale, gridPoint, project, inverse };
}

/** Under the affine field camera, the height displacement shares the same
 * zoom multiplier as horizontal motion. It therefore cancels when
 * comparing inverse positions of the same screen point. */
export function fieldZoomPanDelta(
  displayed:FieldView,px:number,py:number,nextZoom:number,panX:number,panZ:number,
):{x:number;z:number}|null{
  if(![displayed.width,displayed.height,displayed.zoom,displayed.panX??0,displayed.panZ??0,
    px,py,nextZoom,panX,panZ].every(Number.isFinite)||displayed.width<=0||displayed.height<=0)return null;
  if(px<24||py<24||px>displayed.width-24||py>displayed.height-24)return null;
  const a=createFieldProjection(displayed);
  const b=createFieldProjection({...displayed,zoom:nextZoom,panX,panZ});
  if(a.tile===b.tile)return null;
  const p=a.inverse(px,py,.5),q=b.inverse(px,py,.5);
  return {x:p.x-q.x,z:p.z-q.z};
}
