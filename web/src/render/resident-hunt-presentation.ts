import type { Resident, WildlifeAnimalObservation } from '../runtime/core-types';

type Prey = WildlifeAnimalObservation;

// Pending Hunt uses civilizationResourceNode as the wildlife individual ID.
// The same intent can appear in a completed event without a token; that's
// history, not authorization to replay an attack.
function residentHuntId(resident: Resident): string | undefined {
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

export function residentHuntPrey(resident: Resident, animals: readonly Prey[] | undefined,
  x: number | undefined = resident.gridX, y: number | undefined = resident.gridY): Prey | undefined {
  const id = residentHuntId(resident);
  if (!id || !animals) return;
  const p = resident.presentation!;
  if (!near(resident.gridX, resident.gridY, p.targetGridX, p.targetGridY)) return;

  // WildlifeObservation.h namespaces its per-population ID as "cx:cy:id",
  // while resident Hunt exposes the uint64 suffix. Preserve full precision
  // and fail closed if a streamed window contains two possible individuals.
  const suffix = ':' + id;
  let prey: Prey | undefined;
  for (const animal of animals) {
    if (typeof animal.id !== 'string' || !animal.id.endsWith(suffix)
      || !/^(0|-?[1-9]\d*):(0|-?[1-9]\d*):[1-9]\d*$/.test(animal.id)) continue;
    if (prey) return;
    prey = animal;
  }
  if (prey && (prey.species === 'Hare' || prey.species === 'Deer')
    && near(resident.gridX, resident.gridY, prey.gridX, prey.gridY)
    && near(x, y, prey.gridX, prey.gridY)) return prey;
}
