import { restoreDurableRuntime } from './runtime/durable-runtime-restore';
import { shadowObserver } from './cognition/shadow-observer';
import { residentAI } from './cognition/live-resident-ai';
import type { CharacterLayer } from './character-layer';
import { LifeLensCoreBridge } from './runtime/core-bridge';
import { runtimeDiagnostics } from './runtime/runtime-diagnostics';
import { SimulationClock } from './runtime/simulation-clock';
import { acquireWorldWriterLease, type WorldWriterLease } from './runtime/world-writer-lease';
import { assertCoreMinuteAdvanceCapacity, readPersistedWorld, writePersistedWorld, writeRestoredCheckpointAfterClockRollback,
  checkpointRequiresFamilyPlanningReader, clearTabExitCheckpoint, readTabExitCheckpoint, stageTabExitCheckpoint, type PersistedWorld } from './runtime/offline-world-store';
import {
  OBSERVER_CAMERA_CONTRACT,
  OBSERVER_RUNTIME_CONTRACT,
  WORLD_GRID_CONTRACT,
  normalizeSimulationSpeed,
} from './runtime/lifelens-contract';
import type { Resident, TerrainWindow } from './runtime/core-types';
import { ResidentContinuity } from './runtime/resident-continuity';
import { WorldSession, type WorldSessionSnapshot } from './runtime/world-session';
import { observerActions } from './state/observer-actions';
import type { ObservationEvent } from './state/observation-feed';
import { observerStore } from './state/observer-store';
import {
  buildFastForwardSummary,
  captureFastForwardState,
  FAST_FORWARD_CHUNK_MINUTES,
  MAX_FAST_FORWARD_DAYS,
  MINUTES_PER_DAY,
} from './state/fast-forward';
import { humanTraceFocus, visibleHumanTraces } from './state/human-traces';
import { CameraInput } from './input/camera-input';

import { LegacyCanvasWorldRenderer } from './render/legacy-canvas-world-renderer';
import { IsometricCanvasWorldRenderer } from './render/isometric-canvas-world-renderer';
import { FieldObserverRenderer } from './render/field-observer-renderer';
import { readRenderMode } from './render/render-mode';
import { useCanvasCompatibilityProfile } from './runtime/device-performance';
import type { WorldRenderer } from './render/world-renderer';

function generateWorldSeed(): string {
  const words = new Uint32Array(2);
  globalThis.crypto.getRandomValues(words);
  const value = (BigInt(words[0]) << 32n) | BigInt(words[1]);
  return (value === 0n ? 1n : value).toString();
}

function requireCanvas(selector: string): HTMLCanvasElement {
  const element = document.querySelector<HTMLCanvasElement>(selector);
  if (!element) throw new Error(`Missing canvas: ${selector}`);
  return element;
}

