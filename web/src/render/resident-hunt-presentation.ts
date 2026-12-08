import type { Resident, WildlifeAnimalObservation } from '../runtime/core-types';

type Prey = Pick<WildlifeAnimalObservation, 'id' | 'species' | 'gridX' | 'gridY'>;

// Pending Hunt uses civilizationResourceNode as the wildlife individual ID.
// The same intent can appear in a completed event without a token; that's
// history, not authorization to replay an attack.
export function residentHuntId(resident: Resident): string | undefined {
  const p = resident.presentation;
  if (resident.alive === false || resident.hasPosition !== true
    || p?.active !== true || p.kind !== 'Civilization'
    || p.phase !== 'Interacting' || p.civilizationIntent !== 'Hunt'
    || p.hasTargetGrid !== true
    || !positiveId(p.contextActionToken) || !positiveId(p.civilizationResourceNode)) return;
  return p.civilizationResourceNode;
}

function positiveId(value: unknown): value is string {
  return typeof value === 'string' && /^[1-9]\d{0,19}$/.test(value)
    && (value.length < 20 || value <= '18446744073709551615');
}

function near(x: number | undefined, y: number | undefined,
  targetX: number | undefined, targetY: number | undefined): boolean {
  // Same diagonal-admitting one-cell range as Core Hunt completion.
  return x !== undefined && y !== undefined && targetX !== undefined && targetY !== undefined
    && Math.abs(x - targetX) <= 1 && Math.abs(y - targetY) <= 1;
}

export function residentHuntPrey(resident: Resident, visiblePrey: Prey | undefined,
  x: number | undefined = resident.gridX, y: number | undefined = resident.gridY): Prey | undefined {
  if (!visiblePrey || !residentHuntId(resident) || visiblePrey.id !== resident.presentation?.civilizationResourceNode
    || (visiblePrey.species !== 'Hare' && visiblePrey.species !== 'Deer')) return;
  const p = resident.presentation;
  if (near(resident.gridX, resident.gridY, p.targetGridX, p.targetGridY)
    && near(resident.gridX, resident.gridY, visiblePrey.gridX, visiblePrey.gridY)
    && near(x, y, visiblePrey.gridX, visiblePrey.gridY)) return visiblePrey;
}
