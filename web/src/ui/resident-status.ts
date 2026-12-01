import type { Resident } from '../runtime/core-types';
import { residentActionCue } from '../render/resident-action-context';
import { formatActivity } from './observer-format';

export function residentStatusText(
  resident: Resident,
  residents: Resident[],
): string {
  const cue = residentActionCue(resident, residents);
  return cue?.text ?? formatActivity(resident.activityLabel);
}

export function residentGatherReason(resident: Resident): string | null {
  const action = resident.presentation;
  if (!action?.active || action.phase === 'Idle' || action.kind !== 'Civilization'
    || action.civilizationIntent !== 'Gather' || action.civilizationMaterial !== 'PlantFood') return null;
  const hunger = action.gatherHungerAtSelection;
  if (typeof hunger !== 'number' || !Number.isFinite(hunger) || hunger < 0 || hunger > 1) return null;
  return `선택할 때 배고픔 ${Math.round(hunger * 100)}%가 먹거리 채집 판단에 반영됐어요.`;
}
