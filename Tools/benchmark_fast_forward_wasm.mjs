#!/usr/bin/env node
// Compare already-built browser runtimes without editing a real world save.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';

const usage = 'node Tools/benchmark_fast_forward_wasm.mjs BASE_RUNTIME CANDIDATE_RUNTIME SEED DAYS [REPEATS]';
const [, , baselineDirectory, candidateDirectory, seed, daysText, repeatsText = '3'] = process.argv;
const integer = (text, min, max) => {
  const n = Number(text);
  assert(/^[0-9]+$/.test(text ?? '') && Number.isSafeInteger(n) && n >= min && n <= max, usage);
  return n;
};
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const seedMax = 18446744073709551615n;
const days = integer(daysText, 1, 3650);
const repeats = integer(repeatsText, 1, 9);
assert(baselineDirectory && candidateDirectory && /^[1-9][0-9]{0,19}$/.test(seed ?? '')
  && BigInt(seed) <= seedMax, usage);

const minutes = days * 1440;
const chunkMinutes = 360;
globalThis.window = globalThis;
globalThis.document = { currentScript: null };
globalThis.fetch = async () => { throw new Error('Unexpected runtime fetch: expected supplied WASM bytes'); };

async function loadRuntime(directory) {
  const [js, wasm] = await Promise.all([
    readFile(resolve(directory, 'lifelens_core.js')),
    readFile(resolve(directory, 'lifelens_core.wasm')),
  ]);
  assert.equal(wasm.subarray(0, 8).toString('hex'), '0061736d01000000', 'invalid WASM header');
  const { default: create } = await import('data:text/javascript;base64,' + js.toString('base64'));
  const runtime = await create({ wasmBinary: wasm, locateFile: name => name });
  assert.equal(typeof runtime.LifeLensWebClient, 'function', 'missing actual Core binding');
  return { runtime, wasmSha256: digest(wasm) };
}
function overview(client) {
  const result = JSON.parse(client.worldOverviewJson());
  assert(result.available && Number.isSafeInteger(result.minute) && result.worldSeed === seed);
  return result;
}
function measure({ runtime }, checkpoint, initial) {
  const world = new runtime.LifeLensWebClient();
  try {
    assert.equal(world.restoreSnapshotBase64(checkpoint), true, 'cannot restore baseline save');
    assert.deepEqual(overview(world), initial, 'restored world differs before calculation');
    const slices = [];
    const begin = performance.now();
    for (let remaining = minutes; remaining > 0; remaining -= chunkMinutes) {
      const start = performance.now();
      world.runMinutes(Math.min(chunkMinutes, remaining));
      slices.push(performance.now() - start);
    }
    const elapsedMs = performance.now() - begin;
    const result = overview(world);
    assert.equal(result.minute, initial.minute + minutes, 'unexpected world time');
    const finalSave = Buffer.from(world.saveSnapshotBase64(), 'base64');
    assert(finalSave.length, 'empty resulting save');
    return { elapsedMs, maxChunkMs: Math.max(...slices), end: result, finalSave };
  } finally {
    world.delete();
  }
}
const median = values => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

try {
  const baseline = await loadRuntime(baselineDirectory);
  const candidate = await loadRuntime(candidateDirectory);
  const original = new baseline.runtime.LifeLensWebClient();
  let initial, checkpoint;
  try {
    assert.equal(original.newGame(seed, '', 4), true, 'cannot create natural Core world');
    initial = overview(original);
    checkpoint = original.saveSnapshotBase64();
    assert(checkpoint.length, 'empty initial save');
  } finally {
    original.delete();
  }
  const samples = [];
  let finalSha256;
  for (let i = 0; i < repeats; ++i) {
    // Alternate order so just-in-time warmup is not always charged to one side.
    let a, b;
    if (i % 2 === 0) {
      a = measure(baseline, checkpoint, initial);
      b = measure(candidate, checkpoint, initial);
    } else {
      b = measure(candidate, checkpoint, initial);
      a = measure(baseline, checkpoint, initial);
    }
    assert.deepEqual(a.end, b.end, 'summaries differ');
    assert(a.finalSave.equals(b.finalSave), 'resulting save bytes differ');
    const sha = digest(a.finalSave);
    if (finalSha256) assert.equal(sha, finalSha256, 'same runtime differs across repetitions');
    finalSha256 = sha;
    samples.push({
      baselineMs: a.elapsedMs, candidateMs: b.elapsedMs,
      baselineMaxChunkMs: a.maxChunkMs, candidateMaxChunkMs: b.maxChunkMs,
    });
  }
  console.log(JSON.stringify({
    seed, days, repeats, generationVersion: 4, minutes, chunkMinutes,
    startMinute: initial.minute, endMinute: initial.minute + minutes,
    baselineWasmSha256: baseline.wasmSha256, candidateWasmSha256: candidate.wasmSha256,
    finalSaveSha256: finalSha256, finalSaveEqual: true,
    baselineMedianMs: median(samples.map(s => s.baselineMs)),
    candidateMedianMs: median(samples.map(s => s.candidateMs)),
    samples,
  }, null, 2));
} catch (error) {
  console.error('고속 계산 비교 실패: ' + (error instanceof Error ? error.message : String(error)));
  process.exitCode = 1;
}
