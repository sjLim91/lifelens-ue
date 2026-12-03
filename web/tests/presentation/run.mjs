import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import * as THREE from 'three';
import ts from 'typescript';
import { terrainSeamChecks } from './terrain-seam-checks.mjs';
import { mapSurfaceChecks } from './map-surface-checks.mjs';
import { illustratedRegionMapChecks } from './illustrated-region-map-checks.mjs';
import { illustratedWorldStyleChecks } from './illustrated-world-style-checks.mjs';
import { illustratedWorldP2Checks } from './illustrated-world-p2-checks.mjs';
import { closeObserverP3Checks } from './close-observer-p3-checks.mjs';
import { residentWorkP3bChecks } from './resident-work-p3b-checks.mjs';
import { observedWorkReachP3cChecks } from './observed-work-reach-p3c-checks.mjs';
import { isometricM0Checks } from './isometric-m0-checks.mjs';
import { isometricM1Checks } from './isometric-m1-checks.mjs';
import { isometricM102Checks } from './isometric-m1-02-checks.mjs';
import { fieldObserverF0F1Checks } from './field-observer-f0-f1-checks.mjs';
import { fieldClarityF1bChecks } from './field-clarity-f1b-checks.mjs';
import { fieldResidentF2aChecks } from './field-resident-f2a-checks.mjs';
import { fieldResidentF2bChecks } from './field-resident-f2b-checks.mjs';
import { fieldQuarterViewF2cChecks } from './field-quarter-view-f2c-checks.mjs';
import { fieldReferenceF2dChecks } from './field-reference-f2d-checks.mjs';
import { fieldF2eClarityChecks } from './field-f2e-clarity-checks.mjs';
import { fieldF2fHabitatChecks } from './field-f2f-habitat-checks.mjs';
import { fieldVisualRebuildV3Checks } from './field-visual-rebuild-v3-checks.mjs';
import { resourceEnvironmentChecks } from './resource-environment-checks.mjs';
import { worldPresentationChecks } from './world-presentation-checks.mjs';

const require = createRequire(import.meta.url);
const modules = new Map();
// Asset loading needs a browser/network; keep the real scene, camera, terrain,
// water and weather. Only the unrelated asset/dressing layers are replaced.
class AssetLayer {
  group = new THREE.Group();
  setEnvironment() {} setCivilization() {} setTerrain() {} setResidents() {} setWetness() {} setSnowCoverage() {} update() {}
  setSimulationSpeed() {} setSelectedResident() {} setObservationFocus() {} observationFocuses() { return []; } dispose() {}
}
// This regression loader evaluates CommonJS. Preserve the actual source URL
// used by Vite's Worker constructor without requiring a browser in these tests.
function sourceModuleUrl(path) {
  const url = pathToFileURL(path).href;
  return context => {
    const visit = node => {
      if (ts.isPropertyAccessExpression(node) && node.name.text === 'url'
          && ts.isMetaProperty(node.expression)
          && node.expression.keywordToken === ts.SyntaxKind.ImportKeyword) {
        return context.factory.createStringLiteral(url);
      }
      return ts.visitEachChild(node, visit, context);
    };
    return file => ts.visitNode(file, visit);
  };
}

