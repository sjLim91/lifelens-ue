import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// Use two local, checksum-verified Pages runtime directories, oldest first.
async function load(dir) {
  const loader = readFileSync(resolve(dir, 'lifelens_core.js'));
  const wasmBinary = readFileSync(resolve(dir, 'lifelens_core.wasm'));
  const manifest = readFileSync(resolve(dir, 'SHA256SUMS.txt'), 'utf8');
  for (const [file, data] of [['lifelens_core.js', loader], ['lifelens_core.wasm', wasmBinary]]) {
    assert(manifest.split(/\r?\n/).includes(hash(data) + '  ' + file));
  }
  const { default: create } = await import(pathToFileURL(resolve(dir, 'lifelens_core.js')));
  return create({ wasmBinary, printErr: () => {} });
}
const hash = data => createHash('sha256').update(data).digest('hex');
const [oldCore, newCore] = await Promise.all(process.argv.slice(2, 4).map(load));
const original = new oldCore.LifeLensWebClient();
assert(original.newEarthGame('123', 37.5665, 126.978, 4));
const current = new newCore.LifeLensWebClient();
assert(current.newGame('987', '', 4));
let accepted = 0, rejected = 0;
const digest = createHash('sha256');
function reject(bytes) {
  const copy = Buffer.from(bytes);
  const before = current.saveSnapshotBase64();
  assert.equal(current.restoreSnapshotBase64(bytes.toString('base64')), false);
  assert(bytes.equals(copy));
  assert(current.saveSnapshotBase64() === before);
  rejected++;
}
function roundTrip(core, input) {
  const reader = new core.LifeLensWebClient();
  try {
    assert(reader.restoreSnapshotBase64(input));
    return reader.saveSnapshotBase64();
  } finally {
    reader.delete();
  }
}
for (const minutes of [0, 120]) {
  if (minutes) original.runMinutes(minutes);
  const buf = Buffer.from(original.saveSnapshotBase64(), 'base64');
  assert.equal(buf.readUInt32LE(8), 8);
  console.log(minutes, hash(buf));
  for (const marker of ['LLCIV001','LLKNW001','LLENV001','LLSAN001','LLWGEN01','LLRULE01']) {
    const bad = Buffer.from(buf);
    const index = bad.indexOf(marker);
    assert(index > 0);
    bad[index] = 0;
    reject(bad);
  }
  const [h,t,e,n] = ['LLHL','LLTJRN01','LLEART01','LLECOL01'].map(key => buf.indexOf(key));
  let end = buf.length;
  const tails = [];
  for (const key of ['LLPRDEND','LLARTEND']) {
    if (buf.toString('ascii', end - 8, end) !== key) continue;
    const start = end - 12 - buf.readUInt32LE(end - 12);
    assert(start > n);
    tails.unshift(buf.subarray(start, end));
    end = start;
  }
  assert(0 < h && h < t && t < e && e < n && n < end);
  assert.equal(tails.length, minutes ? 2 : 0);
  const parts = [buf.subarray(h,t),buf.subarray(t,e),buf.subarray(e,n),buf.subarray(n,end),...tails];
  for (let mask = 0; mask < 2 ** parts.length; mask++) {
    const input = Buffer.concat([buf.subarray(0,h),...parts.filter((_,i) => mask & (1 << i))]);
    const copy = Buffer.from(input);
    const encoded = input.toString('base64');
    assert(current.restoreSnapshotBase64(encoded));
    const saved = current.saveSnapshotBase64();
    assert(roundTrip(oldCore, encoded) === saved);
    assert(roundTrip(oldCore, saved) === saved);
    assert(roundTrip(newCore, saved) === saved);
    assert(input.equals(copy));
    digest.update(hash(input) + hash(saved));
    accepted++;
    const bad = Buffer.from(input);
    for (const version of [...Array(256).keys(), 256, 65536, 16777216, 4294967295]) {
      if (version === 8) continue;
      bad.writeUInt32LE(version, 8);
      reject(bad);
    }
  }
}
original.delete();
current.delete();
assert.equal(accepted, 80);
assert.equal(rejected, 20732);
console.log({ accepted, rejected, digest: digest.digest('hex') });
