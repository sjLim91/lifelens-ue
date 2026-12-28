import type { ResidentPresentationDirective } from '../runtime/core-types';
import type { FieldActionPose } from './field-resident-presentation';

export function formingPottery(p:ResidentPresentationDirective){
  return p.active===true && p.kind==='Civilization' && p.phase==='Interacting'
    && p.civilizationIntent==='Experiment' && p.civilizationExperiment==='ComposeMaterials'
    && p.formingClayBowl===true && p.civilizationMaterial==='Clay'
    && p.facilityAction==='None' && p.hasTargetGrid===false
    && typeof p.contextActionToken==='string' && /^[1-9]\d{0,19}$/.test(p.contextActionToken)
    && typeof p.civilizationResourceNode==='string' && /^[1-9]\d{0,19}$/.test(p.civilizationResourceNode);
}

// The existing action resolver owns contact and tool eligibility. A detail can
// only refine an already accepted pose. None of these tracks creates a prop.
export function gestureFor(pose:FieldActionPose,p?:ResidentPresentationDirective){
  if(!p?.active||p.phase!=='Interacting')return;
  if(p.kind==='Parenting'&&p.targetResidentId&&p.targetResidentId!=='0'){
    if(pose==='care'&&p.parentingAction==='Feed')return 'feed';
    if(pose==='care'&&p.parentingAction==='Bathe')return 'bathe';
    if(pose==='talk'&&p.parentingAction==='Comfort')return 'soothe';
    if(pose==='talk'&&p.parentingAction==='Play')return 'play';
  }
  if(p.kind!=='Civilization'||typeof p.contextActionToken!=='string'||!/^[1-9]\d{0,19}$/.test(p.contextActionToken))return;
  const action=p.facilityAction;
  if(pose==='work'){
    if(p.civilizationIntent==='Store')return 'stow';
    if(p.civilizationIntent==='Retrieve')return 'retrieve';
    if(p.civilizationExperiment==='RepairArtifact'&&p.civilizationIntent==='Experiment')return 'mend';
    if(action==='DeliverMaterial')return 'deliver';
    if(action==='CollectMetal'||action==='CollectCharcoal')return 'collect';
    if(action==='LoadSmeltCharge')return 'charge';
    if(action==='Fuel')return 'fuel';
    if(action==='Ignite')return 'kindle';
  }
  if(pose==='tend'&&p.facilityKind==='CultivatedPlot'){
    if(action==='Plant')return 'sow';
    if(action==='Water')return 'water';
    if(action==='Harvest')return 'reap';
    if(action==='Tend')return 'weed';
  }
  if(pose==='build'){
    if(action==='Repair')return 'patch';
    if(action==='Improve')return 'brace';
    if(action==='Work')return 'join';
  }
  if(pose==='craft'){
    if(formingPottery(p))return 'pottery';
    if(p.civilizationIntent==='Experiment'&&p.civilizationExperiment==='RecordArtifact'
      &&p.civilizationItem==='RecordTablet'&&p.civilizationQuantity===1)return 'inscribe';
    // Experiment subtypes carry stronger evidence than a generic technique.
    const technique=p.civilizationIntent==='Experiment'?p.civilizationExperiment:p.civilizationTechnique;
    switch(technique){
      case 'OrganizeStockpile':return 'sort';
      case 'TwistFiber':case 'FiberCordage':return 'twist';
      case 'WeavePrimitiveWrap':case 'PrimitiveWrap':return 'weave';
      case 'StrikeStone':case 'SharpFlake':return 'knap';
      case 'ShapeClay':case 'SimpleContainer':return 'shape';
      case 'FrictionWood':case 'FireMaking':return 'rub';
      case 'HaftSharpFlake':case 'HaftStoneHammer':case 'StoneHammer':case 'ChippedStoneTool':return 'bind';
      case 'ShapeDiggingStick':case 'DiggingStick':return 'shave';
    }
  }
}
export type Gesture=NonNullable<ReturnType<typeof gestureFor>>;

