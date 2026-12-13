import type { Resident, WorldObjectsPayload } from '../runtime/core-types';
import { residentActionCue } from '../render/resident-action-context';
import { formatActivity } from './observer-format';
import { isGatheringPlantFood } from './resident-experiences';

export function residentStatusText(
  resident: Resident,
  residents: Resident[],
  worldObjects?: WorldObjectsPayload,
): string {
  const siteId = resident.presentation?.sanitationSiteId;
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
