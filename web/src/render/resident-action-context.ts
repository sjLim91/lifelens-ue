import { sleepContextActionText } from '../localization/sleep-context';
import { primitiveStorageDeliveryReceiptMinute, primitiveStorageDeliveryWitness } from '../runtime/primitive-storage-delivery-evidence';
import { hasSettledPortableRepair } from './resident-portable-repair';
import type {
  Resident,
  ResidentPresentationDirective,
  WorldObjectsPayload,
} from '../runtime/core-types';
import {
  KOREAN_MATERIAL_LABELS,
  formatCivilizationIntent,
  formatFacilityKind,
  formatMaterial,
  formatObjectKind,
  formatParentingAction,
  formatResidentName,
  formatSocialIntent,
  formatTechnique,
} from '../localization/korean';

export type ObservedSanitationSite = NonNullable<WorldObjectsPayload['sanitationSites']>[number];

export interface ResidentActionCue {
  text: string;
  phase: 'Moving' | 'Interacting' | 'Idle';
}

function targetResidentName(
  directive: ResidentPresentationDirective,
  residents: Resident[],
): string {
  const targetId = directive.targetResidentId?.trim();
  if (!targetId || targetId === '0') return '';
  const name = residents.find((resident) => resident.id === targetId)?.name;
  return name?.trim() ? formatResidentName(name) : '';
}

function targetObjectName(
  directive: ResidentPresentationDirective,
): string {
  if (!directive.hasObjectTarget) return '';
  return formatObjectKind(directive.objectKind);
}

function koreanParticle(
  text: string,
  withFinalConsonant: string,
  withoutFinalConsonant: string,
): string {
  if (!text) return '';
  const lastCode = text.charCodeAt(text.length - 1);
  const hasFinalConsonant = (
    lastCode >= 0xac00
    && lastCode <= 0xd7a3
    && (lastCode - 0xac00) % 28 !== 0
  );
  return `${text}${hasFinalConsonant
    ? withFinalConsonant
    : withoutFinalConsonant}`;
}

function socialActionCue(
  directive: ResidentPresentationDirective,
  target: string,
  phase: 'Moving' | 'Interacting',
): string {
  const moving = phase === 'Moving';
  const named = (withoutTarget: string, withTarget: string): string => (
    target ? withTarget : withoutTarget
  );

  switch (directive.socialIntent) {
    case 'Approach':
      return moving
        ? named('다가가는 중', `${target}에게 다가가는 중`)
        : named('교류를 시도하는 중', `${koreanParticle(target, '과', '와')} 교류를 시도하는 중`);
    case 'Comfort':
      return moving
        ? named('위로하러 이동 중', `${koreanParticle(target, '을', '를')} 위로하러 이동 중`)
        : named('위로하는 중', `${koreanParticle(target, '을', '를')} 위로하는 중`);
    case 'Repair':
      return moving
        ? named('관계를 회복하러 이동 중', `${koreanParticle(target, '과', '와')} 관계를 회복하러 이동 중`)
        : named('관계 회복을 시도하는 중', `${koreanParticle(target, '과', '와')} 관계 회복을 시도하는 중`);
    case 'Avoid':
      return named('거리를 두는 중', `${koreanParticle(target, '과', '와')} 거리를 두는 중`);
    default: {
      const action = formatSocialIntent(directive.socialIntent);
      return target
        ? `${target}와 ${action} · ${moving ? '이동 중' : '진행 중'}`
        : `${action} · ${moving ? '이동 중' : '진행 중'}`;
    }
  }
}

