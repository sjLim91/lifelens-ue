import { resolveResidentSemanticMotion } from './resident-semantic-motion';
import { WORLD_GRID_CONTRACT } from '../runtime/lifelens-contract';
import { formingPottery } from './field-figure-gesture';
import { residentPortableRepair } from './resident-portable-repair';
import { ownedMaterialUnits } from './production-material-presentation';
import { isPortableRepairId as positiveU64 } from '../runtime/portable-repair-evidence';
import { residentLifeStageForAge } from './resident-life-presentation';
import { residentHuntPrey } from './resident-hunt-presentation';
import type { PhysicalArtifact, Resident, ResidentPresentationDirective, WildlifeAnimalObservation, WorldObjectsPayload } from '../runtime/core-types';

export type FieldInteractionPose =
  'idle'|'work'|'sleep'|'gather'|'build'|'craft'|'eat'|'drink'|'wash'|'tend'|'talk'|'teach'|'care'|'huntWatch'|'restLow'|'readRecord';
export interface FieldResidentAction {
  pose:FieldInteractionPose;
  /** Only explicitly selected working artifacts. Inventory ownership alone is not equip evidence. */
  tool:PhysicalArtifact|null;
  prey?:WildlifeAnimalObservation;
}

const fieldLifeStageScales: Readonly<Record<string, number>> = {
  Baby: .48, Toddler: .61, Child: .79, Teen: .93, YoungAdult: 1,
  Adult: 1, MiddleAge: .98, Elderly: .94,
};
export function fieldLifeStageScale(resident: Resident): number {
  const reported = resident.lifeStage;
  const stage = reported === undefined ? residentLifeStageForAge(resident.ageYears) : reported;
  return typeof stage === 'string' && Object.prototype.hasOwnProperty.call(fieldLifeStageScales, stage)
    ? fieldLifeStageScales[stage] : 1;
}

function nearReportedSite(p:ResidentPresentationDirective,x:number,y:number):boolean {
  // Local actions have no location; site-directed poses must be backed by
  // proximity to the very Core target (not an imaginary nearby workbench).
  if(p.hasTargetGrid!==true||typeof p.targetGridX!=='number'
    ||typeof p.targetGridY!=='number'
    ||!Number.isFinite(p.targetGridX)||!Number.isFinite(p.targetGridY))return false;
  return Number.isFinite(x)&&Number.isFinite(y)
    &&Math.hypot(p.targetGridX-x,p.targetGridY-y)<=3.5;
}

function selectedTool(p:ResidentPresentationDirective):PhysicalArtifact|null {
  const a=p.artifactTool;
  // Match existing activeArtifact() evidence; no implicit equipped inventory.
  if(p.civilizationIntent!=='Gather'
    ||typeof p.contextActionToken!=='string'
    ||!/^([1-9]\d{0,19})$/.test(p.contextActionToken)
    ||!a||typeof a.id!=='string'||!a.id||!Number.isFinite(a.durability)
    ||a.durability<=.02||!Array.isArray(a.parts)||a.parts.length<1
    ||a.parts.length>4
    ||a.parts.some(part=>!Number.isInteger(part.shape)
      ||part.shape<0||part.shape>5||!Number.isInteger(part.size)
      ||part.size<1||part.size>3||typeof part.material!=='string'))return null;
  return a;
}

/** Verify the actual Core contact cell and target before depicting a
 * restrained posture. Never expose a bodily output or add a privacy prop. */
function allowsFieldSanitationPose(resident:Resident,p:ResidentPresentationDirective,
  x:number,y:number,objects?:WorldObjectsPayload):boolean {
  const tx=p.targetGridX,ty=p.targetGridY;
  if(resident.hasPosition!==true||p.hasTargetGrid!==true
    ||typeof tx!=='number'||typeof ty!=='number'||!Number.isFinite(tx)||!Number.isFinite(ty)
    ||typeof p.durationTicks!=='number'||!Number.isFinite(p.durationTicks)||p.durationTicks<=0)return false;
  const cellSize=WORLD_GRID_CONTRACT.worldUnitsPerChunk/WORLD_GRID_CONTRACT.gridCellsPerChunk;
  const atContact=(gx:number|undefined,gy:number|undefined)=>gx!==undefined&&gy!==undefined
    &&Math.hypot(gx-tx,gy-ty)*cellSize<=.65;
  if(resident.gridX!==tx||resident.gridY!==ty||!atContact(x,y))return false;
  if(p.hasObjectTarget===true) {
    if(p.objectKind!=='Toilet'||!p.objectId||p.objectId==='0'||objects?.available!==true)return false;
    const object=objects.smartObjects?.find(o=>o.id===p.objectId);
    return !!object&&object.kind==='Toilet'
      &&Math.hypot(object.gridX-tx,object.gridY-ty)<=1.5
      &&(!object.reservedById||object.reservedById==='0'||object.reservedById===resident.id);
  }
  if(p.designatedSanitationSite===true) {
    if(!p.sanitationSiteId||p.sanitationSiteId==='0'||objects?.available!==true)return false;
    const site=objects.sanitationSites?.find(s=>s.id===p.sanitationSiteId);
    return !!site&&site.active===true&&(site.kind==='DesignatedArea'||site.kind==='DugPit')
      &&site.gridX===tx&&site.gridY===ty;
  }
  // Emergency clearance is a Core-selected contact cell, never a built site.
  return p.emergencyFallback===true && (!p.sanitationSiteId||p.sanitationSiteId==='0');
}

