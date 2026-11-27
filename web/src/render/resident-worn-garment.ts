import type { ResidentCivilizationItem } from '../runtime/core-types';

export function validWornPrimitiveWrap(
  garment: ResidentCivilizationItem | null | undefined,
): garment is ResidentCivilizationItem {
  return garment?.item === 'PrimitiveWrap'
    && garment.material === 'Fiber'
    && typeof garment.quantity === 'number' && Number.isFinite(garment.quantity)
    && garment.quantity > 0
    && typeof garment.quality === 'number' && Number.isFinite(garment.quality)
    && garment.quality >= 0 && garment.quality <= 1
    && typeof garment.durability === 'number' && Number.isFinite(garment.durability)
    && garment.durability > 0 && garment.durability <= 1;
}
