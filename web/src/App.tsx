import { useEffect, useRef, useState } from 'react';
import { startObserverEngine } from './observer-engine';
import {
  SIMULATION_SPEED_MODES,
  WORLD_GRID_CONTRACT,
  simulationTimeHint,
} from './runtime/lifelens-contract';
import { observerActions } from './state/observer-actions';
import { observerStore } from './state/observer-store';
import { useFastForwardSnapshot, useObserverPresentationSnapshot } from './state/use-observer-snapshot';
import {
  ObserverMetrics,
  ResidentReadout,
  RuntimeBadge,
  SelectedResidentReadout,
  WorldOverlay,
} from './ui/observer-readout';
import { DiagnosticsPanel } from './ui/diagnostics-panel';
import {
  ObservationFeedPanel,
  ObservationFocusBanner,
} from './ui/observation-feed';
import { RenderModeControl } from './ui/render-mode-control';
import { RenderPerformancePanel } from './ui/render-performance-panel';
import { HumanTraceDetail, HumanTracePanel } from './ui/human-traces';
import { WorldActivityPanel } from './ui/world-activity';
import { SettlementDetail } from './ui/settlement-detail';
import { FastForwardControl } from './ui/fast-forward-control';
import { EarthGlobePreview } from './ui/earth-globe-preview';
import { RegionMapPreview } from './ui/region-map-preview';
import { readRenderMode, writeRenderMode, urlForRenderMode } from './render/render-mode';
import { readWorldVisualStyle, urlForWorldVisualStyle } from './render/world-visual-style';
import { useCanvasCompatibilityProfile } from './runtime/device-performance';
import { visibleHumanTraces } from './state/human-traces';
import { formatResidentName } from './ui/observer-format';
import { recentResidentArtifactRepairOutcome, recentResidentGatherAndMealOutcome } from './ui/resident-experiences';
import { residentGatherReason, residentStatusText } from './ui/resident-status';
import type { ObservationEvent } from './state/observation-feed';
import type { EarthPreviewGeoPoint } from './earth/globe-region-picking';

import { MOBILE_OBSERVER_QUERY, MobileObservationControls, ObserverIcon, type ObserverModalView as MobileModalView } from './ui/observer-controls';

function FastForwardWorldStatus() {
  const state = useFastForwardSnapshot();
  if (state.status !== 'running') return null;
  return (
    <div className="fast-forward-world-status" aria-live="polite">
      <strong>세계 변화 계산 중</strong>
      <span>
        {Math.round(state.progress01 * 100)}%
        {' · '}
        {Math.floor(state.completedMinutes / 1440)}일 /
        {' '}{state.requestedDays}일
      </span>
    </div>
  );
}

function LiveFastForwardControl({ disabled, showStorageNotice }: {
  disabled: boolean;
  showStorageNotice?: boolean;
}) {
  const state = useFastForwardSnapshot();
  return <FastForwardControl state={state} disabled={disabled} showStorageNotice={showStorageNotice} />;
}

function Topbar({ onOpenGlobe, globeOpen, onOpenRegion, regionOpen }: {
  onOpenGlobe: () => void;
  globeOpen: boolean;
  onOpenRegion: (event: React.MouseEvent<HTMLButtonElement>) => void;
  regionOpen: boolean;
}) {
  const snapshot = useObserverPresentationSnapshot();

  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand-mark"><ObserverIcon name="leaf" /></span>
        <div className="brand-name"><strong>라이프렌즈</strong><span>삶이 이어지는 세계</span></div>
      </div>
      <div className="earth-topbar-actions">
        <a className="earth-globe-open asset-credits-link" href="./vendor/wildlife/CREDITS.html"
          target="_blank" rel="noopener noreferrer">3D 자산 출처</a>
        <button className="earth-globe-open" type="button" aria-pressed={regionOpen} onClick={onOpenRegion}>
          {regionOpen ? '지역 관찰' : '지역 지도'}
        </button>
        <button className="earth-globe-open" type="button" aria-pressed={globeOpen} onClick={onOpenGlobe}>
          {globeOpen ? '주민 관찰' : '지구 관찰'}
        </button>
        <RuntimeBadge runtime={snapshot.runtime} />
      </div>
    </header>
  );
}

