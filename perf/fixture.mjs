// Generate an unmodified Core checkpoint for the fixed-seed G00 browser audit.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const [out, runtime = 'web/public/runtime'] = process.argv.slice(2);
assert(out, 'usage: node Tools/g00_seed_checkpoint.mjs OUTPUT_JSON [RUNTIME_DIR]');
const js = readFileSync(runtime + '/lifelens_core.js');
const wasmBinary = readFileSync(runtime + '/lifelens_core.wasm');
globalThis.window = globalThis;
globalThis.document = { currentScript: null };
const { default: create } = await import('data:text/javascript;base64,' + js.toString('base64'));
const module = await create({ wasmBinary, locateFile: path => path });
const core = new module.LifeLensWebClient();
try {
  assert(core.newGame('18', '', 4));
  const { worldSeed, minute, livingResidents } = JSON.parse(core.worldOverviewJson());
  assert.equal(worldSeed, '18');
  assert.equal(livingResidents, 4);
  assert(Number.isFinite(minute));
  const snapshotBase64 = core.saveSnapshotBase64();
  const sha256 = createHash('sha256').update(Buffer.from(snapshotBase64, 'base64')).digest('hex');
  writeFileSync(out, JSON.stringify({ worldSeed, minute, observerCenter:[-6,14], snapshotBase64, sha256 }));
  console.log('FIELD_CHECKPOINT ' + JSON.stringify({ worldSeed, minute, livingResidents, sha256 }));
} finally {
  core.delete();
}
