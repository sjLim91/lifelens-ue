// Shared terrain topology for a projected field. Consumers choose projection
// and shading. Coordinates are in chunk units relative to the supplied center.

/** @typedef {{x: number, y: number, elevationSamples: ArrayLike<number>}} SurfaceChunk */
/** @typedef {{index: number, x: number, y: number, h: number}} SurfacePoint */

/**
 * @template {SurfaceChunk} Chunk
 * @param {readonly Chunk[]} chunks
 * @param {readonly [number, number]} center
 */
export function createFieldSurfaceMesh(chunks, center) {
  /** @type {Map<string, SurfacePoint>} */
  const vertices = new Map();
  const cells = [];
  const cellOrigins = new Set();
  const steps = 16;
  const stride = 2;

  const pointAt = (/** @type {number} */ x, /** @type {number} */ y) =>
    vertices.get(`${x},${y}`);

  function addPoint(/** @type {Chunk} */ chunk, /** @type {number} */ u, /** @type {number} */ v) {
    const x = (chunk.x - center[0]) * steps + u - steps / 2;
    const y = (chunk.y - center[1]) * steps + v - steps / 2;
    const h = chunk.elevationSamples[v * (steps + 1) + u];
    if (!Number.isFinite(h)) throw Error('Invalid Core elevation sample');
    const shared = pointAt(x, y);
    if (shared) {
      if (Math.abs(shared.h - h) > 1e-6) throw Error('Core seam height mismatch');
      return shared;
    }
    const point = {index: vertices.size, x: x / steps, y: y / steps, h};
    vertices.set(`${x},${y}`, point);
    return point;
  }

  for (const chunk of [...chunks].sort((a, b) => a.y - b.y || a.x - b.x)) {
    for (let v = 0; v < steps; v += stride) {
      for (let u = 0; u < steps; u += stride) {
        const a = addPoint(chunk, u, v);
        const b = addPoint(chunk, u + stride, v);
        const c = addPoint(chunk, u + stride, v + stride);
        const d = addPoint(chunk, u, v + stride);
        cellOrigins.add(`${a.x * steps},${a.y * steps}`);
        cells.push({chunk, triangles: [[a, b, c], [a, c, d]]});
      }
    }
  }

  /** Return the elevation on the rendered triangles, including their edges. */
  function sample(/** @type {number} */ x, /** @type {number} */ y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return undefined;
    const gx = x * steps, gy = y * steps;
    const left = Math.floor(gx / stride) * stride;
    const top = Math.floor(gy / stride) * stride;
    const u = (gx - left) / stride, v = (gy - top) / stride;
    const a = pointAt(left, top);
    if (!a) return undefined;
    if (u === 0 && v === 0) return a;
    const exists = (/** @type {number} */ px, /** @type {number} */ py) =>
      cellOrigins.has(`${px},${py}`);
    const current = exists(left, top);
    if (!current && !(u === 0 && exists(left - stride, top))
        && !(v === 0 && exists(left, top - stride))) return undefined;
    const b = pointAt(left + stride, top);
    const c = pointAt(left + stride, top + stride);
    const d = pointAt(left, top + stride);
    if (u === 0 && d) return {x, y, h: a.h * (1 - v) + d.h * v};
    if (v === 0 && b) return {x, y, h: a.h * (1 - u) + b.h * u};
    if (u >= v && b && c) return {x, y, h: a.h * (1 - u) + b.h * (u - v) + c.h * v};
    if (u < v && c && d) return {x, y, h: a.h * (1 - v) + c.h * u + d.h * (v - u)};
    return undefined;
  }

  return {vertices, cells, sample};
}
