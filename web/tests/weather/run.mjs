import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const source = readFileSync(new URL('../../src/render/weather-layer.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const module = { exports: {} };
new Function('require', 'module', 'exports', compiled)(require, module, module.exports);
const { WeatherLayer } = module.exports;
let passed = 0;
function test(name, run) {
  const layer = new WeatherLayer();
  try { run(layer); passed++; console.log(`PASS ${name}`); }
  finally { layer.dispose(); }
}
const wet = { available: true, summary: 'Rain', precipitationType: 'Rain', precipitationIntensity01: 0.5, windIntensity01: 0.25 };
function points(layer) { return layer.group.children[0].geometry.attributes.position.array; }
function distribution(array, count) {
  const cells = new Set();
  let close = 0;
  for (let n = 0; n < count; n++) {
    const x = array[n * 3], z = array[n * 3 + 2];
    cells.add(`${Math.floor((x + 48) / 12)},${Math.floor((z + 48) / 12)}`);
    if (Math.abs(x - z) < 1) close++;
  }
  assert.ok(cells.size >= 60, `occupied only ${cells.size}/64 ground cells`);
  assert.ok(close / count < 0.08, `${close}/${count} drops collapsed onto x=z`);
}
test('rain fills a volume rather than a diagonal sheet, including light rain', layer => {
  layer.setEnvironment({ ...wet, precipitationIntensity01: 0.01 });
  distribution(points(layer), layer.group.children[0].geometry.drawRange.count);
});
test('falling rain remains distributed after many wrap cycles', layer => {
  layer.setEnvironment(wet);
  for (let i = 0; i < 1200; i++) layer.update(1 / 60);
  distribution(points(layer), layer.group.children[0].geometry.drawRange.count);
  const a = points(layer), bins = new Set();
  for (let i = 0; i < 800; i++) {
    assert.ok(a[i * 3 + 1] >= -2 && a[i * 3 + 1] <= 68);
    bins.add(Math.floor((a[i * 3 + 1] + 2) / 7));
  }
  assert.equal(bins.size, 10);
});
test('Core dry state overrides an older rainy summary', layer => {
  layer.setEnvironment(wet);
  layer.setEnvironment({ ...wet, precipitationType: 'None' });
  assert.equal(layer.group.visible, false);
  layer.setEnvironment({ ...wet, precipitationIntensity01: 0 });
  assert.equal(layer.group.visible, false);
});
test('unavailable or removed environment stops precipitation', layer => {
  for (const value of [null, { ...wet, available: false }]) {
    layer.setEnvironment(wet); layer.setEnvironment(value);
    assert.equal(layer.group.visible, false);
  }
});
test('legacy summary-only observations still render rain and snow', layer => {
  layer.setEnvironment({ summary: 'Rain' });
  assert.equal(layer.group.children[0].visible, true);
  layer.setEnvironment({ summary: 'Snow' });
  assert.equal(layer.group.children[0].visible, false);
  assert.equal(layer.group.children[1].visible, true);
});
test('pixel ratio and aspect update with the actual renderer', layer => {
  const rain = layer.group.children[0];
  for (const ratio of [1, 2]) {
    rain.onBeforeRender({ getSize: v => v.set(390, 844), getPixelRatio: () => ratio });
    assert.equal(rain.material.uniforms.uPixelRatio.value, ratio);
    assert.deepEqual(rain.material.uniforms.uViewport.value.toArray(), [390, 844]);
  }
});
test('wind streak direction uses the same velocity as particle movement', layer => {
  layer.setEnvironment({ ...wet, windIntensity01: 1 });
  const before = points(layer).slice(0, 3);
  const velocity = layer.group.children[0].material.uniforms.uVelocity.value;
  layer.update(0.001);
  assert.ok(Math.abs((points(layer)[0] - before[0]) / 0.001 - velocity.x) < 0.01);
  assert.ok(Math.abs((points(layer)[1] - before[1]) / 0.001 - velocity.y) < 0.01);
});
const atmosphereSource = readFileSync(new URL('../../src/render/atmosphere-layer.ts', import.meta.url), 'utf8');
const atmosphereCode = ts.transpileModule(atmosphereSource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const atmosphereMod = { exports: {} };
new Function('require', 'module', 'exports', atmosphereCode)(require, atmosphereMod, atmosphereMod.exports);
const { AtmosphereLayer } = atmosphereMod.exports;

test('classic night direction follows the solar path without changing light energy or sky/fog', () => {
  const scene = new (require("three").Scene)();
  const layer = new AtmosphereLayer(scene);
  const [ambient, sun, moon] = layer.group.children;
  layer.setEnvironment({ available: true, summary: 'Cloudy',
    cloudCover01: .643772, visibility01: .914094,
    precipitationIntensity01: .018754, humidity01: .7395 });
  const { daylight01 } = layer.setSimulationMinute(1440);
  assert.equal(daylight01, 0);
  assert.equal(sun.position.y, -30, 'retain the existing hidden sun floor');
  assert.equal(moon.position.y, 152, 'the clamped sun is not a low midnight moon');
  assert(Math.abs(moon.position.z - 96.8) < 1e-9);
  assert(Math.abs(ambient.intensity - .170429556) < 1e-9);
  assert(Math.abs(moon.intensity - .32527938) < 1e-9);
  assert.equal(scene.background.getHexString(), '445152');
  assert.equal(moon.color.getHexString(), 'a9c5ff');
  const nightFogDensity = scene.fog.density;

  assert.equal(layer.setSimulationMinute(720).daylight01, 1);
  assert.equal(moon.position.y, -152, 'daytime light direction is unchanged');
  assert.equal(moon.intensity, .04);
  assert(scene.fog.density < nightFogDensity);
  layer.setSimulationMinute(1100);
  assert(moon.position.equals(sun.position.clone().multiplyScalar(-.8)),
    'unclamped low twilight remains unchanged');
  layer.dispose();
});

console.log(`${passed} weather regression checks passed`);