// Local pose keys: pelvis drop, torso reach, main and supporting hands
// (outwards, forwards, height relative to chest). Each loop has an approach,
// contact, follow-through and recovery. Durations are normalized to the
// active Core interaction clock, never an inferred completion percentage.
type Key=[number,number,number,number,number,number,number,number];
type Track=[number,number,Key,Key,Key];
const tracks:Record<Gesture,Track>={
  sort:[.26,.65,[8,7,9,9,-15,7,11,-16],[10,10,11,13,-17,-2,12,-17],[8,9,-3,11,-13,11,12,-14]],
  sow:[.33,.63,[8,8,2,8,-12,5,10,-14],[14,13,9,7,-21,5,8,-12],[14,14,-4,7,-22,5,9,-12]],
  water:[.32,.7,[5,6,4,9,-10,6,9,-15],[8,12,4,14,-6,7,14,-18],[9,14,0,15,-8,11,13,-18]],
  reap:[.35,.58,[8,8,9,11,-12,6,9,-16],[15,15,6,7,-21,5,7,-21],[6,5,3,9,-6,4,9,-9]],
  weed:[.28,.67,[13,13,9,5,-19,5,6,-20],[15,14,2,9,-22,10,3,-17],[12,11,5,4,-14,3,9,-22]],
  join:[.36,.53,[2,5,8,10,-9,4,14,-12],[1,2,10,8,13,4,15,-12],[6,10,4,14,-13,5,13,-13]],
  patch:[.24,.62,[8,8,8,7,-11,5,10,-16],[10,12,1,13,-16,5,12,-16],[10,11,10,11,-16,4,11,-17]],
  brace:[.29,.68,[3,5,6,10,-18,6,10,-18],[1,3,7,11,4,7,11,4],[4,9,7,17,2,7,17,2]],
  stow:[.39,.69,[0,3,6,9,-10,6,9,-10],[5,8,7,15,-12,7,15,-12],[10,11,7,12,-18,7,12,-18]],
  retrieve:[.33,.56,[4,5,8,9,-14,8,9,-14],[11,11,6,11,-18,6,11,-18],[1,3,5,11,-8,5,11,-8]],
  deliver:[.3,.68,[2,3,9,9,-10,9,9,-10],[8,8,8,13,-14,8,13,-14],[12,13,12,9,-20,12,9,-20]],
  collect:[.3,.58,[4,5,7,9,-13,6,6,-11],[8,11,4,16,-13,6,9,-11],[3,4,1,9,-9,5,10,-11]],
  charge:[.28,.65,[4,6,6,8,-15,5,8,-15],[1,3,5,13,4,5,13,3],[3,7,3,16,4,8,16,-4]],
  fuel:[.38,.55,[7,4,10,8,-15,3,7,-11],[9,11,4,14,-15,4,10,-11],[9,12,2,14,-17,5,11,-13]],
  kindle:[.22,.68,[11,10,4,9,-11,4,8,-17],[13,13,1,8,-20,3,8,-19],[14,16,9,6,-21,8,7,-20]],
  mend:[.4,.67,[4,7,5,9,-11,5,9,-11],[4,8,2,11,-6,3,10,-12],[5,9,3,9,-13,3,11,-10]],
  twist:[.31,.72,[1,5,2,9,-13,3,10,-13],[1,6,4,12,-9,4,8,-16],[0,4,9,7,-15,9,13,-9]],
  weave:[.3,.63,[2,4,11,10,-12,8,9,-8],[3,5,-3,13,-10,8,10,-13],[2,5,9,9,-8,-2,13,-11]],
  knap:[.36,.49,[3,5,8,9,-7,4,9,-12],[2,4,12,9,5,3,10,-12],[5,8,1,10,-11,3,10,-12]],
  // Press the centre, brace the underside and draw up the rim.
  // Brace with the supporting hand; the other hand marks across, lifts and returns.
  inscribe:[.31,.7,[5,8,4,11,-8,4,13,-13],[7,10,1,13,-13,4,13,-14],[7,9,-5,13,-12,4,13,-14]],
  pottery:[.32,.69,[6,8,6,12,-5,5.5,13,-17],[9,11,1,13,-9,5.5,12,-17],[7,9,7,15,-8,5.5,14,-16]],
  shape:[.29,.71,[5,7,6,10,-16,6,12,-16],[5,8,4,13,-11,4,9,-11],[3,6,2,9,-7,2,12,-7]],
  rub:[.28,.64,[6,10,2,9,-9,2,9,-15],[8,11,2,13,-16,2,8,-16],[8,11,2,8,-17,2,13,-17]],
  bind:[.34,.74,[2,4,4,9,-10,4,10,-10],[2,6,0,13,-6,4,10,-10],[2,7,-3,10,-15,4,9,-9]],
  shave:[.3,.61,[2,5,4,8,-8,6,10,-14],[3,5,2,9,-8,6,11,-14],[4,8,1,16,-17,7,11,-15]],
  feed:[.35,.69,[5,4,3,8,-15,5,9,-15],[6,7,2,12,-7,5,9,-14],[7,9,2,17,-9,5,10,-15]],
  bathe:[.29,.67,[9,10,6,8,-20,6,8,-20],[9,10,6,13,-12,6,12,-10],[8,9,4,13,-8,7,12,-15]],
  soothe:[.31,.59,[2,4,7,11,-13,6,7,-12],[4,8,5,16,-4,6,8,-13],[4,9,5,16,-9,6,8,-13]],
  play:[.26,.6,[6,5,8,11,-10,8,11,-10],[1,2,13,10,6,13,10,6],[5,6,2,13,-6,2,13,-6]],
};

export const startingDrop=(gesture:Gesture)=>tracks[gesture][2][0];
export function sampleGesture(gesture:Gesture,phase:number):Key{
  const [a,b,start,contact,finish]=tracks[gesture];
  const from=phase<a?start:phase<b?contact:finish;
  const to=phase<a?contact:phase<b?finish:start;
  const q=phase<a?phase/a:phase<b?(phase-a)/(b-a):(phase-b)/(1-b);
  const k=q*q*(3-2*q);
  return from.map((v,i)=>v+(to[i]-v)*k) as Key;
}