/** A reserved Fridge/Sink is paid on its first use tick, never on arrival.
 * A zero stock count could be a failed attempt or the last unit just used. */
export function reservedConsumptionStage(resident:Resident,objects?:WorldObjectsPayload):'pending'|'ongoing'|undefined {
  const p=resident.presentation;
  if(p?.active!==true||p.kind!=='Physical'||p.phase!=='Interacting'
    ||(p.physicalGoal!=='Eat'&&p.physicalGoal!=='Drink'&&p.physicalGoal!=='Wash'))return;
  if(p.physicalGoal==='Wash'&&p.directNaturalWaterSource===true)return;
  const kind=p.physicalGoal==='Eat'?'Fridge':'Sink';
  if(p.hasObjectTarget!==true||p.objectKind!==kind||!p.objectId||p.objectId==='0'
    ||p.hasTargetGrid!==true||resident.hasPosition!==true
    ||resident.gridX!==p.targetGridX||resident.gridY!==p.targetGridY
    ||objects?.available!==true)return;
  const object=objects.smartObjects?.find(o=>o.id===p.objectId);
  if(object?.kind!==kind
    ||object.gridX!==p.targetGridX||object.gridY!==p.targetGridY
    ||!Number.isSafeInteger(object.useDurationTicks)||object.useDurationTicks<=0
    ||typeof p.durationTicks!=='number'||!Number.isSafeInteger(p.durationTicks)
    ||p.durationTicks<=0||p.durationTicks>object.useDurationTicks)return;
  const firstTick=p.durationTicks===object.useDurationTicks;
  if(object.reservedById!==resident.id){
    // WorldSession samples objects less often than resident actions. The
    // first use of the matching Fridge or non-natural Sink has not paid yet,
    // even if the last sampled owner was explicitly empty before reservation.
    if(firstTick&&object.reservedById==='0'
      &&(kind==='Fridge'||p.directNaturalWaterSource===false))return 'pending';
    return;
  }
  return firstTick?'pending':'ongoing';
}

/** A physical object's stated kind and contact cell belong to the same
 * authoritative resident observation, unlike the slower world-object cache.
 * Only contradictions in that resident observation can suppress the pose
 * here; keep all established handling of unknown/cached reservation facts. */
function contradictsReportedObjectContact(resident:Resident,p:ResidentPresentationDirective,
  expected:'Bed'|'Fridge'|'Sink'):boolean {
  if(p.hasObjectTarget!==true)return false;
  if(typeof p.objectKind==='string'&&['Bed','Toilet','Sink','Fridge','Chair','Table','Sofa'].includes(p.objectKind)
    &&p.objectKind!==expected)return true;
  return p.hasTargetGrid===true&&Number.isSafeInteger(p.targetGridX)
    &&Number.isSafeInteger(p.targetGridY)
    &&resident.hasPosition===true&&Number.isSafeInteger(resident.gridX)
    &&Number.isSafeInteger(resident.gridY)
    &&(resident.gridX!==p.targetGridX||resident.gridY!==p.targetGridY);
}

function blocksFieldObjectConsumption(resident:Resident,p:ResidentPresentationDirective,
  objects?:WorldObjectsPayload):boolean {
  if(reservedConsumptionStage(resident,objects)==='pending')return true;
  return p.directNaturalWaterSource!==true
    &&contradictsReportedObjectContact(resident,p,p.physicalGoal==='Eat'?'Fridge':'Sink');
}

