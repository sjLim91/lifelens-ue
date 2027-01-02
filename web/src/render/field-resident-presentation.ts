import {stridePlan,travel,type Crossing,type FootTrack} from './field-walk';
import { gestureFor } from './field-figure-gesture';
import type { FigureCondition } from './field-figure-motion';
import type { FieldSpritePainter } from './field-asset-atlas';
import { drawFieldPlantFoodCargo, fieldPlantFoodStoreKey } from './field-plant-food-cargo';
import { drawFieldWoodCargo, fieldWoodStoreToken } from './field-wood-cargo';
import { drawFieldCopperChargeCargo, fieldCopperChargeKey } from './field-copper-charge-cargo';
import type { CivilizationWorldPayload, PhysicalArtifact, Resident, WildlifeAnimalObservation, WorldObjectsPayload } from '../runtime/core-types';
import { WORLD_GRID_CONTRACT } from '../runtime/lifelens-contract';
import { WORLD_PRESENTATION } from './world-presentation-config';
import { ownedMaterialUnits } from './production-material-presentation';
import { observedFieldIris } from './resident-eye-palette';
import { fieldVisualUnit } from './field-scene-clarity';
import { deriveResidentLifeVisualState } from './resident-life-presentation';
import { validWornPrimitiveWrap } from './resident-worn-garment';
import { drawFieldArtifact, fieldResidentAction, type FieldInteractionPose } from './field-resident-actions';

export type FieldFacing = 'E'|'SE'|'S'|'SW'|'W'|'NW'|'N'|'NE';
export type FieldActionPose = FieldInteractionPose | 'walk';
export interface FieldResidentFrame {
  facing:FieldFacing;
  displayFacing?:FieldFacing;
  pose:FieldActionPose;
  /** 0..1, only active immediately after a real observed Core displacement. */
  step:number;
  track?:FootTrack;
  ground?:{x:number;y:number};
  breath?:number;
  tool?:PhysicalArtifact|null;
  woodCargo?:true;
  copperChargeCargo?:true;
  plantFoodCargo?:true;
}
export interface FieldResidentPalette {
  faceShape?:number;
  iris?:string;
  skin:string;
  skinShadow:string;
  hair:string;
  hairLight:string;
  outfit:string;
  outfitShadow:string;
  trim:string;
  hairStyle:number;
  build:number;
  height:number;
}

const dirs:readonly FieldFacing[]=['E','SE','S','SW','W','NW','N','NE'];
const finite=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v);
const safe01=(v:unknown,defaultValue=.5)=>finite(v)?Math.max(0,Math.min(1,v)):defaultValue;
const choose=<T>(list:readonly T[],unit:number)=>list[Math.min(list.length-1,Math.floor(unit*list.length))];
/** Sprite direction is discrete; Core movement and target remain untouched. */
// Rotate through the existing eight views, leaving the measured heading
// untouched for action selection. One sector takes roughly one field frame.
function turnView(from:FieldFacing,to:FieldFacing,elapsed:number):FieldFacing{
  const start=dirs.indexOf(from);
  const delta=(dirs.indexOf(to)-start+12)%8-4;
  const steps=Math.min(Math.abs(delta),Math.round(Math.max(0,elapsed)/40));
  return dirs[(start+Math.sign(delta)*steps+8)%8];
}
export function fieldHeading(dx:number,dy:number):FieldFacing|null {
  if(!finite(dx)||!finite(dy)||Math.hypot(dx,dy)<.0001)return null;
  const sector=(Math.round(Math.atan2(dy,dx)*4/Math.PI)+8)%8;
  return dirs[sector];
}

/** Face the real construction contact, not an old travel direction or the
 * default south pose on first sight. No facility match means no correction. */
function fieldConstructionHeading(
  resident:Resident,x:number,y:number,world?:CivilizationWorldPayload,worldMinute?:number,
):FieldFacing|null {
  const p=resident.presentation,token=p?.contextActionToken;
  if(resident.hasPosition!==true||!finite(resident.gridX)||!finite(resident.gridY)
    ||p?.active!==true||p.phase!=='Interacting'||p.kind!=='Civilization'
    ||p.civilizationIntent!=='Craft'||(p.facilityAction!=='Work'&&p.facilityAction!=='Improve'&&p.facilityAction!=='DeliverMaterial')
    ||typeof token!=='string'||!/^[1-9]\d{0,19}$/.test(token)
    ||!finite(p.durationTicks)||p.durationTicks<=0
    ||!p.facilityId||p.facilityId==='0'||!p.facilityKind||p.hasTargetGrid!==true
    ||!finite(p.targetGridX)||!finite(p.targetGridY)||world?.available!==true)return null;
  const facility=world.facilities?.find(f=>f.id===p.facilityId);
  if(!facility||facility.kind!==p.facilityKind
    ||(p.facilityAction==='Improve' ? facility.state!=='Operational'||!facility.active
      : facility.state!=='UnderConstruction'&&facility.state!=='Planned')
    ||facility.gridX!==p.targetGridX||facility.gridY!==p.targetGridY)return null;
  if(p.facilityAction==='DeliverMaterial'){
    // Face only the live, unpaid material delivery. Ownership alone does
    // not identify a work site or imply that a material is hand-equipped.
    if(resident.alive!==true||!isPositiveU64(token)||!isPositiveU64(p.facilityId)
      ||p.civilizationItem!=='RawMaterial'||!p.civilizationMaterial
      ||!Number.isSafeInteger(p.civilizationQuantity)||p.civilizationQuantity!<=0
      ||!Number.isSafeInteger(worldMinute)||!Number.isSafeInteger(p.issuedMinute)
      ||p.issuedMinute!<0||world.minute!==worldMinute||p.issuedMinute!>worldMinute!
      ||ownedMaterialUnits(resident.civilization?.inventory,p.civilizationMaterial)<p.civilizationQuantity!
      ||!facility.requirements?.some(q=>q.material===p.civilizationMaterial
        &&Number.isSafeInteger(q.required)&&Number.isSafeInteger(q.delivered)
        &&q.delivered>=0&&q.required>q.delivered))return null;
    // A render-space departure is not the observed contact point.
    if(resident.gridX!==x||resident.gridY!==y
      ||Math.abs(x-facility.gridX)>1||Math.abs(y-facility.gridY)>1)return null;
  }
  const cell=WORLD_GRID_CONTRACT.worldUnitsPerChunk/WORLD_GRID_CONTRACT.gridCellsPerChunk;
  const reach=WORLD_PRESENTATION.production.interactionDistance/cell;
  if(!finite(x)||!finite(y)||Math.hypot(x-facility.gridX,y-facility.gridY)>reach
    ||Math.hypot(resident.gridX-facility.gridX,resident.gridY-facility.gridY)>reach)return null;
  return fieldHeading(facility.gridX-x,facility.gridY-y);
}

