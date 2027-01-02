import type { LifeLensCoreBridge } from './core-bridge';
import type { PersistedWorld } from './offline-world-store';

type RestoreRuntime = Pick<LifeLensCoreBridge,
  'createEarthWorld' | 'restoreSnapshotBase64' | 'worldOverview' | 'earthScenario'>;

/** Only a runtime able to reopen the authoritative record may drive the world.
 * A version mismatch can reject valid bytes; leave storage untouched in every case. */
export function restoreDurableRuntime(core: RestoreRuntime, saved: PersistedWorld): void {
  const origin = saved.earthOrigin;
  // Some Core restores require the matching Earth context to be initialized.
  if (origin && !core.createEarthWorld(saved.worldSeed, origin.latitudeDeg, origin.longitudeDeg)) {
    throw Error('저장된 지구 월드의 지리 정보를 복원할 수 없습니다.');
  }
  if (!core.restoreSnapshotBase64(saved.snapshotBase64)) {
    throw Error('이 Core에서 저장된 월드를 열 수 없습니다. 저장본을 덮어쓰지 않았습니다.');
  }
  const overview = core.worldOverview();
  if (overview.worldSeed !== saved.worldSeed || Number(overview.minute) !== saved.minute) {
    throw Error('복원된 세계의 식별자나 시간이 저장된 기록과 다릅니다.');
  }
  const earth = core.earthScenario(overview, true);
  // Core observes latitude/longitude with finite precision. Match the same
  // allowance as the tab-exit handoff; this is not permission to bind/move it.
  if (origin ? (!earth.available
    || typeof earth.latitudeDeg !== 'number' || !Number.isFinite(earth.latitudeDeg)
    || typeof earth.longitudeDeg !== 'number' || !Number.isFinite(earth.longitudeDeg)
    || Math.abs(earth.latitudeDeg - origin.latitudeDeg) > 1e-10
    || Math.abs(earth.longitudeDeg - origin.longitudeDeg) > 1e-10) : earth.available) {
    throw Error('복원된 월드의 지구 시작 위치가 기존 저장본과 다릅니다.');
  }
}