const none:FieldResidentAction={pose:'idle',tool:null};
/** Core event/phase only: no simulated items, no promised outcomes. */
export function fieldResidentAction(resident:Resident,x:number,y:number,target?:{x:number;y:number},animals?:readonly WildlifeAnimalObservation[],objects?:WorldObjectsPayload):FieldResidentAction {
  const p=resident.presentation;
  if(resident.alive===false||!p?.active||p.phase!=='Interacting')return none;
  if(p.kind==='Physical') {
    switch(p.physicalGoal){
      case 'Sleep':return contradictsReportedObjectContact(resident,p,'Bed')
        ?none:{pose:'sleep',tool:null};
      case 'Eat':
      case 'Drink':
        if(blocksFieldObjectConsumption(resident,p,objects))return none;
        return {pose:p.physicalGoal==='Drink'?'drink':'eat',tool:null};
      case 'Wash':return blocksFieldObjectConsumption(resident,p,objects)?none:{pose:'wash',tool:null};
      case 'UseToilet':return allowsFieldSanitationPose(resident,p,x,y,objects) ? {pose:'restLow',tool:null} : none;
      default:return none;
    }
  }
  if(p.kind!=='Civilization'){
    // For a designated escort, the target grid is the child, not the toilet.
    // Core only allows contact at the active site's exact cell.
    if(p.kind==='Parenting'&&p.parentingAction==='ToiletAssist'&&p.sanitationSiteId!==undefined&&p.sanitationSiteId!=='0'){
      const site=objects?.available===true?objects.sanitationSites?.find(s=>s.id===p.sanitationSiteId):undefined;
      if(!site||site.active!==true||(site.kind!=='DesignatedArea'&&site.kind!=='DugPit')||
        resident.hasPosition!==true||resident.gridX!==site.gridX||resident.gridY!==site.gridY||
        p.hasTargetGrid!==true||p.targetGridX!==site.gridX||p.targetGridY!==site.gridY)return none;
    }
    const nearbyResident=target!==undefined&&Math.hypot(target.x-x,target.y-y)<=3.5;
    const motion=resolveResidentSemanticMotion(p,{moving:false,nearbyResident});
    if(motion==='teach'||motion==='care')return {pose:motion,tool:null};
    if(motion==='talk'||motion==='comfort'||motion==='reconcile'||motion==='interact')
      return {pose:'talk',tool:null};
    return none;
  }
  if(p.civilizationExperiment==='ReadArtifactRecord'){
    // The token identifies the intended design and the actor's ledger reports
    // a record, not its form, material or placement. Show attention, not a prop.
    const count=resident.civilization?.invention?.recordCount;
    if(resident.alive!==true||!positiveU64(resident.id)||resident.hasPosition!==true||
      resident.gridX!==x||resident.gridY!==y||!Number.isSafeInteger(x)||!Number.isSafeInteger(y)||
      p.active!==true||p.civilizationIntent!=='Experiment'||p.civilizationTechnique!=='None'||
      p.civilizationItem!=='RawMaterial'||p.civilizationQuantity!==0||p.artifactTool!==null||
      p.hasTargetGrid!==false||p.hasObjectTarget!==false||p.objectId!=='0'||p.facilityId!=='0'||
      p.facilityAction!=='None'||p.targetResidentId!=='0'||p.civilizationStorage!=='0'||
      !positiveU64(p.contextActionToken)||!positiveU64(p.civilizationResourceNode)||
      typeof p.durationTicks!=='number'||!Number.isSafeInteger(p.durationTicks)||p.durationTicks<=0||
      typeof count!=='number'||!Number.isSafeInteger(count)||count<1)return none;
    return {pose:'readRecord',tool:null};
  }
  if(p.civilizationExperiment==='RecordArtifact'){
    // This subtype requests one unit of wood/clay for the maker's own
    // design. An issued attempt is not a paid or completed tablet.
    const material=p.civilizationMaterial;
    if(resident.alive!==true||resident.hasPosition!==true||resident.gridX!==x||resident.gridY!==y
      ||!Number.isSafeInteger(x)||!Number.isSafeInteger(y)||p.civilizationIntent!=='Experiment'
      ||p.civilizationTechnique!=='None'||p.civilizationItem!=='RecordTablet'
      ||p.civilizationQuantity!==1||(material!=='Wood'&&material!=='Clay')
      ||p.hasTargetGrid!==false||p.hasObjectTarget!==false||p.facilityId!=='0'||p.facilityAction!=='None'
      ||!positiveU64(p.contextActionToken)||!positiveU64(p.civilizationResourceNode)
      ||typeof p.durationTicks!=='number'||!Number.isSafeInteger(p.durationTicks)||p.durationTicks<=0
      ||!resident.civilization?.invention?.techniques?.some(t=>t.designId===p.civilizationResourceNode&&t.reproducible===true)
      ||ownedMaterialUnits(resident.civilization.inventory,material)<1)return none;
    return {pose:'craft',tool:null};
  }
  if(formingPottery(p))return {pose:'craft',tool:null};
  if (p.civilizationIntent==='Hunt') {
    const prey=residentHuntPrey(resident,animals,x,y);
    return prey ? {pose:'huntWatch',tool:null,prey} : none;
  }
  if(p.civilizationIntent==='Experiment'&&p.civilizationExperiment==='RepairArtifact'){
    // Reuse empty-handed work motion in place. Do not draw the artifact as
    // equipped: the DTO gives a work target, not a grip or placement.
    return residentPortableRepair(resident,p) ? {pose:'work',tool:null} : none;
  }
  const proximate=nearReportedSite(p,x,y);
  if(p.civilizationIntent==='Gather') {
    // The Core's explicit zero token is the already executed activity read
    // model, not a pending hand-to-resource action. Missing legacy tokens
    // retain their old presentation behavior.
    if(p.contextActionToken==='0')return none;
    if(!proximate||!p.civilizationResourceNode
      ||!p.civilizationMaterial||p.civilizationMaterial==='Unknown')return none;
    return {pose:'gather',tool:selectedTool(p)};
  }
  if(p.civilizationIntent==='Craft'||p.civilizationIntent==='Experiment') {
    const action=p.facilityAction;
    if((action==='Work'||action==='Repair'||(action==='Improve'&&p.contextActionToken!=='0'))&&proximate
      &&p.facilityId&&p.facilityId!=='0')return {pose:'build',tool:null};
    if(['Plant','Water','Tend','Harvest'].includes(action??'')
      &&proximate&&p.facilityKind==='CultivatedPlot'
      &&p.facilityId&&p.facilityId!=='0')return {pose:'tend',tool:null};
    // Facility craft or explicit local technique without fabricating an asset.
    if(!action||action==='None') {
      const local=p.hasTargetGrid===false && !!p.civilizationTechnique
        &&p.civilizationTechnique!=='None'
        &&typeof p.contextActionToken==='string' &&p.contextActionToken!=='0';
      const facility=proximate&&p.facilityKind==='WorkSurface'
        &&p.facilityId&&p.facilityId!=='0';
      if(local||facility)return {pose:'craft',tool:null};
    }
    if(proximate&&p.facilityId&&p.facilityId!=='0'
      &&['Fuel','Ignite','CollectCharcoal','LoadSmeltCharge',
        'CollectMetal','DeliverMaterial'].includes(action??''))
      return {pose:'work',tool:null};
  }
  // Completed storage transfers can retain the Interacting read-model phase.
  // The explicit zero token is a receipt, not ongoing hand work.
  if((p.civilizationIntent==='Store'||p.civilizationIntent==='Retrieve')
    &&p.contextActionToken!=='0'
    &&proximate&&p.civilizationStorage)return {pose:'work',tool:null};
  return none;
}