function load(path) {
  if (modules.has(path)) return modules.get(path).exports;
  const module = { exports: {} };
  modules.set(path, module);
  const code = ts.transpileModule(readFileSync(path, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    fileName: path,
    transformers: { before: [sourceModuleUrl(path)] },
  }).outputText;
  new Function('require', 'module', 'exports', code)(id => {
    if (id === './tree-asset-layer') return { InstancedTreeAsset: class {
      group = new THREE.Group(); isReady = false; count = 0; matrices = [];
      setInstances(matrices, count) { this.count = count; this.matrices = Array.from(matrices.subarray(0, count * 16)); }
      dispose() {}
    } };
    const asset = {
      './resident-world-layer': 'ResidentWorldLayer',
      './vegetation-layer': 'VegetationLayer',
      './ground-detail-layer': 'GroundDetailLayer',
    }[id];
    if (asset) return { [asset]: AssetLayer };
    return id.startsWith('.') ? load(resolve(dirname(path), `${id}.ts`)) : require(id);
  }, module, module.exports);
  return module.exports;
}
const source = file => load(resolve(import.meta.dirname, '../../src', file));
const { WorldScene } = source('render/world-scene.ts');
const { WaterLayer } = source('render/water-layer.ts');
const {
  AUTHORITATIVE_NATURAL_RESOURCE_MATERIALS,
  authoritativeGridWorldPosition,
  visibleAuthoritativeResourceSites,
  visibleAuthoritativeSanitationSites,
} = source('render/authoritative-spatial-target-layer.ts');
const { residentToWorldPosition } = source('render/resident-world-coordinates.ts');
const { terrainDressingSignature } = source('render/terrain-dressing-signature.ts');
const {
  buildOpenWaterSurfaceGeometry,
  buildFlowWaterSurfaceGeometry,
  createVisibleWaterFootprintTester,
} = source('render/water-geometry.ts');
const {
  WORLD_GRID_CONTRACT: grid,
  MAX_SIMULATION_SPEED_MULTIPLIER,
  SIMULATION_BASELINE_SPEED_MULTIPLIER,
  SIMULATION_TIME_CONTRACT,
  normalizeSimulationSpeed,
  residentPresentationMotionTimeScale,
} = source('runtime/lifelens-contract.ts');
const size = grid.worldUnitsPerChunk, scale = grid.elevationScale;
const chunk = (
  x,
  y,
  waterKind = 'None',
  elevation01 = 0.5,
  extra = {},
) => ({
  x,
  y,
  waterKind,
  elevation01,
  salinity: ['Ocean', 'Coast'].includes(waterKind) ? 'Salt' : 'Fresh',
  waterAvailability: 1,
  flowPotential: 0.8,
  drainageAccumulationPotential: waterKind === 'River' ? 0.7 : 0.35,
  hasDownstream: false,
  downstreamChunkX: 0,
  downstreamChunkY: 0,
  ...extra,
});
const windowOf = (chunks, centerChunkX = 0, centerChunkY = 0, worldSeed = 'regression') => ({ available: true, centerChunkX, centerChunkY, worldSeed, chunks });
function flatWindow(centerX = 0, centerY = 0, elevation = 0.5) {
  const chunks = [];
  for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) chunks.push(chunk(centerX + x, centerY + y, 'None', elevation));
  return windowOf(chunks, centerX, centerY);
}
const cameraState = (extra = {}) => ({ centerChunkX: 0, centerChunkY: 0, angle: 0, elevation: 0.28, zoom: 3.6, panX: 0, panZ: 0, ...extra });
const near = (actual, expected, message, tolerance = 1e-5) => assert.ok(Math.abs(actual - expected) < tolerance, `${message}: ${actual} vs ${expected}`);
let passed = 0, failed = 0;
function test(name, run) {
  try { run(); passed++; console.log(`PASS ${name}`); }
  catch (error) { failed++; console.error(`FAIL ${name}: ${error.message}`); }
}
function withScene(run) {
  const scene = new WorldScene();
  try { run(scene); } finally { scene.dispose(); }
}
function project(scene, point) {
  scene.camera.updateMatrixWorld(true);
  return point.clone().project(scene.camera);
}

test('resident motion clock follows the single global simulation-speed baseline', () => {
  const baseline = SIMULATION_BASELINE_SPEED_MULTIPLIER;
  assert.equal(baseline, 4);
  assert.equal(
    SIMULATION_TIME_CONTRACT.realMinutesPerSimulationDayAt1x,
    8 / baseline,
  );
  assert.equal(residentPresentationMotionTimeScale(0), 0);
  assert.equal(residentPresentationMotionTimeScale(1), baseline);
  assert.equal(MAX_SIMULATION_SPEED_MULTIPLIER, 4);
  assert.equal(residentPresentationMotionTimeScale(4), baseline * 4);
  assert.equal(normalizeSimulationSpeed(16), 4);
  assert.equal(residentPresentationMotionTimeScale(16), baseline * 4);
});

