
import type { WorldWriterLease } from './world-writer-lease';

// One authoritative Core world per browser profile. Saved content remains on
// this device; GitHub Pages cannot process or synchronize it while offline.
export interface PersistedWorld {
  key: 'active-world';
  schemaVersion: 1;
  worldSeed: string;
  minute: number;
  savedAtWallMs: number;
  snapshotBase64: string;
  earthOrigin: { latitudeDeg: number; longitudeDeg: number } | null;
}

const DATABASE_NAME = 'LifeLensContinuingWorld';
const DATABASE_VERSION = 1;
const STORE_NAME = 'checkpoints';
const PRIMARY_KEY = 'active-world';
// LifeLensCore World::minute is a signed C++ int. An oversized JS value
// must never be accepted as a durable authoritative minute or replay cursor.
export const MAX_CORE_WORLD_MINUTE = 2147483647;

function database(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(Error('이 브라우저는 월드 자동 저장소를 지원하지 않습니다.'));
  }
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    open.onupgradeneeded = () => {
      if (!open.result.objectStoreNames.contains(STORE_NAME)) {
        open.result.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
    };
    open.onerror = () => reject(open.error ?? Error('월드 저장소를 열 수 없습니다.'));
    open.onsuccess = () => resolve(open.result);
    open.onblocked = () => reject(Error('다른 탭이 LifeLens 저장소를 사용 중입니다.'));
  });
}

// The eager length / multiple-of-four guards are in valid(). A single
// negated-character search needs no repeated group and no decoded byte copy.
function canonicalBase64(text: string): boolean {
  if (/[^A-Za-z0-9+/=]/.test(text)) return false;
  const firstPad = text.indexOf('=');
  if (firstPad < 0) return true;
  const pad = text.length - firstPad;
  if (pad > 2 || (pad === 2 && text.charCodeAt(firstPad + 1) !== 61)) return false;
  // A padded suffix may not conceal nonzero unused bits. The preceding
  // character is in the Base64 alphabet by the whole-string check above.
  const value = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'.indexOf(text[firstPad - 1]);
  return (value & (pad === 2 ? 15 : 3)) === 0;
}

function valid(record: unknown, validateCanonicalBytes = canonicalBase64): record is PersistedWorld {
  if (!record || typeof record !== 'object') return false;
  const value = record as Partial<PersistedWorld>;
  return value.key === PRIMARY_KEY
    && value.schemaVersion === 1
    && typeof value.worldSeed === 'string'
    // The canonical Core WorldSeed is an unsigned nonzero 64-bit decimal.
    // Reject "0", aliases with leading zeros, and overflow values before
    // restoring their encoded Core snapshot or comparing save authority.
    && /^[1-9]\d{0,19}$/.test(value.worldSeed)
    && BigInt(value.worldSeed) <= 18446744073709551615n
    && typeof value.minute === 'number'
    && Number.isSafeInteger(value.minute)
    && value.minute >= 0
    && value.minute <= MAX_CORE_WORLD_MINUTE
    && typeof value.savedAtWallMs === 'number'
    && Number.isSafeInteger(value.savedAtWallMs)
    && (value.savedAtWallMs ?? 0) > 0
    && typeof value.snapshotBase64 === 'string'
    && value.snapshotBase64.length >= 16
    && value.snapshotBase64.length <= 64 * 1024 * 1024
    // A snapshot is stored as canonical base64 bytes, not arbitrary text.
    // Structural damage must fail closed before decode/restore or overwrite.
    && value.snapshotBase64.length % 4 === 0
    && validateCanonicalBytes(value.snapshotBase64)
    && (value.earthOrigin === null || (
      typeof value.earthOrigin === 'object'
      && Number.isFinite(value.earthOrigin?.latitudeDeg)
      && Number.isFinite(value.earthOrigin?.longitudeDeg)
      // Latitude and longitude are physical Earth coordinates. A finite
      // value outside the globe must never reach restored Core geography.
      && (value.earthOrigin?.latitudeDeg ?? 91) >= -90
      && (value.earthOrigin?.latitudeDeg ?? -91) <= 90
      && (value.earthOrigin?.longitudeDeg ?? 181) >= -180
      && (value.earthOrigin?.longitudeDeg ?? -181) <= 180
    ));
}

