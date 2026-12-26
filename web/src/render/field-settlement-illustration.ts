import { drawFieldPlantFoodCargo } from './field-plant-food-cargo';
import { WORLD_PRESENTATION } from './world-presentation-config';
import type { CivilizationWorldFacility, CivilizationWorldPayload } from '../runtime/core-types';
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

// Bare soil uses the existing farm's warm timber and tilted bed. This
// is only a drawing at the observed facility, not a new footprint in Core.
const barePlot:readonly Point[]=[[-.46,-.22],[-.01,-.42],[.46,-.24],[.02,-.04]];
function paintBareCultivatedPlot(ctx:CanvasRenderingContext2D,x:number,y:number,width:number):void {
  const mark=(point:Point)=>[x+point[0]*width,y+point[1]*width] as const;
  const shape=(points:readonly Point[],color:string)=>{
    ctx.beginPath();ctx.moveTo(...mark(points[0]));
    for(let i=1;i<points.length;i++)ctx.lineTo(...mark(points[i]));
    ctx.closePath();ctx.fillStyle=color;ctx.fill();
  };
  const line=(from:Point,to:Point,color:string,weight:number)=>{
    ctx.beginPath();ctx.moveTo(...mark(from));ctx.lineTo(...mark(to));
    ctx.strokeStyle=color;ctx.lineWidth=Math.max(.65,weight*width);ctx.stroke();
  };
  const [left,back,right,front]=barePlot;
  shape([left,front,right,[.456,-.19],[.02,.025],[-.455,-.164]],'#554336');
  shape([left,front,[.02,.025],[-.455,-.164]],'#735438');
  shape(barePlot,'#96724f');
  shape([[-.385,-.223],[-.01,-.384],[.38,-.237],[.018,-.079]],'#846041');
  for(let i=1;i<=5;i++){
    const u=i/6;
    const from:Point=[-.38+u*.378,-.222-u*.161];
    const to:Point=[.018+u*.362,-.082-u*.156];
    line(from,to,'#5c422f',.014);
    line([from[0],from[1]+.014],[to[0],to[1]+.014],'#a88050',.009);
  }
  line(left,back,'#ae875b',.023);line(back,right,'#a88154',.022);
  line(left,front,'#b38e60',.024);line(front,right,'#9f774c',.024);
  for(const [px,py] of barePlot){
    line([px,py+.015],[px,py-.083],'#654b38',.027);
    line([px-.005,py+.007],[px-.005,py-.078],'#b18d65',.009);
  }
}

// Small stone ring and crossed dark wood, using the same earthy field palette
// and ground anchor as the built pit. This mark never implies heat or light.
function paintUnlitFirePit(ctx:CanvasRenderingContext2D,x:number,y:number,width:number):void {
  // Keep the footprint, draw margin and marker dimensions of the lit asset.
  const w=width*2.15;
  const ellipse=(u:number,v:number,rx:number,ry:number,color:string)=>{
    ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(x+w*u,y+w*v,w*rx,w*ry,0,0,Math.PI*2);ctx.fill();
  };
  const centerY=-.07;
  ellipse(0,centerY,.218,.095,'#4e4d3a');
  ellipse(0,centerY,.167,.061,'#39382e');
  ctx.lineWidth=Math.max(.65,.032*w);ctx.beginPath();
  ctx.moveTo(x-.132*w,y-.094*w);ctx.lineTo(x+.119*w,y-.046*w);
  ctx.moveTo(x+.129*w,y-.101*w);ctx.lineTo(x-.109*w,y-.040*w);
  ctx.strokeStyle='#67503d';ctx.stroke();
  const stones=['#8c9587','#bab8a0','#767d70','#c4be9f'];
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4;
    ellipse(Math.cos(a)*.174,centerY+Math.sin(a)*.070,.037,.025,stones[i%stones.length]);
  }
}

export function paintFieldFacilityGroundMark(
  ctx: CanvasRenderingContext2D, x: number, y: number, width: number,
  state: FieldFacilityGroundMark, trace: FacilityTrace,
): void {
  if(state==='UnlitFirePit'){
    paintUnlitFirePit(ctx,x,y,width);
    return;
  }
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

  if(state==='BareCultivatedPlot'){
    paintBareCultivatedPlot(ctx,x,y,width);
    return;
  }
  if (state === 'Ruined') {
    stroke([[[-.34,.05],[-.14,-.08]],[[.07,.09],[.31,.03]]], '#837461', .045);
    return;
  }
  if (state === 'Planned') {
    stroke([[[-.32,0],[-.22,-.08]],[[.18,-.09],[.28,-.04]],[[.18,.10],[.11,.14]]], '#a89368', .032);
    return;
  }
  // Delivery can advance the facility state before any construction work.
  // Keep its ground mark, but do not show assembled parts until work begins.
  if (state !== 'UnderConstruction' || !Number.isFinite(trace.progress01) || trace.progress01 <= 0
    || !Object.prototype.hasOwnProperty.call(parts, trace.facilityKind)) return;
  const build = parts[trace.facilityKind];
  const count = trace.progress01 >= .45 ? build.length : 1;
  for (let index = 0; index < count; index++) {
    const part = build[index];
    stroke(part.paths, '#493828', .072);
    stroke(part.paths, part.color, .044);
  }
}