test('close/low camera stays above elevated ground and frames its actual height', () => withScene(scene => {
  for (const elevation of [0.2, 0.5, 0.9]) {
    scene.setTerrain(flatWindow(0, 0, elevation));
    scene.setCamera(cameraState());
    scene.update(1);
    assert.ok(scene.camera.position.y > elevation * scale + 1, 'camera entered the ground');
    const target = project(scene, new THREE.Vector3(0, elevation * scale, 0));
    near(target.x, 0, 'horizontal framing'); near(target.y, 0, 'vertical framing');
  }
}));

test('camera targets the same interpolated slope that the terrain renders', () => withScene(scene => {
  const chunks = [];
  for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) chunks.push(chunk(x, y, 'None', 0.5 + x * 0.05 + y * 0.025));
  scene.setTerrain(windowOf(chunks));
  scene.setCamera(cameraState({ panX: 2, panZ: -3 }));
  const expectedHeight = (0.5 + 2 / size * 0.05 - 3 / size * 0.025) * scale;
  const target = project(scene, new THREE.Vector3(2, expectedHeight, -3));
  near(target.y, 0, 'slope framing');
}));

test('low camera clears local terrain at close zoom and uphill terrain when orbiting farther', () => {
  const chunks = [];
  for (let y = -8; y <= 8; y++) for (let x = -8; x <= 8; x++) chunks.push(chunk(x, y, 'None', x >= 4 ? 0.95 : 0.1));
  const terrain = windowOf(chunks);
  // The resident-focused camera now orbits close to the subject. The remote
  // ridge at x>=4 chunks must not force an artificial high-altitude camera.
  withScene(scene => {
    scene.setTerrain(terrain);
    scene.setCamera(cameraState());
    assert.ok(scene.camera.position.y > 0.1 * scale + 1, 'close camera entered local ground');
    assert.ok(scene.camera.position.y < 0.95 * scale, 'remote ridge incorrectly raised the close camera');
    near(project(scene, new THREE.Vector3(0, 0.1 * scale, 0)).y, 0, 'close camera focus');
  });
  // At a wider orbit the camera is physically above the ridge, so the
  // clearance contract still MUST prevent clipping through the hillside.
  withScene(scene => {
    scene.setTerrain(terrain);
    scene.setCamera(cameraState({ zoom: 0.6 }));
    assert.ok(scene.camera.position.y > 0.95 * scale + 1, 'wide camera entered the hillside');
    near(project(scene, new THREE.Vector3(0, 0.1 * scale, 0)).y, 0, 'wide camera focus');
  });
});

test('origin shifts do not jump or reverse the view across positive and negative chunk borders', () => {
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1]]) withScene(scene => {
    scene.setTerrain(flatWindow());
    scene.setCamera(cameraState({ panX: dx * 7.9, panZ: dy * 7.9 }));
    const landmark = new THREE.Vector3(0, 0.5 * scale, 0);
    const before = project(scene, landmark);
    scene.setTerrain(flatWindow(dx, dy));
    scene.setCamera(cameraState({ centerChunkX: dx, centerChunkY: dy, panX: dx * 0.1, panZ: dy * 0.1 }));
    scene.update(0);
    landmark.x -= dx * size; landmark.z -= dy * size;
    const after = project(scene, landmark);
    near(after.x, before.x, 'origin horizontal jump'); near(after.y, before.y, 'origin vertical jump');
    scene.update(1);
    const focus = project(scene, new THREE.Vector3(dx * 0.1, 0.5 * scale, dy * 0.1));
    near(focus.x, 0, 'continued pan x', 0.001); near(focus.y, 0, 'continued pan y', 0.001);
  });
});

test('new-world seed snaps to its new focus instead of retaining a distant old origin', () => withScene(scene => {
  scene.setTerrain(flatWindow(150, -90));
  scene.setCamera(cameraState({ centerChunkX: 150, centerChunkY: -90, panX: 7 }));
  scene.setTerrain({ ...flatWindow(), worldSeed: 'another-world' });
  scene.setCamera(cameraState());
  const target = project(scene, new THREE.Vector3(0, 0.5 * scale, 0));
  near(target.x, 0, 'new world x'); near(target.y, 0, 'new world y');
}));

