import type { Resident, ResidentMemory } from '../runtime/core-types';
import { formatMaterial, KOREAN_MATERIAL_LABELS } from '../localization/korean';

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

function isLiveGather(action: Resident['presentation']): boolean {
  // The Core may keep a completed Gather in its presentation snapshot. Its
  // explicit zero token is a receipt, not a pending action. Older observations
  // without a token still use the existing active/phase fallback.
  return action?.active === true && action.phase !== 'Idle' && action.kind === 'Civilization'
    && action.civilizationIntent === 'Gather' && action.contextActionToken !== '0';
}

export function isGatheringPlantFood(action: Resident['presentation']): boolean {
  return isLiveGather(action) && action?.civilizationMaterial === 'PlantFood';
}

export function settledResidentGatherReceipt(resident: Resident): { minute: number; material: string; quantity: number } | undefined {
  // Compact runtime results can precede the next full memory refresh. Only
  // the post-execution Gathered record has a zero token AND zero duration;
  // the quantity of a pending gather is a request, not a payment.
  const action = resident.presentation;
  if (resident.alive === true && action?.active === true
    && action.kind === 'Civilization' && action.civilizationIntent === 'Gather'
    && action.phase === 'Interacting' && action.contextActionToken === '0' && action.durationTicks === 0
    && action.civilizationResourceNode && /^[1-9]\d*$/.test(action.civilizationResourceNode)
    && action.civilizationMaterial && action.civilizationMaterial !== 'Unknown'
    && Object.prototype.hasOwnProperty.call(KOREAN_MATERIAL_LABELS, action.civilizationMaterial)
    && typeof action.civilizationQuantity === 'number' && Number.isSafeInteger(action.civilizationQuantity)
    && action.civilizationQuantity > 0
    && typeof action.issuedMinute === 'number' && Number.isSafeInteger(action.issuedMinute)
    && action.issuedMinute >= 0) {
    return { minute: action.issuedMinute,
      material: action.civilizationMaterial, quantity: action.civilizationQuantity };
  }
  return undefined;
}

export function recentResidentGatherAndMealOutcome(resident: Resident, minute: number | undefined): string {
  if (minute === undefined || !Number.isFinite(minute)) return '';
  const gathering = isLiveGather(resident.presentation);
  let latestGather: { minute: number; succeeded: boolean; material: string; quantity?: number } | undefined;
  const receipt = settledResidentGatherReceipt(resident);
  if (receipt && receipt.minute <= minute && minute - receipt.minute < foodObservationMinutes)
    latestGather = { ...receipt, succeeded: true };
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

// ArtifactEventKind::Repaired in the Core read model. Its effect is the
// durability at settlement, not the artifact's present durability.
const repairedArtifactEvent = 4;
const repairObservationMinutes = 30;

export function recentResidentArtifactRepairOutcome(resident: Resident, minute: number | undefined): string {
  const invention = resident.civilization?.invention;
  if (resident.alive === false || !invention || typeof minute !== 'number' || !Number.isSafeInteger(minute)) return '';
  let latest: (typeof invention.events)[number] | undefined;

  for (const event of invention.events) {
    if (event.kind !== repairedArtifactEvent || !/^[1-9]\d{0,19}$/.test(event.artifactId)
      || !Number.isSafeInteger(event.minute) || event.minute < 0 || event.minute > minute
      || minute - event.minute >= repairObservationMinutes
      || !Number.isSafeInteger(event.rawUnits) || event.rawUnits <= 0
      || !Number.isFinite(event.work) || event.work <= 0
      || !Number.isFinite(event.effect) || event.effect <= 0 || event.effect > 1) continue;
    const artifact = invention.artifacts.find(item => item.id === event.artifactId
      && item.designId === event.designId && item.createdMinute <= event.minute && item.repairs > 0);
    if (artifact && (!latest || event.minute > latest.minute)) latest = event;
  }

  if (!latest) return '';
  const elapsed = minute - latest.minute;
  const when = elapsed === 0 ? '방금' : `세계 시간 ${elapsed}분 전`;
  return `최근 수리 완료 (${when}) · 발명품 #${latest.artifactId} · 자재 ${latest.rawUnits}단위 사용 · 수리 직후 내구도 ${Math.round(latest.effect * 100)}%`;
}