/** null means absent/unmatched read-model evidence, not an empty buffer. */
export function fieldFirePitCharcoalUnits(
  trace: FacilityTrace, facility: CivilizationWorldFacility | undefined,
): number | null {
  if (trace.facilityKind !== 'FirePit' || trace.state !== 'Operational' || trace.active !== true
    || facility?.kind !== 'FirePit' || facility.state !== 'Operational' || facility.active !== true
    || !/^[1-9][0-9]*$/.test(facility.id) || trace.id !== `facility:${facility.id}`
    || trace.gridX !== facility.gridX || trace.gridY !== facility.gridY
    || !Number.isSafeInteger(facility.charcoalUnits) || facility.charcoalUnits < 0) return null;
  return facility.charcoalUnits;
}

/** Presence-only picture at the facility; never a new resource or a literal count. */
export function paintFieldFirePitCharcoal(ctx: CanvasRenderingContext2D, x: number, y: number, width: number): void {
  const size=Math.min(9,width*.14);
  if(size<2)return;
  ctx.save();
  ctx.translate(x+width*.53,y+width*.035);
  ctx.scale(size,size);
  ctx.lineWidth=.13;
  ctx.strokeStyle='#8f8774';
  ctx.beginPath();
  ctx.moveTo(-.90,.22);ctx.lineTo(-.61,-.43);ctx.lineTo(-.25,-.49);ctx.lineTo(.06,.12);
  ctx.lineTo(-.15,.41);ctx.lineTo(-.58,.47);ctx.closePath();
  ctx.fillStyle='#302f32';ctx.fill();ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-.19,.12);ctx.lineTo(.04,-.63);ctx.lineTo(.44,-.58);ctx.lineTo(.74,-.09);
  ctx.lineTo(.54,.39);ctx.lineTo(.13,.42);ctx.closePath();
  ctx.fillStyle='#414043';ctx.fill();ctx.stroke();
  ctx.restore();
}

export type FieldFinishedMetal = 'CopperMetal' | 'TinMetal' | 'Bronze';
const furnaceMetalTones: Record<FieldFinishedMetal, readonly [string, string, string]> = {
  CopperMetal: ['#bb7953','#e8af81','#765040'],
  TinMetal: ['#aab0b0','#d7dddc','#606767'],
  Bronze: ['#aa8955','#d6b77a','#6f583b'],
};

/** Use the output buffer from the matching real facility, not fire, charge, or recipe alone. */
export function fieldFurnaceMetalStock(trace: FacilityTrace, facility: CivilizationWorldFacility | undefined):
  {material: FieldFinishedMetal; units: number} | null {
  if (trace.facilityKind !== 'Furnace' || trace.state !== 'Operational' || trace.active !== true
    || facility?.kind !== 'Furnace' || facility.state !== 'Operational' || facility.active !== true
    || !/^[1-9][0-9]*$/.test(facility.id) || trace.id !== `facility:${facility.id}`
    || trace.gridX !== facility.gridX || trace.gridY !== facility.gridY
    || !Number.isSafeInteger(facility.metalUnits) || facility.metalUnits < 0) return null;
  const material=facility.furnaceOutputMaterial;
  if (material !== 'CopperMetal' && material !== 'TinMetal' && material !== 'Bronze') return null;
  return {material,units:facility.metalUnits};
}