type PinnedObservation = { worldSeed: string; event: ObservationEvent };

function WorldViewport({
  mobileView,
  onMobileView,
  onOpenRecord,
}: {
  mobileView: MobileModalView;
  onMobileView: (view: MobileModalView) => void;
  onOpenRecord: (selection: PinnedObservation) => void;
}) {
  const snapshot = useObserverPresentationSnapshot();
  const resident = snapshot.residents.find(person => person.id === snapshot.selectedResidentId);
  const gatherReason = resident && residentGatherReason(resident);
  const foodOutcome = resident && recentResidentGatherAndMealOutcome(resident, snapshot.world.minute);
  const repairOutcome = resident && recentResidentArtifactRepairOutcome(resident, snapshot.world.minute);
  const [viewSwitchPending, setViewSwitchPending] = useState(false);
  const activeRenderMode = readRenderMode();
  const experimentalWorldStyleAvailable = !useCanvasCompatibilityProfile() && activeRenderMode === 'three-world';
  const currentWorldStyle = readWorldVisualStyle();
  const focusedObservation = snapshot.focusedObservationId
    ? snapshot.observations.find(
        (event) => event.id === snapshot.focusedObservationId,
      ) ?? null
    : null;

  return (
    <section className={`world ${activeRenderMode === 'field-canvas' ? 'field-observer-world' : ''}`}>
      <canvas id="worldCanvas" aria-label="라이프렌즈 세계 관찰 화면" />
      <canvas id="threeWorldCanvas" aria-label="라이프렌즈 3차원 세계" />
      <canvas id="characterCanvas" aria-label="라이프렌즈 주민" />
      <WorldOverlay snapshot={snapshot} />
      <button
        type="button"
        className="isometric-view-switch"
        aria-label={activeRenderMode === 'field-canvas' ? '지역 2.5D 지도 열기' : '현장 2.5D 관찰 화면 열기'}
        title="현장은 주민과 실제 Core 환경을 근접 스프라이트로 관찰하고, 지역 지도는 지형과 정착지를 넓게 탐색합니다."
        disabled={viewSwitchPending || snapshot.runtime.status !== 'ready' || snapshot.fastForward.status === 'running'}
        aria-busy={viewSwitchPending}
        onClick={() => {
          if (viewSwitchPending) return;
          const next = activeRenderMode === 'field-canvas' ? 'isometric-canvas' : 'field-canvas';
          setViewSwitchPending(true);
          void observerActions.navigateAfterViewCheckpoint(() => {
            writeRenderMode(next);
            window.location.assign(urlForRenderMode(window.location.href, next));
          }).finally(() => setViewSwitchPending(false));
        }}
      >
        {activeRenderMode === 'field-canvas' ? '지역 2.5D 지도' : '현장 2.5D'}
      </button>
      {experimentalWorldStyleAvailable && (
        <button
          type="button"
          className="world-style-switch"
          aria-label={currentWorldStyle === 'illustrated' ? '기존 환경 스타일로 전환' : '일러스트 환경 스타일로 전환'}
          title="실험용 화면 스타일 · 주민 행동과 저장 데이터는 변경되지 않습니다."
          onClick={() => {
            const next = currentWorldStyle === 'illustrated' ? 'classic' : 'illustrated';
            window.location.assign(urlForWorldVisualStyle(window.location.href, next));
          }}
        >
          {currentWorldStyle === 'illustrated' ? '환경: 기존 보기' : '환경: 그림풍 보기'}
        </button>
      )}


      {focusedObservation ? (
        <ObservationFocusBanner
          event={focusedObservation}
          onClear={() => observerActions.clearObservationFocus()}
        />
      ) : null}

      <FastForwardWorldStatus />

      {resident && mobileView === null && (
        <aside className="mobile-resident-observation" aria-label="선택한 주민">
          <div>
            <strong>{formatResidentName(resident.name)}</strong>
            <p>{residentStatusText(resident, snapshot.residents, snapshot.worldObjects)}</p>
            {gatherReason && <p className="resident-gather-reason">{gatherReason}</p>}
            {foodOutcome && <p className="resident-food-outcome">{foodOutcome}</p>}
            {repairOutcome && <p className="resident-repair-outcome">{repairOutcome}</p>}
          </div>
          <button type="button" onClick={() => onMobileView('resident')}>상세 보기</button>
        </aside>
      )}
      <MobileObservationControls
        view={mobileView}
        onView={onMobileView}
        firstLookEnabled={activeRenderMode === 'field-canvas' && Boolean(snapshot.world.worldSeed)}
        onOpenRecord={(event) => {
          const seed = snapshot.world.worldSeed;
          if (seed !== undefined && seed !== null) onOpenRecord({ worldSeed: String(seed), event });
        }}
      />

      <div
        id="errorCard"
        className={`error-card ${snapshot.runtime.status === 'error' ? '' : 'hidden'}`}
      >
        <strong>시뮬레이션 코어 연결 실패</strong>
        <span id="errorText">
          {snapshot.runtime.errorMessage
            ? snapshot.runtime.errorMessage.slice(0, 650)
            : '시뮬레이션 코어를 불러오지 못했습니다. 다시 실행해 주세요.'}
        </span>
        <button type="button" className="runtime-retry"
          onClick={() => window.location.reload()}>
          다시 연결
        </button>
      </div>
    </section>
  );
}

