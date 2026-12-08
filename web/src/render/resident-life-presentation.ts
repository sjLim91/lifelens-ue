import type { Resident, ResidentLifeEvent } from '../runtime/core-types';
import { WORLD_PRESENTATION } from './world-presentation-config';
const C = WORLD_PRESENTATION.residentLife;
export type LifeVisualStage = 'Baby' | 'Toddler' | 'Child' | 'Teen' | 'Adult' | 'Elderly';
type ObservedLifeStage = LifeVisualStage | 'YoungAdult' | 'MiddleAge';
const semanticStages: Record<string, LifeVisualStage> = {
  Baby: 'Baby', Toddler: 'Toddler', Child: 'Child', Teen: 'Teen',
  YoungAdult: 'Adult', Adult: 'Adult', MiddleAge: 'Adult', Elderly: 'Elderly',
};
export const PARENTING_ACTIONS = ['Feed', 'PutToSleep', 'Bathe', 'ToiletAssist', 'Hold',
  'Play', 'Educate', 'Discipline', 'Comfort', 'HealthCare'] as const;
function observedAgeYears(rawAge: unknown): number | null {
  return typeof rawAge === 'number' && Number.isFinite(rawAge) && rawAge >= 0 ? rawAge : null;
}
/** Match Core lifeStageForAgeYears while keeping an invalid age neutral. */
export function residentLifeStageForAge(rawAge: unknown): ObservedLifeStage {
  const age = observedAgeYears(rawAge);
  return age === null ? 'Adult' : age < 2 ? 'Baby' : age < 5 ? 'Toddler'
    : age < 13 ? 'Child' : age < 18 ? 'Teen' : age < 25 ? 'YoungAdult'
    : age < 45 ? 'Adult' : age < 65 ? 'MiddleAge' : 'Elderly';
}
export function deriveResidentLifeVisualState(resident: Resident) {
  const age = observedAgeYears(resident.ageYears);
  const reported = resident.lifeStage;
  // The visual Adult group includes YoungAdult and MiddleAge. A supplied
  // unsupported stage stays neutral rather than being inferred from age.
  const stage = reported === undefined ? semanticStages[residentLifeStageForAge(age)]
    : typeof reported === 'string' && Object.prototype.hasOwnProperty.call(semanticStages, reported)
      ? semanticStages[reported] : 'Adult';
  const p = resident.pregnancy;
  const pregnancyStage = resident.alive !== false && p?.role === 'GestationalParent'
    && Object.prototype.hasOwnProperty.call(C.belly, p.stage ?? '') ? p.stage as keyof typeof C.belly : null;
  return { stage, age,
    headScale: C.headScale[stage], bodyWidth: C.bodyWidth[stage], gaitBias: C.gait[stage],
    elderLean: stage === 'Elderly' ? C.elderLeanRadians : 0,
    pregnancyStage, belly: pregnancyStage ? C.belly[pregnancyStage] : 0,
    isGestationalParent: pregnancyStage !== null, isNewborn: stage === 'Baby',
    isChild: stage === 'Baby' || stage === 'Toddler' || stage === 'Child',
  };
}
export function parentingPresentationPair(resident: Resident, byId: ReadonlyMap<string, Resident>) {
  const p = resident.presentation, target = byId.get(p?.targetResidentId ?? '');
  if (resident.alive === false || !resident.hasPosition || !p?.active || p.kind !== 'Parenting'
    || (p.phase !== 'Moving' && p.phase !== 'Interacting') || !target || target.id === resident.id
    || target.alive === false || !target.hasPosition
    || !PARENTING_ACTIONS.some(action => action === p.parentingAction)) return null;
  return { sourceId: resident.id, targetId: target.id, action: p.parentingAction!, interacting: p.phase === 'Interacting' };
}
export function lifeEventPresentationKey(id: string, e: ResidentLifeEvent): string {
  return JSON.stringify([id, e.type, e.minute, [...(e.relatedCharacterIds ?? [])].sort()]);
}
export const lifePairKey = (a: string, b: string): string => JSON.stringify([a, b].sort());
