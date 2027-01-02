import type { ResidentMemory } from '../runtime/core-types';
import { isPortableRepairId as positiveU64 } from '../runtime/portable-repair-evidence';
import {
  formatLocationText,
  formatMemoryTag,
  formatMemoryText,
  gatherAssessmentPayload,
} from '../localization/korean';

export interface VisibleResidentMemory {
  memory: ResidentMemory;
  tags: string[];
  repeatCount: number;
}

function confidence(memory: ResidentMemory): number {
  const value = memory.effectiveConfidence ?? memory.confidence ?? 0;
  return Number.isFinite(Number(value)) ? Number(value) : 0;
}

function recall(memory: ResidentMemory): number {
  const value = memory.recallScore ?? 0;
  return Number.isFinite(Number(value)) ? Number(value) : 0;
}

function observedPredatorId(memory: ResidentMemory, tags: string[]): string | undefined {
  // ResidentPredatorResponse records exactly the observed animal's ID after
  // this tag. Bare numeric tags in other memories have no such meaning.
  if (tags.length === 2 && tags[0] === 'predator_encounter' && positiveU64(tags[1])
    && positiveU64(memory.who) && memory.sourceCharacter === memory.who
    && memory.source === 'DirectWitness' && memory.witnessed === true
    && memory.where === 'Core 야생동물 실제 위치'
    && (memory.what === '가까운 곳에서 야생 늑대를 직접 목격했다'
      || memory.what === '가까운 곳에서 야생 호랑이를 직접 목격했다')) return tags[1];
}

function injuredByPredatorId(memory: ResidentMemory, tags: string[]): string | undefined {
  // ResidentPredatorResponse records the attacking animal's ID after this tag
  // only for a resident who was actually struck and injured. Bare numeric
  // tags in other memories have no such meaning.
  if (tags.length === 2 && tags[0] === 'predator_contact_injury' && positiveU64(tags[1])
    && positiveU64(memory.who) && memory.sourceCharacter === memory.who
    && memory.source === 'DirectWitness' && memory.witnessed === true
    && memory.where === 'Core 야생동물 실제 근접 접촉'
    && (memory.what === '야생 늑대와 실제 근접 접촉 중 공격을 받아 부상했다'
      || memory.what === '야생 호랑이와 실제 근접 접촉 중 공격을 받아 부상했다')) return tags[1];
}

function visibleTags(memory: ResidentMemory, tags: string[]): string[] {
  const animalId = observedPredatorId(memory, tags);
  const attackerId = injuredByPredatorId(memory, tags);
  return Array.from(new Set(
    tags
      .map(tag => animalId !== undefined && tag === animalId
        ? `목격한 동물 #${animalId}`
        : attackerId !== undefined && tag === attackerId
          ? `공격한 동물 #${attackerId}`
          : formatMemoryTag(tag))
      .filter((tag): tag is string => Boolean(tag)),
  )).sort((a, b) => a.localeCompare(b, 'ko'));
}

function semanticKey(memory: ResidentMemory, tags: string[], evidenceKey: string | null): string {
  return [
    memory.who ?? '',
    memory.source ?? 'unknown',
    memory.witnessed === true ? 'witnessed' : memory.witnessed === false ? 'unwitnessed' : 'unknown',
    memory.sourceCharacter ?? 'unknown',
    formatMemoryText(memory.what),
    formatLocationText(memory.where),
    tags.join('|'),
    evidenceKey ?? '',
  ].join('\u0001');
}

/**
 * Presentation-only grouping for semantically identical memories.
 * Core memories are never deleted or rewritten; repeated observations remain
 * visible through repeatCount while avoiding three nearly identical rows.
 */
export function summarizeResidentMemories(
  memories: ResidentMemory[] | undefined,
  limit = 3,
): VisibleResidentMemory[] {
  if (!memories?.length || limit <= 0) return [];

  const groups = new Map<string, VisibleResidentMemory>();
  for (const memory of memories) {
    const rawTags = memory.tags ?? [];
    const evidence = memory.witnessed === true && memory.source === 'DirectWitness'
      && memory.who && memory.who === memory.sourceCharacter
      ? gatherAssessmentPayload(memory.what, memory.where, memory.minute, rawTags) : null;
    const tags = visibleTags(memory, evidence ? rawTags.slice(0, 1) : rawTags);
    const key = semanticKey(memory, tags, evidence);
    const existing = groups.get(key);
    if (!existing) {
      groups.set(key, { memory, tags, repeatCount: 1 });
      continue;
    }

    existing.repeatCount += 1;
    const better =
      confidence(memory) > confidence(existing.memory)
      || (
        confidence(memory) === confidence(existing.memory)
        && recall(memory) > recall(existing.memory)
      );
    if (better) {
      existing.memory = memory;
      existing.tags = tags;
    }
  }

  return Array.from(groups.values()).slice(0, limit);
}