function ObserverPanel({
  onViewPlace,
}: {
  onViewPlace: () => void;
}) {
  const snapshot = useObserverPresentationSnapshot();
  const panelRef = useRef<HTMLElement>(null);
  const [seed, setSeed] = useState('');
  const [seedError, setSeedError] = useState(false);
  const controlsDisabled = snapshot.runtime.status !== 'ready'
    || snapshot.fastForward.status === 'running';
  const selectedResident = snapshot.selectedResidentId
    ? snapshot.residents.find(
      (resident) => resident.id === snapshot.selectedResidentId,
    ) ?? null
    : null;
  const observedTraces = visibleHumanTraces(snapshot.terrain);
  const selectedTrace = observedTraces.find(trace => trace.id === snapshot.selectedHumanTraceId);

  useEffect(() => {
    if (panelRef.current) panelRef.current.scrollTop = 0;
  }, [snapshot.selectedResidentId]);

  const createWorld = (): void => {
    if (controlsDisabled || !window.confirm('현재 세계를 종료하고 새 월드를 생성할까요?')) return;
    setSeedError(false);
    observerActions.createWorld('');
  };

  const createWorldFromSeed = (): void => {
    const trimmed = seed.trim();
    if (!trimmed) {
      setSeedError(true);
      return;
    }

    if (controlsDisabled || !window.confirm(`현재 세계를 종료하고 시드 #${trimmed}로 다시 시작할까요?`)) return;
    setSeedError(false);
    observerActions.createWorld(trimmed);
  };

  return (
    <aside id="observer-panel" ref={panelRef} className="observer desktop-observer">
      <section className="panel">
        <h2>{selectedTrace ? '선택한 장소' : '선택한 삶'}</h2>
        {selectedTrace ? (
          <HumanTraceDetail
            trace={selectedTrace}
            residents={snapshot.residents}
            onClose={() => observerActions.selectHumanTrace(null)}
          />
        ) : (
          <SelectedResidentReadout
            resident={selectedResident}
            minute={snapshot.world.minute}
            residents={snapshot.residents}
            worldObjects={snapshot.worldObjects}
            onClear={() => observerActions.selectResident(null)}
          />
        )}
      </section>

      <section className="panel">
        <h2>생활 흔적</h2>
        <HumanTracePanel
          terrain={snapshot.terrain}
          selectedId={snapshot.selectedHumanTraceId}
          onFocus={(id) => {
            observerActions.selectHumanTrace(id, true);
            onViewPlace();
          }}
        />
      </section>

      <section className="panel">
        <h2>월드</h2>
        <div className="button-row single">
          <button onClick={createWorld} disabled={controlsDisabled}>
            새 월드
          </button>
        </div>

        <details className="seed-replay">
          <summary>시드로 동일한 세계 재현</summary>
          <label className="field">
            월드 시드
            <input
              inputMode="numeric"
              value={seed}
              autoComplete="off"
              placeholder="재현할 시드 입력"
              onChange={(event) => {
                setSeed(event.target.value);
                if (seedError) setSeedError(false);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') createWorldFromSeed();
              }}
            />
          </label>
          <p className={`field-error ${seedError ? '' : 'hidden'}`}>
            재현할 월드 시드를 입력해 주세요.
          </p>
          <button
            type="button"
            onClick={createWorldFromSeed}
            disabled={controlsDisabled}
          >
            이 시드로 생성
          </button>
        </details>

        <div className="time-speed-control" aria-label="시뮬레이션 관찰 속도">
          {SIMULATION_SPEED_MODES.map((preset) => (
            <button
              key={preset.speed}
              type="button"
              title={preset.title}
              className={snapshot.simulationSpeed === preset.speed ? 'active' : ''}
              onClick={() => observerActions.setSimulationSpeed(preset.speed)}
              disabled={controlsDisabled}
              aria-pressed={snapshot.simulationSpeed === preset.speed}
            >
              {preset.label}
            </button>
          ))}
        </div>
        <p className="hint">{simulationTimeHint()}</p>

        <LiveFastForwardControl disabled={snapshot.runtime.status !== 'ready'} />
      </section>

      <section className="panel">
        <h2>관찰 정보</h2>
        <ObserverMetrics snapshot={snapshot} />
      </section>

      <section className="panel">
        <h2>월드 활동</h2>
        <WorldActivityPanel
          civilization={snapshot.civilization}
          worldObjects={snapshot.worldObjects}
          residents={snapshot.residents}
          visibleTraces={observedTraces}
          onFocusResourceTrace={(id) => {
            observerActions.selectHumanTrace(id, true);
            onViewPlace();
          }}
          onFocusGrid={(gridX, gridY) => {
            const targetChunkX = Math.floor(
              gridX / WORLD_GRID_CONTRACT.gridCellsPerChunk,
            );
            const targetChunkY = Math.floor(
              gridY / WORLD_GRID_CONTRACT.gridCellsPerChunk,
            );
            observerActions.moveObserver(
              targetChunkX - snapshot.camera.centerChunkX,
              targetChunkY - snapshot.camera.centerChunkY,
            );
            onViewPlace();
          }}
        />
      </section>

      <section className="panel">
        <h2>최근 관찰 포착</h2>
        <ObservationFeedPanel
          observations={snapshot.observations}
          onFocus={(event) => {
            observerActions.focusObservation(event);
            onViewPlace();
          }}
        />
      </section>

      <section className="panel">
        <ResidentReadout
          residents={snapshot.residents}
          worldObjects={snapshot.worldObjects}
          selectedResidentId={snapshot.selectedResidentId}
          onSelect={(residentId) => observerActions.selectResident(residentId)}
        />
      </section>

      <section className="panel">
        <h2>카메라</h2>
        <button
          onClick={() => observerActions.recenterObserver()}
          disabled={controlsDisabled}
        >
          현재 주민 위치로 돌아가기
        </button>
        <p className="hint">
          모바일: 한 손가락 드래그 회전 · 두 손가락 이동 팬 · 핀치 줌 · 컴퓨터: 우클릭 회전 · 중클릭 팬 · 휠 줌
        </p>
      </section>

      <DiagnosticsPanel />
      <RenderPerformancePanel />
      <details className="panel">
        <summary>화면이 보이지 않을 때</summary>
        <button type="button" onClick={() => observerActions.recoverRendering()}>
          3D 화면이 하얗거나 멈췄다면 2D 비상 관찰로 복구
        </button>
        <p className="hint">
          저장된 세계와 시뮬레이션은 그대로 유지됩니다. 다음 접속에는 3D를 다시 시도합니다.
        </p>
      </details>
      <RenderModeControl />
    </aside>
  );
}

