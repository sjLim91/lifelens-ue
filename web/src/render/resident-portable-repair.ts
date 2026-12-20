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

/** Core can retain the completed local repair as a short Craft presentation.
 * Only its own same-minute paid ledger row makes it safe to hide the stale
 * live cue. The observer's existing repair history owns the outcome text. */
export function hasSettledPortableRepair(resident: Resident,
  p: ResidentPresentationDirective): boolean {
  if (resident.alive !== true || resident.hasPosition !== true || p.active !== true
    || p.kind !== 'Civilization' || p.phase !== 'Interacting' || p.civilizationIntent !== 'Craft'
    || p.civilizationExperiment !== undefined || p.civilizationTechnique !== 'None'
    || p.civilizationItem !== 'RawMaterial' || p.civilizationQuantity !== 0
    || p.contextActionToken !== '0' || p.durationTicks !== 0
    || p.hasTargetGrid !== false || p.hasObjectTarget !== false
    || p.facilityId !== '0' || p.facilityAction !== 'None' || p.civilizationStorage !== '0'
    || !positiveUint64(p.civilizationResourceNode)
    || typeof p.issuedMinute !== 'number' || !Number.isSafeInteger(p.issuedMinute) || p.issuedMinute < 0) return false;
  const { events, artifacts } = resident.civilization?.invention ?? {};
  if (!Array.isArray(events) || !Array.isArray(artifacts)) return false;
  const paid = events.filter(event => event?.kind === 4 /* Core ArtifactEventKind::Repaired */
    && event.artifactId === p.civilizationResourceNode && positiveUint64(event.designId)
    && event.minute === p.issuedMinute && event.otherId === '0'
    && Number.isSafeInteger(event.rawUnits) && event.rawUnits > 0
    && Number.isFinite(event.work) && event.work > 0
    && Number.isFinite(event.effect) && event.effect > 0 && event.effect <= 1);
  if (paid.length !== 1) return false;
  const receipt = paid[0];
  return artifacts.some(artifact => artifact?.id === receipt.artifactId && artifact.designId === receipt.designId
    && Number.isSafeInteger(artifact.createdMinute) && artifact.createdMinute >= 0 && artifact.createdMinute <= receipt.minute
    && Number.isSafeInteger(artifact.repairs) && artifact.repairs > 0);
}