export async function readPersistedWorld(): Promise<PersistedWorld | null> {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const request = tx.objectStore(STORE_NAME).get(PRIMARY_KEY);
      let record: PersistedWorld | null = null;
      tx.oncomplete = () => resolve(record);
      tx.onabort = () => reject(tx.error ?? Error('월드 읽기가 취소됐습니다.'));
      request.onerror = () => reject(request.error ?? Error('월드 읽기에 실패했습니다.'));
      request.onsuccess = () => {
        if (request.result === undefined) return;
        if (!valid(request.result)) {
          reject(Error('저장된 월드 형식이 손상되었습니다. 기존 데이터를 덮어쓰지 않습니다.'));
          return;
        }
        record = request.result;
      };
    });
  } finally {
    db.close();
  }
}

// Existing and incoming Core checkpoints are compared under the SAME
// IndexedDB readwrite transaction, avoiding a separate read/write TOCTOU.
// This only guards stale same-seed writes; it is NOT a multi-tab writer lease.
export function assertCheckpointProgress(
  existing: PersistedWorld | null,
  incoming: PersistedWorld,
): void {
  assertCheckpointProgressWithCurrentValidator(existing, incoming, valid);
}

function assertCheckpointProgressWithCurrentValidator(
  existing: PersistedWorld | null,
  incoming: PersistedWorld,
  validateCurrent: typeof valid,
  validateIncomingCanonicalBytes = canonicalBase64,
): void {
  // This assertion is also exported for direct callers, not just the
  // IndexedDB writer. A malformed candidate is never an admissible Core
  // checkpoint even when there is no previous save to compare against.
  if (!valid(incoming, validateIncomingCanonicalBytes)) {
    throw Error('유효하지 않은 Core 체크포인트 비교 요청입니다.');
  }
  if (existing === null) return;
  if (!validateCurrent(existing)) {
    throw Error('기존 월드 기록이 손상되어 새 저장본으로 덮어쓰지 않습니다.');
  }
  if (existing.worldSeed !== incoming.worldSeed) return;
  // One seed and a continuing Core world must not silently change its
  // geographic origin between checkpoints, even at a later saved minute.
  // Changing the starting Earth origin requires an explicit new-game seed.
  if ((existing.earthOrigin === null) !== (incoming.earthOrigin === null)
      || existing.earthOrigin?.latitudeDeg !== incoming.earthOrigin?.latitudeDeg
      || existing.earthOrigin?.longitudeDeg !== incoming.earthOrigin?.longitudeDeg) {
    throw Error('같은 월드의 지구 시작 위치가 달라 체크포인트 충돌을 차단했습니다.');
  }
  if (incoming.minute < existing.minute
      || incoming.savedAtWallMs < existing.savedAtWallMs) {
    throw Error('더 오래된 월드 체크포인트가 최신 저장본을 덮어쓰지 못하도록 차단했습니다.');
  }
  // Equal Core time AND equal wall clock must be byte-for-byte idempotent.
  // A divergent same-instant snapshot implies competing writers or damage,
  // not a new authoritative world tick. Fail closed rather than overwrite.
  if (incoming.minute === existing.minute
      && incoming.savedAtWallMs === existing.savedAtWallMs
      && (incoming.snapshotBase64 !== existing.snapshotBase64
          || incoming.earthOrigin?.latitudeDeg !== existing.earthOrigin?.latitudeDeg
          || incoming.earthOrigin?.longitudeDeg !== existing.earthOrigin?.longitudeDeg
          || (incoming.earthOrigin === null) !== (existing.earthOrigin === null))) {
    throw Error('동일 시각의 서로 다른 Core 체크포인트 충돌을 차단했습니다.');
  }
}

