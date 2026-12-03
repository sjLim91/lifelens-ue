import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const source = fileURLToPath(new URL('../../src/render/field-g02-preview.ts', import.meta.url));
const result = await build({ entryPoints: [source], bundle: true, write: false, platform: 'node', format: 'esm' });
const bytes = Buffer.from(result.outputFiles[0].contents).toString('base64');
const { fieldG02Flags, fieldG02MotionFlags, fieldG02EdgeUnderlay } = await import('data:text/javascript;base64,' + bytes);

const disabled = {
  enabled: false, worker: false, cacheChunks: false, cacheFlora: false, bitmap: false, quietMs: 0,
};
assert.deepEqual(fieldG02Flags(''), disabled);
assert.deepEqual(fieldG02Flags('?view=field&g02pan=chunks&g02flora=cache&g02raster=worker&g02bitmap=1&g02debounce=1'), disabled);
assert.deepEqual(fieldG02Flags('?terrain=legacy&g02raster=worker&g02pan=chunks'), disabled);
assert.deepEqual(fieldG02Flags('?terrain=adaptive-g02&g02pan=bands&g02bitmap=1&g02debounce=1'), {
  ...disabled, enabled: true,
});
assert.deepEqual(fieldG02Flags('?terrain=adaptive-g02&g02pan=chunks&g02flora=cache'), {
  ...disabled, enabled: true, cacheChunks: true, cacheFlora: true,
});
assert.deepEqual(fieldG02Flags('?terrain=adaptive-g02&g02pan=chunks&g02flora=cache&g02raster=worker&g02bitmap=1&g02debounce=1'), {
  enabled: true, worker: true, cacheChunks: true, cacheFlora: true, bitmap: true, quietMs: 100,
});
const standardMotion={intervalMs:100,cacheDecor:false};
for(const q of ['', '?view=field&g02motion=fast&g02decor=cache',
  '?terrain=legacy&g02motion=fast&g02decor=cache', '?terrain=adaptive-g02'])
  assert.deepEqual(fieldG02MotionFlags(q),standardMotion);
assert.deepEqual(fieldG02MotionFlags('?terrain=adaptive-g02&g02motion=fast'),{intervalMs:30,cacheDecor:false});
assert.deepEqual(fieldG02MotionFlags('?terrain=adaptive-g02&g02decor=cache'),{intervalMs:100,cacheDecor:true});
assert.deepEqual(fieldG02MotionFlags('?terrain=adaptive-g02&g02motion=fast&g02decor=cache'),{intervalMs:30,cacheDecor:true});
assert.equal(fieldG02EdgeUnderlay(''),false);
assert.equal(fieldG02EdgeUnderlay('?g02seam=underlay'),false);
assert.equal(fieldG02EdgeUnderlay('?terrain=adaptive-g02'),false);
assert.equal(fieldG02EdgeUnderlay('?terrain=legacy&g02seam=underlay'),false);
assert.equal(fieldG02EdgeUnderlay('?terrain=adaptive-g02&g02seam=underlay'),true);
console.log('G02 terrain switches are explicit and default-off.');