/**
 * Rendered appearance is a stable, local interpretation of Core identity
 * and optional genetics: not a simulation of phenotypes/ethnicity.
 * No random() or clock dependency, stable across camera/reload/observer.
 */
export function fieldResidentPalette(r:Resident):FieldResidentPalette {
  const h=(salt:number)=>fieldVisualUnit(r.id,0,0,salt);
  const g=r.genetics??{};
  const skin=choose([
    ['#edd3b0','#cda27b'],['#e6bb94','#bd8b69'],
    ['#d8a47e','#af7457'],['#b98766','#926549'],
    ['#986d51','#79513f'],['#71503f','#593b31'],
  ],safe01(g.skinTone,h(111)));
  const hair=choose([
    ['#252a2b','#59615b'],['#39302b','#766253'],
    ['#5b3d2b','#977354'],['#75503a','#b38960'],
    ['#9b815f','#c8a97d'],['#5c5154','#a09a98'],
  ],safe01(g.hairPigment,h(112)));
  const clothing=choose([
    ['#687c61','#435d54','#bdc39a'],['#bd8167','#875a51','#e6c7a0'],
    ['#688a92','#426779','#c0d0bf'],['#9c8a62','#74664a','#e1cd98'],
    ['#98768a','#715b7a','#d8b4bc'],['#668b70','#3f6853','#e0d19c'],
    ['#8e6b54','#62503e','#c4b58f'],['#78829a','#4e607b','#c9d1e0'],
  ],h(113));
  return {
    faceShape:finite(g.faceShape)&&g.faceShape>=0&&g.faceShape<=1?g.faceShape:undefined,
    iris:observedFieldIris(g.eyePigment),
    skin:skin[0],skinShadow:skin[1],hair:hair[0],hairLight:hair[1],
    outfit:clothing[0],outfitShadow:clothing[1],trim:clothing[2],
    hairStyle:Math.floor(h(114)*4),
    build:.9+safe01(g.buildPotential,h(115))*.25,
    height:.92+safe01(g.heightPotential,h(116))*.19,
  };
}
// Do not infer mood or illness from the task, inventory or appearance.
export function fieldFigureCondition(r:Resident):FigureCondition {
  const {belly}=deriveResidentLifeVisualState(r);
  const stage=r.health?.stage;
  const unwell=stage==='Ill'||stage==='Critical'||stage==='Injured';
  const valence=r.emotion?.valence;
  const mood=typeof valence==='number'&&Number.isFinite(valence)&&Math.abs(valence)<=1?valence:0;
  const garment=r.civilization?.wornGarment;
  const worn=validWornPrimitiveWrap(garment);
  return {cut:Math.floor(fieldVisualUnit(r.id,0,0,123)*4),
    worn:worn&&garment.durability!<.35,fine:worn&&garment.quality!>=.7,
    belly,unwell,expression:unwell||mood<-.4?'frown':mood>.4?'smile':undefined};
}
interface CoreMotionSample {
  minute:number; x:number; y:number; token:string; still:boolean;
}
const isPositiveU64=(value:unknown):value is string=>typeof value==='string'
  && /^[1-9]\d{0,19}$/.test(value)
  && (value.length<20 || value<='18446744073709551615');
/** Only face the reported ignition target. Never depict a flame, consume
 * fuel, wait a nominal duration or change when this action starts/ends. */
function fieldIgniteHeading(resident:Resident,x:number,y:number,
  world:CivilizationWorldPayload|undefined,worldMinute:number|undefined):FieldFacing|null {
  const p=resident.presentation;
  if(resident.alive!==true||resident.hasPosition!==true
    ||p?.active!==true||p.phase!=='Interacting'||p.kind!=='Civilization'
    ||p.civilizationIntent!=='Craft'||p.civilizationTechnique!=='FireMaking'
    ||p.facilityAction!=='Ignite'||p.facilityKind!=='FirePit'
    ||!isPositiveU64(p.contextActionToken)||!isPositiveU64(p.facilityId)
    ||!finite(p.durationTicks)||p.durationTicks<=0||p.hasTargetGrid!==true
    ||!finite(p.targetGridX)||!finite(p.targetGridY)||world?.available!==true
    ||!finite(world.minute)||!finite(worldMinute)||!finite(p.issuedMinute)
    ||p.issuedMinute<0||world.minute<p.issuedMinute||world.minute>worldMinute)return null;
  // Core contextActionTimeoutMinutes(Civilization) in ContextAction.h.
  if(worldMinute-p.issuedMinute>=120)return null;
  const pit=world.facilities?.find(f=>f.id===p.facilityId);
  if(!pit||pit.kind!=='FirePit'||pit.state!=='Operational'||pit.active!==true
    ||pit.lit!==false||!finite(pit.fuelUnits)||pit.fuelUnits<=0
    ||pit.gridX!==p.targetGridX||pit.gridY!==p.targetGridY)return null;
  // Match Core's one-cell contact including diagonal neighbors.
  const near=(gx:number|undefined,gy:number|undefined)=>finite(gx)&&finite(gy)
    &&Math.abs(gx-pit.gridX)<=1&&Math.abs(gy-pit.gridY)<=1;
  if(!near(resident.gridX,resident.gridY)||!near(x,y))return null;
  return fieldHeading(pit.gridX-x,pit.gridY-y);
}

/** Tend faces only the current Core-backed planted plot, never a stale
 * target or an inferred tool. This cannot change action or travel selection. */