// Trust only bytes this document has already committed. A read or an
// aborted transaction must never establish the same-writer clock anchor.
let documentCommit: PersistedWorld | null = null;
const canonicalCommits = new WeakMap<PersistedWorld, PersistedWorld>();

// Only current Core snapshot envelopes can repair clock ordering. The
// authenticated document anchor is independent of these header checks.
function checkpointMatchesCoreHeader(record: PersistedWorld): boolean {
  try {
    const header = atob(record.snapshotBase64.slice(0, 40));
    if (header.length < 28 || header.slice(0, 8) !== 'LLSNAP01') return false;
    const bytes = Uint8Array.from(header, c => c.charCodeAt(0));
    const view = new DataView(bytes.buffer);
    const format = view.getUint32(8, true);
    return (format === 8 || format === 9)
      && view.getInt32(16, true) === record.minute
      && view.getBigUint64(20, true).toString() === record.worldSeed;
  } catch { return false; }
}

function clockKeyFromExactPredecessor(
  record: PersistedWorld,
  current: PersistedWorld | null,
  anchor: PersistedWorld | null,
  validateCurrent: typeof valid = valid,
): PersistedWorld {
  if (!anchor || !current || record.savedAtWallMs >= current.savedAtWallMs
      || record.worldSeed !== current.worldSeed || !validateCurrent(current)
      || !matchesExitIdentity(exitIdentity(anchor), current)
      || anchor.snapshotBase64 !== current.snapshotBase64
      || !checkpointMatchesCoreHeader(current) || !checkpointMatchesCoreHeader(record)) return record;
  if (record.minute === current.minute && record.snapshotBase64 === current.snapshotBase64)
    return { ...record, savedAtWallMs: current.savedAtWallMs };
  if (record.minute > current.minute && current.savedAtWallMs < Number.MAX_SAFE_INTEGER)
    return { ...record, savedAtWallMs: current.savedAtWallMs + 1 };
  return record;
}

type CheckpointWriter = { lease: WorldWriterLease; restoredPredecessor?: PersistedWorld };

type OrdinaryExitPromotion = {
  lease: WorldWriterLease;
  exactVerified: boolean;
  conflict: boolean;
};

export class OrdinaryExitPromotionFailure extends Error {
  constructor(
    readonly original: unknown,
    readonly canRetryExactly: boolean,
    readonly conflict: boolean,
  ) {
    super(original instanceof Error ? original.message : String(original));
  }
}

export async function promoteOrdinaryExitCheckpoint(
  record: PersistedWorld, expectedBase: PersistedWorld, lease: WorldWriterLease,
): Promise<void> {
  const promotion = { lease, exactVerified: false, conflict: false };
  try {
    await commitCheckpoint(record, expectedBase, undefined, promotion);
  } catch (error) {
    const transient = (typeof DOMException !== 'undefined' && error instanceof DOMException
      && (error.name === 'AbortError' || error.name === 'QuotaExceededError'))
      || (error instanceof Error && error.message === '월드 저장이 취소됐습니다.');
    throw new OrdinaryExitPromotionFailure(
      error, transient && promotion.exactVerified && lease.active, promotion.conflict,
    );
  }
}


export function writePersistedWorld(
  record: PersistedWorld, expectedBase?: PersistedWorld, lease?: WorldWriterLease,
): Promise<void> {
  return commitCheckpoint(record, expectedBase, lease && { lease });
}

// A new document has no prior commit of its own. Only the current Web Lock
// holder may repair its clock against the exact checkpoint it restored.
export function writeRestoredCheckpointAfterClockRollback(
  record: PersistedWorld,
  predecessor: PersistedWorld,
  lease: WorldWriterLease,
): Promise<void> {
  return commitCheckpoint(record, undefined, { restoredPredecessor: predecessor, lease });
}

