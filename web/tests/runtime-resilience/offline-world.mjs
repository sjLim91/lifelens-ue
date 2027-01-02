// A paused Core world's saved minute is canonical. Saved wall timestamps
// guard write order, not any automatic offline simulation.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import ts from 'typescript';

const root = resolve(import.meta.dirname, '../../src');
const source = readFileSync(resolve(root, 'runtime/offline-world-store.ts'), 'utf8');
const js = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const persistent = new Map();
let failNextPut = false;
let abortRequestBeforeTransaction = false;
let abortNextReadonly = false;
let holdAbortTerminal = false;
let deliverAbortTerminal = null;
let failNextGet = false;
let failSyncGet = false;
let failSyncPut = false;
let failCreateTransaction = false;
let invalidStateAtAbort = false;
const oldDB = globalThis.indexedDB;
globalThis.indexedDB = {
  open(name, version) {
    assert.equal(name, 'LifeLensContinuingWorld');
    assert.equal(version, 1);
    const db = {
      objectStoreNames: { contains: () => false },
      createObjectStore() {},
      close() {},
      transaction(_store, mode) {
        if (failCreateTransaction && mode === 'readwrite') {
          failCreateTransaction = false;
          throw Error('controlled transaction creation failure');
        }
        const tx = {
          aborted: false,
          abort() {
            this.aborted = true;
            if (holdAbortTerminal) {
              holdAbortTerminal = false;
              deliverAbortTerminal = () => this.onabort?.();
            } else queueMicrotask(() => this.onabort?.());
            if (invalidStateAtAbort) { invalidStateAtAbort = false; throw new DOMException('controlled already settling','InvalidStateError'); }
          },
          objectStore() {
            return {
              get(key) {
                if (failSyncGet) { failSyncGet = false; throw Error('controlled synchronous get failure'); }
                const request = {};
                queueMicrotask(() => {
                  if (failNextGet) {
                    failNextGet = false;
                    request.error = Error('controlled get failure');
                    request.onerror?.();
                    tx.onerror?.({ target: request });
                    tx.abort();
                    return;
                  }
                  request.result = persistent.get(key);
                  request.onsuccess?.();
                  if (mode === 'readonly' && abortNextReadonly) {
                    abortNextReadonly = false;
                    tx.abort();
                  } else if (mode === 'readonly') {
                    tx.oncomplete?.();
                  }
                });
                return request;
              },
              put(record) {
                assert.equal(mode, 'readwrite');
                if (failSyncPut) { failSyncPut = false; throw new DOMException('controlled synchronous quota','QuotaExceededError'); }
                queueMicrotask(() => {
                  if (tx.aborted) return;
                  if (abortRequestBeforeTransaction) {
                    abortRequestBeforeTransaction = false;
                    tx.onerror?.({target:{error:new DOMException('request aborted','AbortError')}});
                    tx.abort();
                    return;
                  }
                  if (failNextPut) {
                    failNextPut = false;
                    tx.error = Error('controlled transaction abort');
                    tx.abort();
                    return;
                  }
                  persistent.set(record.key, record);
                  tx.oncomplete?.();
                });
              },
            };
          },
        };
        return tx;
      },
    };
    const request = { result: db };
    queueMicrotask(() => {
      request.onupgradeneeded?.();
      request.onsuccess?.();
    });
    return request;
  },
};
try {
  const exports = {};
  new Function('exports', 'require', js)(exports, name => {
    throw Error('Persistence must not depend on wall-time simulation: ' + name);
  });
  const { readPersistedWorld, writePersistedWorld, assertCheckpointProgress,
    MAX_CORE_WORLD_MINUTE, assertCoreMinuteAdvanceCapacity } = exports;
  assert.equal(exports.elapsedOfflineMinutes, undefined);
  assert.equal(exports.wallTimeAfterAdvance, undefined);
  assert.equal(await readPersistedWorld(), null);
  abortNextReadonly = true;
  await assert.rejects(readPersistedWorld(), /월드 읽기가 취소됐습니다/,
    'an aborted read must not declare the slot empty');
  const t0 = 1790000000000;
  // Reconnection never interprets the historical saved timestamp as a tick debt.
  const record = {
    key: 'active-world', schemaVersion: 1, worldSeed: '18446744073709551615',
    minute: 338, savedAtWallMs: t0, earthOrigin: null,
    snapshotBase64: 'QUJDREVGR0hJSktMTU5PUA==',
  };
  await writePersistedWorld(record);
  abortNextReadonly = true;
  await assert.rejects(readPersistedWorld(), /월드 읽기가 취소됐습니다/,
    'a successful get is not a completed read transaction');
  assert.deepEqual(await readPersistedWorld(), record,
    'standalone read abort does not change the durable record');
  const revokedSuccessor = { ...record, minute: record.minute + 1, savedAtWallMs: t0 + 1 };
  for (const base of [undefined, record]) {
    for (const activeAtEntry of [false, true]) {
      let checks = 0;
      const lease = { get active() { return ++checks === 1 && activeAtEntry; } };
      await assert.rejects(writePersistedWorld(revokedSuccessor, base, lease), /쓰기 잠금이 해제/);
      assert.equal(checks, activeAtEntry ? 2 : 1);
      assert.deepEqual(await readPersistedWorld(), record);
    }
  }
  await writePersistedWorld(revokedSuccessor, undefined, { active: true });
  assert.deepEqual(await readPersistedWorld(), revokedSuccessor);
  persistent.clear(); // Reset this additional fixture before existing cases.
  console.log('PASS readonly commit boundary: abort after empty or populated get rejects; retry preserves the record');
  // Reproduce the real Chromium ordering: IDB error, then a delayed
  // transaction abort event. A pending writer must not settle prematurely.
  await writePersistedWorld(record);
  const next = { ...record, minute: record.minute + 1, savedAtWallMs: t0 + 1 };
  for (const [label, setup, expectedBase, reason] of [
    ['request error', () => { abortRequestBeforeTransaction = true; }, undefined, /월드 저장에 실패했습니다/],
    ['get error', () => { failNextGet = true; }, undefined, /controlled get failure/],
    ['synchronous get error', () => { failSyncGet = true; }, undefined, /controlled synchronous get failure/],
    ['synchronous put error', () => { failSyncPut = true; }, undefined, {name:'QuotaExceededError',message:'controlled synchronous quota'}],
    ['explicit native abort', () => { failNextPut = true; }, undefined, /controlled transaction abort/],
    ['already settling abort', () => { failSyncPut = true; invalidStateAtAbort = true; }, undefined, {name:'QuotaExceededError',message:'controlled synchronous quota'}],
    ['predecessor conflict', () => {}, { ...record, minute: record.minute - 1 }, /원래 월드 저장본이 달라져/],
  ]) {
    holdAbortTerminal = true;
    deliverAbortTerminal = null;
    setup();
    let settled = false;
    const pending = writePersistedWorld(next, expectedBase);
    pending.then(() => { settled = true; }, () => { settled = true; });
    const rejection = assert.rejects(pending, reason);
    for (let i = 0; i < 20 && !deliverAbortTerminal; ++i)
      await new Promise(resolve => setImmediate(resolve));
    assert.equal(typeof deliverAbortTerminal, 'function', label);
    await new Promise(resolve => setImmediate(resolve));
    const terminalWasPending = !settled;
    deliverAbortTerminal();
    await rejection;
    assert(terminalWasPending, label + ': writer settled before native transaction abort');
    assert.deepEqual(await readPersistedWorld(), record);
  }
  failCreateTransaction = true;
  await assert.rejects(writePersistedWorld(next), /controlled transaction creation failure/);
  assert.deepEqual(await readPersistedWorld(), record);
  // Positive control: after the actual abort has settled, retry commits.
  await writePersistedWorld(next);
  assert.deepEqual(await readPersistedWorld(), next);
  persistent.clear();
  console.log('PASS ordinary commit: request/get/conflict/quota/explicit abort settle only at terminal; creation failure and retry preserve semantics');

  for(const malformedPadding of ['AAAAAAAAAAAAAB==','AAAAAAAAAAAAAAB=']){
    assert.throws(()=>assertCheckpointProgress(null,{
      ...record,snapshotBase64:malformedPadding,
    }),/유효하지 않은/,
    'noncanonical unused Base64 bits may not be persisted as Core bytes');
  }
  // Check both legal padded endings against the canonical byte encoding, not
  // just one example of unused bits. The entire prefix is checked as well.
  for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=!\u00e9\n') {
    for (const text of ['A'.repeat(13)+c+'==', 'A'.repeat(14)+c+'=', 'A'.repeat(13)+'='+c+'A']) {
      const check = () => assertCheckpointProgress(null,{...record,snapshotBase64:text});
      if (Buffer.from(text,'base64').toString('base64') === text) assert.doesNotThrow(check);
      else assert.throws(check,/유효하지 않은/);
    }
  }
  assert.equal(MAX_CORE_WORLD_MINUTE, 2147483647,
    'the durable minute must match the authoritative signed Core field');
  assert.doesNotThrow(() => assertCoreMinuteAdvanceCapacity(0, 0));
  assert.doesNotThrow(() => assertCoreMinuteAdvanceCapacity(
    MAX_CORE_WORLD_MINUTE - 1440, 1440
  ), 'exact maximum Core minute remains allowed');
  for (const [minute, advance] of [
    [MAX_CORE_WORLD_MINUTE, 1],
    [MAX_CORE_WORLD_MINUTE - 100, 1440],
    [MAX_CORE_WORLD_MINUTE + 1, 0],
    [-1, 1440],
    [100, -1],
    [100, 0.5],
    [Number.NaN, 1],
    [100, Number.POSITIVE_INFINITY],
    [100, Number.MAX_SAFE_INTEGER],
  ]) {
    assert.throws(() => assertCoreMinuteAdvanceCapacity(minute, advance),
      /Core 월드 시간/, 'native Core time overflow must fail BEFORE replay');
  }

  assert.doesNotThrow(() => assertCheckpointProgress(null, {
    ...record, minute: MAX_CORE_WORLD_MINUTE,
  }));
  for (const minute of [MAX_CORE_WORLD_MINUTE + 1, Number.MAX_SAFE_INTEGER,
    Number.POSITIVE_INFINITY, 1.5, -1]) {
    const forged = { ...record, minute };
    assert.throws(() => assertCheckpointProgress(null, forged),
      /유효하지 않은/, 'an empty save cannot authorize forged Core time');
    await assert.rejects(writePersistedWorld(forged),
      /유효하지 않은/, 'oversized/fractional time cannot become a checkpoint');
  }
  assert.throws(() => assertCheckpointProgress(null, {
    ...record, snapshotBase64: '!!!!',
  }), /유효하지 않은/, 'direct comparison must validate incoming Core bytes');

  for (const invalidSeed of [
    '0', '00', '00042', '', '-1', '1.0', 'abc', '18446744073709551616',
    '999999999999999999999999999999999',
  ]) {
    await assert.rejects(writePersistedWorld({
      ...record, worldSeed: invalidSeed,
    }), /유효하지 않은/, `invalid unsigned Core WorldSeed ${invalidSeed}`);
  }
  for (const earthOrigin of [
    { latitudeDeg: 91, longitudeDeg: 0 },
    { latitudeDeg: -91, longitudeDeg: 0 },
    { latitudeDeg: 0, longitudeDeg: 181 },
    { latitudeDeg: 0, longitudeDeg: -181 },
    { latitudeDeg: Number.NaN, longitudeDeg: 20 },
    { latitudeDeg: 0, longitudeDeg: Number.POSITIVE_INFINITY },
  ]) {
    await assert.rejects(writePersistedWorld({ ...record, earthOrigin }),
      /유효하지 않은/, 'outside Earth coordinates cannot enter a Core save');
  }
  const validEdgeOrigin = { latitudeDeg: -90, longitudeDeg: 180 };
  assert.doesNotThrow(() => assertCheckpointProgress(null, {
    ...record, earthOrigin: validEdgeOrigin,
  }));
  for (const snapshotBase64 of [
    '!!!!!!!!!!!!!!!!!!!!', 'QUJDREVGR0hJSktMTU5PUA=',
    'QUJDREVGR0hJSktMTU5PUA\n=', 'QUJDREVGR0hJSktMTU5PUA=!',
  ]) {
    await assert.rejects(writePersistedWorld({ ...record, snapshotBase64 }),
      /유효하지 않은/, 'malformed base64 cannot become authoritative Core bytes');
  }
  // Validation is independent of the snapshot codec. Exercise the failing
  // encoded length without committing a multi-megabyte binary fixture.
  const validationPrefix = 'A+/z'.repeat(1_334_150);
  const large = { ...record, snapshotBase64: validationPrefix + 'AQ==' };
  assert.equal(large.snapshotBase64.length, 5_336_604);
  await writePersistedWorld(large);
  assert.deepEqual(await readPersistedWorld(), large,
    'valid multi-megabyte Base64 can be committed and read');
  for (const malformedTail of ['AB==', 'AAB=', 'A===', 'AQ=\n', 'AA-_']) {
    await assert.rejects(writePersistedWorld({
      ...large, minute: large.minute + 1, savedAtWallMs: t0 + 1,
      snapshotBase64: validationPrefix + malformedTail,
    }), /유효하지 않은/);
  }
  const earlyPadding = 'AQ==' + large.snapshotBase64.slice(4);
  await assert.rejects(writePersistedWorld({
    ...large, minute: large.minute + 1, savedAtWallMs: t0 + 1,
    snapshotBase64: earlyPadding,
  }), /유효하지 않은/);
  assert.deepEqual(await readPersistedWorld(), large,
    'invalid large checkpoints never replace durable bytes');
  persistent.clear();

  await writePersistedWorld(record);
  assert.deepEqual(await readPersistedWorld(), record);
  const later = { ...record, minute: 1778,
    savedAtWallMs: t0 + 120000 };
  await writePersistedWorld(later);
  assert.deepEqual(await readPersistedWorld(), later,
    'newer Core snapshot must atomically supersede the older checkpoint');
  // Competing tabs cannot silently claim different Core truth for the very
  // same minute and wall timestamp. Exact repeats are harmless.
  await writePersistedWorld({ ...later });
  const divergentBytes = {
    ...later, snapshotBase64: 'RkFLRS1DT1JFLVNOQVBTSE9ULURBVEE=',
  };
  await assert.rejects(writePersistedWorld(divergentBytes), /충돌/);
  await assert.rejects(writePersistedWorld({
    ...later, earthOrigin: { latitudeDeg: 10, longitudeDeg: 20 },
  }), /충돌/);
  assert.deepEqual(await readPersistedWorld(), later,
    'rejected same-instant divergent snapshot must preserve prior Core truth');
  // Two browser tabs may capture the same seed at different minutes. An
  // earlier write must never roll back a durable later Core checkpoint.
  const staleMinute = { ...later, minute: later.minute - 1,
    savedAtWallMs: later.savedAtWallMs + 1000 };
  const staleWall = { ...later, minute: later.minute + 1,
    savedAtWallMs: later.savedAtWallMs - 1000 };
  assert.throws(() => assertCheckpointProgress(later, staleMinute), /더 오래된/);
  assert.throws(() => assertCheckpointProgress(later, staleWall), /더 오래된/);
  await assert.rejects(writePersistedWorld(staleMinute), /더 오래된/);
  await assert.rejects(writePersistedWorld(staleWall), /더 오래된/);
  assert.deepEqual(await readPersistedWorld(), later,
    'stale same-seed transactions must preserve the newest Core save');
  const newer = { ...later, minute: later.minute + 1,
    savedAtWallMs: later.savedAtWallMs + 1000 };
  await writePersistedWorld(newer);
  assert.deepEqual(await readPersistedWorld(), newer);
  // A later timestamp cannot disguise the very same world's Earth-origin
  // mutation. A new origin belongs to an explicitly new game.
  await assert.rejects(writePersistedWorld({
    ...newer, minute: newer.minute + 1,
    savedAtWallMs: newer.savedAtWallMs + 1000,
    earthOrigin: { latitudeDeg: 10, longitudeDeg: 20 },
  }), /충돌/);
  assert.deepEqual(await readPersistedWorld(), newer);
  // An explicitly different WorldSeed is a new game; leases and multi-tab
  // authority will be handled separately, not faked by this monotonic check.
  assert.doesNotThrow(() => assertCheckpointProgress(newer,
    { ...newer, worldSeed: '44', minute: 0 }));

  await assert.rejects(writePersistedWorld({ ...later, minute: -1 }), /유효하지 않은/);
  persistent.set('active-world', {
    ...later, worldSeed: '18446744073709551616',
  });
  await assert.rejects(readPersistedWorld(), /손상/);
  await assert.rejects(writePersistedWorld({
    ...later, minute: later.minute + 1,
    savedAtWallMs: later.savedAtWallMs + 1000,
  }), /손상/, 'do not overwrite corrupt WorldSeed with a fresh receipt');
  persistent.set('active-world', { ...later, snapshotBase64: '!!!!!!!!!!!!!!!!!' });
  await assert.rejects(readPersistedWorld(), /손상/);
  persistent.set('active-world', { ...later, snapshotBase64: '' });
  await assert.rejects(readPersistedWorld(), /손상/);
  assert.equal(persistent.get('active-world').minute, 1778,
    'corrupt checkpoint cannot be silently overwritten by reading');
  persistent.set('active-world',record);
  const recoveryNext={...record,minute:record.minute+10,savedAtWallMs:t0+1000};
  abortRequestBeforeTransaction=true;
  await assert.rejects(exports.promoteOrdinaryExitCheckpoint(recoveryNext,record,{active:true}), error =>
    error instanceof exports.OrdinaryExitPromotionFailure && error.canRetryExactly && !error.conflict,
    'an aborted request before transaction.error exists must keep exact retry provenance');
  assert.deepEqual(await readPersistedWorld(),record);
  const sameMetadataDifferentBytes={...record,snapshotBase64:'AAAAAAAAAAAAAAAA'};
  persistent.set('active-world',sameMetadataDifferentBytes);
  await assert.rejects(writePersistedWorld(recoveryNext,record),/원래 월드 저장본이 달라져/,
    'exact-base check reads bytes within the promotion transaction');
  assert.deepEqual(await readPersistedWorld(),sameMetadataDifferentBytes);
  persistent.set('active-world',record);
  await assert.rejects(writePersistedWorld({...recoveryNext,worldSeed:'42'},record),/원래 월드 저장본이 달라져/,
    'recovery is never new-world replacement');
  await writePersistedWorld(recoveryNext,record);
  assert.deepEqual(await readPersistedWorld(),recoveryNext);
  const { stageTabExitCheckpoint, readTabExitCheckpoint, clearTabExitCheckpoint } = exports;
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis,'sessionStorage');
  const temporary=new Map();
  let blocked=false;
  Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{
    getItem:key=>temporary.get(key)??null,
    setItem(key,value){ if(blocked)throw Error('quota'); temporary.set(key,value); },
    removeItem:key=>temporary.delete(key),
  }});
  try {
    const forward={...record,minute:record.minute+18,savedAtWallMs:t0+8000};
    assert.equal(stageTabExitCheckpoint(forward,null),false,'no authority without a durable baseline');
    assert.equal(stageTabExitCheckpoint({...forward,worldSeed:'42'},record),false,'different world');
    assert.equal(stageTabExitCheckpoint({...forward,minute:record.minute},record),false,'do not stage same minute');
    assert.equal(stageTabExitCheckpoint({...forward,savedAtWallMs:t0},record),false,'uncertain ordering');
    assert.equal(stageTabExitCheckpoint({...forward,earthOrigin:{latitudeDeg:10,longitudeDeg:20}},record),false,'different origin');
    assert.equal(stageTabExitCheckpoint({...forward,snapshotBase64:'A'.repeat(1024*1024+4)},record),false,'bounded exit work');
    blocked=true;
    assert.equal(stageTabExitCheckpoint(forward,record),false,'blocked storage preserves conventional save fallback');
    blocked=false;
    assert.equal(stageTabExitCheckpoint(forward,record),true);
    assert.deepEqual(readTabExitCheckpoint(record),forward);
    assert.equal(readTabExitCheckpoint({...record,minute:record.minute+1}),null,'later durable base wins');
    assert.equal(readTabExitCheckpoint({...record,savedAtWallMs:t0+2}),null,'stale handoff cannot replace a newer writer');
    assert.equal(readTabExitCheckpoint({...record,worldSeed:'42'}),null,'explicit new world wins');
    const [key]=temporary.keys();
    const pristine=temporary.get(key);
    let tampered=JSON.parse(pristine);
    tampered.record.snapshotBase64='garbage';
    temporary.set(key,JSON.stringify(tampered));
    assert.equal(readTabExitCheckpoint(record),null,'malformed optional recovery is ignored');
    tampered=JSON.parse(pristine);
    tampered.record.earthOrigin={latitudeDeg:12,longitudeDeg:34};
    temporary.set(key,JSON.stringify(tampered));
    assert.equal(readTabExitCheckpoint(record),null,'valid syntax cannot change world geography');
    temporary.set(key,pristine);
    clearTabExitCheckpoint();
    assert.equal(readTabExitCheckpoint(record),null,'recovery slot consumed once');
    console.log('PASS bounded same-tab recovery rejects stale, wrong-world, corrupt, quota and replay cases');

    // This test exercises the persistence transaction and header likeness.
    // Real Core-produced full snapshots and navigation are checked separately.
    function withCoreHeader(existing, minute, wall, mark = 1, format = 8) {
      const bytes = Buffer.alloc(32);
      bytes.write('LLSNAP01');
      bytes.writeUInt32LE(format,8);
      bytes.writeInt32LE(minute,16);
      bytes.writeBigUInt64LE(BigInt(existing.worldSeed),20);
      bytes.writeUInt32LE(mark,28);
      return { ...existing, minute, savedAtWallMs: wall, snapshotBase64: bytes.toString('base64') };
    }
    const committedRequest = withCoreHeader(record,2000,t0+5000);
    await writePersistedWorld(committedRequest);
    const backwardClock = withCoreHeader(record,2001,t0-5000);
    const otherDocument = {};
    new Function('exports','require',js)(otherDocument, () => assert.fail('standalone storage wrapper'));
    assert.deepEqual(await otherDocument.readPersistedWorld(),committedRequest);
    await assert.rejects(otherDocument.writePersistedWorld(backwardClock),/더 오래된/);
    await assert.rejects(writePersistedWorld(backwardClock,committedRequest),/더 오래된/,
      'the ordinary same-document correction is not applied by the recovery CAS');
    // Both recovery CAS and normal clock repair inspect the current record
    // inside the transaction. Preserve corruption without establishing a new
    // commit anchor, even when the predecessor metadata and header match.
    const corruptPredecessor = { ...committedRequest,
      snapshotBase64: committedRequest.snapshotBase64.slice(0,-4)+'!AAA' };
    persistent.set('active-world',corruptPredecessor);
    const forwardClock = { ...backwardClock, savedAtWallMs: committedRequest.savedAtWallMs+1 };
    await assert.rejects(writePersistedWorld(forwardClock,committedRequest),/원래 월드 저장본이 달라져/);
    await assert.rejects(writePersistedWorld(backwardClock),/기존 월드 기록이 손상/);
    assert.deepEqual(persistent.get('active-world'),corruptPredecessor,
      'neither failed transaction rewrites the corrupt predecessor');
    persistent.set('active-world',committedRequest);

    // Equality of a frozen payload is only a shortcut for its alphabet; it
    // does not authorize corrupt metadata, a changed final quartet or another writer.
    const pausedRepeat = {...committedRequest, savedAtWallMs:committedRequest.savedAtWallMs+1};
    const otherOrigin = {...committedRequest, earthOrigin:{latitudeDeg:182,longitudeDeg:0}};
    for (const badBase of [corruptPredecessor,otherOrigin]) {
      persistent.set('active-world',badBase);
      await assert.rejects(writePersistedWorld(pausedRepeat),/기존 월드 기록이 손상/);
      await assert.rejects(writePersistedWorld(pausedRepeat,committedRequest),/원래 월드 저장본이 달라져/);
      assert.deepEqual(persistent.get('active-world'),badBase);
    }
    persistent.set('active-world',committedRequest);
    const mutableIncoming = { ...forwardClock };
    const pendingWrite = writePersistedWorld(mutableIncoming,committedRequest);
    // The synchronous precheck has run, but IndexedDB open has not completed.
    mutableIncoming.snapshotBase64 = corruptPredecessor.snapshotBase64;
    await assert.rejects(pendingWrite,/유효하지 않은 Core 체크포인트 비교/);
    assert.deepEqual(await readPersistedWorld(),committedRequest,
      'an incoming mutation after the initial check cannot reach put');

    const mutableMetadata = { ...forwardClock };
    const pendingMetadata = writePersistedWorld(mutableMetadata, committedRequest);
    // Unchanged canonical bytes do not authorize invalid metadata during the await.
    mutableMetadata.minute = -1;
    await assert.rejects(pendingMetadata,/유효하지 않은 Core 체크포인트 비교/);
    assert.deepEqual(await readPersistedWorld(),committedRequest,
      'reusing the same canonical bytes must still revalidate mutable metadata');

    const otherBytes = withCoreHeader(committedRequest,2000,t0+5000,77);
    persistent.set('active-world',otherBytes);
    assert.equal(stageTabExitCheckpoint(backwardClock,otherBytes),false);
    await assert.rejects(writePersistedWorld(backwardClock),/더 오래된/);
    assert.deepEqual(await readPersistedWorld(),otherBytes);
    persistent.set('active-world',committedRequest);
    await assert.rejects(writePersistedWorld({ ...backwardClock, minute: 2008 }),/더 오래된/);
    await assert.rejects(writePersistedWorld(withCoreHeader(record,1999,t0-5000)),/더 오래된/);
    await assert.rejects(writePersistedWorld(withCoreHeader(record,2000,t0-5000,88)),/더 오래된/);

    await writePersistedWorld(backwardClock);
    const normalized = { ...backwardClock, savedAtWallMs: committedRequest.savedAtWallMs+1 };
    assert.deepEqual(await readPersistedWorld(),normalized);
    assert.equal(backwardClock.savedAtWallMs,t0-5000,'caller retains the original observed wall clock');
    const exactRepeat = { ...backwardClock, savedAtWallMs: t0-7000 };
    await writePersistedWorld(exactRepeat);
    assert.deepEqual(await readPersistedWorld(),normalized,
      'pre-navigation same-byte repeat does not invent a later checkpoint');
    const optionalExit = withCoreHeader(record,2002,t0-7000,2);
    assert.equal(stageTabExitCheckpoint(optionalExit,exactRepeat),true);
    assert.deepEqual(readTabExitCheckpoint(normalized),{
      ...optionalExit,savedAtWallMs:normalized.savedAtWallMs+1,
    });
    assert.deepEqual(await readPersistedWorld(),normalized,
      'same-tab staging cannot write the durable IndexedDB predecessor');
    // A backward calendar may require exact predecessor validation, but an
    // oversized incoming handoff is never eligible, regardless of its base.
    let predecessorByteReads = 0;
    const observedBase = { ...normalized, get snapshotBase64() {
      predecessorByteReads++; return normalized.snapshotBase64;
    } };
    const padded = Buffer.alloc(786435);
    Buffer.from(optionalExit.snapshotBase64,'base64').copy(padded);
    const overLimit = { ...optionalExit, snapshotBase64:padded.toString('base64') };
    const handoffBefore = temporary.get('lifelens-exit-checkpoint-v1');
    assert.equal(overLimit.snapshotBase64.length,1024*1024+4);
    assert.equal(stageTabExitCheckpoint(overLimit,observedBase),false);
    assert.equal(predecessorByteReads,0,'impossible handoff must not scan predecessor bytes');
    assert.equal(temporary.get('lifelens-exit-checkpoint-v1'),handoffBefore);
    const atLimit = { ...optionalExit, snapshotBase64:padded.subarray(0,786432).toString('base64') };
    assert.equal(stageTabExitCheckpoint(atLimit,normalized),true,'inclusive existing 1 MiB limit is unchanged');
    assert.equal(readTabExitCheckpoint(normalized).snapshotBase64,atLimit.snapshotBase64);
    assert.equal(stageTabExitCheckpoint(optionalExit,exactRepeat),true);
    const changedOptionalBase = withCoreHeader(normalized,2001,normalized.savedAtWallMs,98);
    assert.equal(readTabExitCheckpoint(changedOptionalBase),null,
      'clock-corrected v8 handoff requires exact predecessor bytes in the receiving document');
    const exitNext = withCoreHeader(record,2002,t0-7000,2,9);
    assert.equal(stageTabExitCheckpoint(exitNext,exactRepeat),true);
    const canonicalExit = { ...exitNext, savedAtWallMs: normalized.savedAtWallMs+1 };
    assert.deepEqual(readTabExitCheckpoint(normalized),canonicalExit);
    assert.equal(readTabExitCheckpoint({ ...normalized,snapshotBase64:otherBytes.snapshotBase64 }),null);
    await writePersistedWorld(canonicalExit,normalized);
    assert.deepEqual(await readPersistedWorld(),canonicalExit);

    const uncommitted = withCoreHeader(record,2003,t0-8000);
    failNextPut = true;
    await assert.rejects(writePersistedWorld(uncommitted),/controlled transaction abort/);
    assert.deepEqual(await readPersistedWorld(),canonicalExit);
    const changedOutside = { ...uncommitted,savedAtWallMs:canonicalExit.savedAtWallMs+1 };
    persistent.set('active-world',changedOutside);
    await assert.rejects(writePersistedWorld(withCoreHeader(record,2004,t0-10000)),/더 오래된/,
      'an aborted transaction cannot establish the author anchor even when another writer publishes its bytes');
    assert.deepEqual(await readPersistedWorld(),changedOutside);
    console.log('PASS exact committed-document clock correction, stale and abort isolation');

    // A fresh document has no commit anchor, even after a successful read.
    const reopened = {};
    new Function('exports','require',js)(reopened, () => assert.fail('standalone storage wrapper'));
    const predecessor = await reopened.readPersistedWorld();
    const successor = withCoreHeader(record,2005,t0-12000,105);
    const heldLease = { active:true, release() { this.active = false; } };
    const restoredWriter = { lease: heldLease, restoredPredecessor: predecessor };
    assert.equal(reopened.stageTabExitCheckpoint(successor,predecessor),false,
      'merely reading a checkpoint does not authorize a monotonic exit key');
    assert.equal(reopened.stageTabExitCheckpoint(successor,predecessor,{ ...restoredWriter,
      lease: {active:false} }),false,'revoked writer cannot stage first restored exit');
    const unrelated = withCoreHeader(predecessor,predecessor.minute,predecessor.savedAtWallMs,77);
    assert.equal(reopened.stageTabExitCheckpoint(successor,predecessor,{
      ...restoredWriter, restoredPredecessor:unrelated }),false,'same metadata but different restored bytes');
    assert.equal(reopened.stageTabExitCheckpoint(successor,predecessor,restoredWriter),true,
      'active restored writer stages its first true successor even if the wall clock rolled back');
    assert.deepEqual(reopened.readTabExitCheckpoint(predecessor),{
      ...successor,savedAtWallMs:predecessor.savedAtWallMs+1,
    });
    assert.equal(reopened.readTabExitCheckpoint(unrelated),null,'promotion must bind complete original bytes');
    assert.deepEqual(await reopened.readPersistedWorld(),predecessor,'staging is not a durable write');
    reopened.clearTabExitCheckpoint();
    await assert.rejects(reopened.writePersistedWorld(successor),/더 오래된/);
    await assert.rejects(reopened.writeRestoredCheckpointAfterClockRollback(
      successor,predecessor,{ ...heldLease,active:false }),/쓰기 잠금이 해제/);
    let reads = 0;
    await assert.rejects(reopened.writeRestoredCheckpointAfterClockRollback(
      successor,predecessor,{ ...heldLease,get active() { return ++reads === 1; } }),/쓰기 잠금이 해제/);
    assert.deepEqual(await reopened.readPersistedWorld(),predecessor);
    for (const invalid of [
      { ...successor,minute:2006 },
      withCoreHeader(record,2002,t0-12000,107),
      withCoreHeader(record,2003,t0-12000,107),
      withCoreHeader({ ...record,worldSeed:'42' },2005,t0-12000),
      { ...successor,earthOrigin:{latitudeDeg:1,longitudeDeg:2} },
    ]) {
      await assert.rejects(reopened.writeRestoredCheckpointAfterClockRollback(invalid,predecessor,heldLease));
      assert.deepEqual(await reopened.readPersistedWorld(),predecessor);
    }
    const competing = withCoreHeader(predecessor,predecessor.minute,predecessor.savedAtWallMs,108);
    persistent.set('active-world',competing);
    await assert.rejects(reopened.writeRestoredCheckpointAfterClockRollback(successor,predecessor,heldLease),/정확한 후속/);
    assert.deepEqual(await reopened.readPersistedWorld(),competing,
      'even a newly acquired lease cannot use a previously restored stale predecessor');
    persistent.set('active-world',predecessor);
    failNextPut = true;
    await assert.rejects(reopened.writeRestoredCheckpointAfterClockRollback(successor,predecessor,heldLease),
      /controlled transaction abort/);
    assert.deepEqual(await reopened.readPersistedWorld(),predecessor);
    await assert.rejects(reopened.writePersistedWorld(successor),/더 오래된/,
      'aborted restore-based write does not establish ordinary authority');
    await reopened.writeRestoredCheckpointAfterClockRollback(successor,predecessor,heldLease);
    const canonical = { ...successor,savedAtWallMs:predecessor.savedAtWallMs+1 };
    assert.deepEqual(await reopened.readPersistedWorld(),canonical);
    const retry = withCoreHeader(canonical,canonical.minute,t0-13000,105);
    await reopened.writeRestoredCheckpointAfterClockRollback(retry,canonical,heldLease);
    assert.deepEqual(await reopened.readPersistedWorld(),canonical);
    const continued = withCoreHeader(canonical,2006,t0-14000,106);
    await reopened.writePersistedWorld(continued);
    assert.deepEqual(await reopened.readPersistedWorld(),{
      ...continued,savedAtWallMs:canonical.savedAtWallMs+1,
    });
    console.log('PASS fresh-document restored predecessor CAS, active Web Lock boundary and abort isolation');

    const previousTimeline = await reopened.readPersistedWorld();
    const detachedReplay = withCoreHeader(previousTimeline, 480, t0, 109);
    const operation = new AbortController();
    const observedLease = { ...heldLease, lost: new Promise(() => {}) };
    await assert.rejects(reopened.writePreparedSameSeedReplay(
      detachedReplay, previousTimeline, heldLease, operation.signal), /쓰기 권한/);
    const mismatchedBody = withCoreHeader(previousTimeline, previousTimeline.minute,
      previousTimeline.savedAtWallMs, 110);
    await assert.rejects(reopened.writePreparedSameSeedReplay(
      detachedReplay, mismatchedBody, observedLease, operation.signal), /저장이 달라져/);
    failNextPut = true;
    await assert.rejects(reopened.writePreparedSameSeedReplay(
      detachedReplay, previousTimeline, observedLease, operation.signal), /controlled transaction abort/);
    assert.deepEqual(await reopened.readPersistedWorld(), previousTimeline);
    // 'continued' is this document's original request with a backward wall
    // clock, not a new read of the canonical durable row.
    const acceptedReplay = await reopened.writePreparedSameSeedReplay(
      detachedReplay, continued, observedLease, operation.signal);
    assert.deepEqual(acceptedReplay, { ...detachedReplay, savedAtWallMs: previousTimeline.savedAtWallMs+1 });
    await assert.rejects(reopened.writePersistedWorld(previousTimeline), /더 오래된/,
      'replay must not repair the wall clock on an older timeline');
    assert.deepEqual(await reopened.readPersistedWorld(), acceptedReplay);
    console.log('PASS explicit replay requires a loss-aware owner and exact predecessor; aborted replay preserves the prior timeline');
    const oldGenesis = acceptedReplay;
    const candidateGenesis = withCoreHeader({ ...oldGenesis, worldSeed: '4242001' }, 480, t0, 125);
    const thirdGenesis = withCoreHeader(oldGenesis, oldGenesis.minute, oldGenesis.savedAtWallMs, 126);
    for (const notFresh of [acceptedReplay, withCoreHeader(candidateGenesis,481,t0,125),
      withCoreHeader(candidateGenesis,480,t0,125,9)]) {
      await assert.rejects(reopened.writePreparedExplicitNewWorld(
        notFresh, oldGenesis, observedLease, operation.signal), /새 월드와 기존 저장본/);
    }
    await assert.rejects(reopened.writePreparedSameSeedReplay(
      candidateGenesis, oldGenesis, observedLease, operation.signal), /같은 시드/);
    await assert.rejects(reopened.writePreparedExplicitNewWorld(
      candidateGenesis, oldGenesis, heldLease, operation.signal), /쓰기 권한/);
    persistent.set('active-world',thirdGenesis);
    await assert.rejects(reopened.writePreparedExplicitNewWorld(
      candidateGenesis, oldGenesis, observedLease, operation.signal), /기존 월드 저장이 달라져/);
    assert.deepEqual(await reopened.readPersistedWorld(), thirdGenesis);
    persistent.set('active-world',oldGenesis);
    failNextPut = true;
    await assert.rejects(reopened.writePreparedExplicitNewWorld(
      candidateGenesis, oldGenesis, observedLease, operation.signal), /controlled transaction abort/);
    assert.deepEqual(await reopened.readPersistedWorld(), oldGenesis);
    const cancelled = new AbortController();
    cancelled.abort();
    await assert.rejects(reopened.writePreparedExplicitNewWorld(
      candidateGenesis, oldGenesis, observedLease, cancelled.signal), /쓰기 권한/);
    assert.deepEqual(await reopened.readPersistedWorld(), oldGenesis);
    const acceptedGenesis = await reopened.writePreparedExplicitNewWorld(
      candidateGenesis, oldGenesis, observedLease, operation.signal);
    assert.deepEqual(acceptedGenesis, { ...candidateGenesis, savedAtWallMs:oldGenesis.savedAtWallMs+1 });
    assert.deepEqual(await reopened.readPersistedWorld(), acceptedGenesis);
    const earthGenesis = { ...withCoreHeader({ ...acceptedGenesis, worldSeed:'777' },480,t0,127),
      earthOrigin:{latitudeDeg:40.4,longitudeDeg:-3.7} };
    const earthCommit = await reopened.writePreparedExplicitNewWorld(
      earthGenesis, acceptedGenesis, observedLease, operation.signal);
    assert.deepEqual(earthCommit.earthOrigin, earthGenesis.earthOrigin);
    assert.deepEqual(await reopened.readPersistedWorld(), earthCommit);
    console.log('PASS explicit Genesis uses the strict loss-aware exact predecessor transaction without relaxing replay, abort or v9');


  } finally {
    if(originalStorage)Object.defineProperty(globalThis,'sessionStorage',originalStorage);
    else delete globalThis.sessionStorage;
  }
  console.log('PASS paused-world persistence and corruption rejection');
} finally {
  if (oldDB === undefined) delete globalThis.indexedDB;
  else globalThis.indexedDB = oldDB;
}

