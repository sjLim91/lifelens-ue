import type { CivilizationWorldPayload, HumanTrace, Resident, TerrainWindow } from '../runtime/core-types';
import { WORLD_GRID_CONTRACT } from '../runtime/lifelens-contract';
import { ResidentContinuity } from '../runtime/resident-continuity';
import { visibleHumanTraces } from '../state/human-traces';
import { stableNatureUnit } from './isometric-natural-presentation';
import type { FieldSpriteName } from './field-asset-atlas';

/**
 * Independent, well-dispersed visual placement stream.
 * Adjacent salts in raw seeded FNV correlated strongly, producing columns
 * of identical trees; avalanche diffusion fixes that without random calls.
 */
export function fieldVisualUnit(seed:string,x:number,y:number,salt:number):number {
  let h=Math.floor(stableNatureUnit(seed,x,y,salt)*4294967296)>>>0;
  h^=h>>>16;h=Math.imul(h,0x7feb352d);
  h^=h>>>15;h=Math.imul(h,0x846ca68b);
  h^=h>>>16;
  return (h>>>0)/4294967296;
}

export type FacilityTrace = Extract<HumanTrace, {kind:'Facility'}>;
export type FieldFacilityGroundMark = 'Planned' | 'UnderConstruction' | 'Ruined' | 'Unknown' | 'BareCultivatedPlot' | 'UnlitFirePit';

// Ordinal artwork only: never a Core crop species, count, height or maturity.
export type CropVisualStage = 'young' | 'sprout' | 'developing';

export interface FieldFacilityArt {
  sprite: FieldSpriteName;
  size: number;
  /** Visual-only space to keep residents/items readable. In Core chunks. */
  clearance: number;
  groundMark?: FieldFacilityGroundMark;
  cropVisualStage?: CropVisualStage;
  /** Keep the existing sprite-based pick width when only this drawing changes. */
  preserveSpritePickWidth?: true;
}

/** Never describe a storage/worksite/sleeping mat as a completed house. */
export function fieldFacilityArt(trace: FacilityTrace): FieldFacilityArt {
  const kinds: Record<string, {sprite:FieldSpriteName;size:number;clearance:number}> = {
    Shelter:{sprite:'hut',size:.34,clearance:.18},
    PrimitiveStorage:{sprite:'store',size:.26,clearance:.12},
    WorkSurface:{sprite:'workbench',size:.27,clearance:.13},
    SleepingPlace:{sprite:'sleeping',size:.26,clearance:.12},
    FirePit:{sprite:'fire',size:.22,clearance:.11},
    Furnace:{sprite:'furnace',size:.30,clearance:.14},
    CultivatedPlot:{sprite:'farm',size:.34,clearance:.18},
  };
  if (trace.state === 'Operational' && trace.facilityKind === 'CultivatedPlot') {
    const art=kinds.CultivatedPlot;
    // An operational plot is not necessarily planted. Without a reliable
    // crop observation, show a neutral ground mark rather than either state.
    if(trace.active!==true || typeof trace.cropPlanted!=='boolean')
      return {...art,groundMark:'Unknown'};
    if(!trace.cropPlanted)return {...art,groundMark:'BareCultivatedPlot'};
    // Sowing alone does not make a visible crop. Missing growth or yield
    // observations must not opt older snapshots into this state.
    if(trace.cropGrowth01===0 && trace.cropHarvestUnits===0)
      return {...art,groundMark:'BareCultivatedPlot',preserveSpritePickWidth:true};
    const growth=trace.cropGrowth01;
    // Only observed early growth with explicitly unharvestable yield selects
    // a smaller leafy illustration. Unknown and mature keep the old artwork.
    if(typeof growth==='number'&&Number.isFinite(growth)&&growth>0&&growth<.75
      &&trace.cropHarvestUnits===0)
      return {...art,cropVisualStage:growth<=.1?'young':growth<=.35?'sprout':'developing'};
  }
  if (trace.state === 'Operational' && trace.facilityKind === 'FirePit'
    && (trace.active !== true || trace.lit !== true)) {
    // The built stone pit still exists. Only an explicitly active, lit
    // observation may select the authored flame and spark artwork.
    return {...kinds.FirePit,groundMark:'UnlitFirePit'};
  }
  if (trace.state === 'Operational' && trace.facilityKind === 'Furnace'
    && (trace.active !== true || trace.lit !== true)) {
    // Residual heat and missing observations don't authorize a visible flame.
    return {...kinds.Furnace,sprite:'furnace-off'};
  }
  if (trace.state === 'Operational' && Object.prototype.hasOwnProperty.call(kinds, trace.facilityKind)) {
    return kinds[trace.facilityKind];
  }
  if (trace.facilityKind === 'Shelter' && trace.state === 'UnderConstruction') {
    const site={sprite:'site',size:.34,clearance:.18} as const;
    // Delivery alone puts a project UnderConstruction, before a beam is built.
    return Number.isFinite(trace.progress01)&&trace.progress01>0 ? site
      : {...site,groundMark:'UnderConstruction',preserveSpritePickWidth:true};
  }
  const groundMark = trace.state === 'Planned' || trace.state === 'UnderConstruction'
    || trace.state === 'Ruined' ? trace.state : 'Unknown';
  return {sprite:'site',size:.24,clearance:.12,groundMark};
}