/** Each part is faithfully 2D-rendered from Core structural shape/material. */
export function drawFieldArtifact(ctx:CanvasRenderingContext2D,a:PhysicalArtifact):void {
  const colors:Record<string,string>={
    Wood:'#715038',Fiber:'#b69c6b',Hide:'#96744c',Clay:'#ad7654',
    Flint:'#65716d',Bronze:'#a58648',CopperMetal:'#b5764f',
  };
  ctx.save();ctx.translate(26,-56);ctx.rotate(-.21);
  for(const [i,p] of a.parts.entries()){
    const s=p.size;
    const y=-i*3.5;
    ctx.fillStyle=colors[p.material]??'#858a89';
    ctx.strokeStyle='#454d47';ctx.lineWidth=1.3;
    ctx.beginPath();
    switch(p.shape){
      case 0:ctx.rect(-3,y-23*s,6,23*s);break;
      case 1:ctx.moveTo(0,y-11*s);ctx.lineTo(10*s,y-2);
        ctx.lineTo(0,y+2);ctx.lineTo(-10*s,y-2);ctx.closePath();break;
      case 2:ctx.moveTo(0,y-17*s);ctx.lineTo(7*s,y+2);
        ctx.lineTo(-7*s,y+2);ctx.closePath();break;
      case 3:{
        // Project the bowl itself; Core does not expose the amount or kind of any contents.
        const lip=y-7.8*s,r=6*s,rise=2.3*s;
        ctx.moveTo(-r,lip);
        ctx.quadraticCurveTo(-r*.8,y+.8*s,0,y+.8*s);
        ctx.quadraticCurveTo(r*.8,y+.8*s,r,lip);
        ctx.closePath();ctx.fill();ctx.stroke();
        ctx.beginPath();ctx.ellipse(0,lip,r,rise,0,0,Math.PI*2);ctx.fill();ctx.stroke();
        ctx.save();ctx.fillStyle='rgba(43,35,32,.4)';
        ctx.beginPath();ctx.ellipse(0,lip,r*.8,rise*.56,0,0,Math.PI*2);ctx.fill();ctx.restore();
        continue;
      }
      case 4:ctx.ellipse(0,y-3*s,7*s,2.8*s,0,0,Math.PI*2);break;
      case 5:ctx.arc(0,y-5*s,4*s,0,Math.PI*2);break;
    }
    ctx.fill();ctx.stroke();
  }
  ctx.restore();
}
