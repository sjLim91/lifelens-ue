import type { Resident, ResidentMemory } from '../runtime/core-types';
import { formatMaterial } from '../localization/korean';

export interface ResidentExperienceHighlight {
  key: string;
  title: string;
  detail: string;
  minute: number;
  location?: string;
}

const actionLabels: Record<string, string> = {
  Eat: '식사',
  Drink: '물 마시기',
  Sleep: '수면',
  UseToilet: '배변',
  Wash: '위생 관리',
};

/**
 * Read Core-owned firsthand memories only. Do not invent reasoning, knowledge
 * or actual world outcomes from a local model's textual suggestions.
 */
export function deriveResidentExperienceHighlights(
  memories: ResidentMemory[] | undefined,
  limit = 3,
): ResidentExperienceHighlight[] {
  if (!memories?.length || limit <= 0) return [];
  const seen=new Map<string,ResidentExperienceHighlight>();
  for (const memory of memories) {
    if (memory.source !== 'DirectWitness' || memory.witnessed === false) continue;
    const tags=memory.tags ?? [];
    let title: string | undefined;
    let detail: string | undefined;
    let location: string | undefined;
    let key: string | undefined;
    if (tags.length === 3 && tags[0] === 'action_experience'
      && (tags[2] === 'success' || tags[2] === 'failure')) {
      const action=actionLabels[tags[1]];
      if (!action) continue;
      title=`${action} 경험`;
      detail=tags[2] === 'success' ? '직접 시도에 성공함' : '직접 시도에 실패함';
      key=`action:${tags[1]}:${tags[2]}`;
    } else if (tags.includes('environment') && tags.includes('contamination')
      && memory.where?.startsWith('grid:')) {
      title='주변 위생 위험';
      detail='이 장소의 오염을 직접 경험함';
      location=memory.where;
      key=`environment:${memory.where}`;
    }
    if (!key || !title || !detail) continue;
    const minute=Number(memory.minute);
    if (!Number.isFinite(minute) || minute < 0) continue;
    const existing=seen.get(key);
    if (!existing || existing.minute<minute) {
      seen.set(key,{key,title,detail,minute,location});
    }
  }
  return Array.from(seen.values())
    .sort((a,b)=>b.minute-a.minute || a.key.localeCompare(b.key))
    .slice(0,limit);
}

const foodObservationMinutes = 30;

export function isGatheringPlantFood(action: Resident['presentation']): boolean {
  return action?.active === true && action.phase !== 'Idle' && action.kind === 'Civilization'
    && action.civilizationIntent === 'Gather' && action.civilizationMaterial === 'PlantFood';
}

export function recentResidentGatherAndMealOutcome(resident: Resident, minute: number | undefined): string {
  if (minute === undefined || !Number.isFinite(minute)) return '';
  const action = resident.presentation;
  const gathering = action?.active === true && action.phase !== 'Idle'
    && action.kind === 'Civilization' && action.civilizationIntent === 'Gather';
  let latestGather: { minute: number; succeeded: boolean; material: string; quantity?: number } | undefined;
  let ate = false;
  for (const memory of resident.memories ?? []) {
    if (memory.source !== 'DirectWitness' || memory.witnessed !== true
      || memory.sourceCharacter !== resident.id || memory.who !== resident.id
      || typeof memory.minute !== 'number' || !Number.isFinite(memory.minute)
      || memory.minute < 0 || memory.minute > minute || minute - memory.minute >= foodObservationMinutes) continue;
    const tags = memory.tags;
    if (tags?.length !== 3 || tags[0] !== 'action_experience') continue;
    const [, key, result] = tags;
    const material = /^Civilization:Gather:([A-Za-z]+)$/.exec(key)?.[1];
    if (!gathering && material && (result === 'success' || result === 'failure')
      && (!latestGather || memory.minute > latestGather.minute
        || (memory.minute === latestGather.minute && result === 'failure'))) {
      latestGather = { minute: memory.minute, succeeded: result === 'success', material, quantity: memory.gatheredQuantity };
    }
    if (key === 'Eat' && result === 'success') ate = true;
  }
  const hunger = resident.needs?.hunger;
  const meal = typeof hunger === 'number' && Number.isFinite(hunger) && hunger >= 0 && hunger <= 1
    ? `식사 완료 (현재 배고픔 ${Math.round(hunger * 100)}%)`
    : '식사 완료';
  let gather: string | undefined;
  if (latestGather) {
    const material = formatMaterial(latestGather.material);
    const quantity = latestGather.quantity;
    gather = !latestGather.succeeded ? `${material} 채집 실패`
      : typeof quantity === 'number' && Number.isSafeInteger(quantity) && quantity > 0
        ? `${material} ${quantity}개 획득` : `${material} 채집 완료`;
  }
  return [gather, ate && meal].filter(Boolean).join(' · ');
}
