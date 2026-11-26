// Presentation only. Core chunk classes and downstream destinations stay intact.
const cardinal = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const clamp = value => Math.max(0, Math.min(1, value));

export function makeHydrology(chunks, center, isLake, links, surfaceAt) {
  const boundaries = [];
  for (const chunk of chunks.values()) {
    if (!isLake(chunk.waterKind)) continue;
    const x = chunk.x - center[0], y = chunk.y - center[1];
    for (const [dx, dy] of cardinal) {
      const neighbor = chunks.get(`${chunk.x + dx},${chunk.y + dy}`);
      // The edge of the replay window is unknown, not a modeled shoreline.
      if (!neighbor || isLake(neighbor.waterKind)) continue;
      const edge = { axis: dx ? 'x' : 'y', value: dx ? x + dx / 2 : y + dy / 2, other: dx ? y : x };
      boundaries.push(edge);
    }
  }

  function tint(a, b, c) {
    const x = (a.x + b.x + c.x) / 3, y = (a.y + b.y + c.y) / 3;
    let distance = Infinity;
    for (const edge of boundaries) {
      const [axis, other] = edge.axis === 'x' ? [x, y] : [y, x];
      distance = Math.min(distance, Math.hypot(axis - edge.value, Math.max(0, Math.abs(other - edge.other) - .5)));
    }
    const approach = .22 + .045 * Math.sin(x * 21 + y * 13);
    const blend = clamp(distance / approach);
    const d = blend * blend * (3 - 2 * blend);
    const shimmer = 1.8 * Math.sin(x * 31 + y * 38);
    return `rgb(${Math.round(100 - 45 * d + shimmer)},${Math.round(130 - 22 * d + shimmer)},${Math.round(109 + 26 * d + shimmer)})`;
  }

  const reaches = links.map(([from, to, kind]) => {
    const samples = Array.from({ length: 17 }, (_, i) => {
      const t = i / 16;
      return surfaceAt(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t);
    });
    return { samples, width: kind === 'River' ? .105 : .057, from, to };
  });
  return { boundaries, reaches, tint };
}

export function drawReaches(ctx, reaches, project, scale) {
  for (const [color, expansion] of [['#5e7765', .014], ['#62959a', 0]]) {
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const reach of reaches) {
      ctx.lineWidth = Math.max(1, (reach.width + expansion) * scale);
      ctx.beginPath();
      reach.samples.forEach((point, index) => {
        const [x, y] = project(point);
        if (index === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }
  }
}