// Run the actual observer save driver against controlled write ordering.
{
  const observer = readFileSync(resolve(import.meta.dirname, '../../src/observer-engine.ts'), 'utf8');
  const begin = observer.indexOf('  let storageBanner:');
  const end = observer.indexOf('  async function navigateAfterViewCheckpoint',begin);
  assert(begin>=0 && end>begin);
  const scope = [
    'const {canvas,document,observerStore,ownedCore,worldSession,writePersistedWorld} = fx;',
    'const stopped=false, authoritativeWorldReady=true, activeEarthOrigin=null;',
    'let firstRestoredPredecessor=null, lastDurableCheckpoint=null, pendingSaves=Promise.resolve();',
    'const stageTabExitCheckpoint=()=>assertNever(), writeRestoredCheckpointAfterClockRollback=()=>assertNever();',
    "function assertNever(){throw Error('unexpected save route');}",
    observer.slice(begin,end),
    'worldWriterLease={active:true,release(){}}; return {saveCheckpoint,storageStatus,reset:()=>{storageWorld+=1;}};',
  ].join('\n');
  const loadStatus = new Function('fx', ts.transpileModule(scope,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText);
  function fixture() {
    const writes=[];
    const notices=[];
    let node=null, seed='123', captureFails=false;
    const api=loadStatus({
      document:{createElement:()=>({textContent:'',setAttribute(){},remove(){node=null;}})},
      canvas:{parentElement:{appendChild(element){node=element;}}},
      observerStore:{setWorldStorageNotice(message){notices.push(message);}},
      ownedCore:{worldOverview:()=>({worldSeed:seed,minute:20})},
      worldSession:{saveWorld(){if(captureFails)throw Error('capture fault');return 'snapshot';}},
      writePersistedWorld:()=>new Promise((resolve,reject)=>writes.push({resolve,reject})),
    });
    return {
      api,
      notices:()=>notices.slice(),
      banner() {
        const message=node?.textContent??null;
        assert.equal(notices.at(-1)??null,message,'mobile notice must mirror the accepted banner');
        return message;
      },
      setSeed:v=>{seed=v;}, failCapture:()=>{captureFails=true;}, recoverCapture:()=>{captureFails=false;},
      async next() {
        const result=api.saveCheckpoint(5000);
        for(let i=0;i<4&&!writes.length;i++) await Promise.resolve();
        const pending=writes.shift();
        assert(pending,'transaction must be pending');
        return {result,...pending};
      },
    };
  }
  const quota=fixture();
  const blocked=await quota.next();
  blocked.reject(new DOMException('', 'QuotaExceededError'));
  assert.equal(await blocked.result,false);
  assert.equal(quota.banner(),'월드 저장 실패: 저장 공간이 부족합니다.');
  const afterQuota=await quota.next();
  assert.equal(quota.banner(),'월드 저장 실패: 저장 공간이 부족합니다.',
    'restored space alone does not clear a failed save');
  afterQuota.resolve();
  assert.equal(await afterQuota.result,true);
  assert.equal(quota.banner(),null);
  assert.deepEqual(quota.notices(), ['월드 저장 실패: 저장 공간이 부족합니다.', null]);

  const aborted=fixture();
  const cancelled=await aborted.next();
  cancelled.reject(Error('월드 저장이 취소됐습니다.'));
  assert.equal(await cancelled.result,false);
  assert.equal(aborted.banner(),'월드 저장 실패: 저장이 취소됐습니다.');

  const same=fixture();
  const failed=await same.next(); failed.reject(Error('actual write failure'));
  assert.equal(await failed.result,false);
  assert.equal(same.banner(),'월드 저장 실패: Error: actual write failure');
  const retry=await same.next();
  assert.match(same.banner(),/actual write failure/,'enqueueing a retry is not durability');
  retry.resolve();
  assert.equal(await retry.result,true);
  assert.equal(same.banner(),null,'only the matching durable commit clears the error');

  const different=fixture();
  const oldWorld=await different.next(); oldWorld.reject(Error('earlier world'));
  await oldWorld.result;
  different.setSeed('456');
  const another=await different.next(); another.resolve();
  await another.result;
  assert.match(different.banner(),/earlier world/,'different world does not clear the error');

  for(const oldFailure of [true,false]) {
    const race=fixture();
    const old=await race.next();
    race.failCapture();
    assert.equal(await race.api.saveCheckpoint(5000),false);
    if(oldFailure) old.reject(Error('older asynchronous error'));
    else old.resolve();
    assert.equal(await old.result,!oldFailure);
    assert.match(race.banner(),/capture fault/,'old write cannot displace a newer warning');
    assert.equal(race.notices().length, 1, 'stale result cannot publish or clear a mobile notice');
  }
  const captureRecovery=fixture();
  const completed=await captureRecovery.next(); completed.resolve();
  assert.equal(await completed.result,true);
  captureRecovery.failCapture();
  assert.equal(await captureRecovery.api.saveCheckpoint(6000),false);
  assert.match(captureRecovery.banner(),/capture fault/);
  captureRecovery.recoverCapture();
  const healthy=await captureRecovery.next();
  assert.match(captureRecovery.banner(),/capture fault/,'retry is still pending');
  healthy.resolve();
  assert.equal(await healthy.result,true);
  assert.equal(captureRecovery.banner(),null,'confirmed same-world save clears capture failure');

  const otherCapture=fixture();
  otherCapture.failCapture();
  assert.equal(await otherCapture.api.saveCheckpoint(6000),false);
  otherCapture.recoverCapture(); otherCapture.api.reset();
  const newGeneration=await otherCapture.next(); newGeneration.resolve();
  assert.equal(await newGeneration.result,true);
  assert.match(otherCapture.banner(),/capture fault/,'new generation cannot clear capture failure');

  const reusedSeed=fixture();
  const prior=await reusedSeed.next(); prior.reject(Error('previous instance'));
  await prior.result;
  reusedSeed.api.reset(); // The same seed can be explicitly used for a new world.
  const otherInstance=await reusedSeed.next(); otherInstance.resolve();
  await otherInstance.result;
  assert.match(reusedSeed.banner(),/previous instance/,'reused seed does not make a new world the old one');
  const navigation=fixture();
  const declined=await navigation.next(); declined.reject(Error('pending save'));
  await declined.result;
  const recovering=await navigation.next();
  navigation.api.storageStatus('화면 전환 실패: 독립 경고');
  recovering.resolve();
  await recovering.result;
  assert.match(navigation.banner(),/독립 경고/,'view warnings are independent of durable writes');
  console.log('PASS observer clears only the superseded same-world durable-save notice');
}

