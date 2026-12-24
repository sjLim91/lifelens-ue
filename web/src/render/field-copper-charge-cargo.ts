import type { CivilizationWorldPayload, Resident } from '../runtime/core-types';
import { ownedMaterialUnits, PRODUCTION_MATERIALS } from './production-material-presentation';

const positiveId=(v:unknown):v is string=>typeof v==='string'
  && /^[1-9]\d{0,19}$/.test(v) && (v.length<20 || v<='18446744073709551615');

const copperTone='#'+PRODUCTION_MATERIALS.CopperOre.color.toString(16);
const charcoalTone='#'+PRODUCTION_MATERIALS.Charcoal.color.toString(16);

/** A known planned copper charge being brought to its exact operational site.
 * These are inventory facts, not a claim that either item is hand-equipped. */
export function fieldCopperChargeKey(resident:Resident,world?:CivilizationWorldPayload,
  worldMinute?:number):string|undefined {
  const p=resident.presentation;
  if(resident.alive!==true||resident.hasPosition!==true||world?.available!==true
    ||p?.active!==true||p.phase!=='Moving'||p.kind!=='Civilization'
    ||p.civilizationIntent!=='Craft'||p.facilityAction!=='LoadSmeltCharge'
    ||p.facilityKind!=='Furnace'||p.civilizationTechnique!=='CopperSmelting'
    ||p.civilizationMaterial!=='CopperOre'||p.civilizationItem!=='RawMaterial'
    ||!positiveId(p.contextActionToken)||!positiveId(p.facilityId)
    ||!Number.isSafeInteger(worldMinute)||!Number.isSafeInteger(p.issuedMinute)
    ||p.issuedMinute!<0||p.issuedMinute!>worldMinute!
    ||!Number.isSafeInteger(p.durationTicks)||p.durationTicks!<=0
    ||p.hasTargetGrid!==true||!Number.isSafeInteger(p.targetGridX)||!Number.isSafeInteger(p.targetGridY)
    ||!Number.isSafeInteger(p.civilizationQuantity)||p.civilizationQuantity!<=0)return;
  const quantity=p.civilizationQuantity!;
  const inventory=resident.civilization?.inventory;
  if(ownedMaterialUnits(inventory,'CopperOre')<quantity
    ||ownedMaterialUnits(inventory,'Charcoal')<quantity)return;
  const site=world.facilities?.find(f=>f.id===p.facilityId);
  if(!site||site.kind!=='Furnace'||site.state!=='Operational'||site.active!==true
    ||site.gridX!==p.targetGridX||site.gridY!==p.targetGridY
    ||site.lit!==false||site.oreUnits!==0||site.fuelUnits!==0)return;
  return [p.contextActionToken,p.issuedMinute,p.facilityId,p.targetGridX,p.targetGridY,quantity].join(':');
}

/** A small two-material inventory cue beside the painted body, not a bag,
 * attachment, item count, fuel effect, or claimed hand/ore contact. */
export function drawFieldCopperChargeCargo(ctx:CanvasRenderingContext2D,step:number):void {
  ctx.save();
  ctx.translate(34,-62+Math.sin(step*Math.PI*4)*.55);
  // The shared backing keeps this recognizably an observation mark, not
  // two disembodied world props or a fictitious container.
  ctx.lineWidth=1;
  ctx.strokeStyle='#84927a';
  ctx.fillStyle='rgba(21,37,27,.88)';
  ctx.beginPath();
  ctx.moveTo(-4,-9);ctx.lineTo(16,-9);ctx.quadraticCurveTo(21,-9,21,-4);
  ctx.lineTo(21,4);ctx.quadraticCurveTo(21,9,16,9);
  ctx.lineTo(-4,9);ctx.quadraticCurveTo(-9,9,-9,4);
  ctx.lineTo(-9,-4);ctx.quadraticCurveTo(-9,-9,-4,-9);ctx.closePath();
  ctx.fill();ctx.stroke();

  ctx.strokeStyle='#c08365';
  ctx.beginPath();
  ctx.moveTo(-5,4);ctx.lineTo(-6,0);ctx.lineTo(-2,-5);ctx.lineTo(3,-4);
  ctx.lineTo(6,0);ctx.lineTo(3,4);ctx.closePath();
  ctx.fillStyle=copperTone;ctx.fill();ctx.stroke();

  ctx.strokeStyle='#8e9287';
  ctx.beginPath();
  ctx.moveTo(9,4);ctx.lineTo(8,0);ctx.lineTo(11,-2);ctx.lineTo(13,-5);
  ctx.lineTo(16,-3);ctx.lineTo(18,1);ctx.lineTo(15,4);ctx.lineTo(12,3);ctx.closePath();
  ctx.fillStyle=charcoalTone;ctx.fill();ctx.stroke();
  ctx.restore();
}
