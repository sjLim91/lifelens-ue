import type { ResidentProductionPlan } from '../runtime/core-types';

type Step = ResidentProductionPlan['steps'][number];
const FAILED = 2;
const SOURCE_EXHAUSTED = 2;
const MAX_UINT64 = 18446744073709551615n;

function validId(value: string): boolean {
  return typeof value === 'string' && /^[1-9][0-9]{0,19}$/.test(value) && BigInt(value) <= MAX_UINT64;
}

/** This is chronology within one Core plan, not inferred causation or success. */
export function isObservedSourceChange(plan: ResidentProductionPlan, index: number): boolean {
  const before: Step | undefined = plan.steps[index - 1];
  const after: Step | undefined = plan.steps[index];
  if (!before || !after || !validId(plan.id)) return false;
  return before.action === 'Gather' && after.action === 'Gather'
    && before.attempted === true && before.result === FAILED && before.reason === SOURCE_EXHAUSTED
    && typeof before.material === 'string' && before.material.length > 0 && before.material !== 'Unknown' && before.material === after.material
    && validId(before.source) && validId(after.source) && before.source !== after.source
    && validId(before.token) && validId(after.token) && before.token !== after.token
    && Number.isSafeInteger(before.issuedMinute) && before.issuedMinute >= 0
    && Number.isSafeInteger(before.finishedMinute) && before.finishedMinute >= before.issuedMinute
    && Number.isSafeInteger(after.issuedMinute) && after.issuedMinute >= before.finishedMinute;
}
