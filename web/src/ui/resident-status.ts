import type { Resident, WorldObjectsPayload } from '../runtime/core-types';
import { reservedConsumptionStage } from '../render/field-resident-actions';
import { residentActionCue, settledResidentCraftReceipt } from '../render/resident-action-context';
import type { SettledResidentCraftReceipt } from '../render/resident-action-context';
import { hasSettledPortableRepair } from '../render/resident-portable-repair';
import { formatActivity } from './observer-format';
import { KOREAN_ITEM_LABELS, formatItem, formatMaterial } from '../localization/korean';
import { isGatheringPlantFood, settledResidentGatherReceipt } from './resident-experiences';

// Only the receipt's own Core-settled item and count are named. Anything else
// (raw material output, an unregistered item, a missing count) is a completion
// without an invented quantity.
function settledCraftReceiptText(receipt: SettledResidentCraftReceipt): string {
  const { item, quantity } = receipt;
  if (item !== 'RawMaterial' && Object.prototype.hasOwnProperty.call(KOREAN_ITEM_LABELS, item)
    && Number.isSafeInteger(quantity) && quantity > 0) {
    return `${formatItem(item)} ${quantity}개 제작 완료`;
  }
  return '제작 완료';
}

export function residentStatusText(
  resident: Resident,
  residents: Resident[],
  worldObjects?: WorldObjectsPayload,
): string {
  const directive = resident.presentation;
  // A Sink can enter Interacting before debit. Where the object clock is
  // unavailable describe an attempt, never infer payment from inventory.
  if (directive?.active === true && directive.kind === 'Physical'
    && (directive.physicalGoal === 'Wash' || directive.physicalGoal === 'Drink')
    && directive.directNaturalWaterSource === false && directive.hasObjectTarget === true
    && directive.objectKind === 'Sink'
    && typeof directive.objectId === 'string' && /^[1-9][0-9]*$/.test(directive.objectId)) {
    if (directive.physicalGoal === 'Wash') {
      if (directive.phase === 'Moving') return '세면대로 씻으러 이동 중';
      if (directive.phase === 'Interacting') return '세면대에서 씻기 시도 중';
    } else if (directive.emergencyFallback !== true) {
      if (directive.phase === 'Moving') return '세면대로 물 마시러 이동 중';
      if (directive.phase === 'Interacting') {
        return reservedConsumptionStage(resident, worldObjects) === 'ongoing'
          ? '세면대에서 물 마시는 중' : '세면대에서 물 마시기 시도 중';
      }
    }
  }
  const siteId = directive?.sanitationSiteId;
  const site = siteId && siteId !== '0' && worldObjects?.available === true
    ? worldObjects.sanitationSites?.find(candidate => candidate.id === siteId)
    : undefined;
  const cue = residentActionCue(resident, residents, false, site);
  if (cue) return cue.text;
  if (resident.alive === true && directive?.active === true && directive.kind === 'Civilization'
    && directive.civilizationIntent === 'Gather' && directive.contextActionToken === '0') {
    const receipt = settledResidentGatherReceipt(resident);
    return receipt ? `${formatMaterial(receipt.material)} 채집 완료` : '채집 결과 미확인';
  }
  // Full detail uses Idle while the compact runtime retains Craft after
  // settlement. Both describe the same paid, tokenless repair presentation.
  if (directive && (resident.activityLabel === 'Idle' || resident.activityLabel === 'Craft')
    && hasSettledPortableRepair(resident, directive)) return '수리 작업 종료';
  const craftReceipt = settledResidentCraftReceipt(resident);
  if (craftReceipt) return settledCraftReceiptText(craftReceipt);
  return formatActivity(resident.activityLabel);
}

export function residentGatherReason(resident: Resident): string | null {
  if (!isGatheringPlantFood(resident.presentation)) return null;
  const hunger = resident.presentation?.gatherHungerAtSelection;
  if (typeof hunger !== 'number' || !Number.isFinite(hunger) || hunger < 0 || hunger > 1) return null;
  return `선택할 때 배고픔 ${Math.round(hunger * 100)}%가 먹거리 채집 판단에 반영됐어요.`;
}