test('terrain dressing cache is stable until a real placement input changes', () => {
  const base = flatWindow();
  const same = structuredClone(base);
  assert.equal(
    terrainDressingSignature(base),
    terrainDressingSignature(same),
  );

  const changedForest = structuredClone(base);
  changedForest.chunks[0].forestCoverage01 =
    Number(changedForest.chunks[0].forestCoverage01 ?? 0) + 0.1;
  assert.notEqual(
    terrainDressingSignature(base),
    terrainDressingSignature(changedForest),
  );

  const changedFacility = structuredClone(base);
  changedFacility.humanTraces = {
    total: 1,
    entries: [{
      id: 'facility-cache-test',
      kind: 'Facility',
      gridX: 4,
      gridY: 5,
      sourceResidentId: '1',
      facilityKind: 'SleepingPlace',
      state: 'Operational',
      progress01: 1,
      deliveredMaterialUnits: 1,
      requiredMaterialUnits: 1,
      active: true,
      lit: false,
      cropPlanted: false,
      cropGrowth01: 0,
      cropMoisture01: 0,
      cropCare01: 0,
      cropHarvestUnits: 0,
    }],
  };
  assert.notEqual(
    terrainDressingSignature(base),
    terrainDressingSignature(changedFacility),
  );
});

test('all natural resource interaction targets project from Core access coordinates', () => {
  const terrain = flatWindow();
  const baseGridX = 5;
  const baseGridY = 7;
  const resources = AUTHORITATIVE_NATURAL_RESOURCE_MATERIALS.map(
    (material, index) => ({
      id: `r-${index}`,
      gridX: baseGridX,
      gridY: baseGridY,
      hasAccessGrid: true,
      accessGridX: baseGridX + index,
      accessGridY: baseGridY + 1,
      material,
      quantity: 10,
      maxQuantity: 10,
      renewable: false,
      regenerationPerDay: 0,
    }),
  );
  resources.push({
    id: 'water',
    gridX: baseGridX,
    gridY: baseGridY,
    hasAccessGrid: true,
    accessGridX: baseGridX,
    accessGridY: baseGridY,
    material: 'Water',
    quantity: 10,
    maxQuantity: 10,
    renewable: true,
    regenerationPerDay: 1,
  });
  resources.push({
    id: 'depleted',
    gridX: baseGridX,
    gridY: baseGridY,
    material: 'Stone',
    quantity: 0,
    maxQuantity: 10,
    renewable: false,
    regenerationPerDay: 0,
  });

  const sites = visibleAuthoritativeResourceSites(
    { available: true, resources },
    terrain,
  );
  assert.deepEqual(
    sites.map((site) => site.material).sort(),
    [...AUTHORITATIVE_NATURAL_RESOURCE_MATERIALS].sort(),
  );

  const wood = sites.find((site) => site.material === 'Wood');
  assert.ok(wood);
  const expected = authoritativeGridWorldPosition(
    baseGridX,
    baseGridY + 1,
    terrain,
  );
  assert.ok(expected);
  near(wood.position.x, expected.x, 'wood access x');
  near(wood.position.y, expected.y, 'wood access y');
  near(wood.position.z, expected.z, 'wood access z');
});

test('resource and resident grid projection share the exact world coordinate contract', () => {
  const terrain = flatWindow();
  const gridX = -5;
  const gridY = 6;
  const target = authoritativeGridWorldPosition(gridX, gridY, terrain);
  assert.ok(target);
  const resident = residentToWorldPosition(
    {
      id: 'projection-resident',
      name: 'projection-resident',
      hasPosition: true,
      gridX,
      gridY,
    },
    terrain.centerChunkX,
    terrain.centerChunkY,
    0.5,
  );
  assert.ok(resident);
  near(target.x, resident.x, 'shared grid x');
  near(target.y, resident.y, 'shared grid y');
  near(target.z, resident.z, 'shared grid z');
});