function parentingActionCue(
  directive: ResidentPresentationDirective,
  target: string,
  phase: 'Moving' | 'Interacting',
): string {
  const moving = phase === 'Moving';
  const objectTarget = target
    ? koreanParticle(target, '을', '를')
    : '';
  const withTarget = target
    ? koreanParticle(target, '과', '와')
    : '';
  switch (directive.parentingAction) {
    case 'Feed':
      // Feed is a pending care action, not a receipt for nursing, food or water.
      return moving
        ? (target ? `${objectTarget} 돌보러 이동 중` : '아이를 돌보러 이동 중')
        : (target ? `${target} 돌봄 시도 중` : '아이 돌봄 시도 중');
    case 'PutToSleep':
      return `${objectTarget ? `${objectTarget} ` : ''}${moving ? '재우러 이동 중' : '재우는 중'}`;
    case 'Bathe':
      return `${objectTarget ? `${objectTarget} ` : ''}${moving ? '씻겨주러 이동 중' : '씻겨주는 중'}`;
    case 'ToiletAssist':
      return target
        ? `${target}의 용변을 ${moving ? '도우러 이동 중' : '돕는 중'}`
        : `용변을 ${moving ? '도우러 이동 중' : '돕는 중'}`;
    case 'Hold':
      return `${objectTarget ? `${objectTarget} ` : ''}${moving ? '안아주러 이동 중' : '안아주는 중'}`;
    case 'Play':
      return `${withTarget ? `${withTarget} ` : ''}${moving ? '함께 놀러 이동 중' : '함께 노는 중'}`;
    case 'Educate':
      return `${objectTarget ? `${objectTarget} ` : ''}${moving ? '가르치러 이동 중' : '가르치는 중'}`;
    case 'Discipline':
      return `${objectTarget ? `${objectTarget} ` : ''}${moving ? '훈육하러 이동 중' : '훈육하는 중'}`;
    case 'Comfort':
      return `${objectTarget ? `${objectTarget} ` : ''}${moving ? '달래러 이동 중' : '달래는 중'}`;
    case 'HealthCare':
      return `${objectTarget ? `${objectTarget} ` : ''}${moving ? '돌보러 이동 중' : '돌보는 중'}`;
    default: {
      const action = formatParentingAction(directive.parentingAction);
      return target
        ? `${target} 돌봄 · ${action} · ${moving ? '이동 중' : '진행 중'}`
        : `${action} · ${moving ? '이동 중' : '진행 중'}`;
    }
  }
}

function teachingActionCue(
  directive: ResidentPresentationDirective,
  target: string,
  phase: 'Moving' | 'Interacting',
): string {
  const technique = directive.knowledgeTeachingTechnique?.trim();
  const techniqueLabel = technique && technique !== 'None'
    ? formatTechnique(technique)
    : '지식';
  const targetPrefix = target ? `${target}에게 ` : '';
  return phase === 'Moving'
    ? `${targetPrefix}${techniqueLabel} 지식을 가르치러 이동 중`
    : `${targetPrefix}${techniqueLabel} 지식을 가르치는 중`;
}

function isPositiveObserverId(value: unknown): value is string {
  return typeof value === 'string' && /^[1-9]\d{0,19}$/.test(value)
    && (value.length < 20 || value <= '18446744073709551615');
}

function pendingArtifactExperimentLabel(directive: ResidentPresentationDirective): string {
  // A subtype with no current action token is not evidence of a live attempt.
  if (!/^[1-9]\d*$/.test(directive.contextActionToken ?? '')) return '';
  switch (directive.civilizationExperiment) {
    case 'ComposeMaterials': return '재료 조합 실험';
    case 'RepairArtifact': return '제작품 수리 시도';
    case 'RecordArtifact': return '제작 기록 남기기';
    case 'ReadArtifactRecord': return '제작 기록 살펴보기';
    default: return '';
  }
}

export interface SettledResidentCraftReceipt {
  minute: number;
  item: string;
  quantity: number;
}

/**
 * Core keeps a post-execution Craft receipt in its civilization read model:
 * token '0', zero duration and the minute it was issued (Simulation.cpp
 * civilizationActive). Technique recipes (e.g. DiggingStick) carry no facility
 * target, so they are settled work rather than an ongoing fabrication command.
 * Technique-less shapes keep their own repair, delivery and failure handling.
 */
