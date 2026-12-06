/** For the field's height-independent horizontal projection only. */
export function fieldDecorationOutsideView(
  left: number, right: number, width: number, spriteRadius: number,
): boolean {
  if (!Number.isFinite(left) || !Number.isFinite(right) || !Number.isFinite(width)
      || !Number.isFinite(spriteRadius) || width <= 0 || spriteRadius < 0) return false;
  // Require a real gap; edge-touching art and numerical uncertainty are drawn.
  return Math.max(left, right) + spriteRadius < -1
      || Math.min(left, right) - spriteRadius > width + 1;
}

type ElevationWindow = readonly [minimum: number, maximum: number];
const certifiedElevation = new WeakMap<readonly number[], ElevationWindow | null>();

/** Detailed Core samples are snapshot-owned. Both ground samplers interpolate
 * that same lattice. A small margin includes the preview edge tolerance. */
export function fieldDecorationElevationWindow(
  elevations: readonly number[] | undefined,
): ElevationWindow | null {
  if (elevations?.length !== 289) return null;
  const prior = certifiedElevation.get(elevations);
  if (prior !== undefined) return prior;
  let min = Infinity;
  let max = -Infinity;
  for (const value of elevations) {
    if (!Number.isFinite(value) || value < -2 || value > 2) {
      certifiedElevation.set(elevations, null);
      return null;
    }
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  const range = [min - 1e-6, max + 1e-6] as const;
  certifiedElevation.set(elevations, range);
  return range;
}
