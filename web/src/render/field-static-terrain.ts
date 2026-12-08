import type { TerrainWindow } from '../runtime/core-types';
import { createTerrainElevationSampler } from './terrain-geometry';

function buildIndex(terrain: TerrainWindow) {
  const coreSample = createTerrainElevationSampler(terrain);
  const chunks = terrain.chunks.filter(c => Number.isFinite(c.x + c.y + c.elevation01))
    .sort((a, b) => a.y - b.y || a.x - b.x);
  const byChunk = new Map(chunks.map(c => [c.x + ':' + c.y, c] as const));
  return { coreSample, chunks, byChunk, byId: new Set(byChunk.keys()) };
}

const indexes = new WeakMap<TerrainWindow['chunks'], ReturnType<typeof buildIndex>>();

export function fieldStaticTerrain(terrain: TerrainWindow): ReturnType<typeof buildIndex> {
  // WorldSession replaces the chunks array on streaming/reset. It reuses that
  // static array when refreshing traces/wildlife; never keep the wrapper here.
  let index = indexes.get(terrain.chunks);
  if (!index) {
    index = buildIndex(terrain);
    indexes.set(terrain.chunks, index);
  }
  return index;
}