export function settledResidentCraftReceipt(resident: Resident): SettledResidentCraftReceipt | undefined {
  const action = resident.presentation;
  if (resident.alive !== true || action?.active !== true
    || action.kind !== 'Civilization' || action.phase !== 'Interacting'
    || action.civilizationIntent !== 'Craft'
    || action.contextActionToken !== '0' || action.durationTicks !== 0
    || typeof action.issuedMinute !== 'number' || !Number.isSafeInteger(action.issuedMinute)
    || action.issuedMinute < 0
    || typeof action.civilizationTechnique !== 'string' || action.civilizationTechnique === ''
    || action.civilizationTechnique === 'None' || action.civilizationTechnique === 'Unknown') return undefined;
  return {
    minute: action.issuedMinute,
    item: action.civilizationItem ?? '',
    quantity: typeof action.civilizationQuantity === 'number' ? action.civilizationQuantity : Number.NaN,
  };
}

function physicalAction(goal: string | undefined): string {
  switch (goal) {
    case 'Eat': return '식사';
    case 'Drink': return '물 마시기';
    case 'Sleep': return '잠자기';
    case 'UseToilet': return '용변';
    case 'Wash': return '씻기';
    case 'Idle':
    case undefined:
      return '생활 행동';
    default:
      console.error(`[LifeLens 한글 UI] 번역 등록 누락: 신체행동:${goal}`);
      return '생활 행동 확인 중';
  }
}

