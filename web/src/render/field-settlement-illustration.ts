import type { TerrainChunk } from '../runtime/core-types';
import { WORLD_GRID_CONTRACT } from '../runtime/lifelens-contract';
import type { FacilityTrace, FieldFacilityGroundMark } from './field-scene-clarity';

/**
 * Settlement art is strictly a translucent footprint on observed facility
 * coordinates. It never relocates a shelter, creates a road, changes a
 * resident's bed use, or claims a new Core settlement structure.
 */
export interface FieldCampAnchor {
  id:string;x:number;y:number;kind:string;
}
export interface FieldCampWash {
  x:number;y:number;radius:number;strength:number;
}
export function fieldObservedCampWashes(
  anchors:readonly FieldCampAnchor[],tile:number,
):FieldCampWash[] {
  const positions=anchors.filter(a=>Number.isFinite(a.x)&&Number.isFinite(a.y)
    &&a.kind!=='CultivatedPlot').slice(0,72);
  return positions.map((a)=>{
    const nearby=positions.reduce((count,b)=>
      count+(a.id!==b.id&&Math.hypot(a.x-b.x,a.y-b.y)<tile*.76?1:0),0);
    const radius=tile*(a.kind==='FirePit'?.32:a.kind==='Shelter'?.41:.27);
    return {x:a.x,y:a.y,radius:Math.min(tile*.47,radius*(1+Math.min(3,nearby)*.11)),
      strength:.14+Math.min(3,nearby)*.025};
  });
}
export function paintFieldCampGround(
  ctx:CanvasRenderingContext2D,anchors:readonly FieldCampAnchor[],tile:number,
):void {
  if(typeof ctx.createRadialGradient!=='function')return;
  for(const wash of fieldObservedCampWashes(anchors,tile)){
    const r=wash.radius;
    const g=ctx.createRadialGradient(wash.x,wash.y,1,wash.x,wash.y,r);
    g.addColorStop(0,`rgba(169, 143, 89, ${wash.strength.toFixed(3)})`);
    g.addColorStop(.55,`rgba(156, 133, 87, ${(wash.strength*.64).toFixed(3)})`);
    g.addColorStop(1,'rgba(156, 133, 87, 0)');
    ctx.fillStyle=g;
    ctx.beginPath();ctx.ellipse(wash.x,wash.y,r,r*.48,0,0,Math.PI*2);
    ctx.fill();
  }
}

type Point = readonly [number, number];
interface ConstructionPart {
  color: string;
  paths: readonly (readonly Point[])[];
}

const wood = '#b3976b';
const reed = '#c0ad78';
const earth = '#a48164';
const parts: Readonly<Record<string, readonly ConstructionPart[]>> = {
  SleepingPlace: [
    {color:reed,paths:[[[-.42,0],[-.16,-.18],[.42,-.12],[.17,.06],[-.42,0]]]},
    {color:reed,paths:[[[-.29,.02],[-.04,-.16]],[[-.14,.04],[.11,-.14]],[[.01,.05],[.26,-.13]]]},
  ],
  WorkSurface: [
    {color:wood,paths:[[[-.31,.04],[-.31,-.30]],[[.28,.05],[.28,-.29]],[[.40,-.10],[.40,-.43]]]},
    {color:wood,paths:[[[-.36,-.30],[.29,-.28],[.46,-.43],[-.19,-.45],[-.36,-.30]],[[-.28,-.37],[.37,-.35]]]},
  ],
  PrimitiveStorage: [
    {color:wood,paths:[[[-.33,.08],[.26,.08],[.43,-.10],[-.14,-.10],[-.33,.08]]]},
    {color:reed,paths:[[[-.33,.08],[-.38,-.16],[.28,-.16],[.26,.08]],[[.28,-.16],[.47,-.31],[.43,-.10]]]},
  ],
  FirePit: [
    {color:earth,paths:[[[-.35,0],[-.24,-.14],[.06,-.18],[.31,-.12]],[[.35,-.05],[.28,.05],[.04,.12],[-.23,.08]]]},
    {color:wood,paths:[[[-.16,.03],[.15,-.10]],[[-.16,-.09],[.19,.02]]]},
  ],
  Furnace: [
    {color:earth,paths:[[[-.33,.03],[-.23,-.16],[.08,-.21],[.33,-.08],[.32,.04]]]},
    {color:earth,paths:[[[-.33,.02],[-.31,-.27],[-.16,-.39],[.12,-.40],[.31,-.27],[.32,.04]],[[.12,.05],[.12,-.12],[.04,-.17],[-.07,-.11],[-.07,.06]]]},
  ],
  CultivatedPlot: [
    {color:earth,paths:[[[-.42,.04],[-.10,-.19],[.43,-.08],[.11,.16],[-.42,.04]]]},
    {color:earth,paths:[[[-.29,.07],[.03,-.16]],[[-.15,.10],[.17,-.13]],[[-.01,.13],[.30,-.10]]]},
  ],
};