async function commitCheckpoint(
  record: PersistedWorld,
  expectedBase?: PersistedWorld,
  writer?: CheckpointWriter,
  ordinaryExit?: OrdinaryExitPromotion,
): Promise<void> {
  const requiredLease = ordinaryExit?.lease ?? writer?.lease;
  if (requiredLease && !requiredLease.active) throw Error('월드 쓰기 잠금이 해제되어 저장하지 않았습니다.');
  let verifiedSnapshotBase64: string | undefined;
  if (!valid(record, text => {
    if (!canonicalBase64(text)) return false;
    verifiedSnapshotBase64 = text;
    return true;
  })) throw Error('유효하지 않은 월드 저장 요청입니다.');
  const db = await database();
  try {
    const committed = await new Promise<PersistedWorld>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      let stored: PersistedWorld;
      let ordinaryRequestError: DOMException | null = null;
      let failure: unknown;
      let failed = false;
      // An IDB request error precedes the transaction's actual abort event.
      // Keep the first failure but do not settle the write (or release its
      // exclusive writer lock via teardown) until the browser settles the tx.
      const rememberFailure = (error: unknown) => {
        if (!failed) { failed = true; failure = error; }
      };
      tx.oncomplete = () => { if (failed) reject(failure); else resolve(stored); };
      tx.onabort = () => reject(failed ? failure
        : tx.error ?? ordinaryRequestError ?? Error('월드 저장이 취소됐습니다.'));
      tx.onerror = event => {
        if (ordinaryExit) {
          // An aborted put can report AbortError on the request before
          // transaction.error is populated. Wait for the actual abort.
          ordinaryRequestError ??= (event.target as IDBRequest | null)?.error ?? null;
        } else rememberFailure(tx.error ?? Error('월드 저장에 실패했습니다.'));
      };
      const abortAfterFailure = (error: unknown) => {
        rememberFailure(error);
        try { tx.abort(); } catch (abortError) {
          // Native InvalidStateError is already committing/finished. Terminal
          // callbacks were registered before making requests, so a pending
          // transaction will still settle, or it has already settled.
          if (abortError instanceof DOMException && abortError.name === 'InvalidStateError') return;
          reject(failure);
        }
      };
      let store: IDBObjectStore;
      let get: IDBRequest;
      try {
        store = tx.objectStore(STORE_NAME);
        get = store.get(PRIMARY_KEY);
      } catch (error) { abortAfterFailure(error); return; }
      get.onerror = () => {
        // Unhandled IndexedDB request errors abort the transaction by default.
        // If the request failed because it was already aborted, abort() throws.
        rememberFailure(get.error ?? Error('기존 월드 기록을 확인하지 못했습니다.'));
      };
      get.onsuccess = () => {
        try {
          const current = get.result === undefined ? null : get.result as PersistedWorld;
          // IndexedDB returned a private structured clone. Only reuse this
          // validation within the current synchronous get/put callback.
          let currentValid: boolean | undefined;
          const validateCurrent: typeof valid = (value): value is PersistedWorld =>
            value === current ? (currentValid ??= valid(current, text =>
              // A paused repeat may have separately cloned but byte-identical text.
              // Reuse only canonicality of the exact immutable incoming string;
              // all predecessor metadata and the transaction/CAS remain checked.
              (current?.minute === record.minute && current?.worldSeed === record.worldSeed
                && text === verifiedSnapshotBase64) || canonicalBase64(text),
            )) : valid(value);
          // Recovery is an update of the exact verified durable predecessor,
          // not an implicit new-world replacement. Verify inside get/put.
          if (expectedBase && (record.worldSeed !== expectedBase.worldSeed || !validateCurrent(current)
            || !matchesExitIdentity(exitIdentity(expectedBase),current)
            || current.snapshotBase64 !== expectedBase.snapshotBase64)) {
            if (ordinaryExit) ordinaryExit.conflict = true;
            throw Error('복구하는 동안 원래 월드 저장본이 달라져 교체하지 않았습니다.');
          }
          // Restore alone supplies no write authority. Recheck the held
          // lock and the complete durable predecessor inside this transaction.
          if (requiredLease && !requiredLease.active)
            throw Error('월드 쓰기 잠금이 해제되어 저장하지 않았습니다.');
          const next = expectedBase ? record
            : clockKeyFromExactPredecessor(
                record, current, writer?.restoredPredecessor ?? documentCommit, validateCurrent);
          if (writer?.restoredPredecessor && next === record)
            throw Error('복원한 월드 저장본의 정확한 후속 체크포인트만 저장할 수 있습니다.');
          // A primitive string's canonicality cannot change. Reuse the exact
          // string validated before the await, never the mutable record's
          // identity, size, metadata or the separately validated predecessor.
          assertCheckpointProgressWithCurrentValidator(
            current, next, validateCurrent,
            text => text === verifiedSnapshotBase64 || canonicalBase64(text),
          );
          if (ordinaryExit) ordinaryExit.exactVerified = true;
          stored = { ...next, earthOrigin: next.earthOrigin ? { ...next.earthOrigin } : null };
          store.put(stored);
        } catch (error) {
          abortAfterFailure(error);
        }
      };
    });
    documentCommit = committed;
    canonicalCommits.set(record,committed);
  } finally {
    db.close();
  }
}

