import type { TerrainWindow } from '../runtime/core-types';
import { observedSpringLinkWidth } from './water-geometry';

/**
 * Cache key for every Core field used to build visible open / fresh / flowing
 * water geometry. The ordering of equivalent observed chunks is irrelevant.
 * Deliberately omit weather/time: those are material uniforms, not geometry.
 */
export function waterGeometrySignature(window: TerrainWindow): string {
  const key = (x: number, y: number) => `${x}:${y}`;
  const affected = new Set<string>();
  const widths = new Map<string, number>();
  if (window.chunks.some(chunk => chunk.waterKind === 'Spring' && chunk.waterFootprintLinear === true)) {
    const byCoords = new Map(window.chunks.map(chunk => [key(chunk.x, chunk.y), chunk]));
    for (const source of window.chunks) {
      if (source.waterKind !== 'Spring') continue;
      const target = byCoords.get(key(Number(source.downstreamChunkX), Number(source.downstreamChunkY)));
      const width = observedSpringLinkWidth(source, target);
      if (width === null || !target) continue;
      widths.set(key(source.x, source.y), width);
      for (const x of [source.x, target.x]) {
        for (const y of [source.y, target.y]) affected.add(key(x, y));
      }
    }
  }
  const chunks = window.chunks.map(chunk => JSON.stringify([
    chunk.x,
    chunk.y,
    chunk.waterKind,
    chunk.elevation01,
    chunk.salinity ?? null,
    chunk.waterAvailability,
    chunk.flowPotential ?? null,
    chunk.hasDownstream ?? false,
    chunk.downstreamChunkX ?? null,
    chunk.downstreamChunkY ?? null,
    widths.get(key(chunk.x, chunk.y)) ?? null,
    ...(affected.has(key(chunk.x, chunk.y)) ? [chunk.elevationSamples ?? null] : []),
  ])).sort();
  return JSON.stringify([
    window.worldSeed ?? '0',
    window.centerChunkX,
    window.centerChunkY,
    chunks,
  ]);
}
