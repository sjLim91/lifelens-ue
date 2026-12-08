import type { HumanTracesWindowPayload, TerrainChunk, TerrainWindow } from './core-types';

type TerrainRead = (x: number, y: number, radius: number) => TerrainWindow;
type DynamicRead = (x: number, y: number, radius: number) => HumanTracesWindowPayload;

/** Reuse only exact Core data on a one-chunk cardinal move; never interpolate. */
export function readAdjacentTerrainWindow(
  old: TerrainWindow | null,
  x: number,
  y: number,
  radius: number,
  readTerrain: TerrainRead,
  readDynamics: DynamicRead,
): TerrainWindow | null {
  if (!old?.available || !old.worldSeed || old.radiusChunks !== radius
    || !Number.isSafeInteger(radius) || radius < 8 || radius > 16
    || !Number.isSafeInteger(x) || !Number.isSafeInteger(y)) return null;
  const dx = x - old.centerChunkX;
  const dy = y - old.centerChunkY;
  if (Math.abs(dx) + Math.abs(dy) !== 1 || !Number.isInteger(dx) || !Number.isInteger(dy)) return null;

  const span = 2 * radius + 1;
  if (!Array.isArray(old.chunks) || old.chunks.length !== span * span) return null;
  for (let i = 0; i < old.chunks.length; i++) {
    const c = old.chunks[i];
    if (c?.x !== old.centerChunkX - radius + i % span
      || c.y !== old.centerChunkY - radius + Math.floor(i / span)) return null;
  }

  const edge: TerrainChunk[] = [];
  for (let offset = 0; offset < span;) {
    // A radius-1 square yields three exact edge cells from its center line.
    // Request a radius-0 singleton for the last one or two cells.
    const half = span - offset >= 3 ? 1 : 0;
    const cx = dx ? x + dx * radius : x - radius + offset + half;
    const cy = dy ? y + dy * radius : y - radius + offset + half;
    const strip = readTerrain(cx, cy, half);
    const size = 2 * half + 1;
    if (strip?.available !== true || strip.worldSeed !== old.worldSeed
      || strip.centerChunkX !== cx || strip.centerChunkY !== cy
      || strip.radiusChunks !== half || !Array.isArray(strip.chunks) || strip.chunks.length !== size * size) return null;
    for (let i = 0; i < size; i++) {
      const c = strip.chunks[dx ? i * size + half : half * size + i];
      if (c?.x !== (dx ? cx : cx - half + i) || c.y !== (dy ? cy : cy - half + i)) return null;
      edge.push(c);
    }
    offset += size;
  }
  const dynamic = readDynamics(x, y, radius);
  if (dynamic?.available !== true || dynamic.centerChunkX !== x || dynamic.centerChunkY !== y
    || dynamic.radiusChunks !== radius || !dynamic.humanTraces || !dynamic.wildlife) return null;

  const chunks: TerrainChunk[] = [];
  for (let row = 0; row < span; row++) {
    for (let col = 0; col < span; col++) {
      const srcCol = col + dx;
      const srcRow = row + dy;
      const outside = srcCol < 0 || srcCol >= span || srcRow < 0 || srcRow >= span;
      chunks.push(outside ? edge[dx ? row : col] : old.chunks[srcRow * span + srcCol]);
    }
  }
  return { available: true, centerChunkX: x, centerChunkY: y, radiusChunks: radius,
    worldSeed: old.worldSeed, chunks, humanTraces: dynamic.humanTraces, wildlife: dynamic.wildlife };
}