test('active sanitation sites render at their exact Core target while inactive sites stay hidden', () => {
  const terrain = flatWindow();
  const worldObjects = {
    available: true,
    sanitationSites: [
      {
        id: 'designated',
        kind: 'DesignatedArea',
        gridX: 3,
        gridY: 4,
        establishedBy: '1',
        establishedMinute: 1,
        active: true,
        useCount: 0,
        improvementWork: 1,
        improvedBy: '0',
        improvedMinute: -1,
      },
      {
        id: 'pit',
        kind: 'DugPit',
        gridX: 8,
        gridY: 9,
        establishedBy: '1',
        establishedMinute: 1,
        active: true,
        useCount: 2,
        improvementWork: 4.5,
        improvedBy: '1',
        improvedMinute: 20,
      },
      {
        id: 'inactive',
        kind: 'DesignatedArea',
        gridX: 10,
        gridY: 10,
        establishedBy: '1',
        establishedMinute: 1,
        active: false,
        useCount: 0,
        improvementWork: 0,
        improvedBy: '0',
        improvedMinute: -1,
      },
    ],
  };
  const sites = visibleAuthoritativeSanitationSites(
    worldObjects,
    terrain,
  );
  assert.equal(sites.length, 2);
  const pit = sites.find((site) => site.id === 'pit');
  assert.ok(pit);
  const expected = authoritativeGridWorldPosition(8, 9, terrain);
  assert.ok(expected);
  near(pit.position.x, expected.x, 'sanitation x');
  near(pit.position.z, expected.z, 'sanitation z');
});

function assertUpwardTriangles(geometry) {
  const position = geometry.attributes.position, index = geometry.index;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const count = index ? index.count : position.count;
  assert.ok(count > 0, 'missing water triangles');
  for (let n = 0; n < count; n += 3) {
    a.fromBufferAttribute(position, index ? index.getX(n) : n);
    b.fromBufferAttribute(position, index ? index.getX(n + 1) : n + 1);
    c.fromBufferAttribute(position, index ? index.getX(n + 2) : n + 2);
    const face = b.sub(a).cross(c.sub(a));
    assert.ok(face.y > 0, `triangle ${n / 3} faces down (${face.y})`);
  }
}
test('river chunks suppress dressing only on the visible channel footprint', () => {
  const terrain = windowOf([
    chunk(0, 0, 'River', 0.5, {
      hasDownstream: true,
      downstreamChunkX: 1,
      downstreamChunkY: 0,
    }),
    chunk(1, 0, 'Coast', 0.2),
  ]);
  const inside = createVisibleWaterFootprintTester(terrain);
  assert.equal(inside(0, 0), true, 'river centerline must be water');
  assert.equal(
    inside(0, size * 0.42),
    false,
    'dry side of a river chunk must remain available for vegetation',
  );
});

test('fresh low-availability flow sources stay visible when Core can use them', () => {
  for (const waterKind of ['Stream', 'River']) {
    const terrain = windowOf([
      chunk(0, 0, waterKind, 0.5, {
        salinity: 'Fresh',
        waterAvailability: 0.08,
        drainageAccumulationPotential: 0.01,
        hasDownstream: false,
      }),
    ]);
    const inside = createVisibleWaterFootprintTester(terrain);
    assert.equal(
      inside(0, 0),
      true,
      `${waterKind} Core-usable source must be visibly wet`,
    );
    const geometry = buildFlowWaterSurfaceGeometry(terrain);
    try {
      assert.ok(
        geometry.attributes.position.count > 0,
        `${waterKind} Core-usable source must render water`,
      );
    } finally {
      geometry.dispose();
    }
  }
});

test('non-fresh flow sources never masquerade as drinkable water', () => {
  const terrain = windowOf([
    chunk(0, 0, 'Stream', 0.5, {
      salinity: 'Brackish',
      waterAvailability: 1,
      hasDownstream: false,
    }),
  ]);
  const inside = createVisibleWaterFootprintTester(terrain);
  assert.equal(inside(0, 0), false);
  const geometry = buildFlowWaterSurfaceGeometry(terrain);
  try {
    assert.equal(geometry.attributes.position.count, 0);
  } finally {
    geometry.dispose();
  }
});

