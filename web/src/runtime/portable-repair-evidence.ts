import type { Resident, ResidentPresentationDirective } from './core-types';

export function isPortableRepairId(value: unknown): value is string {
  return typeof value === 'string' && /^[1-9]\d{0,19}$/.test(value)
    && (value.length < 20 || value <= '18446744073709551615');
}

/** Core briefly represents a local repair-shaped settlement as Craft.
 * This compact shape is only a reason to look for authoritative detail,
 * never itself proof of payment, repair, or a qualified displayed outcome. */
export function portableRepairSettlementHint(resident: Resident,
  p: ResidentPresentationDirective | null | undefined = resident.presentation,
): { artifactId: string; minute: number } | undefined {
  if (resident.alive !== true || resident.hasPosition !== true || p?.active !== true
    || p.kind !== 'Civilization' || p.phase !== 'Interacting' || p.civilizationIntent !== 'Craft'
    || p.civilizationExperiment !== undefined || p.civilizationTechnique !== 'None'
    || p.civilizationMaterial === 'Water' || p.civilizationMaterial === 'PlantFood' || p.civilizationMaterial === 'Unknown'
    || p.civilizationItem !== 'RawMaterial' || p.civilizationQuantity !== 0
    || p.contextActionToken !== '0' || p.durationTicks !== 0
    || p.hasTargetGrid !== false || p.hasObjectTarget !== false
    || p.facilityId !== '0' || p.facilityAction !== 'None' || p.civilizationStorage !== '0'
    || !isPortableRepairId(p.civilizationResourceNode)
    || typeof p.issuedMinute !== 'number' || !Number.isSafeInteger(p.issuedMinute) || p.issuedMinute < 0) return;
  return { artifactId: p.civilizationResourceNode, minute: p.issuedMinute };
}

export function hasSettledPortableRepair(resident: Resident,
  p: ResidentPresentationDirective): boolean {
  const hint = portableRepairSettlementHint(resident, p);
  if (!hint) return false;
  const { events, artifacts } = resident.civilization?.invention ?? {};
  if (!Array.isArray(events) || !Array.isArray(artifacts)) return false;
  const paid = events.filter(event => event?.kind === 4 /* Core ArtifactEventKind::Repaired */
    && event.artifactId === hint.artifactId && isPortableRepairId(event.designId)
    && event.minute === hint.minute && event.otherId === '0'
    && Number.isSafeInteger(event.rawUnits) && event.rawUnits > 0
    && Number.isFinite(event.work) && event.work > 0
    && Number.isFinite(event.effect) && event.effect > 0 && event.effect <= 1);
  if (paid.length !== 1) return false;
  const receipt = paid[0];
  return artifacts.some(artifact => artifact?.id === receipt.artifactId && artifact.designId === receipt.designId
    && Number.isSafeInteger(artifact.createdMinute) && artifact.createdMinute >= 0 && artifact.createdMinute <= receipt.minute
    && Number.isSafeInteger(artifact.repairs) && artifact.repairs > 0);
}
