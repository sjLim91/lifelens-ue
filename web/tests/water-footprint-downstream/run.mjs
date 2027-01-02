import assert from 'node:assert/strict';
import * as THREE from 'three';
import { source } from '../procedural-environment/compile.mjs';

// The visible-water footprint tester drives vegetation/ground-detail exclusion
// and the fish-vs-terrestrial wildlife gate. It must agree with the water mesh
// actually drawn by buildFlowWaterSurfaceGeometry: a flow chunk whose
// authoritative downstream chunk is missing, dry land, or an unrendered flow
// chunk keeps only its localized center cap (never a ribbon across that land).
const { buildFlowWaterSurfaceGeometry, createVisibleWaterFootprintTester } =
  await source('render/water-geometry.ts');

const chunk = (x = 0, y = 0, extra = {}) => ({ x, y, elevation01: .45 + x * .01,
  waterKind: 'None', waterAvailability: .5, ...extra });
const terrain = chunks => ({ available: true, worldSeed: 'water-footprint',
  centerChunkX: 0, centerChunkY: 0, chunks });
const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
function drawn(window, x, z) {
  const geometry = buildFlowWaterSurfaceGeometry(window);
  const mesh = new THREE.Mesh(geometry, material);
  const ray = new THREE.Raycaster(new THREE.Vector3(x, 50, z), new THREE.Vector3(0, -1, 0));
  const hit = ray.intersectObject(mesh).length > 0;
  geometry.dispose();
  return hit;
}
function agrees(window, x, z, expected, label) {
  const tester = createVisibleWaterFootprintTester(window)(x, z);
  assert.equal(tester, drawn(window, x, z), `${label}: tester disagrees with drawn water at (${x},${z})`);
  assert.equal(tester, expected, `${label}: unexpected footprint at (${x},${z})`);
}
const river = chunk(0, 0, { waterKind: 'River', salinity: 'Fresh',
  waterAvailability: .8, flowPotential: .7,
  hasDownstream: true, downstreamChunkX: 1, downstreamChunkY: 0 });

// Dry land downstream: only the localized river cap is water.
const landDownstream = terrain([river, chunk(1, 0)]);
agrees(landDownstream, 0, 0, true, 'River->land center cap');
for (const x of [2, 3, 5, 7]) agrees(landDownstream, x, 0, false, 'River->land dry segment');
// Missing downstream chunk (outside the observed window) is not a ribbon either.
const missingDownstream = terrain([river]);
agrees(missingDownstream, 0, 0, true, 'River->missing center cap');
for (const x of [3, 5]) agrees(missingDownstream, x, 0, false, 'River->missing dry segment');
// A flow-classified but unrendered downstream chunk (brackish, or no availability)
// draws no ribbon, so its cell must not be reported as visible water.
for (const [label, extra] of [
  ['brackish Stream', { waterKind: 'Stream', salinity: 'Brackish', waterAvailability: .8 }],
  ['unavailable Stream', { waterKind: 'Stream', salinity: 'Fresh', waterAvailability: 0 }],
]) {
  const window = terrain([river, chunk(1, 0, extra)]);
  agrees(window, 0, 0, true, `River->${label} center cap`);
  for (const x of [3, 5, 7]) agrees(window, x, 0, false, `River->${label} dry segment`);
}
// Rendered downstream flow and open water keep their ribbons.
const streamDownstream = terrain([river,
  chunk(1, 0, { waterKind: 'Stream', salinity: 'Fresh', waterAvailability: .6 })]);
for (const x of [0, 3, 5, 7]) agrees(streamDownstream, x, 0, true, 'River->rendered Stream ribbon');
const coastDownstream = terrain([river,
  chunk(1, 0, { waterKind: 'Coast', salinity: 'Salt', waterAvailability: .9 })]);
for (const x of [0, 2, 4.5]) agrees(coastDownstream, x, 0, true, 'River->Coast ribbon');

material.dispose();
console.log('PASS visible water footprint follows only rendered downstream water');