function fieldTendHeading(
  resident:Resident,x:number,y:number,world:CivilizationWorldPayload|undefined,worldMinute:number|undefined,
):FieldFacing|null {
  const p=resident.presentation;
  if(resident.alive!==true||resident.hasPosition!==true||!finite(resident.gridX)||!finite(resident.gridY)
    ||p?.active!==true||p.phase!=='Interacting'||p.kind!=='Civilization'
    ||p.civilizationIntent!=='Craft'||p.facilityAction!=='Tend'
    ||!isPositiveU64(p.contextActionToken)||!finite(p.durationTicks)||p.durationTicks<=0
    ||!p.facilityId||p.facilityId==='0'||p.facilityKind!=='CultivatedPlot'||p.hasTargetGrid!==true
    ||!finite(p.targetGridX)||!finite(p.targetGridY)||world?.available!==true
    ||!finite(world.minute)||!finite(worldMinute)||!finite(p.issuedMinute)
    ||world.minute<p.issuedMinute||world.minute>worldMinute)return null;
  const plot=world.facilities?.find(f=>f.id===p.facilityId);
  if(!plot||plot.kind!=='CultivatedPlot'||plot.state!=='Operational'||plot.active!==true||plot.cropPlanted!==true
    ||plot.gridX!==p.targetGridX||plot.gridY!==p.targetGridY)return null;
  // Core's interaction target allows at most one grid cell on either axis.
  if(!finite(x)||!finite(y)||Math.abs(resident.gridX-plot.gridX)>1||Math.abs(resident.gridY-plot.gridY)>1
    ||Math.abs(x-plot.gridX)>1||Math.abs(y-plot.gridY)>1)return null;
  return fieldHeading(plot.gridX-x,plot.gridY-y);
}
interface MotionMemory {
  path?:Crossing & {heading?:FieldFacing};
  coreSample?:CoreMotionSample;
  observedGridMinute?:number;
  recordAction?:{token:string;started:number};
  x:number;y:number;facing:FieldFacing;movementAt:number;walkStarted:number;lastSeenAt:number;
  woodStoreToken?:string;woodMotionToken?:string;washObservedAt?:number;
  observedCargoKey?:string;observedCargoMotion?:string;observedCargoMinute?:number;
}
/**
 * A new Core position is evidence of displacement, but target/intent alone
 * is NOT evidence of walking. Large unseen jumps never animate as steps.
 * The short visual pulse expires even if the Core view is drawn every frame.
 */