test('fresh lake and wetland leave dry room outside their localized water radius', () => {
  for (const waterKind of ['Lake', 'Wetland']) {
    const terrain = windowOf([
      chunk(0, 0, waterKind, 0.5, {
        salinity: 'Fresh',
        waterAvailability: 0.5,
      }),
    ]);
    const inside = createVisibleWaterFootprintTester(terrain);
    assert.equal(inside(0, 0), true, `${waterKind} center must be water`);
    assert.equal(
      inside(size * 0.46, size * 0.46),
      false,
      `${waterKind} dry corner must not be blanked as water`,
    );
  }
});

test('all 15 open-water shoreline masks face the sky', () => {
  const coords = [[0, 0], [1, 0], [1, 1], [0, 1]];
  for (let mask = 1; mask < 16; mask++) {
    const geometry = buildOpenWaterSurfaceGeometry(windowOf(coords.filter((_, i) => mask & (1 << i)).map(([x, y]) => chunk(x, y, 'Ocean'))));
    try { assertUpwardTriangles(geometry); } finally { geometry.dispose(); }
  }
});
test('river ribbons and spring caps have upward front faces', () => {
  const cases = [[chunk(0, 0, 'Spring')]];
  for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    cases.push([
      chunk(0, 0, 'River', 0.5, {
        hasDownstream: true,
        downstreamChunkX: x,
        downstreamChunkY: y,
      }),
      chunk(x, y, 'Coast', 0.2),
    ]);
  }
  for (const chunks of cases) {
    const geometry = buildFlowWaterSurfaceGeometry(windowOf(chunks));
    try { assertUpwardTriangles(geometry); } finally { geometry.dispose(); }
  }
});
test('flow-water centerline stays on the authoritative downstream segment', () => {
  const geometry = buildFlowWaterSurfaceGeometry(windowOf([
    chunk(0, 0, 'River', 0.5, {
      hasDownstream: true,
      downstreamChunkX: 1,
      downstreamChunkY: 0,
    }),
    chunk(1, 0, 'Coast', 0.2),
  ]));
  try {
    const position = geometry.attributes.position;
    assert.ok(position.count >= 14, 'missing river ribbon cross-sections');
    // First ribbon has six segments => seven cross-sections => 14 vertices.
    // Later vertices are the endpoint cap and are tested separately by face/radius checks.
    for (let vertex = 0; vertex < 14; vertex += 2) {
      const centerZ = (position.getZ(vertex) + position.getZ(vertex + 1)) * 0.5;
      near(centerZ, 0, 'river centerline drifted away from Core water footprint', 1e-6);
    }
  } finally {
    geometry.dispose();
  }
});

test('fresh lake and wetland render localized Core-sized water footprints', () => {
  for (const waterKind of ['Lake', 'Wetland']) {
    const geometry = buildFlowWaterSurfaceGeometry(windowOf([
      chunk(0, 0, waterKind, 0.5, {
        salinity: 'Fresh',
        waterAvailability: 1,
      }),
    ]));
    try {
      assert.ok(geometry.attributes.position.count > 0, `${waterKind} water footprint missing`);
      const position = geometry.attributes.position;
      let maxRadius = 0;
      for (let index = 0; index < position.count; index += 1) {
        maxRadius = Math.max(maxRadius, Math.hypot(position.getX(index), position.getZ(index)));
      }
      const radiusCells = waterKind === 'Lake' ? 6.75 : 7;
      near(maxRadius, radiusCells * (size / grid.gridCellsPerChunk), `${waterKind} footprint radius`, 1e-5);
    } finally {
      geometry.dispose();
    }
  }
});

test('non-fresh wetland does not masquerade as drinkable standing water', () => {
  const geometry = buildFlowWaterSurfaceGeometry(windowOf([
    chunk(0, 0, 'Wetland', 0.5, {
      salinity: 'Brackish',
      waterAvailability: 1,
    }),
  ]));
  try {
    assert.equal(geometry.attributes.position.count, 0);
  } finally {
    geometry.dispose();
  }
});

