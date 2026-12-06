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