export class FieldResidentMotion {
  private readonly positions=new Map<string,MotionMemory>();
  constructor(private readonly bridgeObservedWalk=false){}
  frame(r:Resident,x:number,y:number,nowMs:number,target?:{x:number;y:number},animals?:readonly WildlifeAnimalObservation[],objects?:WorldObjectsPayload,world?:CivilizationWorldPayload,worldMinute?:number,authoritativeTarget?:Resident,cellToSize?:number):FieldResidentFrame {
    const validPosition=finite(x)&&finite(y);
    const prev=this.positions.get(r.id);
    const p=r.presentation;
    const previousCore=prev?.coreSample;
    // Repainting the same Core minute is not a second stationary observation.
    const fresh=prev!==undefined&&finite(nowMs)&&nowMs>=prev.lastSeenAt
      &&nowMs-prev.lastSeenAt<=5000;
    // A local experiment has no target grid to stop the preceding gait.
    // Require two consecutive Core observations of the same exact cell:
    // interpolation, repeated painting, a gap or the arrival step is not that evidence.
    const observedGridMinute=validPosition&&r.alive===true&&r.hasPosition===true
      &&isPositiveU64(r.id)&&Number.isSafeInteger(worldMinute)&&worldMinute!==undefined
      &&worldMinute>=0&&Number.isSafeInteger(x)&&Number.isSafeInteger(y)&&r.gridX===x&&r.gridY===y
      ?worldMinute:undefined;
    const stationaryObservedCell=fresh&&observedGridMinute!==undefined
      &&prev?.observedGridMinute!==undefined&&observedGridMinute===prev.observedGridMinute+1
      &&prev.x===x&&prev.y===y;
    const stationaryFriction=stationaryObservedCell&&p?.kind==='Civilization'&&p.active===true&&p.phase==='Interacting'
      &&p.civilizationIntent==='Experiment'&&p.civilizationExperiment==='FrictionWood'
      &&p.civilizationTechnique==='FireMaking'&&p.civilizationMaterial==='Wood'
      &&p.civilizationItem==='RawMaterial'&&p.civilizationQuantity===0
      &&isPositiveU64(p.contextActionToken)&&typeof p.durationTicks==='number'
      &&Number.isSafeInteger(p.durationTicks)&&p.durationTicks>0
      &&typeof p.issuedMinute==='number'&&Number.isSafeInteger(p.issuedMinute)
      &&p.issuedMinute>=0&&observedGridMinute!==undefined&&p.issuedMinute<=observedGridMinute
      &&p.hasTargetGrid===false&&p.hasObjectTarget===false&&p.facilityAction==='None'
      &&p.facilityId==='0'&&p.objectId==='0'&&p.targetResidentId==='0'
      &&p.civilizationResourceNode==='0'&&p.civilizationStorage==='0'&&p.artifactTool===null;
    // The same stationary evidence may end a stale gait for a live ignition,
    // but only when the actual unlit, fueled FirePit/target still agrees with
    // the current Core observation. Reuse the existing contact authority.
    const stationaryIgnite=stationaryObservedCell&&p?.facilityAction==='Ignite'
      &&observedGridMinute!==undefined&&world?.minute===observedGridMinute
      &&Number.isSafeInteger(p.durationTicks)&&Number.isSafeInteger(p.issuedMinute)
      &&Number.isSafeInteger(p.targetGridX)&&Number.isSafeInteger(p.targetGridY)
      &&p.hasObjectTarget===false&&p.objectId==='0'&&p.targetResidentId==='0'
      &&p.civilizationResourceNode==='0'&&p.civilizationStorage==='0'&&p.artifactTool===null
      &&p.civilizationQuantity===0&&p.civilizationItem==='RawMaterial'
      &&fieldIgniteHeading(r,x,y,world,worldMinute)!==null;
    const actorAssistToken=p?.kind==='Parenting'&&p.parentingAction==='ToiletAssist'
      &&p.active===true&&p.phase==='Interacting'&&isPositiveU64(p.contextActionToken)
      ?p.contextActionToken:undefined;
    const authoritative=actorAssistToken!==undefined&&validPosition&&r.alive===true&&r.hasPosition===true
      &&Number.isSafeInteger(worldMinute)&&worldMinute!==undefined&&worldMinute>=0
      &&Number.isSafeInteger(r.gridX)&&Number.isSafeInteger(r.gridY)&&r.gridX===x&&r.gridY===y;
    const coreSample=authoritative?{
      minute:worldMinute!,x,y,token:actorAssistToken!,still:fresh&&previousCore!==undefined
        &&previousCore.token===actorAssistToken
        &&previousCore.x===x&&previousCore.y===y
        &&(worldMinute===previousCore.minute+1 || (worldMinute===previousCore.minute&&previousCore.still)),
    }:undefined;
    const childAtContact=authoritativeTarget?.alive===true&&authoritativeTarget.hasPosition===true
      &&isPositiveU64(p?.targetResidentId)&&p.targetResidentId!==r.id
      &&authoritativeTarget.id===p.targetResidentId
      &&authoritativeTarget.gridX===x&&authoritativeTarget.gridY===y;
    const assistAction=coreSample?.still===true&&prev?.x===x&&prev.y===y
      &&isPositiveU64(p?.sanitationSiteId)&&finite(p.durationTicks)&&p.durationTicks>0
      &&childAtContact ? fieldResidentAction(r,x,y,{x,y},animals,objects) : undefined;
    const stationaryAssist=assistAction?.pose==='care';
    // Resolve this contact before the locomotion pulse. A final grid step can
    // reach the sleep target in the same Core sample that starts sleeping.
    const sleepAction=p?.kind==='Physical'&&p.physicalGoal==='Sleep'
      ?fieldResidentAction(r,x,y,target,animals,objects):undefined;
    const sleepAtContact=sleepAction?.pose==='sleep'&&validPosition&&r.hasPosition!==false;
    const washAtContact=p?.kind==='Physical'&&p.physicalGoal==='Wash'
      &&p.active===true&&p.phase==='Interacting'
      &&finite(p.durationTicks)&&p.durationTicks>0&&validPosition
      &&r.alive!==false&&r.hasPosition===true&&r.gridX===x&&r.gridY===y
      &&p.hasTargetGrid===true&&p.targetGridX===x&&p.targetGridY===y;
    const washAction=p?.kind==='Physical'&&p.physicalGoal==='Wash'
      ?fieldResidentAction(r,x,y,target,animals,objects):undefined;
    // Start on the first observed wash, not a reserved Sink's unpaid arrival.
    // A restored contact has no authoritative elapsed visual age.
    const washObservedAt=washAtContact&&washAction?.pose==='wash'
      ?(prev?.washObservedAt!==undefined&&prev.x===x&&prev.y===y
        &&nowMs>=prev.lastSeenAt&&nowMs-prev.lastSeenAt<=5000?prev.washObservedAt:nowMs)
      :undefined;
    const sanitationAction=p?.kind==='Physical'&&p.physicalGoal==='UseToilet'
      ?fieldResidentAction(r,x,y,target,animals,objects):undefined;
    const sanitationAtContact=sanitationAction?.pose==='restLow'
      &&r.gridX===x&&r.gridY===y;
    // A live gather can start in the same Core sample as the last
    // approach step. Use the existing resource/contact gate before walking.
    const liveGather=p?.kind==='Civilization'&&p.civilizationIntent==='Gather'
      &&p.active===true&&p.phase==='Interacting'&&validPosition&&r.hasPosition===true&&r.gridX===x&&r.gridY===y
      &&typeof p.contextActionToken==='string'&&/^[1-9]\d{0,19}$/.test(p.contextActionToken)
      &&finite(p.durationTicks)&&p.durationTicks>0;
    const gatherAction=liveGather?fieldResidentAction(r,x,y,target,animals,objects):undefined;
    const gatherAtContact=gatherAction?.pose==='gather';
    // A verified construction action can begin after the last measured step.
    // Keep true same-sample displacement, but do not let a lingering walk
    // pulse mask work once the observed footpoint is stationary.
    const constructionFacing=p?.facilityAction==='Work'||p?.facilityAction==='Improve'||p?.facilityAction==='DeliverMaterial'
      ?fieldConstructionHeading(r,x,y,world,worldMinute):null;
    const stationaryWorkContact=constructionFacing!==null&&p?.facilityAction!=='DeliverMaterial'&&r.alive!==false
      &&r.gridX===x&&r.gridY===y&&prev?.x===x&&prev?.y===y;
    const woodStoreToken=fieldWoodStoreToken(r,world,worldMinute);
    let woodMotionToken=woodStoreToken===prev?.woodMotionToken ? prev?.woodMotionToken : undefined;
    const exactGrid=validPosition&&r.gridX===x&&r.gridY===y;
    const foodKey=exactGrid?fieldPlantFoodStoreKey(r,world,worldMinute):undefined;
    const observedCargoKey=foodKey??(exactGrid?fieldCopperChargeKey(r,world,worldMinute):undefined);
    const observedCargoMinute=observedCargoKey===undefined?undefined:worldMinute;
    const priorCargoMinute=prev?.observedCargoMinute;
    const cargoClockValid=observedCargoMinute!==undefined&&priorCargoMinute!==undefined
      &&observedCargoMinute>=priorCargoMinute;
    let observedCargoMotion=cargoClockValid&&observedCargoKey===prev?.observedCargoMotion
      ?prev?.observedCargoMotion:undefined;
    const targeting=p?.active===true&&p.phase==='Moving'
      &&p.hasTargetGrid===true&&finite(p.targetGridX)&&finite(p.targetGridY);
    const goal=targeting?fieldHeading(p!.targetGridX!-x,p!.targetGridY!-y):null;
    // Presentation only: keep the walk pose across one fresh snapshot
    // interval, and only while the observed target has not been reached.
    const walkingWindow=this.bridgeObservedWalk&&goal!==null&&p?.active===true
      &&p.phase==='Moving'&&Math.hypot(p.targetGridX!-x,p.targetGridY!-y)>.05?550:330;
    let facing=prev?.facing??goal??'S';
    let movementAt=prev?.movementAt??Number.NEGATIVE_INFINITY;
    let path=prev?.path;
    let walkStarted=prev?.walkStarted??nowMs;
    if(validPosition) {
      if(prev) {
        const dx=x-prev.x,dy=y-prev.y,dist=Math.hypot(dx,dy);
        if(dist>.025 && dist<=3 && nowMs-prev.lastSeenAt<=5000) {
          facing=fieldHeading(dx,dy)??facing;
          if(nowMs-movementAt>walkingWindow)walkStarted=nowMs;
          if(cellToSize&&r.hasPosition===true&&x===r.gridX&&y===r.gridY){
            const dt=nowMs-movementAt;
            const last=path&&dt>=0&&dt<=600?travel(path,prev,dt):undefined;
            const from=last?.ground??{x:prev.x,y:prev.y};
            const palette=fieldResidentPalette(r);
            // Match the canvas transforms below and the .77 field depth.
            const sx=100*palette.build/96/80;
            const sy=1.27*153*palette.height/112/118;
            const plan=stridePlan(cellToSize*(x-from.x)/sx,cellToSize*(y-from.y)*.77/(sy*.57),
              Math.min(500,walkingWindow),deriveResidentLifeVisualState(r).stage);
            path={from,start:last?.step??.25,previous:last?.track,heading:last?prev.facing:undefined,...plan};
          }else path=undefined;
          movementAt=nowMs;
          woodMotionToken=woodStoreToken===prev.woodStoreToken?woodStoreToken:undefined;
          // A render-space step must also be from a newer exact Core position
          // under the same actor, destination, issued token, and carried quantity.
          observedCargoMotion=cargoClockValid&&observedCargoMinute!>priorCargoMinute!
            &&observedCargoKey===prev.observedCargoKey?observedCargoKey:undefined;
        } else if(dist>3 || nowMs-prev.lastSeenAt>5000) {
          // Teleport/fast-forward/stale observation: do not invent footsteps.
          movementAt=Number.NEGATIVE_INFINITY;
          woodMotionToken=undefined;
          observedCargoMotion=undefined;
          facing=goal??facing;
        } else {
          // Retain a proven load across adjacent integer-grid samples only.
          // The existing recentMove gate decides whether a walk is painted;
          // cargo does not extend it or survive loss/change of the live task.
          if(foodKey&&cargoClockValid&&(goal===null||observedCargoMinute!-priorCargoMinute!>1))observedCargoMotion=undefined;
          if(goal&&nowMs-movementAt>Math.max(360,walkingWindow))facing=goal;
        }
      }
      // A Core Baby can change cells as part of dependent care; displacement
      // alone is not independent walking and must not start an adult gait.
      if(r.lifeStage==='Baby')movementAt=Number.NEGATIVE_INFINITY;
      if(sleepAtContact||washAtContact||sanitationAtContact||gatherAtContact||stationaryWorkContact||stationaryAssist||stationaryFriction||stationaryIgnite){
        // Keep the footpoint and arrival heading. An already active contact
        // pose cannot be masked by the final step or leave stale strides.
        movementAt=Number.NEGATIVE_INFINITY;
        woodMotionToken=undefined;
        observedCargoMotion=undefined;
      }
      this.positions.set(r.id,{x,y,facing,path:Number.isFinite(movementAt)?path:undefined,movementAt,walkStarted,lastSeenAt:nowMs,woodStoreToken,woodMotionToken,washObservedAt,coreSample,observedGridMinute,
        observedCargoKey,observedCargoMotion,observedCargoMinute});
    }
    const recentMove=validPosition&&r.hasPosition!==false
      &&nowMs-movementAt>=0&&nowMs-movementAt<=walkingWindow;
    if(recentMove) return {
      facing,pose:'walk',
      ...(path?.heading?{displayFacing:turnView(path.heading,facing,nowMs-movementAt)}:{}),
      ...(path?travel(path,{x,y},nowMs-movementAt):{step:((nowMs-walkStarted)%560)/560}),
      ...(woodMotionToken ? {woodCargo:true as const} : {}),
      ...(observedCargoMotion ? (foodKey ? {plantFoodCargo:true as const} : {copperChargeCargo:true as const}) : {}),
    };
    const action=stationaryAssist&&assistAction?assistAction
      :sleepAction??washAction??sanitationAction??gatherAction??fieldResidentAction(r,x,y,target,animals,objects);
    if(action.pose==='build'||(action.pose==='work'&&p?.facilityAction==='DeliverMaterial'))facing=constructionFacing??facing;
    if(action.pose==='work'&&p?.facilityAction==='Ignite')facing=fieldIgniteHeading(r,x,y,world,worldMinute)??facing;
    if(action.pose==='tend'&&p?.facilityAction==='Tend')facing=fieldTendHeading(r,x,y,world,worldMinute)??facing;
    // A live gather follows its actual resource, not a previous travel
    // heading or a historical result without a live action token.
    if(gatherAtContact&&p?.hasTargetGrid===true&&finite(p.targetGridX)&&finite(p.targetGridY)) {
      facing=fieldHeading(p.targetGridX-x,p.targetGridY-y)??facing;
    }
    const prey=action.prey;
    if(prey&&action.pose==='huntWatch')facing=fieldHeading(prey.gridX-x,prey.gridY-y)??facing;
    if(target&&['talk','teach','care'].includes(action.pose))
      facing=fieldHeading(target.x-x,target.y-y)??facing;
    let phaseTime=action.pose==='wash'&&washObservedAt!==undefined?nowMs-washObservedAt:nowMs;
    if((action.pose==='readRecord'||action.pose==='craft'&&p?.civilizationExperiment==='RecordArtifact')&&p?.contextActionToken){
      const memory=this.positions.get(r.id);
      if(memory){
        const started=fresh&&prev?.recordAction?.token===p.contextActionToken
          ?prev.recordAction.started:nowMs;
        memory.recordAction={token:p.contextActionToken,started};
        phaseTime=nowMs-started;
      }
    }
    if(action.pose!=='idle') return {
      facing,pose:action.pose,
      // The old non-rig painter continues its original idle breathing cycle.
      ...(action.pose==='readRecord'?{breath:(nowMs%3400)/3400}:{}),
      // Repeating motion is presentation only, and exists exclusively while
      // the Core is actively reporting that exact interaction.
      step:action.pose!=='restLow'&&phaseTime>=0?(phaseTime%actionDuration[action.pose])/actionDuration[action.pose]:0,
      tool:action.tool,
    };
    return {facing,pose:'idle',step:0,breath:(nowMs%3400)/3400};
  }
  prune(residents:readonly Resident[]):void {
    const present=new Set(residents.filter(r=>r.alive!==false).map(r=>r.id));
    for(const id of this.positions.keys())if(!present.has(id))this.positions.delete(id);
  }
  reset():void {this.positions.clear();}
  get size():number{return this.positions.size;}
}