function MobileObserverModal({
  view,
  pinnedObservation,
  onView,
  onClose,
}: {
  view: MobileModalView;
  pinnedObservation?: PinnedObservation;
  onView: (view: MobileModalView) => void;
  onClose: () => void;
}) {
  const snapshot = useObserverPresentationSnapshot();
  const [seed, setSeed] = useState('');
  const [seedError, setSeedError] = useState(false);
  const [seedCopied, setSeedCopied] = useState(false);
  const [seedReplaying, setSeedReplaying] = useState(false);
  const [seedReplayFailed, setSeedReplayFailed] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const isOpen = view !== null;
  const residentDetail = view === 'resident';

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !isOpen) return;
    if (residentDetail) dialog.show();
    else dialog.showModal();
    return () => { if (dialog.open) dialog.close(); };
  }, [isOpen, residentDetail]);

  useEffect(() => {
    bodyRef.current?.scrollTo(0, 0);
    titleRef.current?.focus({ preventScroll: true });
  }, [view]);
  const controlsDisabled = snapshot.runtime.status !== 'ready'
    || snapshot.fastForward.status === 'running';
  const selectedResident = snapshot.selectedResidentId
    ? snapshot.residents.find(
        (resident) => resident.id === snapshot.selectedResidentId,
      ) ?? null
    : null;
  const observedTraces = visibleHumanTraces(snapshot.terrain);
  const selectedTrace = observedTraces.find(trace => trace.id === snapshot.selectedHumanTraceId);
  const currentSeed = snapshot.world.worldSeed;

  useEffect(() => {
    setSeedCopied(false);
  }, [view, currentSeed]);

  if (!view) return null;

  const createWorld = (): void => {
    if (controlsDisabled || !window.confirm('현재 세계를 종료하고 새 월드를 생성할까요?')) return;
    setSeedError(false);
    observerActions.createWorld('');
    onClose();
  };

  const createWorldFromSeed = (): void => {
    const trimmed = seed.trim();
    if (!trimmed) {
      setSeedError(true);
      return;
    }
    if (controlsDisabled || !window.confirm(`현재 세계를 종료하고 시드 #${trimmed}로 다시 시작할까요?`)) {
      return;
    }

    setSeedError(false);
    observerActions.createWorld(trimmed);
    onClose();
  };

  const replayCurrentSeed = async (): Promise<void> => {
    if (seedReplaying || currentSeed === undefined || currentSeed === null) return;
    const value = String(currentSeed);
    if (!window.confirm(`현재 세계를 종료하고 시드 #${value}로 처음부터 재현할까요?`)) {
      return;
    }
    setSeedReplaying(true);
    setSeedReplayFailed(false);
    try {
      if (await observerActions.replayCurrentSeed(value)) onClose();
      else setSeedReplayFailed(true);
    } catch {
      setSeedReplayFailed(true);
    } finally {
      setSeedReplaying(false);
    }
  };

  const copyCurrentSeed = async (): Promise<void> => {
    if (currentSeed === undefined || currentSeed === null) return;
    try {
      await navigator.clipboard.writeText(String(currentSeed));
      setSeedCopied(true);
    } catch {
      setSeedCopied(false);
    }
  };

  const title = {
    menu: '관찰 메뉴',
    residents: '주민',
    resident: selectedResident ? formatResidentName(selectedResident.name) : '주민 상세',
    seed: '현재 월드 시드',
    events: '최근 관찰',
    traces: '생활 흔적',
    activity: '월드 활동',
    world: '월드 설정',
  }[view];

  const focusGrid = (gridX: number, gridY: number): void => {
    const targetChunkX = Math.floor(
      gridX / WORLD_GRID_CONTRACT.gridCellsPerChunk,
    );
    const targetChunkY = Math.floor(
      gridY / WORLD_GRID_CONTRACT.gridCellsPerChunk,
    );
    observerActions.moveObserver(
      targetChunkX - snapshot.camera.centerChunkX,
      targetChunkY - snapshot.camera.centerChunkY,
    );
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      className={`mobile-modal-backdrop${residentDetail ? ' mobile-resident-detail-backdrop' : ''}`}
      aria-labelledby="mobile-modal-title"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onKeyDown={(event) => {
        if (residentDetail && event.key === 'Escape') {
          event.preventDefault();
          onClose();
        }
      }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className={`mobile-modal mobile-modal-${view}`}
      >
        <div className="mobile-sheet-handle" aria-hidden="true" />
        <header className="mobile-modal-header">
          {view !== 'menu' ? (
            <button
              type="button"
              className="mobile-modal-back"
              onClick={() => onView('menu')}
              aria-label="관찰 메뉴로 돌아가기"
            >
              ‹
            </button>
          ) : <span className="mobile-modal-header-spacer" />}
          <h2 id="mobile-modal-title" ref={titleRef} tabIndex={-1}>{title}</h2>
          <button
            type="button"
            className="mobile-modal-close"
            onClick={onClose}
            aria-label="팝업 닫기"
          >
            ×
          </button>
        </header>

        <div className="mobile-modal-body" ref={bodyRef}>
          {view === 'menu' && (
            <>
              <p className="mobile-menu-intro">작은 일상부터 세계의 변화까지, 궁금한 곳을 살펴보세요.</p>
              <div className="mobile-world-summary">
                <button type="button" onClick={() => onView('seed')}>
                  <span>현재 시드</span>
                  <b>#{currentSeed ?? '—'}</b>
                </button>
                <div>
                  <span>생존 인구</span>
                  <b>{snapshot.world.livingResidents ?? '—'}명</b>
                </div>
              </div>

              <div className="mobile-menu-grid">
                <button type="button" onClick={() => onView('residents')}>
                  <ObserverIcon name="people" /><strong>주민</strong>
                  <span>삶과 욕구 확인</span>
                </button>
                <button type="button" onClick={() => onView('events')}>
                  <ObserverIcon name="journal" /><strong>최근 관찰</strong>
                  <span>주요 사건 보기</span>
                </button>
                <button type="button" onClick={() => onView('traces')}>
                  <ObserverIcon name="trace" /><strong>생활 흔적</strong>
                  <span>시설과 흔적 보기</span>
                </button>
                <button type="button" onClick={() => onView('activity')}>
                  <ObserverIcon name="activity" /><strong>월드 활동</strong>
                  <span>자원과 문명 활동</span>
                </button>
                <button type="button" onClick={() => onView('world')}>
                  <ObserverIcon name="settings" /><strong>월드 설정</strong>
                  <span>시간 · 카메라 · 재현</span>
                </button>
              </div>
              <a className="mobile-asset-credits" href="./vendor/wildlife/CREDITS.html" target="_blank" rel="noopener noreferrer">3D 자산 출처 ↗</a>
            </>
          )}

          {view === 'residents' && (
            <ResidentReadout
              residents={snapshot.residents}
              worldObjects={snapshot.worldObjects}
              selectedResidentId={snapshot.selectedResidentId}
              onSelect={(residentId) => {
                observerActions.selectResident(residentId);
                onClose();
              }}
            />
          )}

          {view === 'resident' && (
            <SelectedResidentReadout
              resident={selectedResident}
              minute={snapshot.world.minute}
              residents={snapshot.residents}
              worldObjects={snapshot.worldObjects}
              onClear={() => {
                observerActions.selectResident(null);
                onView('residents');
              }}
            />
          )}

          {view === 'seed' && (
            <div className="mobile-seed-detail">
              <span>현재 실행 중인 월드 시드</span>
              <strong>#{currentSeed ?? '—'}</strong>
              <p>
                이 값으로 같은 월드를 처음부터 다시 생성할 수 있습니다.
              </p>
              <div className="mobile-action-row">
                <button
                  type="button"
                  onClick={() => void copyCurrentSeed()}
                  disabled={currentSeed === undefined || currentSeed === null}
                >
                  {seedCopied ? '복사됨' : '시드 복사'}
                </button>
                <button
                  type="button"
                  onClick={() => void replayCurrentSeed()}
                  aria-busy={seedReplaying}
                  disabled={
                    controlsDisabled || seedReplaying
                    || currentSeed === undefined
                    || currentSeed === null
                  }
                >
                  {seedReplaying ? '재현 저장 중…' : '이 시드로 재현'}
                </button>
              </div>
              {seedReplayFailed && <p role="alert">재현을 저장하지 못했습니다. 기존 월드를 교체하지 않았습니다.</p>}
            </div>
          )}

          {view === 'events' && (
            <ObservationFeedPanel
              observations={snapshot.observations}
              pinned={pinnedObservation?.worldSeed === String(currentSeed) ? pinnedObservation.event : undefined}
              onFocus={(event) => {
                observerActions.focusObservation(event);
                onClose();
              }}
            />
          )}

          {view === 'traces' && (
            <>
              {selectedTrace ? (
                <HumanTraceDetail
                  trace={selectedTrace}
                  residents={snapshot.residents}
                  onClose={() => observerActions.selectHumanTrace(null)}
                />
              ) : null}
              <HumanTracePanel
                terrain={snapshot.terrain}
                selectedId={snapshot.selectedHumanTraceId}
                onFocus={(id) => {
                  observerActions.selectHumanTrace(id, true);
                }}
              />
            </>
          )}

          {view === 'activity' && (
            <WorldActivityPanel
              civilization={snapshot.civilization}
              worldObjects={snapshot.worldObjects}
              residents={snapshot.residents}
              visibleTraces={observedTraces}
              onFocusResourceTrace={(id) => {
                observerActions.selectHumanTrace(id, true);
                onView('traces');
              }}
              onFocusGrid={focusGrid}
            />
          )}

          {view === 'world' && (
            <div className="mobile-world-controls">
              <section>
                <h3>관찰 속도</h3>
                <div className="time-speed-control" aria-label="시뮬레이션 관찰 속도">
                  {SIMULATION_SPEED_MODES.map((preset) => (
                    <button
                      key={preset.speed}
                      type="button"
                      title={preset.title}
                      className={snapshot.simulationSpeed === preset.speed ? 'active' : ''}
                      onClick={() => observerActions.setSimulationSpeed(preset.speed)}
                      disabled={controlsDisabled}
                      aria-pressed={snapshot.simulationSpeed === preset.speed}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <p className="hint">{simulationTimeHint()}</p>
                <LiveFastForwardControl disabled={snapshot.runtime.status !== 'ready'} showStorageNotice />
              </section>

              <section>
                <h3>카메라</h3>
                <p className="hint">한 손가락 드래그로 방향 회전 · 두 손가락으로 화면 이동 · 손가락을 벌려 확대</p>
                <button
                  type="button"
                  className="mobile-full-button"
                  onClick={() => {
                    observerActions.recenterObserver();
                    onClose();
                  }}
                  disabled={controlsDisabled}
                >
                  현재 주민 위치로 돌아가기
                </button>
              </section>

              <RenderPerformancePanel />
              <details className="mobile-settings-disclosure">
                <summary>화면이 보이지 않을 때</summary>
              <section>
                <h3>화면 복구</h3>
                <button
                  type="button"
                  className="mobile-full-button"
                  onClick={() => {
                    observerActions.recoverRendering();
                    onClose();
                  }}
                >
                  3D 화면이 하얗거나 멈췄다면 2D 비상 관찰로 복구
                </button>
                <p className="hint">
                  저장된 세계와 시뮬레이션은 그대로 유지됩니다. 다음 접속에는 3D를 다시 시도합니다.
                </p>
              </section>
              </details>

              <details className="mobile-settings-disclosure">
                <summary>새 세계 · 시드로 다시 시작</summary>
              <section>
                <h3>월드</h3>
                <div className="mobile-current-seed">
                  <span>현재 시드</span>
                  <b>#{currentSeed ?? '—'}</b>
                </div>
                <button
                  type="button"
                  className="mobile-full-button"
                  onClick={createWorld}
                  disabled={controlsDisabled}
                >
                  새 월드
                </button>

                <label className="field mobile-seed-input">
                  시드로 동일한 세계 재현
                  <input
                    inputMode="numeric"
                    value={seed}
                    autoComplete="off"
                    placeholder="재현할 시드 입력"
                    onChange={(event) => {
                      setSeed(event.target.value);
                      if (seedError) setSeedError(false);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') createWorldFromSeed();
                    }}
                  />
                </label>
                <p className={`field-error ${seedError ? '' : 'hidden'}`}>
                  재현할 월드 시드를 입력해 주세요.
                </p>
                <button
                  type="button"
                  className="mobile-full-button"
                  onClick={createWorldFromSeed}
                  disabled={controlsDisabled}
                >
                  입력한 시드로 생성
                </button>
              </section>
              </details>

              <section>
                <h3>관찰 정보</h3>
                <ObserverMetrics snapshot={snapshot} />
              </section>
            </div>
          )}
        </div>
      </section>
    </dialog>
  );
}

export default function App() {
  const [{ view: mobileModal, pinnedObservation }, setMobileDialog] = useState<{
    view: MobileModalView;
    pinnedObservation?: PinnedObservation;
  }>({ view: null });
  const setMobileModal = (view: MobileModalView) => setMobileDialog({ view });
  const [showEarthGlobe, setShowEarthGlobe] = useState(false);
  const [showRegionMap, setShowRegionMap] = useState(false);
  const regionMapOpener = useRef<HTMLButtonElement | null>(null);
  const [mobileViewport, setMobileViewport] = useState(() => window.matchMedia(MOBILE_OBSERVER_QUERY).matches);
  const snapshot = useObserverPresentationSnapshot();

  useEffect(() => {
    const media = window.matchMedia(MOBILE_OBSERVER_QUERY);
    const onChange = () => {
      setMobileViewport(media.matches);
      if (!media.matches) setMobileDialog({ view: null });
    };
    onChange();
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (
      snapshot.selectedHumanTraceId
      && window.matchMedia(MOBILE_OBSERVER_QUERY).matches
    ) {
      setMobileDialog({ view: 'traces' });
    }
  }, [snapshot.selectedHumanTraceId]);

  useEffect(() => {
    try {
      return startObserverEngine();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error('LifeLens observer engine startup failed', error);
      observerStore.setRuntime('error', message);
    }
  }, []);

  useEffect(() => {
    observerActions.setWorldViewOccluded(showEarthGlobe || showRegionMap);
    return () => observerActions.setWorldViewOccluded(false);
  }, [showEarthGlobe, showRegionMap]);

  return (
    <div id="app">
      <Topbar
        globeOpen={showEarthGlobe}
        onOpenGlobe={() => { setShowRegionMap(false); setShowEarthGlobe(open => !open); }}
        regionOpen={showRegionMap}
        onOpenRegion={event => {
          regionMapOpener.current = event.currentTarget;
          setShowEarthGlobe(false);
          setShowRegionMap(open => !open);
        }}
      />
      <main className="layout">
        <WorldViewport
          mobileView={mobileModal}
          onMobileView={setMobileModal}
          onOpenRecord={(selection) => setMobileDialog({ view: 'events', pinnedObservation: selection })}
        />
        {mobileViewport ? null : <ObserverPanel onViewPlace={() => undefined} />}
      </main>

      <MobileObserverModal
        view={mobileModal}
        pinnedObservation={pinnedObservation}
        onView={setMobileModal}
        onClose={() => setMobileModal(null)}
      />
      {/* On mobile, the chosen place already opens its own detail. Do not
          cover it with the implicitly selected settlement. */}
      {(!mobileViewport || !snapshot.selectedHumanTraceId) && (
        <SettlementDetail snapshot={snapshot} />
      )}
      {showRegionMap && (
        <RegionMapPreview
          returnFocusTo={regionMapOpener.current}
          terrain={snapshot.terrain}
          civilization={snapshot.civilization}
          residents={snapshot.residents}
          centerChunkX={snapshot.camera.centerChunkX}
          centerChunkY={snapshot.camera.centerChunkY}
          onClose={() => setShowRegionMap(false)}
          onFocusChunk={(x, y) => {
            observerActions.moveObserver(x - snapshot.camera.centerChunkX, y - snapshot.camera.centerChunkY);
            setShowRegionMap(false);
          }}
        />
      )}
      {showEarthGlobe && (
        <EarthGlobePreview
          earthScenario={snapshot.earthScenario}
          earthSolar={snapshot.earthSolar}
          world={snapshot.world}
          onClose={() => setShowEarthGlobe(false)}
          onEnterLife={() => {
            if (snapshot.earthScenario.available !== true) return;
            observerActions.recenterObserver();
            setShowEarthGlobe(false);
          }}
          onBeginEarthWorld={(location: EarthPreviewGeoPoint) => {
            if (!window.confirm(
              '현재 세계를 종료하고 선택한 지구 위치에서 새로운 4인 생활을 시작할까요? 지역의 지형·기후는 아직 실제 지구 환경으로 변환되지 않습니다.',
            )) return false;
            const created = observerActions.createEarthWorld(
              location.latitudeDeg, location.longitudeDeg,
            );
            if (created) setShowEarthGlobe(false);
            return created;
          }}
        />
      )}
    </div>
  );
}

