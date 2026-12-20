// Generate an unmodified Core checkpoint for the fixed-seed G00 browser audit.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const [out,runtime,knownJs,knownWasm] = process.argv.slice(2);
assert(out, 'usage: node Tools/g00_seed_checkpoint.mjs OUTPUT_JSON [RUNTIME_DIR]');
const js = readFileSync(knownJs||runtime + '/lifelens_core.js');
const wasmBinary = readFileSync(knownWasm||runtime + '/lifelens_core.wasm');
const sha=b=>createHash('sha256').update(b).digest('hex');
assert.equal(sha(js),'d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642');
assert.equal(sha(wasmBinary),'5a21656c426345d0fb33a432672470a3a385989d6c6ef88f309446bf4418f2a7');
globalThis.window = globalThis;
globalThis.document = { currentScript: null };
const { default: create } = await import('data:text/javascript;base64,' + js.toString('base64'));
const module = await create({ wasmBinary, locateFile: path => path });
const core = new module.LifeLensWebClient();
try {
  assert(core.newGame('2', '', 4));
  const { worldSeed, minute, livingResidents } = JSON.parse(core.worldOverviewJson());
  assert.equal(worldSeed, '2');
  assert.equal(livingResidents, 4);
  assert.equal(minute,480);
  const snapshotBase64 = core.saveSnapshotBase64();
  const sha256 = createHash('sha256').update(Buffer.from(snapshotBase64, 'base64')).digest('hex');
  assert.equal(sha256,'05a37413126b128392917fcbd907c64a6f2fb3cde607a0bacde03bd2f84f8ece');
  assert.equal(Buffer.from(snapshotBase64,'base64').length,17317);
  assert(core.restoreSnapshotBase64(snapshotBase64)&&core.saveSnapshotBase64()===snapshotBase64);
  writeFileSync(out,JSON.stringify({worldSeed,minute,snapshotBase64,sha256})+'\n',{flag:'wx'});
  console.log('FIELD_CHECKPOINT ' + JSON.stringify({ worldSeed, minute, livingResidents, sha256 }));
} finally {
  core.delete();
}