const ellipse=(ctx:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,
  color:string,outline?:string)=>{
  ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);
  ctx.fillStyle=color;ctx.fill();
  if(outline){ctx.strokeStyle=outline;ctx.lineWidth=1.8;ctx.stroke();}
};
const path=(ctx:CanvasRenderingContext2D,points:ReadonlyArray<readonly [number,number]>,
  fill:string,stroke?:string)=>{
  ctx.beginPath();ctx.moveTo(points[0][0],points[0][1]);
  for(let i=1;i<points.length;i++)ctx.lineTo(points[i][0],points[i][1]);
  ctx.closePath();ctx.fillStyle=fill;ctx.fill();
  if(stroke){ctx.lineWidth=2;ctx.strokeStyle=stroke;ctx.stroke();}
};
/**
 * Original close-up vector puppet. Eight facings have explicit front/back/
 * profile and diagonal face shapes, not just rotating a front-facing icon.
 * Apparent locomotion is a pose, NEVER movement of the Core footpoint.
 */
const actionDuration:Record<FieldInteractionPose,number>={
  idle:3200,sleep:3600,drink:1850,eat:1450,wash:1150,craft:1650,
  build:1200,work:1400,tend:1750,gather:1650,talk:2450,teach:2200,care:2300,huntWatch:2800,restLow:0,readRecord:2650,
};
const residentFrames:Record<FieldActionPose,readonly number[]>={
  idle:[4], walk:[0,1,2,3], gather:[4,5,6,6,7,5], tend:[5,6,7,6],
  work:[5,7,20,21,20,5], build:[20,21,22,22,23,20], craft:[16,17,18,19,19,17],
  eat:[4,8,9,9,8], drink:[12,13,14,14,15,4], wash:[5,8,10,10,8], sleep:[11],
  talk:[4],teach:[4],care:[4],huntWatch:[4],restLow:[4],readRecord:[4],
};

