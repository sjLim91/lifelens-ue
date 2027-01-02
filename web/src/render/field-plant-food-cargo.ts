import type { CivilizationWorldPayload, Resident } from '../runtime/core-types';
import { ownedMaterialUnits, PRODUCTION_MATERIALS } from './production-material-presentation';

const positiveId=(s:unknown):s is string=>typeof s==='string'
  &&/^[1-9]\d{0,19}$/.test(s)&&(s.length<20||s<='18446744073709551615');

/** A live attempt to carry owned plant food to the indicated depot. Neither
 * inventory alone nor the issued quantity proves that anything was deposited. */
export function fieldPlantFoodStoreKey(r:Resident,world?:CivilizationWorldPayload,minute?:number):string|undefined {
  const p=r.presentation;
  if(r.alive!==true||r.hasPosition!==true||world?.available!==true||p?.active!==true
    ||p.kind!=='Civilization'||p.civilizationIntent!=='Store'||p.phase!=='Moving'
    ||p.civilizationMaterial!=='PlantFood'||p.civilizationItem!=='RawMaterial'
    ||p.facilityAction!=='None'||!positiveId(p.contextActionToken)||!positiveId(p.civilizationStorage)
    ||!Number.isSafeInteger(p.issuedMinute)||!Number.isSafeInteger(minute)||p.issuedMinute!<0||p.issuedMinute!>minute!
    // The destination window must describe this task, not an earlier world
    // observation or a future minute after a rewind/restore.
    ||!Number.isSafeInteger(world.minute)||world.minute!<p.issuedMinute!||world.minute!>minute!
    ||!Number.isSafeInteger(p.durationTicks)||p.durationTicks!<=0||!Number.isSafeInteger(p.civilizationQuantity)
    ||p.civilizationQuantity!<=0||ownedMaterialUnits(r.civilization?.inventory,'PlantFood')<p.civilizationQuantity!
    ||p.hasTargetGrid!==true||!Number.isSafeInteger(p.targetGridX)||!Number.isSafeInteger(p.targetGridY))return;
  const depot=world.storages?.find(s=>s.id===p.civilizationStorage);
  if(!depot||depot.gridX!==p.targetGridX||depot.gridY!==p.targetGridY)return;
  return ['plantFood',p.contextActionToken,p.issuedMinute,depot.id,depot.gridX,depot.gridY,p.civilizationQuantity].join(':');
}

/** An unbound leafy silhouette in the actual carry grip; no bag, species or
 * discrete number of items inferred from Core's abstract PlantFood unit. */
export function drawFieldPlantFoodCargo(ctx:CanvasRenderingContext2D,grip:[number,number]):void {
  ctx.save();ctx.translate(...grip);
  ctx.fillStyle='#'+PRODUCTION_MATERIALS.PlantFood.color.toString(16);
  ctx.strokeStyle='#394e33';ctx.lineWidth=1.2;
  ctx.beginPath();ctx.moveTo(-5,2);
  ctx.quadraticCurveTo(-12,1,-13,-6);ctx.quadraticCurveTo(-7,-6,-3,-2);
  ctx.quadraticCurveTo(-5,-8,-2,-11);ctx.quadraticCurveTo(4,-7,3,-2);
  ctx.quadraticCurveTo(8,-7,12,-6);ctx.quadraticCurveTo(10,1,2,3);
  ctx.closePath();ctx.fill();ctx.stroke();
  ctx.beginPath();ctx.moveTo(-5,2);ctx.quadraticCurveTo(-1,1,3,-4);
  ctx.strokeStyle='#97ab72';ctx.stroke();ctx.restore();
}
