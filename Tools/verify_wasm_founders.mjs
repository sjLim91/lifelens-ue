#!/usr/bin/env node
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const rows = (await readFile(process.argv[2], 'utf8')).trim().split('\n').map(line => JSON.parse(line));
assert.deepEqual(rows.map(row => row.seed), ['42', '77', '874213954']);
const longRun = process.argv.includes('--long');
const runtime = resolve(process.argv.slice(3).find(arg => arg !== '--long') ?? 'Clients/Web/generated');
const checkpoints = [1149, 1150, 1509, 1510, 2186, 2187, 2430, 2431, 8261, 8262, 10080];
if (longRun) checkpoints.push(43200, 144000, 525600);
const js = await readFile(resolve(runtime, 'lifelens_core.js'));
const wasmBinary = await readFile(resolve(runtime, 'lifelens_core.wasm'));
globalThis.window = globalThis;
globalThis.document = { currentScript: null };
const { default: createModule } = await import('data:text/javascript;base64,' + js.toString('base64'));
const core = await createModule({ wasmBinary, locateFile: path => path });
const web = new core.LifeLensWebClient();
const reader = new core.LifeLensWebClient();

// libstdc++ and libc++ print different mt19937_64 state strings. Compare
// *all* bytes, including the RNG, after passing Native through the Web codec.
function canonical(snapshot) {
  assert.ok(reader.restoreSnapshotBase64(snapshot));
  return reader.saveSnapshotBase64();
}

function activity(snapshot) {
  return snapshot.residents.map(({ id, gridX, gridY, alive, activityKind, activityLabel }) =>
    ({ id, gridX, gridY, alive, activityKind, activityLabel }));
}

try {
  for (const { seed, start, people, day, overview, after, replay } of rows) {
    // Replay the exact input first, independently of any NEW GAME result.
    assert.ok(web.restoreSnapshotBase64(start));
    web.runMinutes(1440);
    assert.ok(web.saveSnapshotBase64() === canonical(day), seed + ' same-save day');
    assert.equal(overview.minute, 480 + 1440);
    assert.deepEqual(JSON.parse(web.worldOverviewJson()), overview);
    assert.deepEqual(activity(JSON.parse(web.residentsJson())), activity(after));
    console.log(seed, 'same-save +1440 PASS');

    assert.deepEqual(replay.map(row => row.elapsed), checkpoints);
    assert.ok(web.restoreSnapshotBase64(start));
    let previous = 0;
    for (const { elapsed, save } of replay) {
      web.runMinutes(elapsed - previous);
      assert.equal(JSON.parse(web.worldOverviewJson()).minute, 480 + elapsed);
      assert.ok(web.saveSnapshotBase64() === canonical(save), seed + ' same-save +' + elapsed);
      previous = elapsed;
    }
    console.log(seed, 'same-save through +' + previous, 'PASS');

    assert.ok(web.newGame(seed, '', 4));
    assert.equal(people.residents.length, 4);
    assert.deepEqual(JSON.parse(web.residentsJson()), people, seed + ' all initial resident fields');
    assert.ok(web.saveSnapshotBase64() === canonical(start), seed + ' initial full snapshot');
    console.log(seed, 'independent founders PASS');
  }
} finally {
  reader.delete();
  web.delete();
}
