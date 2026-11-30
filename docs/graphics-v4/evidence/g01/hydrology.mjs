// Presentation only. Core chunk classes and downstream destinations stay intact.
const cardinal = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const clamp = value => Math.max(0, Math.min(1, value));

export function makeHydrology(chunks, center, isLake, links, surfaceAt, landInkAt) {
  const boundaries = [];
  for (const chunk of chunks.values()) {
    if (!isLake(chunk.waterKind)) continue;
    const x = chunk.x - center[0], y = chunk.y - center[1];
    for (const [dx, dy] of cardinal) {
      const neighbor = chunks.get(`${chunk.x + dx},${chunk.y + dy}`);
      // The edge of the replay window is unknown, not a modeled shoreline.
      if (!neighbor || isLake(neighbor.waterKind)) continue;
      const edge = { axis: dx ? 'x' : 'y', value: dx ? x + dx / 2 : y + dy / 2, other: dx ? y : x, sign: dx || dy };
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
  const strips = [];
  const bands = boundaries.flatMap(edge => {
    const rows = Array.from({ length: 17 }, (_, i) => {
      const t = i / 16;
      const along = edge.other + t - .5;
      const curve = Math.sin(Math.PI * t) ** 2;
      const width = .10 + .10 * (1 - curve) + .044 * curve * Math.sin(along * 18 + edge.value * 5);
      return [0, .25, .55, .78, 1].map(ratio => {
        const across = edge.value - edge.sign * ratio * width;
        return edge.axis === 'x' ? surfaceAt(across, along) : surfaceAt(along, across);
      });
    });
    for (let i = 1; i < rows.length; i++) {
      const outerA = rows[i - 1][0], outerB = rows[i][0];
      const landX = (outerA.x + outerB.x) / 2 + (edge.axis === 'x' ? edge.sign * .001 : 0);
      const landY = (outerA.y + outerB.y) / 2 + (edge.axis === 'y' ? edge.sign * .001 : 0);
      strips.push({
        points: [outerA, outerB, rows[i].at(-1), rows[i - 1].at(-1)],
        landInk: landInkAt(landX, landY)
      });
    }
    return rows.slice(1).flatMap((row, i) =>
      row.slice(1).map((point, k) => ({
        band: k, points: [rows[i][k], row[k], point, rows[i][k + 1]]
      })));
  });
  return { boundaries, reaches, tint, bands, strips };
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


export function drawShore(ctx, bands, project) {
  const palette = ['#728050', '#718257', '#6c805e', '#607b64'];
  for (const {band, points} of bands) {
    ctx.fillStyle = palette[band];
    ctx.beginPath();
    points.forEach((point, i) => {
      const [x, y] = project(point);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.fill();
  }
}


export function drawSmoothShore(ctx, strips, project, bankInk) {
  for (const {points, landInk} of strips) {
    const [a, b, c, d] = points.map(project);
    const outerX = (a[0] + b[0]) / 2, outerY = (a[1] + b[1]) / 2;
    const innerX = (c[0] + d[0]) / 2, innerY = (c[1] + d[1]) / 2;
    const color = ctx.createLinearGradient(outerX, outerY, innerX, innerY);
    color.addColorStop(0, landInk);
    if (bankInk) {
      color.addColorStop(1, bankInk);
    } else {
      color.addColorStop(.25, '#778557');
      color.addColorStop(.58, '#69876c');
      color.addColorStop(1, 'rgba(96, 123, 100, 0)');
    }
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(...a); ctx.lineTo(...b); ctx.lineTo(...c); ctx.lineTo(...d);
    ctx.closePath();
    ctx.fill();
  }
}
