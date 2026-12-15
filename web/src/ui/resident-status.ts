import type { Resident, WorldObjectsPayload } from '../runtime/core-types';
import { residentActionCue } from '../render/resident-action-context';
import { formatActivity } from './observer-format';
import { isGatheringPlantFood } from './resident-experiences';

export function residentStatusText(
  resident: Resident,
  residents: Resident[],
  worldObjects?: WorldObjectsPayload,
): string {
  const directive = resident.presentation;
  // A Sink can enter Interacting before debit and keep washing after debit
  // with no water left. Describe the target and phase, not payment or relief.
  if (directive?.active === true && directive.kind === 'Physical'
    && directive.physicalGoal === 'Wash' && directive.directNaturalWaterSource === false
    && directive.hasObjectTarget === true && directive.objectKind === 'Sink'
    && typeof directive.objectId === 'string' && /^[1-9][0-9]*$/.test(directive.objectId)) {
    if (directive.phase === 'Moving') return '세면대로 씻으러 이동 중';
    if (directive.phase === 'Interacting') return '세면대에서 씻기 시도 중';
  }
  const siteId = directive?.sanitationSiteId;
  const site = siteId && siteId !== '0' && worldObjects?.available === true
    ? worldObjects.sanitationSites?.find(candidate => candidate.id === siteId)
    : undefined;
  const cue = residentActionCue(resident, residents, false, site);
  return cue?.text ?? formatActivity(resident.activityLabel);
}

export function residentGatherReason(resident: Resident): string | null {
  if (!isGatheringPlantFood(resident.presentation)) return null;
  const hunger = resident.presentation?.gatherHungerAtSelection;
  if (typeof hunger !== 'number' || !Number.isFinite(hunger) || hunger < 0 || hunger > 1) return null;
  return `선택할 때 배고픔 ${Math.round(hunger * 100)}%가 먹거리 채집 판단에 반영됐어요.`;
}
