import type { Resident, ResidentMemory } from './core-types';

const primitiveStorageDelivery = 'Civilization:Craft:PrimitiveStorage:DeliverMaterial';

/** A request, or any otherwise generic crafting state, is not a receipt. */
export function primitiveStorageDeliveryReceiptMinute(resident: Resident): number | undefined {
  const p = resident.presentation;
  if (resident.alive !== true || resident.hasPosition !== true || p?.active !== true
    || p.kind !== 'Civilization' || p.phase !== 'Interacting' || p.civilizationIntent !== 'Craft'
    || p.civilizationTechnique !== 'PrimitiveStorage' || p.civilizationItem !== 'RawMaterial'
    || p.facilityKind !== 'PrimitiveStorage' || p.facilityAction !== 'None' || p.facilityId !== '0'
    || p.contextActionToken !== '0' || p.durationTicks !== 0
    || p.civilizationResourceNode !== '0' || p.civilizationStorage !== '0' || p.sanitationSiteId !== '0'
    || typeof p.civilizationQuantity !== 'number' || !Number.isSafeInteger(p.civilizationQuantity)
    || p.civilizationQuantity <= 0
    || typeof p.civilizationMaterial !== 'string' || p.civilizationMaterial === 'Unknown' || !p.civilizationMaterial
    || p.hasTargetGrid !== true || !Number.isSafeInteger(p.targetGridX) || !Number.isSafeInteger(p.targetGridY)
    || !Number.isSafeInteger(resident.gridX) || !Number.isSafeInteger(resident.gridY)
    || Math.abs(resident.gridX! - p.targetGridX!) > 1 || Math.abs(resident.gridY! - p.targetGridY!) > 1
    || typeof p.issuedMinute !== 'number' || !Number.isSafeInteger(p.issuedMinute) || p.issuedMinute < 0) return;
  return p.issuedMinute;
}

/** Read the actual executor's Core learning record. Never parse prose or infer a debit. */
export function primitiveStorageDeliveryWitness(resident: Resident, minute: number): ResidentMemory | undefined {
  return resident.memories?.find(m => m.minute === minute && m.witnessed === true
    && m.source === 'DirectWitness' && m.who === resident.id && m.sourceCharacter === resident.id
    && m.tags?.length === 3 && m.tags[0] === 'action_experience'
    && m.tags[1] === primitiveStorageDelivery && m.tags[2] === 'success');
}
