// Exercise the actual Web Locks lease coordinator, including races and
// unsupported browsers, without creating two simulated Core authorities.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import ts from 'typescript';

const source = readFileSync(resolve(import.meta.dirname,
  '../../src/runtime/world-writer-lease.ts'), 'utf8');
const exports = {};
new Function('exports', ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText)(exports);

const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
function setNavigator(value) {
  Object.defineProperty(globalThis, 'navigator', {
    value, configurable: true, writable: true,
  });
}
try {
  const { acquireWorldWriterLease } = exports;
  setNavigator({});
  await assert.rejects(acquireWorldWriterLease(), /지원하지 않습니다/);
  let requests = 0;
  let owner = false;
  let releases = 0;
  let revokeGranted;
  setNavigator({
    locks: {
      async request(name, options, callback) {
        assert.equal(name, 'lifelens-active-core-world');
        assert.equal(options.mode, 'exclusive');
        assert.equal(options.ifAvailable, true);
        requests++;
        if (owner) return callback(null);
        owner = true;
        const granted = callback({ name, mode: 'exclusive' });
        const revoked = new Promise((_, reject) => { revokeGranted = reject; });
        try { return await Promise.race([granted, revoked]); }
        finally { owner = false; releases++; }
      },
    },
  });
  const first = await acquireWorldWriterLease();
  assert.equal(first.active, true);
  await assert.rejects(acquireWorldWriterLease(), /다른 탭에서/);
  assert.equal(requests, 2);
  let expectedReleaseNotified = false;
  void first.lost.then(() => { expectedReleaseNotified = true; });
  first.release();
  first.release(); // idempotent cleanup
  // Web Lock release resolves asynchronously before the next owner enters.
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(releases, 1);
  const second = await acquireWorldWriterLease();
  assert.equal(second.active, true);
  second.release();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(releases, 2);
  assert.equal(expectedReleaseNotified, false, 'normal teardown is not revocation');

  const former = await acquireWorldWriterLease();
  assert(former.active);
  const reason = new DOMException('controlled host lock release after grant', 'AbortError');
  revokeGranted(reason);
  assert.equal(await former.lost, reason, 'original browser exception remains observable');
  assert.equal(former.active, false, 'invalidate local state before loss subscriber runs');
  const next = await acquireWorldWriterLease();
  former.release();
  assert(next.active && !former.active, 'stale handle cannot alter current authority');
  next.release();
  await new Promise(resolve => setImmediate(resolve));
  console.log('PASS post-grant rejection revokes local lease; explicit and stale release do not');
  console.log('PASS one writer lease: no concurrent Core owner, rejection and release');
} finally {
  if (original) Object.defineProperty(globalThis, 'navigator', original);
  else delete globalThis.navigator;
}
