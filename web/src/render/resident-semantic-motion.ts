import type { ResidentPresentationDirective } from '../runtime/core-types';
import { registeredProductionDirective, residentLocalCraft } from './resident-production-context';
import { PARENTING_ACTIONS } from './resident-life-presentation';

export type ResidentSemanticMotion =
  | 'idle' | 'walk' | 'run' | 'sit' | 'carry' | 'sleep'
  | 'talk' | 'comfort' | 'reconcile' | 'teach' | 'care'
  | 'huntWatch' | 'interact' | 'crouch' | 'wash' | 'work' | 'consume'
  | 'gatherWood' | 'gatherMineral' | 'gatherClay' | 'gatherFiber'
  | 'construct' | 'repair' | 'craft' | 'experiment'
  | 'fuel' | 'ignite' | 'loadFurnace' | 'collect' | 'store' | 'retrieve'
  | 'harvest' | 'plant' | 'water' | 'tend';

export interface ResidentSemanticMotionContext {
  moving: boolean;
  nearbyResident: boolean;
  hasCarriedLoad?: boolean;
  hasWaterContainer?: boolean;
  nearbyHuntPrey?: boolean;
}

export function residentSleepPostureActive(
  presentation: ResidentPresentationDirective | null | undefined,
  moving: boolean,
): boolean {
  return !moving && presentation?.active === true
    && presentation.kind === 'Physical' && presentation.phase === 'Interacting'
    && presentation.physicalGoal === 'Sleep';
}

/** A local primitive wash is an actual Core EmergencyUse, not a trip to
 * a guessed source. The remaining duration is reported after local payment. */
export function localPaidWash(p: ResidentPresentationDirective | null | undefined): boolean {
  return p?.active === true && p.kind === 'Physical' && p.phase === 'Interacting'
    && p.physicalGoal === 'Wash' && p.emergencyFallback === true
    && p.hasObjectTarget === false && p.hasTargetGrid === false
    && p.directNaturalWaterSource === false
    && typeof p.durationTicks === 'number' && Number.isSafeInteger(p.durationTicks)
    && p.durationTicks > 0;
}

/** Only Core facts select an action. Visual interpolation has priority over Interacting. */
export function resolveResidentSemanticMotion(
  presentation: ResidentPresentationDirective | null | undefined,
  context: ResidentSemanticMotionContext,
): ResidentSemanticMotion {
  if (context.moving || (presentation?.active && presentation.phase === 'Moving')) {
    if (presentation?.active && context.hasCarriedLoad === true) return 'carry';
    return 'walk';
  }
  if (!presentation?.active || presentation.phase !== 'Interacting') return 'idle';
  switch (presentation.kind) {
    case 'Trade': return context.nearbyResident ? 'interact' : 'idle';
    case 'Social':
      if (!context.nearbyResident || presentation.socialIntent === 'Avoid') return 'idle';
      if (presentation.socialIntent === 'Comfort') return 'comfort';
      if (presentation.socialIntent === 'Repair') return 'reconcile';
      return 'talk';
    case 'KnowledgeTeaching': return context.nearbyResident ? 'teach' : 'idle';
    case 'Parenting':
      if (!context.nearbyResident || !PARENTING_ACTIONS.some(action => action === presentation.parentingAction)) return 'idle';
      if (presentation.parentingAction === 'Educate' || presentation.parentingAction === 'Discipline') return 'teach';
      if (presentation.parentingAction === 'Comfort' || presentation.parentingAction === 'PutToSleep') return 'comfort';
      if (presentation.parentingAction === 'Play') return 'talk';
      return 'care';
    case 'Physical':
      if (presentation.physicalGoal === 'Eat' || presentation.physicalGoal === 'Drink') return 'consume';
      if (presentation.physicalGoal === 'Sleep') return 'sleep';
      if (presentation.physicalGoal === 'UseToilet' && (presentation.designatedSanitationSite === true
        || (presentation.emergencyFallback === true && presentation.hasTargetGrid === true)
        || (presentation.hasObjectTarget === true && presentation.objectKind === 'Toilet'))) return 'crouch';
      if (presentation.physicalGoal === 'Wash') {
        if (localPaidWash(presentation)
          || (presentation.hasTargetGrid === true && presentation.directNaturalWaterSource === true)) return 'wash';
        const sink = presentation.hasObjectTarget === true && presentation.objectKind === 'Sink';
        if (sink) {
          const id = presentation.objectId;
          // The semantic resolver alone cannot prove a payment. Require the
          // complete reported Use target before selecting Wash; the actual
          // ResidentPhysicalTargets gate separately verifies site reservation,
          // arrival and remaining paid duration. Preserve the old generic
          // interaction for incomplete or unknown Sink directives.
          if (typeof id === 'string' && /^[1-9]\d{0,19}$/.test(id)
            && (id.length < 20 || id <= '18446744073709551615')
            && presentation.hasTargetGrid === true
            && Number.isSafeInteger(presentation.targetGridX) && Number.isSafeInteger(presentation.targetGridY)
            && typeof presentation.durationTicks === 'number'
            && Number.isSafeInteger(presentation.durationTicks) && presentation.durationTicks > 0) return 'wash';
          return 'interact';
        }
        if (presentation.hasTargetGrid === true) return 'interact';
      }
      return 'idle';
    case 'Civilization':
      if (presentation.civilizationIntent === 'Hunt') return context.nearbyHuntPrey ? 'huntWatch' : 'idle';
      if (!registeredProductionDirective(presentation)) return 'idle';
      if (!presentation.hasTargetGrid) return residentLocalCraft(presentation) ? 'craft' : 'idle';
      if (presentation.facilityAction === 'Plan') return 'crouch';
      if (presentation.facilityKind === 'CultivatedPlot') {
        if (presentation.facilityAction === 'Plant') return 'plant';
        if (presentation.facilityAction === 'Water') return context.hasWaterContainer ? 'water' : 'interact';
        if (presentation.facilityAction === 'Harvest') return 'harvest';
        if (presentation.facilityAction === 'Tend') return 'tend';
      }
      if (presentation.facilityAction === 'Work') return 'construct';
      if (presentation.facilityAction === 'Repair') return 'repair';
      if (presentation.facilityAction === 'Fuel') return 'fuel';
      if (presentation.facilityAction === 'Ignite') return 'ignite';
      if (presentation.facilityAction === 'LoadSmeltCharge') return 'loadFurnace';
      if (presentation.facilityAction === 'CollectCharcoal' || presentation.facilityAction === 'CollectMetal') return 'collect';
      if (presentation.facilityAction === 'DeliverMaterial') return 'store';
      if (presentation.civilizationIntent === 'Gather') {
        switch (presentation.civilizationMaterial) {
          case 'Wood': return 'gatherWood';
          case 'Stone': case 'Flint': case 'CopperOre': case 'TinOre': return 'gatherMineral';
          case 'Clay': return 'gatherClay';
          case 'Fiber': return 'gatherFiber';
          case 'PlantFood': return 'harvest';
          case 'Water': return 'interact';
          case 'IronOre': return 'gatherMineral';
          default: return 'idle';
        }
      }
      if (presentation.civilizationIntent === 'Craft') return 'craft';
      if (presentation.civilizationIntent === 'Experiment') return 'experiment';
      if (presentation.civilizationIntent === 'Store') return 'store';
      if (presentation.civilizationIntent === 'Retrieve') return 'retrieve';
      return 'idle';
    default: return 'idle';
  }
}