export function residentActionCue(
  resident: Resident,
  residents: Resident[],
  visuallyMoving = false,
  site?: ObservedSanitationSite,
): ResidentActionCue | null {
  const directive = resident.presentation;
  if (!directive?.active) return null;
  if (hasSettledPortableRepair(resident, directive)) return null;
  if (directive.kind === 'Civilization' && directive.phase === 'Interacting'
    && directive.civilizationIntent === 'Experiment'
    && directive.civilizationExperiment === 'ReadArtifactRecord'
    && directive.contextActionToken === '0') {
    return { text: '제작 기록 학습 완료', phase: 'Interacting' };
  }
  // Once the token is gone, a storage directive describes the transfer result.
  // The requested amount on a live token is not the amount actually moved.
  if (directive.kind === 'Civilization' && directive.contextActionToken === '0'
    && (directive.civilizationIntent === 'Store' || directive.civilizationIntent === 'Retrieve')
    && directive.civilizationItem === 'RawMaterial') {
    const amount = directive.civilizationQuantity;
    const material = directive.civilizationMaterial;
    if (visuallyMoving || resident.alive !== true || resident.hasPosition !== true
      || directive.phase !== 'Interacting' || directive.durationTicks !== 0
      || !isPositiveObserverId(directive.civilizationStorage) || directive.hasTargetGrid !== true
      || !Number.isSafeInteger(directive.targetGridX) || !Number.isSafeInteger(directive.targetGridY)
      || typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount <= 0
      || !material || material === 'Unknown'
      || !Object.prototype.hasOwnProperty.call(KOREAN_MATERIAL_LABELS, material)) return null;
    const quantity = `${formatMaterial(material)} ${amount}개`;
    return { text: directive.civilizationIntent === 'Store'
      ? `공동 저장소에 ${quantity} 보관함` : `공동 저장소에서 ${quantity} 꺼냄`, phase: 'Interacting' };
  }
  // A successful pit work contribution leaves a brief Craft receipt at the
  // actual grid, not an active command or proof that the whole pit is done.
  // The pending attempt can still fail if someone else finishes first.
  if (resident.alive === true && resident.hasPosition === true
    && directive.kind === 'Civilization' && directive.civilizationIntent === 'Craft'
    && directive.civilizationTechnique === 'DugSanitationPit'
    && directive.facilityAction === 'None' && directive.facilityId === '0'
    && directive.hasTargetGrid === true
    && Number.isSafeInteger(directive.targetGridX) && Number.isSafeInteger(directive.targetGridY)
    && typeof directive.issuedMinute === 'number'
    && Number.isSafeInteger(directive.issuedMinute) && directive.issuedMinute >= 0) {
    if (directive.phase === 'Interacting' && directive.contextActionToken === '0'
      && directive.durationTicks === 0 && directive.sanitationSiteId === '0') {
      return visuallyMoving ? null : { text: '위생 구역에서 땅을 팜', phase: 'Interacting' };
    }
    if ((directive.phase === 'Moving' || directive.phase === 'Interacting')
      && isPositiveObserverId(directive.contextActionToken) && isPositiveObserverId(directive.sanitationSiteId)
      && typeof directive.durationTicks === 'number' && Number.isSafeInteger(directive.durationTicks)
      && directive.durationTicks > 0) {
      return visuallyMoving || directive.phase === 'Moving'
        ? { text: '위생 구역을 파러 이동 중', phase: 'Moving' }
        : { text: '위생 구역 굴착 시도 중', phase: 'Interacting' };
    }
  }
  // A paid copper charge retains a short, tokenless Crafted receipt.
  // Core records a positive CopperOre quantity for loading, not for ignition
  // or metal collection. The receipt is not a live production directive.
  if (resident.alive === true && resident.hasPosition === true
    && directive.kind === 'Civilization' && directive.phase === 'Interacting'
    && directive.civilizationIntent === 'Craft'
    && directive.civilizationTechnique === 'CopperSmelting'
    && directive.civilizationItem === 'RawMaterial' && directive.civilizationMaterial === 'CopperOre'
    && typeof directive.civilizationQuantity === 'number'
    && Number.isSafeInteger(directive.civilizationQuantity) && directive.civilizationQuantity > 0
    && directive.facilityAction === 'None' && directive.facilityId === '0'
    && directive.contextActionToken === '0' && directive.durationTicks === 0
    && typeof directive.issuedMinute === 'number'
    && Number.isSafeInteger(directive.issuedMinute) && directive.issuedMinute >= 0
    && directive.hasTargetGrid === true
    && Number.isSafeInteger(directive.targetGridX) && Number.isSafeInteger(directive.targetGridY)) {
    return visuallyMoving ? null : { text: '구리 광석을 제련로에 넣음', phase: 'Interacting' };
  }
  // Old foundation receipts carry no technique; a technique-bearing storage
  // result needs the executor’s same-action Core witness as well as the live
  // paid quantity. Artifact trials retain their own design/result identity.
  const deliveryMaterial = directive.civilizationMaterial;
  const primitiveStorageReceiptMinute = primitiveStorageDeliveryReceiptMinute(resident);
  const witnessedStorageDelivery = primitiveStorageReceiptMinute !== undefined
    && primitiveStorageDeliveryWitness(resident, primitiveStorageReceiptMinute) !== undefined;
  if (resident.alive === true && resident.hasPosition === true
    && directive.kind === 'Civilization' && directive.phase === 'Interacting'
    && directive.civilizationIntent === 'Craft'
    && (directive.civilizationTechnique === 'None' || witnessedStorageDelivery)
    && directive.civilizationItem === 'RawMaterial'
    && typeof deliveryMaterial === 'string' && deliveryMaterial !== 'Unknown'
    && Object.prototype.hasOwnProperty.call(KOREAN_MATERIAL_LABELS, deliveryMaterial)
    && typeof directive.civilizationQuantity === 'number'
    && Number.isSafeInteger(directive.civilizationQuantity) && directive.civilizationQuantity > 0
    && directive.civilizationResourceNode === '0' && directive.civilizationStorage === '0'
    && directive.facilityAction === 'None' && directive.facilityId === '0'
    && directive.contextActionToken === '0' && directive.durationTicks === 0
    && typeof directive.issuedMinute === 'number'
    && Number.isSafeInteger(directive.issuedMinute) && directive.issuedMinute >= 0
    && directive.hasTargetGrid === true
    && Number.isSafeInteger(directive.targetGridX) && Number.isSafeInteger(directive.targetGridY)
    && directive.sanitationSiteId === '0') {
    return visuallyMoving ? null : {
      text: `건설 자재 납품 완료 · ${formatMaterial(deliveryMaterial)} ${directive.civilizationQuantity}개`,
      phase: 'Interacting',
    };
  }
  // A completed Gather may retain an Interacting-shaped result for observers.
  // That record does not authorize a live action cue.
  if (directive.kind === 'Civilization' && directive.civilizationIntent === 'Gather'
    && directive.contextActionToken === '0') return null;
  // A settled technique craft keeps the same Interacting-shaped receipt. It is
  // finished work, never an ongoing fabrication command.
  if (settledResidentCraftReceipt(resident)) return null;

  const corePhase = directive.phase ?? 'Idle';
  // Core may reach the authoritative target between observer snapshots while
  // the Three.js actor is still visually interpolating there. Never announce
  // or animate an interaction before the visible body has arrived.
  const phase = visuallyMoving && corePhase === 'Interacting'
    ? 'Moving'
    : corePhase;
  if (phase === 'Idle') return null;

  const residentTarget = targetResidentName(directive, residents);
  const objectTarget = targetObjectName(directive);

  let action = '';
  switch (directive.kind) {
    case 'Physical':
      {
        const sleepLabel = sleepContextActionText(directive);
        if (sleepLabel) return { text: sleepLabel, phase };
      }
      if (directive.physicalGoal === 'Wash') {
        if (directive.directNaturalWaterSource) {
          return {
            text: phase === 'Moving'
              ? '물가로 씻으러 이동 중'
              : '물가에서 씻는 중',
            phase,
          };
        }
        return {
          text: phase === 'Moving'
            ? '소지한 물로 씻으러 이동 중'
            : '소지한 물로 씻는 중',
          phase,
        };
      }
      if (directive.physicalGoal === 'Drink') {
        if (directive.directNaturalWaterSource) {
          return {
            text: phase === 'Moving'
              ? '물가로 마시러 이동 중'
              : '물가에서 마시는 중',
            phase,
          };
        }
        return {
          text: phase === 'Moving'
            ? '소지한 물을 마시러 이동 중'
            : '소지한 물을 마시는 중',
          phase,
        };
      }
      if (directive.physicalGoal === 'UseToilet') {
        if (directive.designatedSanitationSite) {
          return {
            text: phase === 'Moving'
              ? '위생 장소로 이동 중'
              : '위생 장소 이용 중',
            phase,
          };
        }
        if (directive.emergencyFallback) {
          return {
            text: phase === 'Moving'
              ? '야외 용변 장소로 이동 중'
              : '야외 용변 중',
            phase,
          };
        }
      }
      action = physicalAction(directive.physicalGoal);
      break;
    case 'Social':
      return {
        text: socialActionCue(directive, residentTarget, phase),
        phase,
      };
    case 'Civilization': {
      // The live Hunt directive identifies the quarry by wildlife ID. Its
      // material field is not the target or proof of a meal or an outcome.
      if (directive.civilizationIntent === 'Hunt'
        && resident.alive !== false && resident.hasPosition === true
        && directive.hasTargetGrid === true && Number.isSafeInteger(directive.targetGridX)
        && Number.isSafeInteger(directive.targetGridY)
        && isPositiveObserverId(directive.contextActionToken) && isPositiveObserverId(directive.civilizationResourceNode)
        && typeof directive.durationTicks === 'number' && directive.durationTicks > 0) {
        return { text: phase === 'Moving' ? '사냥 대상에게 다가가는 중' : '사냥 준비 중', phase };
      }
      action = formatCivilizationIntent(directive.civilizationIntent);
      const material = directive.civilizationMaterial?.trim();
      const materialLabel = material && material !== 'Unknown'
        ? formatMaterial(material)
        : '';
      const facilityKind = directive.facilityKind?.trim();
      const facilityLabel = facilityKind && facilityKind !== 'Unknown'
        ? formatFacilityKind(facilityKind)
        : '시설';

      if (directive.civilizationIntent === 'Experiment') {
        const experimentLabel = pendingArtifactExperimentLabel(directive);
        if (experimentLabel) {
          // Interacting identifies proximity in Core, not successful execution.
          return {
            text: `${experimentLabel} · ${phase === 'Moving' ? '이동 중' : '준비 중'}`,
            phase,
          };
        }
      }
      if (directive.civilizationIntent === 'Explore' && materialLabel) {
        return {
          text: phase === 'Moving'
            ? `${materialLabel} 탐색 지역으로 이동 중`
            : `${materialLabel} 탐색 중`,
          phase,
        };
      }
      if (directive.civilizationIntent === 'Gather' && materialLabel) {
        return {
          text: phase === 'Moving'
            ? `${materialLabel} 있는 곳으로 이동 중`
            : `${materialLabel} 채집 중`,
          phase,
        };
      }
      if (directive.civilizationIntent === 'Retrieve' && materialLabel) {
        return {
          text: phase === 'Moving'
            ? `공동 저장소에서 ${materialLabel} 가져오러 이동 중`
            : `공동 저장소에서 ${materialLabel} 꺼내는 중`,
          phase,
        };
      }
      if (directive.civilizationIntent === 'Store' && materialLabel) {
        return {
          text: phase === 'Moving'
            ? `공동 저장소에 ${materialLabel} 보관하러 이동 중`
            : isPositiveObserverId(directive.contextActionToken) && resident.alive !== false
              && typeof directive.durationTicks === 'number' && directive.durationTicks > 0
              ? `공동 저장소에 ${materialLabel} 보관 시도 중`
              : `공동 저장소에 ${materialLabel} 보관하는 중`,
          phase,
        };
      }
      if (directive.civilizationIntent === 'Craft') {
        if (directive.facilityKind === 'FirePit'
          && directive.civilizationTechnique === 'FireMaking'
          && resident.alive !== false && resident.hasPosition === true
          && isPositiveObserverId(directive.facilityId) && isPositiveObserverId(directive.contextActionToken)
          && directive.hasTargetGrid === true && Number.isSafeInteger(directive.targetGridX)
          && Number.isSafeInteger(directive.targetGridY)
          && typeof directive.durationTicks === 'number' && directive.durationTicks > 0) {
          // Interacting is Core proximity; it does not prove the operation settled.
          switch (directive.facilityAction) {
            case 'Fuel':
              return { text: phase === 'Moving' ? '화덕에 땔감을 넣으러 이동 중' : '화덕에 땔감을 넣을 준비 중', phase };
            case 'Ignite':
              return { text: phase === 'Moving' ? '화덕에 불을 붙이러 이동 중' : '화덕에 불을 붙일 준비 중', phase };
            case 'CollectCharcoal':
              return { text: phase === 'Moving' ? '화덕에서 숯을 거두러 이동 중' : '화덕에서 숯을 거둘 준비 중', phase };
            default:
              break;
          }
        }
        if (directive.facilityAction === 'Tend' && directive.facilityKind === 'CultivatedPlot'
          && directive.civilizationTechnique === 'Cultivation'
          && resident.alive !== false && resident.hasPosition === true
          && isPositiveObserverId(directive.facilityId) && isPositiveObserverId(directive.contextActionToken)
          && directive.hasTargetGrid === true && Number.isSafeInteger(directive.targetGridX)
          && Number.isSafeInteger(directive.targetGridY)
          && typeof directive.durationTicks === 'number' && directive.durationTicks > 0) {
          // A live work directive names the job, not a completed harvest or gain.
          return { text: phase === 'Moving' ? '밭을 돌보러 이동 중' : '밭 돌보기 작업 중', phase };
        }
        switch (directive.facilityAction) {
          case 'Plan':
            return {
              text: phase === 'Moving'
                ? `${facilityLabel} 부지를 정하러 이동 중`
                : `${facilityLabel} 건설 계획 중`,
              phase,
            };
          case 'DeliverMaterial': {
            if (phase === 'Moving') return {
              text: materialLabel ? `${materialLabel} 자재를 ${facilityLabel} 작업지로 운반 중`
                : `${facilityLabel} 자재 운반 중`,
              phase,
            };
            // Being in Core's contact radius does not establish a paid delivery.
            // Also allow older or incomplete observations without trusting their position.
            const near = resident.hasPosition === true && directive.hasTargetGrid === true
              && typeof resident.gridX === 'number' && Number.isSafeInteger(resident.gridX)
              && typeof resident.gridY === 'number' && Number.isSafeInteger(resident.gridY)
              && typeof directive.targetGridX === 'number' && Number.isSafeInteger(directive.targetGridX)
              && typeof directive.targetGridY === 'number' && Number.isSafeInteger(directive.targetGridY)
              && Math.abs(resident.gridX - directive.targetGridX) <= 1
              && Math.abs(resident.gridY - directive.targetGridY) <= 1;
            return {
              text: near
                ? `${facilityLabel} 납품 지점 근처${materialLabel ? ` · ${materialLabel} 자재` : ''}`
                : materialLabel ? `${facilityLabel}에 ${materialLabel} 자재 납품 시도 중`
                  : `${facilityLabel} 자재 납품 시도 중`,
              phase,
            };
          }
          case 'Work':
            return {
              text: phase === 'Moving'
                ? `${facilityLabel} 작업지로 이동 중`
                : `${facilityLabel} 건설 작업 중`,
              phase,
            };
          case 'Repair':
            return {
              text: phase === 'Moving'
                ? `${facilityLabel} 수리·복구하러 이동 중`
                : `${facilityLabel} 수리·복구 작업 중`,
              phase,
            };
          default:
            break;
        }
      }
      if (materialLabel) {
        action = `${action} · ${materialLabel}`;
      }
      break;
    }
    case 'Parenting': {
      if (directive.parentingAction === 'ToiletAssist' && directive.dependentEscortReturning === true) {
        return { text: '아이와 함께 돌아가는 중', phase };
      }
      // Core proximity is to the child, who travels with the protector. That
      // is not facility contact: classify only an observed co-located pair
      // at a different cell from its currently reported designated site.
      if (directive.parentingAction === 'ToiletAssist'
        && directive.sanitationSiteId && directive.sanitationSiteId !== '0'
        && site?.id === directive.sanitationSiteId && site.active === true
        && (site.kind === 'DesignatedArea' || site.kind === 'DugPit')
        && Number.isSafeInteger(site.gridX) && Number.isSafeInteger(site.gridY)
        && resident.alive === true && resident.hasPosition === true
        && Number.isSafeInteger(resident.gridX) && Number.isSafeInteger(resident.gridY)
        && directive.hasTargetGrid === true
        && directive.targetGridX === resident.gridX && directive.targetGridY === resident.gridY
        && (site.gridX !== resident.gridX || site.gridY !== resident.gridY)
        && residents.some(child => child.id !== resident.id && child.id === directive.targetResidentId
          && child.alive === true && child.hasPosition === true
          && child.gridX === resident.gridX && child.gridY === resident.gridY)) {
        return { text: '위생 장소 동행 중', phase };
      }
      return {
        text: parentingActionCue(directive, residentTarget, phase),
        phase,
      };
    }
    case 'Trade': {
      // Core omits the partner and points at the origin on the return leg.
      // Interaction only establishes proximity, not a completed exchange.
      const returning = directive.targetResidentId === '0' && directive.hasTargetGrid === true;
      return {
        text: returning
          ? (phase === 'Moving' ? '교역 여정에서 돌아가는 중' : '교역 귀환 지점 근처')
          : (phase === 'Moving'
            ? (residentTarget ? `${residentTarget}에게 교역하러 이동 중` : '교역 상대에게 이동 중')
            : (residentTarget ? `${residentTarget} 근처 · 교역` : '교역 상대 근처')),
        phase,
      };
    }
    case 'KnowledgeTeaching':
      return {
        text: teachingActionCue(directive, residentTarget, phase),
        phase,
      };
    default:
      console.error(
        `[LifeLens 한글 UI] 번역 등록 누락: 행동종류:${directive.kind ?? '없음'}`,
      );
      return {
        text: phase === 'Moving' ? '행동 위치로 이동 중' : '행동 진행 중',
        phase,
      };
  }

  const target = residentTarget || objectTarget;
  const phaseSuffix = phase === 'Moving' ? '이동 중' : '진행 중';

  return {
    text: target
      ? `${action} · ${target} · ${phaseSuffix}`
      : `${action} · ${phaseSuffix}`,
    phase,
  };
}