// A plain active flag cannot prove that the browser still holds the lock.
export interface ReplayWriterLease extends WorldWriterLease {
  readonly lost: Promise<unknown>;
}

const replayLeaseLosses = new WeakMap<ReplayWriterLease, AbortSignal>();

function replayLeaseLoss(lease: ReplayWriterLease): AbortSignal {
  const existing = replayLeaseLosses.get(lease);
  if (existing) return existing;
  const loss = new AbortController();
  const revoke = () => loss.abort();
  void lease.lost.then(revoke, revoke);
  replayLeaseLosses.set(lease, loss.signal);
  return loss.signal;
}

export class SeedReplayPredecessorChanged extends Error {}

/**
 * Replace a verified ordinary-world checkpoint only for an explicit same-seed replay.
 * The caller must freeze captures, drain its existing queue, read the exact durable
 * predecessor, and abort its operation on generation change or teardown. An
 * ordinary write, restore, or staged tab-exit save must never call this entry point.
 */
export function writePreparedSameSeedReplay(
  record: PersistedWorld,
  predecessor: PersistedWorld,
  lease: ReplayWriterLease,
  operation: AbortSignal,
): Promise<PersistedWorld> {
  return writePreparedWorldReplacement(record, predecessor, lease, operation, 'replay');
}

/** Explicit user-selected Genesis only. The original row must already be
 * durable; initial boot, ordinary saves and tab-exit handoffs cannot use it. */
export function writePreparedExplicitNewWorld(
  record: PersistedWorld,
  predecessor: PersistedWorld,
  lease: ReplayWriterLease,
  operation: AbortSignal,
): Promise<PersistedWorld> {
  return writePreparedWorldReplacement(record, predecessor, lease, operation, 'genesis');
}