export interface FieldClearance {
  x:number; y:number; radius:number;
  category:'resident'|'facility'|'settlement'|'animal';
  id:string;
}

/**
 * Protect the *visibility* of actually observed residents/structures; Core
 * positions are never adjusted, and these radii do not affect pathfinding.
 */
export function fieldCoreClearances(
  terrain:TerrainWindow,
  residents:Resident[],
  civilization:CivilizationWorldPayload,
  continuity:ResidentContinuity,
):FieldClearance[] {
  const span=WORLD_GRID_CONTRACT.gridCellsPerChunk;
  const out:FieldClearance[]=[];
  const push=(id:string,category:FieldClearance['category'],gx:number,gy:number,radius:number)=>{
    if(Number.isFinite(gx)&&Number.isFinite(gy))out.push({
      id,category,x:gx/span,y:gy/span,radius,
    });
  };
  for(const trace of visibleHumanTraces(terrain)){
    if(trace.kind!=='Facility')continue;
    push(trace.id,'facility',trace.gridX,trace.gridY,fieldFacilityArt(trace).clearance);
  }
  for(const r of residents){
    const p=continuity.positionFor(r);
    if(p)push(r.id,'resident',p.x,p.y,.13);
  }
  for(const settlement of civilization.available?civilization.settlements??[]:[]){
    if(settlement.active)push(settlement.id,'settlement',settlement.gridX,settlement.gridY,.09);
  }
  for(const animal of terrain.wildlife?.available?terrain.wildlife.animals:[]){
    push(animal.id,'animal',animal.gridX,animal.gridY,.09);
  }
  return out;
}

export function fieldDecorativePositionClear(
  x:number,y:number,clearances:readonly FieldClearance[],spriteRadius:number,
):boolean {
  return clearances.every(site=>{
    const dx=x-site.x,dy=y-site.y;
    const distance=site.radius+spriteRadius;
    return dx*dx+dy*dy>=distance*distance;
  });
}

export function fieldSpriteVisualOcclusion(
  sprite:{x:number;y:number;w:number;h:number;name:FieldSpriteName|null},
  residents:readonly {x:number;y:number;selected:boolean}[],
): number {
  if(!sprite.name||!['pine','cedar','oak','bush','cliff','rock','hut','store',
    'workbench','sleeping','furnace','furnace-off','site'].includes(sprite.name))return 1;
  let opacity=1;
  for(const person of residents){
    // Don't fade scenery behind the person; only foreground elements whose
    // visible projected rectangles obscure the actual resident.
    if(sprite.y < person.y || (sprite.y === person.y && sprite.x <= person.x))continue;
    if(Math.abs(person.x-sprite.x)>sprite.w*.42)continue;
    const top=sprite.y-sprite.h*.93;
    if(person.y < top-14 || person.y > sprite.y+12)continue;
    if(person.selected)return .23;
    opacity=.52;
  }
  return opacity;
}


type ProjectedFieldSprite = { x: number; y: number; w: number; h: number; depth: number };

/** Only foreground foliage that could cover the selected body can share the fade. */
export function fieldCanopyCoversResident(
  sprite: ProjectedFieldSprite & { name: FieldSpriteName | null },
  person: ProjectedFieldSprite,
): boolean {
  if (sprite.name !== 'pine' && sprite.name !== 'cedar'
    && sprite.name !== 'oak' && sprite.name !== 'bush') return false;
  if (sprite.depth <= person.depth) return false;
  if (Math.abs(sprite.x - person.x) > sprite.w * .42 + person.w * .28) return false;
  const bodyTop = person.y - person.h * .84;
  return sprite.y - sprite.h * .94 < person.y && sprite.y > bodyTop;
}

/** Keep the existing single-sprite fade; stacked layers share a 24% opacity budget. */
export function fieldStackedCanopyOpacity(layers: number): number {
  return layers >= 2 ? 1 - Math.pow(.76, 1 / layers) : 1;
}
