// Derive a presentation contour from the surrounding water mask. Unknown
// samples extend the observed water at window edges instead of inventing land.
export function roundedWater(chunks, center, isWater, surfaceAt) {
  const resolution = 16;
  const radius = .46;
  const threshold = .77;
  const kernel = [];
  for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) {
    const d = Math.hypot(x, y) / 5;
    if (d <= 1) kernel.push([x * radius / 5, y * radius / 5, Math.exp(-2 * d * d)]);
  }
  const total = kernel.reduce((sum, [, , weight]) => sum + weight, 0);
  const lattice = new Map();
  function sample(x, y) {
    const key = `${x},${y}`;
    if (lattice.has(key)) return lattice.get(key);
    let support = 0;
    for (const [dx, dy, weight] of kernel) {
      const gx = Math.floor(x + dx + center[0] + .5);
      const gy = Math.floor(y + dy + center[1] + .5);
      const chunk = chunks.get(`${gx},${gy}`);
      if (!chunk || isWater(chunk.waterKind)) support += weight;
    }
    const value = { x, y, support: support / total };
    lattice.set(key, value);
    return value;
  }
  function clipTriangle(points) {
    const result = [];
    for (let i = 0; i < 3; i++) {
      const a = points[i], b = points[(i + 1) % 3];
      const inside = a.support >= threshold, nextInside = b.support >= threshold;
      if (inside) result.push(a);
      if (inside !== nextInside) {
        const t = (threshold - a.support) / (b.support - a.support);
        result.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      }
    }
    return result;
  }
  // Cancel shared triangle edges once, so drawing only traverses the silhouette.
  const edges = new Map();
  const pointKey = ({x, y}) => `${x.toFixed(9)},${y.toFixed(9)}`;
  function collectEdges(points) {
    for (let i = 0; i < points.length; i++) {
      const start = points[i], end = points[(i + 1) % points.length];
      const from = pointKey(start), to = pointKey(end);
      if (from === to) continue;
      if (!edges.delete(`${to}/${from}`)) edges.set(`${from}/${to}`, {from, to, start});
    }
  }
  for (const chunk of chunks.values()) {
    if (!isWater(chunk.waterKind)) continue;
    const x0 = chunk.x - center[0] - .5;
    const y0 = chunk.y - center[1] - .5;
    for (let y = 0; y < resolution; y++) for (let x = 0; x < resolution; x++) {
      const a = sample(x0 + x / resolution, y0 + y / resolution);
      const b = sample(x0 + (x + 1) / resolution, a.y);
      const c = sample(b.x, y0 + (y + 1) / resolution);
      const d = sample(a.x, c.y);
      for (const triangle of [[a,b,c],[a,c,d]]) {
        const points = clipTriangle(triangle);
        if (points.length >= 3) collectEdges(points);
      }
    }
  }
  const outgoing = new Map();
  for (const edge of edges.values()) {
    const list = outgoing.get(edge.from) ?? [];
    list.push(edge);
    outgoing.set(edge.from, list);
  }
  const rings = [];
  while (outgoing.size) {
    const origin = outgoing.keys().next().value;
    const ring = [];
    let current = origin;
    do {
      const list = outgoing.get(current);
      if (!list?.length) throw Error('Open shoreline contour');
      const edge = list.pop();
      if (!list.length) outgoing.delete(current);
      ring.push(surfaceAt(edge.start.x, edge.start.y));
      current = edge.to;
    } while (current !== origin);
    if (ring.length >= 3) rings.push(ring);
  }
  return rings;
}