async function writePreparedWorldReplacement(
  record: PersistedWorld,
  predecessor: PersistedWorld,
  lease: ReplayWriterLease,
  operation: AbortSignal,
  kind: 'replay' | 'genesis',
): Promise<PersistedWorld> {
  const genesis = kind === 'genesis';
  const action = genesis ? '새 월드 생성' : '월드 재현';
  if (!lease.active || typeof lease.lost?.then !== 'function' || operation.aborted)
    throw Error(genesis ? '현재 월드 쓰기 권한을 확인하지 못해 새 월드를 저장하지 않았습니다.'
      : '현재 월드 쓰기 권한을 확인하지 못해 재현을 저장하지 않았습니다.');
  const loss = replayLeaseLoss(lease);
  const canWrite = () => lease.active && !loss.aborted && !operation.aborted;
  const staged = { ...record, earthOrigin: record.earthOrigin && { ...record.earthOrigin } };
  // The observer holds its own last completed request, whose persisted wall
  // timestamp may have been canonicalized by the ordinary store.
  const committedPredecessor = canonicalCommits.get(predecessor) ?? predecessor;
  const expected = {
    ...committedPredecessor, earthOrigin: committedPredecessor.earthOrigin && { ...committedPredecessor.earthOrigin },
  };
  if (!valid(staged) || !valid(expected) || !checkpointMatchesCoreHeader(staged)
    || !checkpointMatchesCoreHeader(expected) || expected.savedAtWallMs === Number.MAX_SAFE_INTEGER
    || (genesis
      // Core setupNewGame starts at 08:00 with no pending family contract. Reject an
      // arbitrary later checkpoint rather than treating it as explicit Genesis.
      ? (staged.worldSeed === expected.worldSeed || staged.minute !== 8 * 60
        || checkpointRequiresFamilyPlanningReader(staged))
      : (staged.earthOrigin !== null || expected.earthOrigin !== null
        || staged.worldSeed !== expected.worldSeed || staged.minute > expected.minute))) {
    throw Error(genesis ? '새 월드와 기존 저장본을 확인할 수 없습니다.'
      : '같은 시드로 재현할 월드의 저장본을 확인할 수 없습니다.');
  }

  const next = { ...staged, savedAtWallMs: Math.max(staged.savedAtWallMs, expected.savedAtWallMs + 1) };
  const db = await database();
  let tx: IDBTransaction | undefined;
  const abort = () => {
    // Once committed, a cancellation cannot undo the durable row.
    try { tx?.abort(); } catch { /* IndexedDB has already finished */ }
  };
  try {
    if (!canWrite()) throw Error(action + '이 취소되어 기존 저장을 유지합니다.');
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      tx = transaction;
      operation.addEventListener('abort', abort, { once: true });
      loss.addEventListener('abort', abort, { once: true });
      let failure: unknown;
      transaction.oncomplete = () => resolve();
      // Request errors abort by default. Wait for the transaction's terminal
      // event rather than reporting failure while an abort is still pending.
      transaction.onabort = () => reject(failure ?? (canWrite() ? transaction.error : null)
        ?? Error(action + ' 저장이 취소되었습니다.'));
      const store = transaction.objectStore(STORE_NAME);
      const get = store.get(PRIMARY_KEY);
      get.onsuccess = () => {
        try {
          if (!canWrite()) throw Error(action + '이 취소되어 기존 저장을 유지합니다.');
          const current: PersistedWorld | null = get.result ?? null;
          if (!current || current.key !== expected.key || current.schemaVersion !== expected.schemaVersion
            || !matchesExitIdentity(exitIdentity(expected), current)
            || current.snapshotBase64 !== expected.snapshotBase64) {
            throw new SeedReplayPredecessorChanged(genesis ? '기존 월드 저장이 달라져 새 월드로 교체하지 않았습니다.'
              : '기존 월드 저장이 달라져 재현으로 교체하지 않았습니다.');
          }
          store.put(next);
        } catch (error) {
          failure = error;
          abort();
        }
      };
    });

    // A replacement starts a new timeline, not a clock rollback. Do not
    // give an older captured snapshot authority to repair its timestamp.
    documentCommit = null;
    canonicalCommits.set(record, next);
    return next;
  } finally {
    operation.removeEventListener('abort', abort);
    loss.removeEventListener('abort', abort);
    db.close();
  }
}

// The single writer may leave a bounded same-tab recovery record while
// IndexedDB's durable transaction is pending. It is never the only store,
// never shared through localStorage, and never trusts an unverified origin.
const EXIT_RECOVERY_KEY = 'lifelens-exit-checkpoint-v1';
const MAX_EXIT_BASE64 = 1024 * 1024;
type ExitIdentity = Pick<PersistedWorld, 'worldSeed' | 'minute' | 'savedAtWallMs' | 'earthOrigin'>;

/** A live family-planning token needs Core snapshot reader v9.
 * This tests the header only; the runtime must still validate the body. */
