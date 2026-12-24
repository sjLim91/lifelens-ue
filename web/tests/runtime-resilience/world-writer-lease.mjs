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
  const preGrantFailure = Error('request failed before grant');
  setNavigator({ locks: { request: async () => { throw preGrantFailure; } } });
  await assert.rejects(acquireWorldWriterLease(), error => error === preGrantFailure);

  const turn = () => new Promise(resolve => setImmediate(resolve));
  let requests = 0;
  let owner = false;
  let releases = 0;
  setNavigator({
    locks: {
      async request(name, options, callback) {
        assert.equal(name, 'lifelens-active-core-world');
        assert.equal(options.mode, 'exclusive');
        assert.equal(options.ifAvailable, true);
        requests++;
        if (owner) return callback(null);
        owner = true;
        try { return await callback({ name, mode: 'exclusive' }); }
        finally { owner = false; releases++; }
      },
    },
  });
  const first = await acquireWorldWriterLease();
  const firstNotifications = [];
  void first.lost.then(reason => firstNotifications.push(reason));
  assert.equal(first.active, true);
  await assert.rejects(acquireWorldWriterLease(), /다른 탭에서/);
  assert.equal(requests, 2);
  first.release();
  first.release(); // idempotent cleanup
  // Web Lock release resolves asynchronously before the next owner enters.
  await turn();
  assert.equal(releases, 1);
  assert.deepEqual(firstNotifications, [], 'an explicit release is not unexpected loss');
  const second = await acquireWorldWriterLease();
  assert.equal(second.active, true);
  second.release();
  await turn();
  assert.equal(releases, 2);
  function controlledGrantedRequest() {
    let rejectRequest;
    let returnedCallbacks = 0;
    setNavigator({ locks: {
      request(name, mode, callback) {
        assert.equal(mode.ifAvailable, true);
        void callback({ name, mode: mode.mode }).then(() => { returnedCallbacks++; });
        return new Promise((_, reject) => { rejectRequest = reject; });
      },
    } });
    return { fail: reason => rejectRequest(reason), callbacks: () => returnedCallbacks };
  }

  const interrupted = controlledGrantedRequest();
  const granted = await acquireWorldWriterLease();
  const observations = [];
  const observed = granted.lost.then(reason => {
    observations.push({ reason, active: granted.active });
  });
  const revocation = Error('browser terminated after grant');
  interrupted.fail(revocation);
  await observed;
  granted.release(); // cleanup after revocation cannot signal a second loss
  await turn();
  assert.deepEqual(observations, [{ reason: revocation, active: false }]);
  assert.equal(interrupted.callbacks(), 1);

  const lateFailure = controlledGrantedRequest();
  const released = await acquireWorldWriterLease();
  let lateNotice = false;
  void released.lost.then(() => { lateNotice = true; });
  released.release();
  lateFailure.fail(Error('a rejection reported after explicit release'));
  await turn();
  assert.equal(released.active, false);
  assert.equal(lateFailure.callbacks(), 1);
  assert.equal(lateNotice, false);
  console.log('PASS one writer lease: competing and rejected acquisitions, normal release, and one observed loss after grant');
} finally {
  if (original) Object.defineProperty(globalThis, 'navigator', original);
  else delete globalThis.navigator;
}
