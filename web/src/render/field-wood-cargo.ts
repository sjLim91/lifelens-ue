import type { CivilizationWorldPayload, Resident } from '../runtime/core-types';
import { ownedMaterialUnits } from './production-material-presentation';

function positiveId(value:unknown):value is string {
  return typeof value==='string'&&/^[1-9]\d{0,19}$/.test(value)
    &&(value.length<20||value<='18446744073709551615');
}

/** Scope: a pending, spatial Core Wood transfer to a depot or construction site.
 * This is not a general inventory indicator or proof of equipment or grip.
 * Keep the historical name so FieldResidentMotion's same-token walk gate is unchanged. */
export function fieldWoodStoreToken(resident:Resident,world?:CivilizationWorldPayload,
  worldMinute?:number):string|undefined {
  const p=resident.presentation;
  if(resident.alive!==true||resident.hasPosition!==true||world?.available!==true
    ||!Number.isFinite(resident.gridX)||!Number.isFinite(resident.gridY)
    ||p?.active!==true||p.phase!=='Moving'||p.kind!=='Civilization'
    ||p.civilizationMaterial!=='Wood'||p.civilizationItem!=='RawMaterial'
    ||p.hasTargetGrid!==true||!Number.isFinite(p.targetGridX)||!Number.isFinite(p.targetGridY)
    ||!positiveId(p.contextActionToken)
    ||!Number.isSafeInteger(worldMinute)||!Number.isSafeInteger(p.issuedMinute)
    ||p.issuedMinute!<0||p.issuedMinute!>worldMinute!
    ||!Number.isSafeInteger(p.civilizationQuantity)||p.civilizationQuantity!<=0
    ||ownedMaterialUnits(resident.civilization?.inventory,'Wood')<p.civilizationQuantity!)return;
  if(p.civilizationIntent==='Store'&&(p.facilityAction===undefined||p.facilityAction==='None')
    &&positiveId(p.civilizationStorage)) {
    const depot=world.storages?.find(s=>s.id===p.civilizationStorage);
    if(!depot||depot.gridX!==p.targetGridX||depot.gridY!==p.targetGridY)return;
  } else if(p.civilizationIntent==='Craft'&&p.facilityAction==='DeliverMaterial'
    &&positiveId(p.facilityId)&&p.facilityKind&&p.facilityKind!=='None') {
    // Core publishes the precise construction site and requirements. Do not
    // infer a delivery from inventory, the nearest site, or completed work.
    const site=world.facilities?.find(f=>f.id===p.facilityId);
    if(!site||site.kind!==p.facilityKind||site.gridX!==p.targetGridX||site.gridY!==p.targetGridY
      ||(site.state!=='Planned'&&site.state!=='UnderConstruction')
      ||!site.requirements?.some(r=>r.material==='Wood'&&Number.isSafeInteger(r.required)
        &&Number.isSafeInteger(r.delivered)&&r.delivered>=0&&r.required>r.delivered))return;
  } else return;
  return p.contextActionToken;
}

/** Small time-varying load silhouette, anchored relative to the existing
 * painted body. It conveys material, not item count or a new skeleton. */
export function drawFieldWoodCargo(ctx:CanvasRenderingContext2D,step:number,narrow:boolean,grip?:[number,number]):void {
  ctx.save();
  if(grip)ctx.translate(...grip);
  else ctx.translate(narrow?11:0,-55+Math.sin(step*Math.PI*4)*1.2);
  ctx.rotate(narrow?-.29:-.16);
  const half=narrow?13:22;
  ctx.fillStyle='#684733';ctx.strokeStyle='#48342b';ctx.lineWidth=1.2;
  ctx.fillRect(-half,-4,half*2,8);
  ctx.strokeRect(-half,-4,half*2,8);
  ctx.beginPath();ctx.ellipse(half,0,3.2,4,0,0,Math.PI*2);
  ctx.fillStyle='#c09b69';ctx.fill();ctx.stroke();
  ctx.restore();
}