test('water can be hit from above using its front face', () => {
  const geometry = buildOpenWaterSurfaceGeometry(windowOf([chunk(0, 0, 'Ocean')]));
  const material = new THREE.MeshBasicMaterial({ side: THREE.FrontSide });
  try {
    const mesh = new THREE.Mesh(geometry, material);
    const ray = new THREE.Raycaster(new THREE.Vector3(0.1, 100, 0.1), new THREE.Vector3(0, -1, 0));
    assert.ok(ray.intersectObject(mesh).length > 0, 'only the underside is visible');
  } finally { geometry.dispose(); material.dispose(); }
});
test('river mouths meet the connected ocean/coast surface rather than the coastal bed height', () => {
  const window = windowOf([
    chunk(0, 0, 'River', 0.5, {
      hasDownstream: true,
      downstreamChunkX: 1,
      downstreamChunkY: 0,
    }),
    chunk(1, 0, 'Coast', 0.2),
    chunk(2, 0, 'Ocean', 0.1),
  ]);
  const open = buildOpenWaterSurfaceGeometry(window), flow = buildFlowWaterSurfaceGeometry(window);
  try {
    const position = flow.attributes.position;
    // End cross-section of the first and only ribbon (the final six-segment pair).
    for (const vertex of [12, 13]) near(position.getY(vertex), open.attributes.position.getY(0), 'mouth height', 0.01);
  } finally { open.dispose(); flow.dispose(); }
});
test('changing worlds with matching terrain still rebuilds seed-dependent water', () => {
  const layer = new WaterLayer();
  try {
    const window = windowOf([
      chunk(0, 0, 'River', 0.5, {
        hasDownstream: true,
        downstreamChunkX: 1,
        downstreamChunkY: 0,
      }),
      chunk(1, 0, 'Coast', 0.4),
    ]);
    layer.setTerrain(window);
    const old = layer.group.children[1].geometry;
    let disposed = false; old.addEventListener('dispose', () => { disposed = true; });
    layer.setTerrain({ ...window, worldSeed: 'new-seed' });
    assert.notEqual(layer.group.children[1].geometry, old, 'old-world water reused');
    assert.ok(disposed, 'replaced geometry was not disposed');
  } finally { layer.dispose(); }
});
test('unchanged terrain refreshes retain water geometry', () => {
  const layer = new WaterLayer();
  try {
    const window = windowOf([chunk(0, 0, 'Ocean'), chunk(1, 0, 'Coast')]);
    layer.setTerrain(window);
    const old = layer.group.children[0].geometry;
    layer.setTerrain({ ...window, chunks: [...window.chunks].reverse() });
    assert.equal(layer.group.children[0].geometry, old);
  } finally { layer.dispose(); }
});

resourceEnvironmentChecks({ test, source, THREE, flatWindow });

mapSurfaceChecks({ test, source, THREE });
illustratedRegionMapChecks({ test, source, chunk, windowOf });
illustratedWorldStyleChecks({ test, source, chunk, windowOf });
illustratedWorldP2Checks({ test, source, chunk, windowOf, THREE });
closeObserverP3Checks({ test, source, chunk, windowOf, THREE, withScene });
residentWorkP3bChecks({ test, source, THREE });
observedWorkReachP3cChecks({ test, source, THREE });
isometricM0Checks({ test, source, chunk, windowOf });
isometricM1Checks({ test, source, chunk, windowOf });
isometricM102Checks({ test, source, chunk, windowOf });
fieldObserverF0F1Checks({ test, source, chunk, windowOf });
fieldClarityF1bChecks({ test, source, chunk, windowOf });
fieldResidentF2aChecks({ test, source, chunk, windowOf });
fieldResidentF2bChecks({ test, source, chunk, windowOf });
fieldQuarterViewF2cChecks({ test, source, chunk, windowOf });
fieldReferenceF2dChecks({ test, source, chunk, windowOf });
fieldF2eClarityChecks({ test, source, chunk, windowOf });
fieldF2fHabitatChecks({ test, source, chunk, windowOf });
fieldVisualRebuildV3Checks({ test, source, chunk, windowOf });
worldPresentationChecks({ test, source, THREE, flatWindow });

terrainSeamChecks({ test, source, chunk, windowOf, withScene, near });

console.log(`${passed} presentation regression checks passed; ${failed} failed`);
if (failed) process.exitCode = 1;



