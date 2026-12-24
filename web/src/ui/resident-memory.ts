import type { ResidentMemory } from '../runtime/core-types';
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

function visibleTags(tags: string[]): string[] {
  return Array.from(new Set(
    tags
      .map(formatMemoryTag)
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
    const tags = visibleTags(evidence ? rawTags.slice(0, 1) : rawTags);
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
