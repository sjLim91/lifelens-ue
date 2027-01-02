import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { parsePinnedAssets, verifyPinnedResponses } from '../../../Tools/pinned_page_assets.mjs';

const base = 'https://sjlim91.github.io/lifelens-ue/';
const paths = ['index.html', 'assets/app.js', 'runtime/RUNTIME_COMMIT.txt',
  'runtime/lifelens_core.js', 'runtime/lifelens_core.wasm'];
const lines = paths.map(path => createHash('sha256').update(path).digest('hex') + '  ' + path);
const parse = rows => parsePinnedAssets(rows.join('\n') + '\n', base);
for (const line of lines) {
  assert.throws(() => parse(lines.filter(row => row !== line)), /incomplete/);
  assert.throws(() => parse([...lines, line]), /duplicate|exactly one/);
}
assert.throws(() => parse([...lines, lines[1].replace('app.js', 'other.js')]), /exactly one/);
assert.throws(() => parse([...lines, '']), /invalid/);
assert.throws(() => parse([lines[0].slice(1), ...lines.slice(1)]), /invalid/);
const { expected } = parse(lines);
assert.equal(expected.size, 4);
const responses = new Map();
const finished = new Set();
const checked = new Set();
const bodies = new Map();
const send = async (method, { requestId }) => {
  assert.equal(method, 'Network.getResponseBody');
  return { body: Buffer.from(bodies.get(requestId)).toString('base64'), base64Encoded: true };
};
const verify = () => verifyPinnedResponses({ expected, responses, finished, checked, send });
for (const path of paths.filter(p => !p.endsWith('.txt'))) {
  assert.equal(await verify(), false);
  responses.set(path, new URL(path === 'index.html' ? '.' : path, base).href);
  finished.add(path);
  bodies.set(path, path);
}
assert.equal(await verify(), true);
const wasm = paths.at(-1);
responses.set('retry', responses.get(wasm));
assert.equal(await verify(), false, 'a pending second WASM response must block success');
finished.add('retry');
bodies.set('retry', 'different bytes');
await assert.rejects(verify, /wrong response bytes/);
bodies.set('retry', wasm);
assert.equal(await verify(), true);
responses.set('other', base + 'other/lifelens_core.js');
await assert.rejects(verify, /unexpected runtime response/);
console.log('C13 pinned asset regressions passed');