/** One shaped metal stock cue denotes presence, not a literal count or a new pickable entity. */
export function paintFieldFurnaceMetal(ctx: CanvasRenderingContext2D, x: number, y: number, width: number,
  material: FieldFinishedMetal): void {
  const size=Math.min(10,width*.14);
  if(size<2)return;
  const [top,rim,edge]=furnaceMetalTones[material];
  ctx.save();
  ctx.translate(x+width*.48,y+width*.085);
  ctx.scale(size,size);
  ctx.fillStyle='rgba(36,27,22,.27)';
  ctx.beginPath();ctx.ellipse(.07,.20,1.06,.39,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle=edge;
  ctx.beginPath();ctx.moveTo(-.91,-.07);ctx.lineTo(.15,.24);ctx.lineTo(.96,-.04);
  ctx.lineTo(.83,.20);ctx.lineTo(.12,.46);ctx.lineTo(-.77,.16);ctx.closePath();ctx.fill();
  ctx.fillStyle=top;ctx.strokeStyle=rim;ctx.lineWidth=.10;
  ctx.beginPath();ctx.moveTo(-.91,-.07);ctx.lineTo(-.14,-.42);ctx.lineTo(.86,-.19);
  ctx.lineTo(.96,-.04);ctx.lineTo(.15,.24);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.restore();
}

/** Only inventory already observed in this facility's linked physical depot. A
 * pending Store/Retrieve token or a resident's personal inventory is not stock. */
export function fieldStoredPlantFood(trace:FacilityTrace,world:CivilizationWorldPayload,
  worldMinute:number|undefined):number|'stale'|undefined {
  if(world.available!==true||trace.facilityKind!=='PrimitiveStorage'||trace.state!=='Operational'
    ||trace.active!==true||!Number.isSafeInteger(trace.gridX)||!Number.isSafeInteger(trace.gridY)
    ||!Number.isSafeInteger(world.minute)||world.minute!<0||!Number.isSafeInteger(worldMinute)
    ||world.minute!>worldMinute!)return;
  const validId=(id:unknown):id is string=>typeof id==='string'&&/^[1-9]\d{0,19}$/.test(id)
    &&(id.length<20||id<='18446744073709551615');
  const facility=world.facilities?.find(f=>trace.id==='facility:'+f.id);
  if(!facility||facility.kind!==trace.facilityKind||facility.state!==trace.state||facility.active!==true
    ||facility.gridX!==trace.gridX||facility.gridY!==trace.gridY||!validId(facility.id)
    ||!validId(facility.linkedStorage))return;
  const storage=world.storages?.find(s=>s.id===facility.linkedStorage);
  if(!storage||storage.gridX!==trace.gridX||storage.gridY!==trace.gridY||!Array.isArray(storage.inventory)
    ||!Number.isSafeInteger(storage.totalUnits)||storage.totalUnits<0)return;
  let total=0,food=0;
  for(const entry of storage.inventory){
    if(!Number.isSafeInteger(entry.quantity)||entry.quantity!<=0)return;
    total+=entry.quantity!;
    if(entry.item==='RawMaterial'&&entry.material==='PlantFood')food+=entry.quantity!;
  }
  if(total!==storage.totalUnits)return;
  return world.minute===worldMinute?food:'stale';
}

/** Same material silhouette as carried plant food. Reuse the storage LOD
 * budget (four units per group, at most four groups), not four physical leaves. */
export function paintFieldStoredPlantFood(ctx:CanvasRenderingContext2D,x:number,y:number,
  width:number,units:number|'stale'):void {
  const {unitsPerPile,maxPiles}=WORLD_PRESENTATION.storage;
  // Observer cutaway, not loose food on the ground or an opened container.
  // The authored early storage has a tied lid; later facades are also preserved.
  const radius=Math.min(14,width*.20);
  if(radius<3||typeof ctx.save!=='function'||typeof ctx.scale!=='function')return;
  if(units===0)return;
  const cx=x+width*.46,cy=y-width*.27;
  ctx.save();
  ctx.strokeStyle='rgba(225,211,169,.86)';ctx.lineWidth=Math.max(1,radius*.10);
  ctx.beginPath();ctx.moveTo(x+width*.17,y-width*.13);ctx.lineTo(cx,cy);ctx.stroke();
  ctx.fillStyle='rgba(46,55,39,.91)';
  ctx.beginPath();ctx.arc(cx,cy,radius,0,Math.PI*2);ctx.fill();ctx.stroke();
  if(units==='stale'){
    // A stamp for the previous Core observation is neither current inventory
    // nor evidence of an empty store. Keep the cutaway, not its old cargo.
    ctx.strokeStyle='#ddcfaa';ctx.beginPath();ctx.moveTo(cx,cy-radius*.48);
    ctx.lineTo(cx,cy);ctx.lineTo(cx+radius*.38,cy+radius*.16);ctx.stroke();
    ctx.restore();return;
  }
  const groups=Math.min(maxPiles,Math.ceil(units/unitsPerPile));
  for(let i=0;i<groups;i++){
    const fill=Math.min(1,(units-i*unitsPerPile)/unitsPerPile);
    const scale=radius*(groups===1?1.45:.80)*(.60+.40*fill)/25;
    const px=(groups===1?0:(i%2===0?-.36:.36))*radius,
      py=(groups<3?.18:(i<2?-.20:.49))*radius;
    ctx.save();ctx.translate(cx+px,cy+py);ctx.scale(scale,scale);
    drawFieldPlantFoodCargo(ctx,[0,0]);ctx.restore();
  }
  ctx.restore();
}