/** Reuse a fully contained one-step shrink, keeping the new live viewport tail. */
export function readContainedTerrainWindow(
  old: TerrainWindow | null,
  x: number,
  y: number,
  radius: number,
  readDynamics: DynamicRead,
): TerrainWindow | null {
  if (!old?.available || !old.worldSeed || old.radiusChunks !== radius + 1
    || !Number.isSafeInteger(radius) || radius < 8 || radius > 15
    || !Number.isSafeInteger(x) || !Number.isSafeInteger(y)
    || !Number.isSafeInteger(old.centerChunkX) || !Number.isSafeInteger(old.centerChunkY)
    || Math.abs(x - old.centerChunkX) > 1 || Math.abs(y - old.centerChunkY) > 1) return null;

  const span = 2 * radius + 1;
  const oldSpan = span + 2;
  if (!Array.isArray(old.chunks) || old.chunks.length !== oldSpan * oldSpan) return null;

  const left = x - radius, top = y - radius;
  const ox = x - old.centerChunkX + 1, oy = y - old.centerChunkY + 1;
  const chunks: TerrainChunk[] = [];
  for (let row = 0; row < span; row++) {
    const from = (row + oy) * oldSpan + ox;
    for (let col = 0; col < span; col++) {
      const c = old.chunks[from + col];
      if (c?.x !== left + col || c.y !== top + row) return null;
      chunks.push(c);
    }
  }
  const dynamic = readDynamics(x, y, radius);
  if (dynamic?.available !== true || dynamic.centerChunkX !== x || dynamic.centerChunkY !== y
    || dynamic.radiusChunks !== radius || !dynamic.humanTraces || !dynamic.wildlife) return null;
  return { available: true, centerChunkX: x, centerChunkY: y, radiusChunks: radius,
    worldSeed: old.worldSeed, chunks, humanTraces: dynamic.humanTraces, wildlife: dynamic.wildlife };
}
/** Reuse the previous static window for an adjacent one-step growth. */
export function readExpandedTerrainWindow(
  old: TerrainWindow | null,
  x: number,
  y: number,
  radius: number,
  readTerrain: TerrainRead,
  readDynamics: DynamicRead,
): TerrainWindow | null {
  // Real Core coordinates are i32; all offsets below must fit.
  const safeCenter = (n: number) => Number.isInteger(n) && Math.abs(n) < 2 ** 31 - 20;
  if (!old?.available || !old.worldSeed || old.radiusChunks !== radius - 1
    || !Number.isInteger(radius) || radius < 9 || radius > 16
    || !safeCenter(x) || !safeCenter(y) || !safeCenter(old.centerChunkX) || !safeCenter(old.centerChunkY)) return null;
  const ox = old.centerChunkX - x + 1, oy = old.centerChunkY - y + 1;
  if (ox < 0 || ox > 2 || oy < 0 || oy > 2) return null;
  const span = radius * 2 + 1, oldSpan = span - 2;
  const left = x - radius, top = y - radius;
  if (!Array.isArray(old.chunks) || old.chunks.length !== oldSpan * oldSpan) return null;
  const chunks: TerrainChunk[] = new Array(span * span);
  for (let row = 0; row < oldSpan; row++) {
    for (let col = 0; col < oldSpan; col++) {
      const chunk = old.chunks[row * oldSpan + col];
      if (chunk?.x !== left + ox + col || chunk.y !== top + oy + row) return null;
      chunks[(oy + row) * span + ox + col] = chunk;
    }
  }
  // Non-overlapping rectangles: top/bottom own corners; sides omit those rows.
  const bands = [
    [0, 0, span, oy, true], [0, oy + oldSpan, span, 2 - oy, true],
    [0, oy, ox, oldSpan, false], [ox + oldSpan, oy, 2 - ox, oldSpan, false],
  ] as const;
  for (const [sx, sy, width, height, horizontal] of bands) {
    if (!width || !height) continue;
    const length = horizontal ? width : height;
    for (let offset = 0; offset < length;) {
      const take = Math.min(3, length - offset);
      const half = take === 1 && (horizontal ? height : width) === 1 ? 0 : 1;
      const col = sx + (horizontal ? offset : 0);
      const row = sy + (horizontal ? 0 : offset);
      const cx = left + col + half, cy = top + row + half;
      const tile = readTerrain(cx, cy, half);
      const size = half * 2 + 1;
      if (tile?.available !== true || tile.worldSeed !== old.worldSeed
        || tile.centerChunkX !== cx || tile.centerChunkY !== cy
        || tile.radiusChunks !== half || !Array.isArray(tile.chunks) || tile.chunks.length !== size * size) return null;
      for (let iy = 0; iy < (horizontal ? height : take); iy++) {
        for (let ix = 0; ix < (horizontal ? take : width); ix++) {
          const c = tile.chunks[iy * size + ix];
          if (c?.x !== left + col + ix || c.y !== top + row + iy) return null;
          chunks[(row + iy) * span + col + ix] = c;
        }
      }
      offset += take;
    }
  }
  const dynamic = readDynamics(x, y, radius);
  if (dynamic?.available !== true || dynamic.centerChunkX !== x || dynamic.centerChunkY !== y
    || dynamic.radiusChunks !== radius || !dynamic.humanTraces || !dynamic.wildlife) return null;
  return { available: true, centerChunkX: x, centerChunkY: y, radiusChunks: radius,
    worldSeed: old.worldSeed, chunks, humanTraces: dynamic.humanTraces, wildlife: dynamic.wildlife };
}