export function checkpointRequiresFamilyPlanningReader(saved: PersistedWorld): boolean {
  try {
    const header = atob(saved.snapshotBase64.slice(0, 16));
    return header.length === 12 && header.slice(0, 8) === 'LLSNAP01'
      && header.charCodeAt(8) === 9 && header.charCodeAt(9) === 0
      && header.charCodeAt(10) === 0 && header.charCodeAt(11) === 0;
  } catch { return false; }
}


function exitIdentity(record: PersistedWorld): ExitIdentity {
  const {worldSeed, minute, savedAtWallMs, earthOrigin} = record;
  return {worldSeed, minute, savedAtWallMs, earthOrigin};
}

function matchesExitIdentity(value:unknown, previous:PersistedWorld): boolean {
  if(!value || typeof value !== 'object') return false;
  const p = value as Partial<ExitIdentity>;
  return p.worldSeed === previous.worldSeed && p.minute === previous.minute
    && p.savedAtWallMs === previous.savedAtWallMs
    && (p.earthOrigin === null) === (previous.earthOrigin === null)
    && p.earthOrigin?.latitudeDeg === previous.earthOrigin?.latitudeDeg
    && p.earthOrigin?.longitudeDeg === previous.earthOrigin?.longitudeDeg;
}

export function stageTabExitCheckpoint(
  record:PersistedWorld, base:PersistedWorld|null, restoredWriter?: Required<CheckpointWriter>,
): boolean {
  // Only forward time needs the optional same-tab handoff. The exact
  // already-committed predecessor remains the lineage for later promotion.
  // No clock repair may make an over-limit payload eligible for this
  // synchronous exit handoff. Leave large saves to the normal durable path.
  if (!base || typeof record.snapshotBase64 !== 'string' || record.snapshotBase64.length > MAX_EXIT_BASE64) return false;
  const durableBase = canonicalCommits.get(base) ?? base;
  if (restoredWriter && !restoredWriter.lease.active) return false;
  // A restored document may exit before its first transaction commits. Use
  // only its actual restored predecessor; the receiving document checks the
  // full bytes again before Core restore and the durable compare-and-swap.
  if (record.savedAtWallMs < durableBase.savedAtWallMs && durableBase.snapshotBase64.length > MAX_EXIT_BASE64) return false;
  const staged = clockKeyFromExactPredecessor(record,durableBase,restoredWriter?.restoredPredecessor ?? documentCommit);
  if (staged.worldSeed !== durableBase.worldSeed || staged.minute <= durableBase.minute
      || staged.savedAtWallMs <= durableBase.savedAtWallMs)
    return false;
  try {
    assertCheckpointProgress(durableBase,staged);
    // A corrected handoff must prove its predecessor again in the next
    // document, even for v8. Reuse the existing bounded byte-proof field.
    const requiresExactBase = staged !== record || checkpointRequiresFamilyPlanningReader(staged);
    if (requiresExactBase && durableBase.snapshotBase64.length > MAX_EXIT_BASE64) return false;
    const envelope = requiresExactBase
      ? {base:exitIdentity(durableBase),record:staged,baseSnapshotBase64:durableBase.snapshotBase64}
      : {base:exitIdentity(durableBase),record:staged};
    sessionStorage.setItem(EXIT_RECOVERY_KEY,JSON.stringify(envelope));
    return true;
  } catch { return false; } // blocked/quota/unavailable: keep normal IndexedDB
}

