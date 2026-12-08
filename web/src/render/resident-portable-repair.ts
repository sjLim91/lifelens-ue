import type { Resident, ResidentPresentationDirective } from '../runtime/core-types';
import { knownProductionMaterial } from './production-material-presentation';

function positiveUint64(value: unknown): value is string {
  return typeof value === 'string' && /^[1-9]\d{0,19}$/.test(value)
    && (value.length < 20 || value <= '18446744073709551615');
}

/** A local repair token references a physical instance. A Compose/record
 * design ID never identifies an owned object or an equipped tool. */
export function residentPortableRepair(resident: Resident,
  p: ResidentPresentationDirective | null | undefined = resident.presentation): boolean {
  if (resident.alive !== true || resident.hasPosition !== true
    || !Number.isFinite(resident.gridX) || !Number.isFinite(resident.gridY)
    || p?.active !== true || p.kind !== 'Civilization' || p.phase !== 'Interacting'
    || p.civilizationIntent !== 'Experiment' || p.civilizationExperiment !== 'RepairArtifact'
    || p.hasTargetGrid !== false || p.hasObjectTarget === true
    || (p.facilityId !== undefined && p.facilityId !== '0')
    || (p.facilityAction !== undefined && p.facilityAction !== 'None')
    || !knownProductionMaterial(p.civilizationMaterial)
    || !positiveUint64(p.contextActionToken) || !positiveUint64(p.civilizationResourceNode)) return false;
  const owned = resident.civilization?.invention?.artifacts;
  if (!Array.isArray(owned)) return false;
  const instance = owned.find(a => a?.id === p.civilizationResourceNode);
  return !!instance && Number.isFinite(instance.durability)
    && instance.durability >= 0 && instance.durability <= 1
    && Array.isArray(instance.parts) && instance.parts.length > 0
    && instance.parts[0]?.material === p.civilizationMaterial;
}
