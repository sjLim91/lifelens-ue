import type { Resident, ResidentPresentationDirective, TerrainWindow, WorldObjectsPayload, WorldSmartObject } from '../runtime/core-types';
import { WORLD_GRID_CONTRACT } from '../runtime/lifelens-contract';
import { localPaidWash } from './resident-semantic-motion';

/** Current physical facts only. Unknown/absent supplies suppress target-bound
 * gestures; playing a clip cannot acknowledge a token or consume an item. */
export class ResidentPhysicalTargets {
  private readonly objects = new Map<string, WorldSmartObject>();
  private readonly sanitationSites = new Map<string, NonNullable<WorldObjectsPayload['sanitationSites']>[number]>();
  private readonly chunks = new Map<string, TerrainWindow['chunks'][number]>();
  setObjects(world: WorldObjectsPayload): void {
    this.objects.clear();
    this.sanitationSites.clear();
    if(world.available!==true)return;
    for(const o of world.smartObjects??[])this.objects.set(o.id,o);
    for(const site of world.sanitationSites??[])this.sanitationSites.set(site.id,site);
  }
  sanitationSite(id: string | undefined) { return id ? this.sanitationSites.get(id) : undefined; }
  permitsDesignatedCarePose(resident: Resident, p: ResidentPresentationDirective | null): boolean {
    const id=p?.sanitationSiteId;
    if(p?.kind!=='Parenting'||p.parentingAction!=='ToiletAssist'||!id||id==='0')return true;
    // A carried child is co-located in both travel directions. Its proximity
    // (the DTO's generic Interacting phase) cannot establish on-site care.
    // Being at the reported real site is necessary, not a new care outcome.
    const site=this.sanitationSites.get(id);
    return !!site&&site.active===true&&(site.kind==='DesignatedArea'||site.kind==='DugPit')
      && resident.hasPosition===true&&Number.isSafeInteger(resident.gridX)&&Number.isSafeInteger(resident.gridY)
      && resident.gridX===site.gridX&&resident.gridY===site.gridY
      && p.hasTargetGrid===true&&p.targetGridX===site.gridX&&p.targetGridY===site.gridY;
  }
  setTerrain(terrain: TerrainWindow): void {
    this.chunks.clear();if(terrain.available!==true)return;
    for(const c of terrain.chunks)this.chunks.set(`${c.x}:${c.y}`,c);
  }
  allows(resident: Resident, p: ResidentPresentationDirective | null, x: number,z: number,centerX: number,centerY: number): boolean {
    if(!p?.active || p.kind!=='Physical' || p.phase!=='Interacting')return false;
    const {gridCellsPerChunk:span,worldUnitsPerChunk:size}=WORLD_GRID_CONTRACT;
    if(localPaidWash(p)){
      // Core has already paid on the first EmergencyUse tick. A remaining
      // empty container is not a failed wash; don't fabricate another target.
      if(resident.hasPosition!==true||!Number.isSafeInteger(resident.gridX)||!Number.isSafeInteger(resident.gridY))return false;
      const rx=(resident.gridX!/span-centerX-.5)*size,rz=(resident.gridY!/span-centerY-.5)*size;
      return Math.hypot(x-rx,z-rz)<=.65;
    }
    if(!p.hasTargetGrid || !Number.isFinite(p.targetGridX) || !Number.isFinite(p.targetGridY))return false;
    const tx=(p.targetGridX!/span-centerX-.5)*size,tz=(p.targetGridY!/span-centerY-.5)*size;
    if(Math.hypot(x-tx,z-tz)>.65)return false;
    if(p.hasObjectTarget){
      const object=this.objects.get(p.objectId??'');
      if(p.physicalGoal==='Wash'){
        // Reserving/arriving does not consume water. The full duration is
        // the initial unpaid Use; a lesser remaining duration proves payment.
        return p.objectKind==='Sink'&&object?.kind==='Sink'
          &&object.reservedById===resident.id
          &&resident.hasPosition===true&&resident.gridX===p.targetGridX&&resident.gridY===p.targetGridY
          &&object.gridX===p.targetGridX&&object.gridY===p.targetGridY
          &&Number.isSafeInteger(object.useDurationTicks)&&object.useDurationTicks>0
          &&typeof p.durationTicks==='number'&&Number.isSafeInteger(p.durationTicks)
          &&p.durationTicks>0&&p.durationTicks<object.useDurationTicks;
      }
      return !!object && object.kind===p.objectKind && Number.isFinite(object.gridX+object.gridY)
        && Math.hypot(object.gridX-p.targetGridX!,object.gridY-p.targetGridY!)<=1.5
        && (!object.reservedById || object.reservedById==='0' || object.reservedById===resident.id);
    }
    const hasMaterial=(material:string):boolean=>(resident.civilization?.inventory??[]).some(i=>i.item==='RawMaterial' && i.material===material && Number.isFinite(i.quantity) && i.quantity!>0);
    if(p.physicalGoal==='Eat')return hasMaterial('PlantFood');
    if(p.physicalGoal==='Drink' || p.physicalGoal==='Wash'){
      if(!p.directNaturalWaterSource)return hasMaterial('Water');
      const chunk=this.chunks.get(`${Math.floor(p.targetGridX!/span)}:${Math.floor(p.targetGridY!/span)}`);
      return !!chunk && !['None','Ocean','Coast'].includes(chunk.waterKind) && chunk.salinity!=='Salt' && chunk.salinity!=='Brackish'
        && Number.isFinite(chunk.waterAvailability) && chunk.waterAvailability>0;
    }
    if(p.physicalGoal==='Sleep')return true;
    return p.physicalGoal==='UseToilet' && (p.designatedSanitationSite===true || p.emergencyFallback===true);
  }
}