export function paintFieldFacilityGroundMark(
  ctx: CanvasRenderingContext2D, x: number, y: number, width: number,
  state: FieldFacilityGroundMark, trace: FacilityTrace,
): void {
  const stroke = (paths: ConstructionPart['paths'], color: string, weight: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1, width * weight);
    ctx.beginPath();
    for (const path of paths) {
      ctx.moveTo(x + path[0][0] * width, y + path[0][1] * width);
      for (let index = 1; index < path.length; index++) {
        const [u, v] = path[index];
        ctx.lineTo(x + u * width, y + v * width);
      }
    }
    ctx.stroke();
  };
  ctx.fillStyle = state === 'Ruined' ? 'rgba(77, 62, 49, .32)' : 'rgba(127, 103, 64, .32)';
  ctx.beginPath();
  ctx.ellipse(x, y, width * .52, width * .21, 0, 0, Math.PI * 2);
  ctx.fill();

  if (state === 'Ruined') {
    stroke([[[-.34,.05],[-.14,-.08]],[[.07,.09],[.31,.03]]], '#837461', .045);
    return;
  }
  if (state === 'Planned') {
    stroke([[[-.32,0],[-.22,-.08]],[[.18,-.09],[.28,-.04]],[[.18,.10],[.11,.14]]], '#a89368', .032);
    return;
  }
  if (state !== 'UnderConstruction' || !Object.prototype.hasOwnProperty.call(parts, trace.facilityKind)) return;
  const build = parts[trace.facilityKind];
  const count = trace.progress01 >= .45 ? build.length : 1;
  for (let index = 0; index < count; index++) {
    const part = build[index];
    stroke(part.paths, '#493828', .072);
    stroke(part.paths, part.color, .044);
  }
}

/** Appearance only: a worn patch must fit confirmed land around a real,
 * completed facility. Nothing here places objects or creates a path. */
export function fieldUseGroundIsDry(chunk:TerrainChunk|undefined,gx:number,gy:number):boolean {
 if(!chunk||!chunk.waterKind||chunk.waterKind==='Ocean'||chunk.waterKind==='Coast')return false;
 const radius=chunk.waterFootprintRadiusCells??0;
 if(!Number.isFinite(radius)||radius<0)return false;
 if(radius===0)return chunk.waterKind==='None'&&!chunk.waterFootprintLinear;
 const span=WORLD_GRID_CONTRACT.gridCellsPerChunk;
 const x=gx-(chunk.x+.5)*span,y=gy-(chunk.y+.5)*span;
 if(!chunk.waterFootprintLinear)return Math.hypot(x,y)>radius+1.15;
 if(!chunk.hasDownstream)return Math.hypot(x,y)>radius+1.15;
 const dx=((chunk.downstreamChunkX??chunk.x)-chunk.x)*span;
 const dy=((chunk.downstreamChunkY??chunk.y)-chunk.y)*span;
 const len=dx*dx+dy*dy;
 if(!Number.isFinite(len)||!len)return false;
 const t=Math.max(0,Math.min(1,(x*dx+y*dy)/len));
 return Math.hypot(x-t*dx,y-t*dy)>radius+1.15;
}
type WorldCampAnchor=FieldCampAnchor&{gridX:number;gridY:number;active:boolean;};
const siteOutline=[[1,0],[.78,.59],[.34,.94],[-.31,.87],[-.79,.58],[-1,0],[-.82,-.52],[-.33,-.85],[.39,-.92],[.85,-.57]] as const;
export function paintFieldOperationalFootprints(
 ctx:CanvasRenderingContext2D,anchors:readonly WorldCampAnchor[],
 lookup:(x:number,y:number)=>TerrainChunk|undefined,
 height:(x:number,y:number)=>number|null,
 project:(x:number,y:number,elevation:number)=>{x:number;y:number},
):void{
 const span=WORLD_GRID_CONTRACT.gridCellsPerChunk;
 const knownDry=(x:number,y:number)=>fieldUseGroundIsDry(lookup(Math.floor(x/span),Math.floor(y/span)),x,y);
 for(const a of anchors.slice(0,36)){
  if(!a.active||!['SleepingPlace','WorkSurface'].includes(a.kind))continue;
  const h0=height(a.gridX,a.gridY);
  if(h0===null||!knownDry(a.gridX,a.gridY))continue;
  if(a.x< -80||a.y< -80||a.x>ctx.canvas.width+80||a.y>ctx.canvas.height+80)continue;
  const radius=a.kind==='WorkSurface'?3.65:3.25;
  // Check the whole bounded footprint, not only its perimeter: a narrow
  // channel could otherwise run between an apparently dry center and rim.
  let dry=true;
  for(let gy=-radius*.77;gy<=radius*.77+.75&&dry;gy+=.75)
   for(let gx=-radius;gx<=radius+.75;gx+=.75)
    if(!knownDry(a.gridX+gx,a.gridY+gy)){dry=false;break;}
  if(!dry)continue;
  const layers=[] as Array<{x:number;y:number}[]>;
  for(const ring of [1,.76,.51]){
   const polygon=[] as Array<{x:number;y:number}>;
   for(const [u,v] of siteOutline){
    const gx=a.gridX+u*radius*ring,gy=a.gridY+v*radius*.77*ring;
    const h=height(gx,gy);
    if(h===null||Math.abs(h-h0)>.065||!knownDry(gx,gy))break;
    polygon.push(project(gx,gy,h));
   }
   if(polygon.length!==siteOutline.length)break;
   layers.push(polygon);
  }
  if(layers.length!==3)continue;
  const pigments=['rgba(158, 128, 88, .10)','rgba(160, 127, 86, .14)','rgba(172, 140, 99, .18)'];
  for(const [i,polygon] of layers.entries()){
   ctx.fillStyle=pigments[i];
   ctx.beginPath();ctx.moveTo(polygon[0].x,polygon[0].y);
   for(const v of polygon.slice(1))ctx.lineTo(v.x,v.y);
   ctx.closePath();ctx.fill();
  }
 }
}
