const slotCount = 8192;
const slotMask = slotCount - 1;
type NoiseUnit = (seed: string, x: number, y: number, salt: number) => number;

/** Cache only world-space lattice samples of the two continuous ground layers.
 * Store and compare both coordinates before reusing a value; bucket collisions
 * never change the visual stream. A new world drops the previous seed's data. */
export function makeFieldGroundNoiseCache(compute: NoiseUnit): NoiseUnit {
  const xs = new Int32Array(slotCount);
  const ys = new Int32Array(slotCount);
  const occupied = new Uint8Array(slotCount);
  const units = new Float64Array(slotCount);
  let activeSeed: string | undefined;
  return (seed, x, y, salt) => {
    if ((salt !== 702 && salt !== 703) || x !== (x | 0) || y !== (y | 0)) {
      return compute(seed, x, y, salt);
    }
    if (activeSeed !== seed) {
      occupied.fill(0);
      activeSeed = seed;
    }
    const slot = (((Math.imul(x, 0x9e3779b1) ^ Math.imul(y, 0x85ebca77)) << 1) | (salt - 702)) & slotMask;
    if (occupied[slot] && xs[slot] === x && ys[slot] === y) return units[slot];
    const unit = compute(seed, x, y, salt);
    xs[slot] = x;
    ys[slot] = y;
    units[slot] = unit;
    occupied[slot] = 1;
    return unit;
  };
}