export function startObserverEngine(): () => void {
  let stopped = false;
  let ownedCore: LifeLensCoreBridge | null = null;
  const canvas = requireCanvas('#worldCanvas');
  const threeWorldCanvas = requireCanvas('#threeWorldCanvas');
  const characterCanvas = requireCanvas('#characterCanvas');
  const canvasCompatibility = useCanvasCompatibilityProfile();
  const preferredRenderMode = readRenderMode();
  // The 2.5D Canvas requires no WebGL and is safe in embedded Android.
  // An explicit ?safe=1 still enforces the proven legacy rescue path.
  const requestedRenderMode = new URLSearchParams(window.location?.search ?? '').get('safe') === '1'
    || (canvasCompatibility && preferredRenderMode === 'three-world')
    ? 'legacy-canvas' : preferredRenderMode;

  let effectiveRenderMode = requestedRenderMode;
  let threeWorldRenderer: WorldRenderer | null = null;
  let characterLayer: CharacterLayer | null = null;
  let legacyRenderer: LegacyCanvasWorldRenderer | null = null;
  let isometricRenderer: IsometricCanvasWorldRenderer | null = null;
  let fieldRenderer: FieldObserverRenderer | null = null;
  let worldViewOccluded = false;
  let renderFailureBanner: HTMLElement | null = null;
  let startupRenderFailure: string | null = null;

  // A mobile WebGL context can be lost after a successful boot while the
  // WASM simulation continues. Preserve the active WorldSession and render
  // the SAME authoritative Core observations on a pure 2D canvas instead.
  function enterCanvasFailover(reason: string, error?: unknown): void {
    if (stopped || effectiveRenderMode === 'legacy-canvas') return;
    effectiveRenderMode = 'legacy-canvas';
    console.warn('LifeLens 3D rendering unavailable; using 2D Core observer', reason, error);
    const failedRenderer = threeWorldRenderer;
    threeWorldRenderer = null;
    isometricRenderer = null;
    fieldRenderer?.dispose();
    fieldRenderer = null;
    try { failedRenderer?.dispose(); } catch (disposeError) {
      console.warn('Failed to dispose unavailable WebGL renderer', disposeError);
    }
    try {
      legacyRenderer = new LegacyCanvasWorldRenderer(
        canvas, { ready: false, setResidents: () => {} }, residentContinuity,
      );
      canvas.style.opacity = '1';
      threeWorldCanvas.style.opacity = '0';
      threeWorldCanvas.style.visibility = 'hidden';
      characterCanvas.style.opacity = '0';
      if (!renderFailureBanner) {
        renderFailureBanner = document.createElement('div');
        renderFailureBanner.className = 'render-fallback-banner';
        renderFailureBanner.setAttribute('role', 'status');
        canvas.parentElement?.appendChild(renderFailureBanner);
      }
      renderFailureBanner.textContent =
        '3D 그래픽 오류 · 2D 비상 관찰 모드로 전환했습니다. 주민과 시뮬레이션은 계속 진행됩니다.';
      resizeCanvas();
    } catch (fallbackError) {
      console.error('LifeLens 2D failover unavailable', fallbackError);
    }
  }

  let worldSession: WorldSession | null = null;
  let centerX = 0;
  let centerY = 0;
  let terrain: TerrainWindow | null = null;
  let residentSnapshot: Resident[] = [];
  const residentContinuity = new ResidentContinuity(
    OBSERVER_RUNTIME_CONTRACT.residentContinuityGraceMs,
  );

  async function initializePresentation(): Promise<void> {
    if (requestedRenderMode === 'three-world') {
      try {
        const { WorldRenderer } = await import('./render/world-renderer');
        if (stopped) return;
        threeWorldRenderer = new WorldRenderer(
          threeWorldCanvas, enterCanvasFailover,
        );
        threeWorldRenderer.start();
      } catch (error) {
        effectiveRenderMode = 'legacy-canvas';
        startupRenderFailure = error instanceof Error ? error.message : String(error);
        console.warn('LifeLens Three World unavailable; using 2D fallback', error);
      }
    }

    if (requestedRenderMode === 'field-canvas') {
      try {
        fieldRenderer = new FieldObserverRenderer(canvas, residentContinuity, () => drawWorld());
      } catch (error) {
        effectiveRenderMode = 'legacy-canvas';
        startupRenderFailure = error instanceof Error ? error.message : String(error);
        console.warn('LifeLens field viewer unavailable; using safe observer', error);
      }
    }
    if (requestedRenderMode === 'isometric-canvas') {
      try {
        isometricRenderer = new IsometricCanvasWorldRenderer(canvas, residentContinuity);
      } catch (error) {
        effectiveRenderMode = 'legacy-canvas';
        startupRenderFailure = error instanceof Error ? error.message : String(error);
        console.warn('LifeLens 2.5D regional map unavailable; using safe observer', error);
      }
    }

    if (effectiveRenderMode === 'legacy-canvas' && !canvasCompatibility) {
      try {
        const { CharacterLayer } = await import('./character-layer');
        if (stopped) return;
        characterLayer = new CharacterLayer(characterCanvas, () => drawWorld());
      } catch (error) {
        // A broken GPU cannot be the prerequisite for a Canvas 2D rescue.
        startupRenderFailure ??= error instanceof Error ? error.message : String(error);
        console.warn('Legacy WebGL avatars unavailable; using 2D resident markers', error);
      }
    }

    canvas.style.opacity = effectiveRenderMode === 'three-world' ? '0' : '1';
    threeWorldCanvas.style.opacity = effectiveRenderMode === 'three-world' ? '1' : '0';
    characterCanvas.style.opacity = effectiveRenderMode === 'legacy-canvas' ? '1' : '0';

    if (effectiveRenderMode === 'legacy-canvas') {
      legacyRenderer = new LegacyCanvasWorldRenderer(
        canvas, characterLayer ?? { ready: false, setResidents: () => {} },
        residentContinuity,
      );
      if (startupRenderFailure || canvasCompatibility) {
        renderFailureBanner = document.createElement('div');
        renderFailureBanner.className = 'render-fallback-banner';
        renderFailureBanner.setAttribute('role', 'status');
        renderFailureBanner.textContent = canvasCompatibility
          ? '앱 내 브라우저 호환 모드 · 2D 화면으로 세계와 주민을 계속 관찰합니다.'
          : '3D 그래픽 장치를 사용할 수 없어 2D 관찰 모드로 실행합니다.';
        canvas.parentElement?.appendChild(renderFailureBanner);
      }
    }
    resizeCanvas();
  }
  let followResidents = false;
  let closeupResident:string|null=null;
  let simulationClock: SimulationClock | null = null;
  let fastForwardRunning = false;
  let threeResizeAfterFastForward: [number, number] | null = null;
  let viewNavigationPending = false;
  let activeEarthOrigin: PersistedWorld['earthOrigin'] = null;
  let pendingSaves: Promise<void> = Promise.resolve();
  let lastDurableCheckpoint: PersistedWorld | null = null;
  let firstRestoredPredecessor: PersistedWorld | null = null;
  let authoritativeWorldReady = false;
  let storageBanner: HTMLDivElement | null = null;
  let storageNoticeOrder = 0;
  let storageWorld = 0;
  type FailedSaveWorld = { seed: string; generation: number };
  let storageNotice: { order: number; failedSave?: FailedSaveWorld } | null = null;
  let worldWriterLease: WorldWriterLease | null = null;
  const writerLostMessage = '월드 쓰기 잠금이 해제되어 진행을 중지했습니다. 다시 연결해 주세요.';

  function stopForLostWriter(lease: WorldWriterLease, error: unknown): void {
    if (stopped || worldWriterLease !== lease) return;
    stopped = true;
    authoritativeWorldReady = false;
    simulationClock?.stop();
    shadowObserver.suspend(true);
    residentAI.suspend(true, 'stopped');
    unbindActions();
    if (fastForwardRunning) observerStore.failFastForward(writerLostMessage);
    observerStore.update({ simulationSpeed: 0 });
    observerStore.setRuntime('error', writerLostMessage);
    console.warn('LifeLens world writer lease lost', error);
  }

  function storageStatus(message: string | null, order = ++storageNoticeOrder, failedSave?: FailedSaveWorld): void {
    if (stopped || (storageNotice && order < storageNotice.order)) return;
    observerStore.setWorldStorageNotice(message);
    if (message === null) {
      storageBanner?.remove();
      storageBanner = null;
      storageNotice = null;
      return;
    }
    storageNotice = { order, failedSave };
    if (!storageBanner) {
      storageBanner = document.createElement('div');
      storageBanner.className = 'offline-world-banner';
      storageBanner.setAttribute('role', 'status');
      canvas.parentElement?.appendChild(storageBanner);
    }
    storageBanner.textContent = message;
  }

  function saveCheckpoint(savedAtWallMs: number, leavingDocument = false): Promise<boolean> {
    const lease = worldWriterLease;
    if (!authoritativeWorldReady || !worldSession || stopped || !ownedCore || !lease?.active) return Promise.resolve(false);
    // Assign order at capture, not when IndexedDB later settles.
    const saveOrder = ++storageNoticeOrder;
    const saveGeneration = storageWorld;
    let checkpoint: PersistedWorld;
    let captureSeed: string | undefined;
    try {
      const overview = ownedCore.worldOverview();
      if (typeof overview.worldSeed !== 'string' || !overview.worldSeed) {
        throw Error('Core 월드 시드가 없습니다.');
      }
      captureSeed = overview.worldSeed;
      checkpoint = {
        key: 'active-world',
        schemaVersion: 1,
        worldSeed: overview.worldSeed,
        minute: Number(overview.minute),
        savedAtWallMs: Math.floor(savedAtWallMs),
        snapshotBase64: worldSession.saveWorld(),
        earthOrigin: activeEarthOrigin,
      };
    } catch (error) {
      storageStatus('자동 저장 실패: ' + String(error), saveOrder, captureSeed
        ? { seed: captureSeed, generation: saveGeneration }
        : undefined);
      return Promise.resolve(false);
    }
    // pagehide cannot wait for IndexedDB's asynchronous open/read/write.
    // Capture once, then keep a brief same-tab handoff for the next writer.
    if (leavingDocument) stageTabExitCheckpoint(checkpoint,lastDurableCheckpoint);
    // Commit strictly in observation order even if one IndexedDB transaction
    // is still pending when the next authoritative Core state is captured.
    pendingSaves = pendingSaves.catch(() => {}).then(async () => {
      if (!lease.active) throw Error(writerLostMessage);
      const restored = firstRestoredPredecessor;
      if (restored && checkpoint.worldSeed === restored.worldSeed
          && checkpoint.savedAtWallMs < restored.savedAtWallMs) {
        await writeRestoredCheckpointAfterClockRollback(checkpoint, restored, lease);
      } else {
        await writePersistedWorld(checkpoint, undefined, lease);
      }
      firstRestoredPredecessor = null;
      lastDurableCheckpoint = checkpoint;
    });
    return pendingSaves.then(() => {
      if (!lease.active) return false;
      // A durable commit only clears an older save failure for this world.
      const failure = storageNotice?.failedSave;
      if (saveGeneration === storageWorld
          && failure?.generation === saveGeneration && failure.seed === checkpoint.worldSeed) {
        storageStatus(null, saveOrder);
      }
      return true;
    }, error => {
      const cancelled = error instanceof Error && Object.getPrototypeOf(error) === Error.prototype
        && error.name === 'Error' && error.message === '월드 저장이 취소됐습니다.';
      const storageFull = typeof DOMException !== 'undefined' && error instanceof DOMException
        && error.name === 'QuotaExceededError';
      if (cancelled) console.warn('LifeLens checkpoint transaction cancelled', error);
      if (storageFull) console.warn('LifeLens checkpoint storage quota exceeded', error);
      const message = storageFull ? '저장 공간이 부족합니다.'
        : cancelled ? '저장이 취소됐습니다.' : String(error);
      storageStatus('월드 저장 실패: ' + message, saveOrder, {
        seed: checkpoint.worldSeed, generation: saveGeneration,
      });
      return false;
    });
  }

  async function navigateAfterViewCheckpoint(navigate: () => void): Promise<void> {
    if (!worldSession || stopped || fastForwardRunning || viewNavigationPending
      || observerStore.getSnapshot().runtime.status !== 'ready') return;

    // A view switch reloads the document. Stop producing new world state,
    // and wait for IndexedDB's commit before leaving this writer's page.
    viewNavigationPending = true;
    residentAI.suspend(true, 'stopped');
    simulationClock?.stop();
    let navigated = false;
    try {
      const saved = await saveCheckpoint(Date.now());
      if (!saved || stopped) return;
      navigate();
      navigated = true;
    } catch (error) {
      storageStatus('화면 전환 실패: ' + String(error));
    } finally {
      if (!navigated) {
        viewNavigationPending = false;
        if (document.visibilityState === 'visible') onWorldVisibility();
      }
    }
  }

  // Page exit/hide freezes the Core: reopening does not replay elapsed time.
  function onWorldVisibility(): void {
    if (!authoritativeWorldReady || !worldSession || stopped || fastForwardRunning || viewNavigationPending) return;
    if (document.visibilityState !== 'visible') {
      // A hidden tab is not offline simulation time. Cancel any pending Qwen
      // proposal as well as stopping Core ticks, so it cannot mutate a frozen
      // world after the checkpoint has already been captured.
      residentAI.suspend(true, 'stopped');
      simulationClock?.stop();
      void saveCheckpoint(Date.now());
      return;
    }
    residentAI.suspend(false);
    simulationClock?.resetAccumulator();
    simulationClock?.start();
  }

  function onWorldPageHide(): void {
    if (!authoritativeWorldReady || !worldSession || stopped || viewNavigationPending) return;
    residentAI.suspend(true, 'stopped');
    simulationClock?.stop();
    void saveCheckpoint(Date.now(), true);
  }

  // BFCache restoration may fire pageshow without a visibilitychange.
  function onWorldPageShow(event: PageTransitionEvent): void {
    if (event.persisted) viewNavigationPending = false;
    if (document.visibilityState === 'visible') onWorldVisibility();
  }

  let angle: number = OBSERVER_CAMERA_CONTRACT.defaultAngleRadians;
  let elevation: number = OBSERVER_CAMERA_CONTRACT.defaultElevationRadians;
  const compactViewport = window.matchMedia(
    `(max-width: ${OBSERVER_CAMERA_CONTRACT.compactViewportMaxWidthPx}px)`,
  ).matches;
  let zoom: number = compactViewport
    ? OBSERVER_CAMERA_CONTRACT.defaultMobileZoom
    : OBSERVER_CAMERA_CONTRACT.defaultDesktopZoom;
  let localPanX = 0;
  let localPanZ = 0;
  function groundPointAtClient(x: number, y: number): { x: number; z: number } | null {
    return fieldRenderer?.groundPointAtClient(x, y)
      ?? isometricRenderer?.groundPointAtClient(x, y)
      ?? threeWorldRenderer?.groundPointAtClient(x, y)
      ?? legacyRenderer?.groundPointAtClient(x, y) ?? null;
  }

  function applyCameraPan(pan: { x: number; z: number }): void {
    if (!worldSession) return;

    if (followResidents) {
      worldSession.moveObserver(0, 0);
      followResidents = false;
    }

    localPanX += pan.x;
    localPanZ += pan.z;

    const chunkWorldSize = WORLD_GRID_CONTRACT.worldUnitsPerChunk;
    const stepX = Math.trunc(localPanX / chunkWorldSize);
    const stepY = Math.trunc(localPanZ / chunkWorldSize);

    if (stepX !== 0 || stepY !== 0) {
      localPanX -= stepX * chunkWorldSize;
      localPanZ -= stepY * chunkWorldSize;
      worldSession.moveObserver(stepX, stepY);
      // In the field, present the new camera once after both updates.
      refresh(false,!fieldRenderer);
    }

    observerStore.updateCamera({
      centerChunkX: centerX,
      centerChunkY: centerY,
      angle,
      elevation,
      zoom,
      followResidents: false,
    });
    threeWorldRenderer?.setCamera({
      centerChunkX: centerX,
      centerChunkY: centerY,
      angle,
      elevation,
      zoom,
      panX: localPanX,
      panZ: localPanZ,
    }, true);
    drawWorld();
  }
  const cameraInput = new CameraInput(canvas, {
    touchDragMode: requestedRenderMode === 'field-canvas' || requestedRenderMode === 'isometric-canvas' ? 'pan' : 'orbit',
    leftDragMode: requestedRenderMode === 'field-canvas' || requestedRenderMode === 'isometric-canvas' ? 'pan' : 'select',
    rightDragMode: requestedRenderMode === 'field-canvas' || requestedRenderMode === 'isometric-canvas' ? 'pan' : 'orbit',
    initialAngle: angle,
    initialElevation: elevation,
    initialZoom: zoom,
    onChange(next, zoomAnchor) {
      const closeupWasActive=closeupResident!==null;
      closeupResident=null;
      const regionZoom = zoomAnchor && effectiveRenderMode === 'isometric-canvas'
        && !closeupWasActive && worldSession && !followResidents && !worldViewOccluded
        && !document.hidden && next.angle === angle && next.elevation === elevation
        ? isometricRenderer?.zoomPanFromDisplayedMap(
          zoomAnchor.x, zoomAnchor.y, centerX, centerY, zoom, next.zoom, localPanX, localPanZ,
        ) : null;
      const before = zoomAnchor && !regionZoom ? groundPointAtClient(zoomAnchor.x, zoomAnchor.y) : null;
      const unit=WORLD_GRID_CONTRACT.worldUnitsPerChunk;
      const estimate=before&&zoomAnchor&&!closeupWasActive&&worldSession&&!followResidents&&!worldViewOccluded&&!document.hidden
        ?fieldRenderer?.zoomPanFromDisplayedGround(zoomAnchor.x,zoomAnchor.y,terrain,centerX,centerY,zoom,next.zoom,localPanX,localPanZ):null;
      const fast=estimate&&Math.trunc((localPanX+estimate.x)/unit)===0&&Math.trunc((localPanZ+estimate.z)/unit)===0?estimate:null;
      angle = next.angle;
      elevation = next.elevation;
      zoom = next.zoom;
      observerStore.updateCamera({ angle, elevation, zoom });
      threeWorldRenderer?.setCamera({
        centerChunkX: centerX,
        centerChunkY: centerY,
        angle,
        elevation,
        zoom,
        panX: localPanX,
        panZ: localPanZ,
      }, true);
      if (regionZoom) {
        applyCameraPan(regionZoom);
        return;
      }
      if(fast&&before&&zoomAnchor){
        const oldX=localPanX,oldZ=localPanZ;
        applyCameraPan(fast);
        const actual=groundPointAtClient(zoomAnchor.x,zoomAnchor.y);
        const limit=.15*unit/WORLD_GRID_CONTRACT.gridCellsPerChunk;
        if(actual&&Math.max(Math.abs(before.x-actual.x),Math.abs(before.z-actual.z))<=limit)return;
        localPanX=oldX;localPanZ=oldZ;
      }
      drawWorld();
      if (before && zoomAnchor) {
        const after = groundPointAtClient(zoomAnchor.x, zoomAnchor.y);
        if (after) applyCameraPan({ x: before.x - after.x, z: before.z - after.z });
      }
    },
    onPan(deltaX, deltaY, anchor) {
      closeupResident=null;
      const rect = canvas.getBoundingClientRect();
      const x = anchor?.x ?? rect.left + rect.width / 2;
      const y = anchor?.y ?? rect.top + rect.height / 2;
      let before = groundPointAtClient(x, y), after = groundPointAtClient(x + deltaX, y + deltaY);
      if (!before || !after) {
        const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
        before = groundPointAtClient(cx, cy);
        after = groundPointAtClient(cx + deltaX, cy + deltaY);
      }
      if (before && after) applyCameraPan({ x: before.x - after.x, z: before.z - after.z });
    },
    onTap(clientX, clientY) {
      const residentId = fieldRenderer?.pickResident(clientX, clientY)
        ?? isometricRenderer?.pickResident(clientX, clientY)
        ?? threeWorldRenderer?.pickResident(clientX, clientY);
      if (residentId) selectResident(residentId);
      else {
        closeupResident=null;
        const traceId = fieldRenderer?.pickHumanTrace(clientX, clientY)
          ?? isometricRenderer?.pickHumanTrace(clientX, clientY)
          ?? threeWorldRenderer?.pickHumanTrace(clientX, clientY);
        if (traceId) selectHumanTrace(traceId);
        else selectSettlement(fieldRenderer?.pickSettlement(clientX, clientY)
          ?? isometricRenderer?.pickSettlement(clientX, clientY)
          ?? threeWorldRenderer?.pickSettlement(clientX, clientY) ?? null);
      }
      drawWorld();
    },
  });
  
  function resizeCanvas(): void {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(
      window.devicePixelRatio || 1,
      OBSERVER_CAMERA_CONTRACT.maxRenderDevicePixelRatio,
    );
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    characterLayer?.resize(rect.width, rect.height, dpr);
    try {
      if (threeWorldRenderer) {
        if (fastForwardRunning) threeResizeAfterFastForward = [rect.width, rect.height];
        else {
          threeResizeAfterFastForward = null;
          threeWorldRenderer.resize(rect.width, rect.height);
        }
      }
    } catch (error) {
      enterCanvasFailover('3D 화면 크기 조정에 실패했습니다.', error);
    }
    drawWorld();
  }
  
  function drawWorld(): void {
    if (worldViewOccluded || document.hidden) return;
    if (fieldRenderer) {
      const selected = observerStore.getSnapshot();
      try {
        fieldRenderer.draw({
          terrain, residents: residentSnapshot,
          civilization: selected.civilization,
          worldObjects: selected.worldObjects,
          environment: selected.environment,
          worldMinute: selected.world.minute,
          paused:selected.simulationSpeed===0,
          residentCloseup:!!closeupResident && selected.selectedResidentId===closeupResident,
          centerX, centerY, zoom, panX: localPanX, panZ: localPanZ,
          selectedResidentId: selected.selectedResidentId,
          selectedHumanTraceId: selected.selectedHumanTraceId,
          selectedSettlementId: selected.selectedSettlementId,
        });
      } catch (error) {
        enterCanvasFailover('현장 관찰 화면을 안전한 2D 화면으로 전환합니다.', error);
      }
    }
    if (isometricRenderer) {
      const selected = observerStore.getSnapshot();
      try {
        isometricRenderer.draw({
          terrain, residents: residentSnapshot,
          civilization: selected.civilization,
          centerX, centerY, zoom, panX: localPanX, panZ: localPanZ,
          selectedResidentId: selected.selectedResidentId,
          selectedHumanTraceId: selected.selectedHumanTraceId,
          selectedSettlementId: selected.selectedSettlementId,
        });
      } catch (error) {
        enterCanvasFailover('2.5D 화면을 복구 가능한 2D 화면으로 전환합니다.', error);
      }
    }
    legacyRenderer?.draw({
      terrain,
      residents: residentSnapshot,
      centerX,
      centerY,
      zoom,
      angle,
      panX: localPanX,
      panZ: localPanZ,
    });
  }
  
  function refresh(requireFreshActivity = false,present=true): WorldSessionSnapshot | null {
    if (!worldSession) return null;
  
    const queryStartedAt = performance.now();
    const snapshot = worldSession.refresh(requireFreshActivity);
    centerX = snapshot.centerX;
    centerY = snapshot.centerY;
    followResidents = snapshot.followResidents;
    residentSnapshot = snapshot.residents;
    terrain = snapshot.terrain;
  
    runtimeDiagnostics.recordCoreQuery(
      performance.now() - queryStartedAt,
      residentSnapshot.length,
      terrain.chunks.length,
    );
    observerStore.update({
      world: snapshot.overview,
      earthScenario: snapshot.earthScenario,
      earthSolar: snapshot.earthSolar,
      residents: residentSnapshot,
      terrain,
      environment: snapshot.environment,
      socialEvents: snapshot.socialEvents,
      civilization: snapshot.civilization,
      worldObjects: snapshot.worldObjects,
    });
    observerStore.updateCamera({
      centerChunkX: centerX,
      centerChunkY: centerY,
      angle,
      elevation,
      zoom,
      followResidents,
    });
    const selectedResidentId = observerStore.getSnapshot().selectedResidentId;
    shadowObserver.observe(snapshot.overview, residentSnapshot, selectedResidentId);
    residentAI.observe(snapshot.overview, residentSnapshot);
    try {
    threeWorldRenderer?.setSelectedResident(selectedResidentId);
    if (snapshot.terrainStaticChanged) {
      threeWorldRenderer?.setTerrain(terrain);
    } else {
      threeWorldRenderer?.setHumanTraces(terrain);
    }
    threeWorldRenderer?.setAuthoritativeSpatialTargets(
      snapshot.civilization,
      snapshot.worldObjects,
      terrain,
    );
    threeWorldRenderer?.setSelectedHumanTrace(observerStore.getSnapshot().selectedHumanTraceId);
    threeWorldRenderer?.setSelectedSettlement(observerStore.getSnapshot().selectedSettlementId);
    threeWorldRenderer?.setResidents(
      residentSnapshot,
      terrain,
      centerX,
      centerY,
    );
    threeWorldRenderer?.setSimulationMinute(
      Number(snapshot.overview.minute) || 0,
    );
    threeWorldRenderer?.setSocialEvents(
      snapshot.socialEvents,
      Number(snapshot.overview.minute) || 0,
    );
    threeWorldRenderer?.setEnvironment(snapshot.environment);
    threeWorldRenderer?.setCamera({
      centerChunkX: centerX,
      centerChunkY: centerY,
      angle,
      elevation,
      zoom,
      panX: localPanX,
      panZ: localPanZ,
    });
    } catch (error) {
      enterCanvasFailover('3D 세계 갱신에 실패했습니다.', error);
    }
    if(present)drawWorld();
    return snapshot;
  }
  
  function createWorld(seed: string): void {
    if (!worldSession || fastForwardRunning || viewNavigationPending) return;
    const requestedSeed = seed.trim();
    const effectiveSeed = requestedSeed || generateWorldSeed();
    worldSession.createWorld(effectiveSeed);
    activeEarthOrigin = null;
    resetAfterWorldCreated();
  }

  function createEarthWorld(latitude: number, longitude: number): boolean {
    if (!worldSession || fastForwardRunning || viewNavigationPending
      || !Number.isFinite(latitude) || !Number.isFinite(longitude))
      return false;
    const seed = generateWorldSeed();
    if (!worldSession.createEarthWorld(seed, latitude, longitude))
      return false;
    activeEarthOrigin = { latitudeDeg: latitude, longitudeDeg: longitude };
    resetAfterWorldCreated();
    return true;
  }

  function resetAfterWorldCreated(persist = true): void {
    storageWorld += 1;
    fieldRenderer?.resetWildlife();
    closeupResident=null;
    shadowObserver.resetWorld();
    residentAI.resetWorld();
    centerX = 0;
    centerY = 0;
    followResidents = false;
    localPanX = 0;
    localPanZ = 0;
    residentSnapshot = [];
    terrain = null;
    characterLayer?.clearResidents();
    fieldRenderer?.resetMotion();
    simulationClock?.resetAccumulator();
    observerStore.resetWorld();
    const newWorldSpeed = observerStore.getSnapshot().simulationSpeed;
    simulationClock?.setSpeed(newWorldSpeed);
    threeWorldRenderer?.setSimulationSpeed(newWorldSpeed);
    characterLayer?.setSimulationSpeed(newWorldSpeed);
    threeWorldRenderer?.resetSocialEvents();
    threeWorldRenderer?.setSelectedResident(null);
    threeWorldRenderer?.setSelectedHumanTrace(null);
    threeWorldRenderer?.setSelectedSettlement(null);
    refresh();
    // Building the initial terrain is presentation work, not elapsed life.
    // Start the new world's wall-clock baseline after that synchronous work.
    simulationClock?.resetAccumulator();
    if (persist) {
      void saveCheckpoint(Date.now());
    }
  }

  function selectResident(residentId: string | null): void {
    closeupResident=residentId;
    observerStore.selectResident(residentId);
    threeWorldRenderer?.setSelectedHumanTrace(null);
    threeWorldRenderer?.setSelectedSettlement(null);
    threeWorldRenderer?.setSelectedResident(
      observerStore.getSnapshot().selectedResidentId,
    );
  }

  function selectHumanTrace(id: string | null, focus = false): void {
    observerStore.selectHumanTrace(id);
    const selectedId = observerStore.getSnapshot().selectedHumanTraceId;
    threeWorldRenderer?.setSelectedResident(null);
    threeWorldRenderer?.setSelectedHumanTrace(selectedId);
    threeWorldRenderer?.setSelectedSettlement(observerStore.getSnapshot().selectedSettlementId);
    const trace = visibleHumanTraces(terrain).find(candidate => candidate.id === selectedId);
    if (!focus || !trace || !worldSession) return;
    const target = humanTraceFocus(trace);
    localPanX = target.panX;
    localPanZ = target.panZ;
    worldSession.moveObserver(target.centerChunkX - centerX, target.centerChunkY - centerY);
    refresh();
  }

  function selectSettlement(id: string | null, focus = false): void {
    observerStore.selectSettlement(id);
    const selectedId = observerStore.getSnapshot().selectedSettlementId;
    threeWorldRenderer?.setSelectedResident(null);
    threeWorldRenderer?.setSelectedHumanTrace(null);
    threeWorldRenderer?.setSelectedSettlement(selectedId);
    const settlement = observerStore.getSnapshot().civilization.settlements?.find(entry => entry.id === selectedId);
    if (!focus || !settlement || !worldSession) return;
    const target = humanTraceFocus(settlement);
    localPanX = target.panX;
    localPanZ = target.panZ;
    worldSession.moveObserver(target.centerChunkX - centerX, target.centerChunkY - centerY);
    refresh();
  }

  function focusObservation(event: ObservationEvent): void {
    if (!worldSession) return;

    const preferredResidentId = event.residentId
      && residentSnapshot.some((resident) => resident.id === event.residentId)
      ? event.residentId
      : event.targetResidentId
        && residentSnapshot.some(
          (resident) => resident.id === event.targetResidentId,
        )
        ? event.targetResidentId
        : null;

    const fallbackResident = preferredResidentId
      ? residentSnapshot.find(
          (resident) => resident.id === preferredResidentId,
        )
      : undefined;
    const gridX = event.focusGridX !== undefined
      && Number.isFinite(event.focusGridX)
      ? event.focusGridX
      : fallbackResident?.hasPosition
        ? fallbackResident.gridX
        : undefined;
    const gridY = event.focusGridY !== undefined
      && Number.isFinite(event.focusGridY)
      ? event.focusGridY
      : fallbackResident?.hasPosition
        ? fallbackResident.gridY
        : undefined;

    observerStore.focusObservation(event.id, preferredResidentId);
    threeWorldRenderer?.setSelectedHumanTrace(null);
    threeWorldRenderer?.setSelectedResident(preferredResidentId);
    threeWorldRenderer?.setSelectedSettlement(null);

    if (gridX === undefined || gridY === undefined) return;
    const target = humanTraceFocus({ gridX, gridY });
    followResidents = false;
    localPanX = target.panX;
    localPanZ = target.panZ;
    worldSession.moveObserver(
      target.centerChunkX - centerX,
      target.centerChunkY - centerY,
    );
    refresh();
  }
  
  function move(dx: number, dy: number): void {
    localPanX = 0;
    localPanZ = 0;
    worldSession?.moveObserver(dx, dy);
    refresh();
  }

  function recenterObserver(): void {
    closeupResident=null;
    if (!worldSession) return;
    localPanX = 0;
    localPanZ = 0;
    worldSession.recenterToResidents();
    refresh();
  }
  
  function setSimulationSpeed(speed: number): void {
    if (fastForwardRunning || viewNavigationPending) return;
    const canonicalSpeed = normalizeSimulationSpeed(speed);
    simulationClock?.setSpeed(canonicalSpeed);
    threeWorldRenderer?.setSimulationSpeed(canonicalSpeed);
    characterLayer?.setSimulationSpeed(canonicalSpeed);
    observerStore.update({ simulationSpeed: canonicalSpeed });
    refreshSafely();
  }

  function yieldToBrowser(): Promise<void> {
    // A background-priority task can stay queued while the page remains active.
    // Use one regular browser task so input and painting can run between batches.
    return new Promise<void>((resolve) => window.setTimeout(resolve, 0));
  }

  function resumeThreeAfterFastForward(): void {
    const pendingResize = threeResizeAfterFastForward;
    threeResizeAfterFastForward = null;
    const renderer = threeWorldRenderer;
    if (!renderer) return;
    try {
      // A backing-buffer resize during the freeze can blank the visible scene.
      if (pendingResize) renderer.resize(...pendingResize);
      renderer.breakFootTrafficContinuity();
      renderer.setFramesSuspended(false);
    } catch (error) {
      enterCanvasFailover('3D 관찰 화면을 다시 시작하지 못했습니다.', error);
    }
  }

  async function fastForwardDays(days: number): Promise<void> {
    if (!worldSession || fastForwardRunning || viewNavigationPending) return;

    const requestedDays = Math.floor(Number(days));
    if (
      !Number.isFinite(requestedDays)
      || requestedDays < 1
      || requestedDays > MAX_FAST_FORWARD_DAYS
    ) {
      observerStore.failFastForward(
        `건너뛸 일수는 1일부터 ${MAX_FAST_FORWARD_DAYS}일까지 입력해 주세요.`,
      );
      return;
    }

    const totalMinutes = requestedDays * MINUTES_PER_DAY;
    fastForwardRunning = true;
    shadowObserver.suspend(true);
    residentAI.suspend(true);
    simulationClock?.stop();
    try {
      threeWorldRenderer?.setFramesSuspended(true);
      characterLayer?.setAnimationSuspended(true);
      threeWorldRenderer?.breakFootTrafficContinuity();
      fieldRenderer?.resetMotion();
      const beforeSnapshot = refresh(true);
      if (!beforeSnapshot) throw new Error('고속 진행 전 세계 기록을 읽지 못했습니다.');
      assertCoreMinuteAdvanceCapacity(Number(beforeSnapshot.overview.minute), totalMinutes);
      const before = captureFastForwardState({
        world: beforeSnapshot.overview,
        residents: beforeSnapshot.residentDetails,
        civilization: beforeSnapshot.civilization,
        worldObjects: beforeSnapshot.worldObjects,
      });

      observerStore.beginFastForward(requestedDays, totalMinutes);

      let completedMinutes = 0;
      while (completedMinutes < totalMinutes) {
        if (stopped) return;
        const chunkMinutes = Math.min(
          FAST_FORWARD_CHUNK_MINUTES,
          totalMinutes - completedMinutes,
        );
        worldSession.runMinutes(chunkMinutes);
        completedMinutes += chunkMinutes;
        observerStore.updateFastForwardProgress(completedMinutes);
        await yieldToBrowser();
      }
      if (stopped) return;

      worldSession.recenterToResidents();
      threeWorldRenderer?.breakFootTrafficContinuity();
      fieldRenderer?.resetMotion();
      const afterSnapshot = refresh(true);
      if (!afterSnapshot) throw new Error('고속 진행 후 세계 기록을 읽지 못했습니다.');
      const after = captureFastForwardState({
        world: afterSnapshot.overview,
        residents: afterSnapshot.residentDetails,
        civilization: afterSnapshot.civilization,
        worldObjects: afterSnapshot.worldObjects,
      });

      observerStore.completeFastForward(
        buildFastForwardSummary(requestedDays, before, after),
      );
    } catch (error) {
      const message = error instanceof Error
        ? error.message
        : '고속 진행 중 알 수 없는 오류가 발생했습니다.';
      runtimeDiagnostics.recordCoreFailure();
      observerStore.failFastForward(message);
      console.error('LifeLens day fast-forward failed', error);
    } finally {
      fastForwardRunning = false;
      if (!stopped) {
        shadowObserver.suspend(false);
        residentAI.suspend(document.visibilityState !== 'visible', 'stopped');
      } else ownedCore?.dispose();
      simulationClock?.resetAccumulator();
      if (!stopped) {
        try {
          characterLayer?.setAnimationSuspended(false);
        } catch (error) {
          console.warn('LifeLens legacy fast-forward presentation recovery failed', error);
        }
        try {
          resumeThreeAfterFastForward();
        } catch (error) {
          console.warn('LifeLens 3D fast-forward presentation recovery failed', error);
        } finally {
          void saveCheckpoint(Date.now());
          if (document.visibilityState === 'visible') simulationClock?.start();
        }
      }
    }
  }
  
  function refreshSafely(): void {
    try {
      refresh();
    } catch (error) {
      runtimeDiagnostics.recordCoreFailure();
      console.warn('LifeLens observer refresh failed; simulation clock remains active', error);
    }
  }
  
  function startSimulationClock(): void {
    simulationClock?.stop();
    const initialSpeed = observerStore.getSnapshot().simulationSpeed;
    threeWorldRenderer?.setSimulationSpeed(initialSpeed);
    characterLayer?.setSimulationSpeed(initialSpeed);
    simulationClock = new SimulationClock({
      initialSpeed,
      onAdvance(minutes) {
        worldSession?.runMinutes(minutes);
      },
      onRefresh: refreshSafely,
      onError(phase, error) {
        if (phase === 'refresh') runtimeDiagnostics.recordCoreFailure();
        console.warn(`LifeLens simulation ${phase} failed; clock remains active`, error);
      },
    });
    if (document.visibilityState === 'visible') simulationClock.start();
  }
  
  const unbindActions = observerActions.bind({
    createWorld,
    navigateAfterViewCheckpoint,
    createEarthWorld,
    setSimulationSpeed,
    fastForwardDays,
    clearFastForwardResult: () => observerStore.clearFastForwardResult(),
    moveObserver: move,
    recenterObserver,
    recoverRendering: () => enterCanvasFailover('화면이 보이지 않아 수동 복구를 요청했습니다.'),
    setWorldViewOccluded: occluded => {
      worldViewOccluded = occluded;
      threeWorldRenderer?.setOccluded(occluded);
      characterLayer?.setOccluded(occluded);
      if (!occluded) drawWorld();
    },
    selectResident,
    selectHumanTrace,
    selectSettlement,
    focusObservation,
    clearObservationFocus: () => observerStore.clearObservationFocus(),
  });
  
  const resizeObserver = new ResizeObserver(resizeCanvas);
  resizeObserver.observe(canvas);
  
  async function boot(): Promise<void> {
    observerStore.setRuntime('loading');
  
    try {
      // Exclusive, non-stealable same-origin writer authority is acquired
      // BEFORE loading/restoring Core, creating a world, or scheduling ticks.
      const lease = await acquireWorldWriterLease();
      if (stopped) { lease.release(); return; }
      worldWriterLease = lease;
      void lease.lost.then(error => stopForLostWriter(lease, error));
      if (!lease.active) return;
      await initializePresentation();
      if (stopped || !lease.active) return;
      // Availability alone is not restore compatibility. Read after taking
      // the writer lease, and test each client before attaching any observers.
      const durable = await readPersistedWorld();
      if (stopped || !lease.active) return;
      // The exact-lineage handoff may require a newer Core than the
      // durable base. Test it before any fallback can acquire write authority.
      const handoff = readTabExitCheckpoint(durable);
      const guardedHandoff = handoff && checkpointRequiresFamilyPlanningReader(handoff)
        ? handoff : null;
      const core = await LifeLensCoreBridge.connect(undefined, candidate => {
        if (stopped || !worldWriterLease?.active) throw Error('월드 실행이 중단되었습니다.');
        if (durable) restoreDurableRuntime(candidate, durable);
        if (guardedHandoff) restoreDurableRuntime(candidate, guardedHandoff);
      });
      if (stopped || !lease.active) { core.dispose(); return; }
      ownedCore = core;
      let saved = durable;
      if (durable && guardedHandoff) {
        // Candidate verification left this exact snapshot loaded. A failed
        // CAS must neither discard it nor advance the older durable world.
        try {
          await writePersistedWorld(guardedHandoff, durable, lease);
          saved = guardedHandoff;
        } catch (error) {
          core.dispose();
          ownedCore = null;
          throw error;
        }
      } else if (durable && handoff) {
        // Ordinary optional handoffs still fall back to the durable record
        // on corruption or an unsuccessful promotion.
        try {
          restoreDurableRuntime(core, handoff);
          await writePersistedWorld(handoff,durable,lease);
          saved = handoff;
        } catch {
          if (stopped || !lease.active) return;
          restoreDurableRuntime(core, durable);
        }
      }
      if (stopped || !lease.active) return;
      clearTabExitCheckpoint();
      worldSession = new WorldSession(core, residentContinuity, Boolean(saved));
      shadowObserver.attach(core);
      residentAI.attach(core);
      residentAI.suspend(document.visibilityState !== 'visible', 'stopped');
      residentAI.startAutomatically();
      authoritativeWorldReady = true;
      if (saved) {
        lastDurableCheckpoint = saved;
        firstRestoredPredecessor = saved;
        // Old wall timestamps only order saves; never imply skipped Core minutes.
        activeEarthOrigin = saved.earthOrigin;
        resetAfterWorldCreated(false);
      } else {
        createWorld('');
      }
      observerStore.setRuntime('ready');
      startSimulationClock();
    } catch (error) {
      authoritativeWorldReady = false;
      worldWriterLease?.release();
      worldWriterLease = null;
      if (stopped) return;
      const message = error instanceof Error ? error.message : String(error);
      console.error('LifeLensCore boot failed', error);
      observerStore.setRuntime('error', message);
      drawWorld();
    }
  }
  
  document.addEventListener('visibilitychange', onWorldVisibility);
  window.addEventListener('pagehide', onWorldPageHide);
  window.addEventListener('pageshow', onWorldPageShow);
  // At most one periodic snapshot may wait on storage. Explicit lifecycle
  // checkpoints still capture immediately and keep their original ordering.
  let periodicCheckpointPending = false;
  const checkpointTimer = window.setInterval(async () => {
    if (!periodicCheckpointPending && !fastForwardRunning && !viewNavigationPending
      && document.visibilityState === 'visible' && worldSession) {
      periodicCheckpointPending = true;
      try {
        await saveCheckpoint(Date.now());
      } finally {
        periodicCheckpointPending = false;
      }
    }
  }, 15000);

  // Interpolate presentation between authoritative half-second Core reads.
  const fieldMotionTimer=window.setInterval(()=>{
    if(fieldRenderer && worldSession && !fastForwardRunning
      && observerStore.getSnapshot().simulationSpeed>0)drawWorld();
  },100);
  void boot();
  return () => {
    window.clearInterval(fieldMotionTimer);
    window.clearInterval(checkpointTimer);
    document.removeEventListener('visibilitychange', onWorldVisibility);
    window.removeEventListener('pagehide', onWorldPageHide);
    window.removeEventListener('pageshow', onWorldPageShow);
    stopped = true;
    // Flush already-captured checkpoint writes before another tab may
    // acquire Core authority; no new writes after stopped becomes true.
    const lease = worldWriterLease;
    worldWriterLease = null;
    const releaseWriter = () => lease?.release();
    // Cleanup consumes only its own branch. A rejected queue still reaches
    // the original save waiters without producing an unhandled teardown error.
    void pendingSaves.then(releaseWriter, releaseWriter);
    shadowObserver.dispose();
    residentAI.dispose();
    simulationClock?.stop();
    unbindActions();
    resizeObserver.disconnect();
    cameraInput.dispose();
    threeWorldRenderer?.dispose();
    fieldRenderer?.dispose();
    characterLayer?.dispose();
    renderFailureBanner?.remove();
    storageBanner?.remove();
    observerStore.setWorldStorageNotice(null);
    // Yielded fast-forward work retains its Core until it finishes.
    if (!fastForwardRunning) ownedCore?.dispose();
    worldSession = null;
  };
  }