type FieldResidentSleepPaint = 'prone' | 'ground-only';

// Sleep selection follows what the active rig actually painted on this frame.
export function drawFieldResident(
  ctx:CanvasRenderingContext2D,
  r:Resident,x:number,y:number,width:number,height:number,
  frame:FieldResidentFrame,art?:FieldSpritePainter,
):FieldResidentSleepPaint|undefined {
  // Older painters have no study rig; do not substitute an unrelated action.
  if(frame.pose==='readRecord'&&!(art?.rigResidentsEnabled&&art.drawRigResident))frame={...frame,pose:'idle',step:0};
  if(frame.pose==='walk'&&frame.displayFacing)frame={...frame,facing:frame.displayFacing};
  const a=fieldResidentPalette(r);
  const back=frame.facing==='N'||frame.facing==='NE'||frame.facing==='NW';
  const side=frame.facing==='E'||frame.facing==='W';
  const diagonal=['NE','NW','SE','SW'].includes(frame.facing);
  const left=frame.facing==='W'||frame.facing==='SW'||frame.facing==='NW';
  const moving=frame.pose==='walk';
  const gather=frame.pose==='gather'||frame.pose==='tend';
  const working=['work','build','craft'].includes(frame.pose);
  const handToFace=['eat','drink','wash'].includes(frame.pose);
  const sleep=frame.pose==='sleep';
  const stride=moving?Math.sin(frame.step*Math.PI*4)*5.5:0;
  const lift=working?Math.sin(frame.step*Math.PI*2)*3.5:0;
  const bend=gather?5:handToFace?2:0;
  const breathe=1+Math.sin((frame.breath??frame.step)*Math.PI*2)*.012;
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(width/80*(left?-1:1),height/118*a.height);
  // Ground point never moves: shadow, feet and selection all share Core xy.
  if(sleep)ellipse(ctx,0,-1,36,7,'rgba(19,42,30,.16)');
  // A lowered, attentive stance, not a strike or a prey outcome. Reuse the
  // same unarmed facing/wardrobe sprite; shear about its fixed footpoint.
  const huntWatch=frame.pose==='huntWatch';
  if(huntWatch){
    const pulse=(1-Math.cos(frame.step*Math.PI*2))*.5;
    const lean=frame.facing==='N'||frame.facing==='S'?0:.10+.035*pulse;
    ctx.transform(1,0,-lean,.84-.025*pulse,0,0);
  }
  // Deliberately keep this a static, clothed, generic lower posture, not
  // an illustration of the bodily action. No loop, relocation, or props.
  if(frame.pose==='restLow')ctx.scale(1,.76);
  const garment=r.civilization?.wornGarment;
  const wrapped=validWornPrimitiveWrap(garment);
  if(art?.rigResidentsEnabled && art.drawRigResident){
    const lifeStage=deriveResidentLifeVisualState(r).stage;
    const female=r.sex==='Female';
    ctx.save();
    if(left)ctx.scale(-1,1); // The rig sheets contain all eight headings.
    const stance=frame.pose==='huntWatch'||frame.pose==='restLow'||frame.pose==='readRecord'?frame.pose:undefined;
    const phase=frame.pose==='idle'?((frame.breath??0)+fieldVisualUnit(r.id,0,0,117))%1:frame.step;
    let grip:[number,number]|undefined;
    const painted=art.drawRigResident(ctx,female,wrapped,frame.facing,
      frame.pose==='huntWatch'||frame.pose==='restLow'||frame.pose==='readRecord'?'idle':frame.pose,phase,100*a.build,153,lifeStage,
      frame.pose==='gather'?r.presentation?.civilizationMaterial:undefined,a,{
        ...fieldFigureCondition(r),track:frame.track,gesture:gestureFor(frame.pose,r.presentation),stance,carry:frame.woodCargo||frame.plantFoodCargo,
        grip:frame.tool||frame.woodCargo||frame.plantFoodCargo?([u,v])=>{grip=[left?-u:u,v];}:undefined,
      });
    // Never substitute a standing body for confirmed sleep while its sheet loads.
    if(!painted && frame.pose!=='idle' && frame.pose!=='restLow' && !sleep){
      // Preserve the same wardrobe and heading while an action sheet loads.
      art.drawRigResident(ctx,female,wrapped,frame.facing,'idle',0,100*a.build,153,lifeStage,undefined,a);
    }
    ctx.restore();
    if(painted && frame.pose==='gather' && frame.tool){
      ctx.save();
      if(grip){
        ctx.translate(grip[0],grip[1]);
        ctx.rotate(.48+.47*Math.cos(phase*2*Math.PI));ctx.scale(.51,.51);
        ctx.translate(-26,56);
      }
      drawFieldArtifact(ctx,frame.tool);
      ctx.restore();
    }
    if(painted && frame.pose==='walk' && frame.plantFoodCargo && grip)drawFieldPlantFoodCargo(ctx,grip);
    if(painted && frame.pose==='walk' && frame.woodCargo)drawFieldWoodCargo(ctx,frame.step,side,grip);
    if(painted && frame.pose==='walk' && frame.copperChargeCargo)drawFieldCopperChargeCargo(ctx,frame.step);
    // Until the matching base sheet is ready, keep the ground contact only.
    // Loading and failed requests must never switch to the old character.
    ctx.restore();
    return sleep?(painted?'prone':'ground-only'):undefined;
  }
  if(art?.drawResidentFrame){
    const keys=residentFrames[frame.pose];
    const cell=keys[Math.min(keys.length-1,Math.floor(frame.step*keys.length))];
    const painted=art.drawResidentFrame(ctx,r.sex==='Female',wrapped,cell,
      148*a.build,138*(sleep||frame.pose==='idle'?breathe:1));
    if(painted){
      if(frame.pose==='gather'&&frame.tool)drawFieldArtifact(ctx,frame.tool);
      ctx.restore();
      return undefined;
    }
  }
  if(sleep){
    // The only rotation is visual. The body stays centered at Core xy,
    // never jumps to a nearby unverified sleeping mat.
    ctx.rotate(-Math.PI/2);
    ctx.translate(0,55);
  }
  ctx.translate(0,-(moving?Math.abs(stride)*.31:0));
  const outline='#455045',boot='#51483e';
  const broad=21*a.build;
  const calfA=-3+stride,calfB=3-stride;
  // Legs are tapered and offset in a human walk direction.
  path(ctx,[[-broad*.60,-44],[-3,-46],[calfA-3,-12],
    [calfA-15,-10],[-broad*.70,-32]],a.outfitShadow,outline);
  path(ctx,[[3,-45],[broad*.7,-44],[calfB+14,-11],
    [calfB+2,-11],[4,-31]],a.outfitShadow,outline);
  path(ctx,[[calfA-17,-14],[calfA-1,-12],[calfA+1,-6],
    [calfA-14,-5],[calfA-19,-8]],boot,outline);
  path(ctx,[[calfB+1,-14],[calfB+16,-13],[calfB+20,-7],
    [calfB+4,-5],[calfB, -9]],boot,outline);
  path(ctx,[[calfA-13,-13],[calfA-8,-10]],'#aa9271');
  path(ctx,[[calfB+7,-13],[calfB+12,-10]],'#a28b68');

  // In a side-facing frame the far shoulder partly hides behind the body.
  const farOffset=side?4:0;
  path(ctx,[[-19,-70],[-29,-65],[-28-bend,-44+stride*.22],
    [-22-bend,-36+stride*.13],[-14,-54]],a.outfitShadow,outline);
  path(ctx,[[19,-70],[28+farOffset,-64],
    [30+bend,-43-stride*.23],[23+bend,-36-stride*.2],
    [12,-52]],a.outfitShadow,outline);
  ellipse(ctx,-24-bend,-37+stride*.13,6,6,a.skinShadow);
  ellipse(ctx,25+bend,-37-stride*.2,6,6,a.skin);
  // Woven sash and layered mantle match the illustrated natural asset set.
  ctx.save();
  ctx.translate(0,bend);
  ctx.scale(breathe,1);
  path(ctx,[[-broad*.92,-76],[-8,-78],[2,-73],[broad*.86,-75],
    [broad+3,-58],[broad*.82,-36],[-broad*.87,-36],
    [-broad-2,-58]],a.outfit,outline);
  path(ctx,[[-broad*.9,-73],[-5,-75],[-2,-68],[-9,-48],
    [-broad*.75,-41],[-broad-2,-56]],a.outfitShadow);
  path(ctx,[[broad*.66,-73],[broad*.95,-59],
    [broad*.6,-38],[broad*.27,-39],[broad*.40,-68]],a.outfitShadow);
  // Pleated collar and cloth overlays.
  path(ctx,[[-14,-75],[-3,-66],[2,-68],[11,-75],
    [15,-67],[1,-57],[-13,-67]],a.trim);
  path(ctx,[[-broad*.85,-44],[broad*.84,-44],[broad*.83,-37],
    [-broad*.82,-37]],a.trim);
  path(ctx,[[-11,-61],[-7,-54],[-10,-43],[-15,-45]],a.outfitShadow);
  path(ctx,[[8,-62],[12,-56],[9,-44],[4,-45]],a.hairLight);
  ctx.strokeStyle=a.outfitShadow;ctx.lineWidth=1.15;
  for(let n=0;n<4;n++){
    ctx.beginPath();ctx.moveTo(-broad*.75+n*3,-40);
    ctx.lineTo(-broad*.68+n*3,-37);ctx.stroke();
  }
  // The original vector body is the last-resort legacy painter when its
  // motion sheet is missing. Keep that neutral silhouette and its animation,
  // but do not lose an explicitly observed Fiber PrimitiveWrap. A small
  // diagonal woven panel lies entirely on the existing torso, not on skin,
  // legs or held items. The normal rig and loaded legacy sheet return above.
  if(wrapped){
    const direction=back?-1:1;
    const panel=[
      [direction*broad*.41,-72],[direction*broad*.76,-67],
      [-direction*broad*.23,-41],[-direction*broad*.76,-41],
    ] as const;
    path(ctx,panel,'#b3976b','#735438');
    const point=(u:number,v:number)=>{
      const topX=panel[0][0]+u*(panel[1][0]-panel[0][0]);
      const topY=panel[0][1]+u*(panel[1][1]-panel[0][1]);
      const bottomX=panel[3][0]+u*(panel[2][0]-panel[3][0]);
      const bottomY=panel[3][1]+u*(panel[2][1]-panel[3][1]);
      return [topX+v*(bottomX-topX),topY+v*(bottomY-topY)] as const;
    };
    // Fixed, short crossing strand lines inset from the panel edges.
    // Convex interpolation needs no clip, new asset, or per-frame image.
    ctx.beginPath();
    for(const u of [.25,.5,.75]){
      ctx.moveTo(...point(u,.07));ctx.lineTo(...point(u,.93));
    }
    ctx.strokeStyle='#72563b';ctx.lineWidth=.9;ctx.stroke();
    ctx.beginPath();
    for(const v of [.2,.4,.6,.8]){
      ctx.moveTo(...point(.08,v));ctx.lineTo(...point(.92,v));
    }
    ctx.strokeStyle='#e0c394';ctx.lineWidth=.85;ctx.stroke();
  }
  ctx.restore();

  // Core-confirmed interaction creates hand motion, never imagined tools.
  if(gather){
    path(ctx,[[18,-68],[26,-58],[31+lift,-29],[22+lift,-26],
      [11,-47]],a.outfitShadow,outline);
    ellipse(ctx,27+lift,-29,5.5,5.5,a.skin);
    path(ctx,[[-16,-44],[-9,-28],[-18,-20],[-27,-30]],a.outfitShadow);
  }else if(working){
    const swing=frame.pose==='craft'?0:lift;
    path(ctx,[[15,-68],[22,-64],[30+swing,-80-swing],
      [24+swing,-86-swing],[15,-76]],a.outfit,outline);
    ellipse(ctx,25+swing,-83-swing,5.8,6,a.skin);
    if(frame.pose==='craft'){
      path(ctx,[[-17,-67],[-21,-58],[-3,-53],[1,-60]],a.outfitShadow);
      path(ctx,[[18,-67],[24,-57],[5,-53],[1,-60]],a.outfitShadow);
      ellipse(ctx,0,-54,5,5,a.skin);
    }
  }else if(handToFace){
    path(ctx,[[18,-70],[26,-62],[19+lift*.15,-84],
      [10,-79],[9,-64]],a.outfit,outline);
    ellipse(ctx,16+lift*.14,-83,5.2,5.5,a.skin);
    if(frame.pose==='wash') {
      path(ctx,[[-18,-67],[-26,-61],[-16,-85],[-5,-82],
        [-10,-63]],a.outfitShadow,outline);
    }
  }

  // Face: softened silhouette, side/back geometry and stable genetic palette.
  ellipse(ctx,0,-80,8,10,a.skinShadow);
  const faceX=side?7:diagonal?3:0;
  const faceWidth=side?18:21;
  ellipse(ctx,faceX,-96,faceWidth+1,23,back?a.hair:a.skinShadow,outline);
  if(!back){
    ellipse(ctx,faceX+2,-94,faceWidth,20,a.skin);
    ellipse(ctx,faceX+2,-81,12,5,a.skinShadow);
    if(sleep){
      ctx.strokeStyle='#6b4f42';ctx.lineWidth=1.9;
      ctx.beginPath();ctx.moveTo(faceX-8,-93);
      ctx.quadraticCurveTo(faceX-4,-90,faceX+1,-94);ctx.stroke();
      ctx.beginPath();ctx.moveTo(faceX+8,-93);
      ctx.quadraticCurveTo(faceX+12,-90,faceX+15,-94);ctx.stroke();
    }else if(side){
      ellipse(ctx,faceX+14,-94,2.1,3.1,'#332e2b');
      ellipse(ctx,faceX+14.5,-95.2,.7,.9,'#eee6d4');
      path(ctx,[[faceX+17,-87],[faceX+20,-85],[faceX+16,-82]],a.skinShadow);
    }else{
      const ex=diagonal?2:0;
      ellipse(ctx,faceX-8+ex,-95,2.1,3,'#3b342f');
      ellipse(ctx,faceX+8+ex,-95,2.1,3,'#3b342f');
      ellipse(ctx,faceX-7.3+ex,-96,.7,.8,'#f2e3cf');
      ellipse(ctx,faceX+8.8+ex,-96,.7,.8,'#f2e3cf');
      path(ctx,[[faceX-2,-85],[faceX+4,-84],
        [faceX+1,-82]],a.skinShadow);
    }
    ellipse(ctx,faceX-17,-84,4,2.4,'rgba(170,100,87,.16)');
    ellipse(ctx,faceX+16,-84,3,2.2,'rgba(170,100,87,.16)');
  }
  // Hair has hand-painted overlapping masses and lighter strands.
  if(a.hairStyle===0){
    ellipse(ctx,faceX-2,-111,22,12,a.hair,outline);
    path(ctx,[[faceX-22,-112],[faceX-14,-105],
      [faceX-18,-86],[faceX-24,-86]],a.hair);
    path(ctx,[[faceX+3,-118],[faceX+21,-112],
      [faceX+16,-99],[faceX+7,-104]],a.hair);
  }else if(a.hairStyle===1){
    ellipse(ctx,faceX,-111,23,13,a.hair,outline);
    path(ctx,[[faceX-22,-109],[faceX-16,-98],
      [faceX-17,-73],[faceX-24,-76]],a.hair,outline);
    path(ctx,[[faceX+19,-110],[faceX+23,-84],
      [faceX+13,-75],[faceX+12,-100]],a.hair,outline);
  }else if(a.hairStyle===2){
    ellipse(ctx,faceX-1,-112,21,11,a.hair,outline);
    path(ctx,[[faceX-20,-115],[faceX-10,-103],
      [faceX-1,-111],[faceX+8,-100],
      [faceX+20,-109]],a.hair);
    ellipse(ctx,faceX+18,-104,9,10,a.hair);
  }else{
    ellipse(ctx,faceX,-113,22,12,a.hair,outline);
    path(ctx,[[faceX-20,-113],[faceX-13,-105],
      [faceX-6,-111],[faceX+2,-102],
      [faceX+9,-111],[faceX+20,-106]],a.hair);
  }
  if(back){
    path(ctx,[[faceX-19,-105],[faceX+17,-105],
      [faceX+18,-80],[faceX-14,-79]],a.hair,outline);
  }
  ctx.strokeStyle=a.hairLight;ctx.lineWidth=1.4;
  ctx.beginPath();ctx.moveTo(faceX-10,-118);
  ctx.quadraticCurveTo(faceX+1,-120,faceX+11,-114);ctx.stroke();
  // Decorative woven garment trim is not a physical Core inventory item.
  ctx.strokeStyle=a.trim;ctx.lineWidth=1.6;
  ctx.beginPath();ctx.moveTo(-7,-74);
  ctx.quadraticCurveTo(0,-68,8,-74);ctx.stroke();
  if(frame.pose==='gather'&&frame.tool)drawFieldArtifact(ctx,frame.tool);
  ctx.restore();
  return undefined;
}