export function readTabExitCheckpoint(base:PersistedWorld|null): PersistedWorld|null {
  if(!base) return null;
  try {
    const raw = sessionStorage.getItem(EXIT_RECOVERY_KEY);
    if(!raw || raw.length > 2*MAX_EXIT_BASE64+1024) return null;
    const value = JSON.parse(raw) as {base?:unknown;record?:unknown;baseSnapshotBase64?:unknown}|null;
    if(!matchesExitIdentity(value?.base,base)||!valid(value?.record)
      || value.record.snapshotBase64.length>MAX_EXIT_BASE64
      || value.record.worldSeed!==base.worldSeed || value.record.minute<=base.minute
      || value.record.savedAtWallMs<=base.savedAtWallMs) return null;
    const requiresExactBase = value.baseSnapshotBase64 !== undefined
      || checkpointRequiresFamilyPlanningReader(value.record);
    if (requiresExactBase ? (base.snapshotBase64.length > MAX_EXIT_BASE64
                             || value.baseSnapshotBase64 !== base.snapshotBase64)
                : raw.length > MAX_EXIT_BASE64+1024) return null;
    assertCheckpointProgress(base,value.record);
    return value.record;
  } catch { return null; }
}

// A B already accepted by Core must survive an unsuccessful promotion. Bind
// retry only when the failed transaction proved its exact original A. A compact
// blocked envelope fits in place of the ordinary legacy metadata envelope and
// has no predecessor, so older/current readers cannot promote it by accident.
export function retainOrdinaryExitCheckpoint(
  record: PersistedWorld, base: PersistedWorld, canRetryExactly: boolean,
): 'exact' | 'blocked' | 'unchanged' {
  const original = readTabExitCheckpoint(base);
  if (!original || !samePersistedCheckpoint(original, record)
    || checkpointRequiresFamilyPlanningReader(record)) return 'unchanged';
  if (canRetryExactly && base.snapshotBase64.length <= MAX_EXIT_BASE64) {
    try {
      sessionStorage.setItem(EXIT_RECOVERY_KEY, JSON.stringify({
        base: exitIdentity(base), record, baseSnapshotBase64: base.snapshotBase64,
      }));
      return 'exact';
    } catch { /* Retain the bytes, without authorizing automatic promotion. */ }
  }
  try {
    sessionStorage.setItem(EXIT_RECOVERY_KEY, JSON.stringify({ ordinaryRetryBlocked: true, record }));
    return 'blocked';
  } catch { return 'unchanged'; } // Do not clear the only copy on storage errors.
}

export function readHeldOrdinaryExitCheckpoint(): PersistedWorld | null {
  try {
    const raw = sessionStorage.getItem(EXIT_RECOVERY_KEY);
    if (!raw?.startsWith('{"ordinaryRetryBlocked":true,') || raw.length > MAX_EXIT_BASE64+1024) return null;
    const value = JSON.parse(raw) as { ordinaryRetryBlocked?: unknown; record?: unknown };
    return value.ordinaryRetryBlocked === true && valid(value.record)
      && value.record.snapshotBase64.length <= MAX_EXIT_BASE64
      && !checkpointRequiresFamilyPlanningReader(value.record) ? value.record : null;
  } catch { return null; }
}

export function samePersistedCheckpoint(a: PersistedWorld | null, b: PersistedWorld): boolean {
  return a !== null && matchesExitIdentity(exitIdentity(a), b) && a.snapshotBase64 === b.snapshotBase64;
}

export function clearTabExitCheckpoint(): void {
  try { sessionStorage.removeItem(EXIT_RECOVERY_KEY); } catch { /* optional same-tab fallback */ }
}

// Native LifeLensCore World::minute is a signed 32-bit integer. Validate
// the requested advance BEFORE invoking Core. Explicit user-selected day skips
// remain valid, while reconnect restores the saved minute without extra ticks.
export function assertCoreMinuteAdvanceCapacity(
  currentMinute: number,
  advanceMinutes: number,
): void {
  if (!Number.isSafeInteger(currentMinute) || currentMinute < 0
    || currentMinute > MAX_CORE_WORLD_MINUTE
    || !Number.isSafeInteger(advanceMinutes) || advanceMinutes < 0
    || advanceMinutes > MAX_CORE_WORLD_MINUTE - currentMinute) {
    throw Error('Core 월드 시간이 허용된 범위를 초과하여 진행을 차단했습니다.');
  }
}

