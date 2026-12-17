import {
  OBSERVER_CAMERA_CONTRACT,
  SIMULATION_TIME_CONTRACT,
} from '../runtime/lifelens-contract';
import type {
  CivilizationWorldPayload,
  DynamicEnvironment,
  RecentSocialEventsPayload,
  Resident,
  TerrainWindow,
  WorldObjectsPayload,
  WorldOverview,
} from '../runtime/core-types';
import {
  deriveObservationEvents,
  mergeObservationEvents,
  type ObservationEvent,
} from './observation-feed';
import { visibleHumanTraces } from './human-traces';
import { representativeSettlementForTrace } from './settlement-observation';
import { UNBOUND_EARTH_SCENARIO,
  type CoreEarthScenarioObservation } from '../earth/core-earth-scenario';
import { UNBOUND_EARTH_SOLAR,
  type CoreEarthSolarObservation } from '../earth/core-earth-solar';
import {
  INITIAL_FAST_FORWARD_STATE,
  type FastForwardState,
  type FastForwardSummary,
} from './fast-forward';

export type RuntimeStatus = 'loading' | 'ready' | 'error';

export interface CameraState {
  centerChunkX: number;
  centerChunkY: number;
  angle: number;
  elevation: number;
  zoom: number;
  followResidents: boolean;
}

export interface RuntimeState {
  status: RuntimeStatus;
  errorMessage: string | null;
}

export interface ObserverSnapshot {
  world: WorldOverview;
  earthScenario: CoreEarthScenarioObservation;
  earthSolar: CoreEarthSolarObservation;
  residents: Resident[];
  terrain: TerrainWindow | null;
  environment: DynamicEnvironment | null;
  socialEvents: RecentSocialEventsPayload;
  civilization: CivilizationWorldPayload;
  worldObjects: WorldObjectsPayload;
  camera: CameraState;
  runtime: RuntimeState;
  /** Presentation-only: null when the classic renderer is inactive. */
  classicResidentAssets: 'loading' | 'ready' | 'unavailable' | null;
  simulationSpeed: number;
  selectedResidentId: string | null;
  selectedHumanTraceId: string | null;
  selectedSettlementId: string | null;
  focusedObservationId: string | null;
  observations: ObservationEvent[];
  fastForward: FastForwardState;
  revision: number;
}

/** A Core population and its visible model assets have independent readiness. */
export function classicResidentAssetNotice(
  snapshot: Pick<ObserverSnapshot, 'world' | 'runtime' | 'classicResidentAssets'>,
): 'loading' | 'unavailable' | null {
  if (snapshot.runtime.status !== 'ready' || !(Number(snapshot.world.livingResidents) > 0)) return null;
  return snapshot.classicResidentAssets === 'loading' || snapshot.classicResidentAssets === 'unavailable'
    ? snapshot.classicResidentAssets : null;
}

type Listener = () => void;

const INITIAL_STATE: ObserverSnapshot = {
  world: {},
  earthScenario: UNBOUND_EARTH_SCENARIO,
  earthSolar: UNBOUND_EARTH_SOLAR,
  residents: [],
  terrain: null,
  environment: null,
  socialEvents: {
    available: false,
    count: 0,
    events: [],
  },
  civilization: {
    available: false,
    resources: [],
    storages: [],
    facilities: [],
    recentDiscoveries: [],
  },
  worldObjects: {
    available: false,
    smartObjects: [],
    sanitationSites: [],
  },
  camera: {
    centerChunkX: 0,
    centerChunkY: 0,
    angle: OBSERVER_CAMERA_CONTRACT.defaultAngleRadians,
    elevation: OBSERVER_CAMERA_CONTRACT.defaultElevationRadians,
    zoom: OBSERVER_CAMERA_CONTRACT.defaultDesktopZoom,
    followResidents: false,
  },
  runtime: {
    status: 'loading',
    errorMessage: null,
  },
  classicResidentAssets: null,
  simulationSpeed: SIMULATION_TIME_CONTRACT.defaultSpeed,
  selectedResidentId: null,
  selectedHumanTraceId: null,
  selectedSettlementId: null,
  focusedObservationId: null,
  observations: [],
  fastForward: INITIAL_FAST_FORWARD_STATE,
  revision: 0,
};

class ObserverStore {
  private snapshot: ObserverSnapshot = INITIAL_STATE;
  private presentationSnapshot: ObserverSnapshot = this.snapshot;
  private readonly listeners = new Set<Listener>();
  private worldStorageNotice: string | null = null;

  getSnapshot = (): ObserverSnapshot => this.snapshot;

  // Regular view consumers need lifecycle transitions but not each progress-only tick.
  getPresentationSnapshot = (): ObserverSnapshot => this.presentationSnapshot;

  getFastForwardSnapshot = (): FastForwardState => this.snapshot.fastForward;

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getWorldStorageNotice = (): string | null => this.worldStorageNotice;

  setWorldStorageNotice(message: string | null): void {
    if (message === this.worldStorageNotice) return;
    this.worldStorageNotice = message;
    for (const listener of this.listeners) listener();
  }

  update(patch: Partial<Omit<ObserverSnapshot, 'revision'>>): void {
    const nextWorld = patch.world ?? this.snapshot.world;
    const nextResidents = patch.residents ?? this.snapshot.residents;
    const nextSocialEvents = patch.socialEvents ?? this.snapshot.socialEvents;
    const nextCivilization = patch.civilization ?? this.snapshot.civilization;
    const nextWorldObjects = patch.worldObjects ?? this.snapshot.worldObjects;
    const selectedResidentId = this.snapshot.selectedResidentId
      && nextResidents.some((resident) => resident.id === this.snapshot.selectedResidentId)
      ? this.snapshot.selectedResidentId
      : null;

    const worldChanged = (
      this.snapshot.world.worldSeed !== undefined
      && nextWorld.worldSeed !== undefined
      && String(this.snapshot.world.worldSeed)
        !== String(nextWorld.worldSeed)
    );

    const observations = worldChanged
      ? []
      : mergeObservationEvents(
          deriveObservationEvents(
            this.snapshot.world,
            this.snapshot.residents,
            nextWorld,
            nextResidents,
            this.snapshot.socialEvents,
            nextSocialEvents,
            this.snapshot.civilization,
            nextCivilization,
            this.snapshot.worldObjects,
            nextWorldObjects,
          ),
          patch.observations ?? this.snapshot.observations,
        );

    const focusedObservationId = !worldChanged
      && this.snapshot.focusedObservationId
      && observations.some(
        (event) => event.id === this.snapshot.focusedObservationId,
      )
      ? this.snapshot.focusedObservationId
      : null;

    this.snapshot = {
      ...this.snapshot,
      ...patch,
      earthSolar: patch.world && patch.earthSolar === undefined
        ? UNBOUND_EARTH_SOLAR : patch.earthSolar ?? this.snapshot.earthSolar,
      selectedResidentId,
      selectedSettlementId: !worldChanged && nextCivilization.available === true
        && nextCivilization.settlements?.some(entry => entry.id === this.snapshot.selectedSettlementId)
        ? this.snapshot.selectedSettlementId : null,
      selectedHumanTraceId: !worldChanged && visibleHumanTraces(
        patch.terrain !== undefined ? patch.terrain : this.snapshot.terrain,
      ).some(trace => trace.id === this.snapshot.selectedHumanTraceId)
        ? this.snapshot.selectedHumanTraceId : null,
      focusedObservationId,
      observations,
      revision: this.snapshot.revision + 1,
    };
    this.emit();
  }

  updateCamera(patch: Partial<CameraState>): void {
    this.snapshot = {
      ...this.snapshot,
      camera: {
        ...this.snapshot.camera,
        ...patch,
      },
      revision: this.snapshot.revision + 1,
    };
    this.emit();
  }

  selectResident(residentId: string | null): void {
    const next = residentId
      && this.snapshot.residents.some((resident) => resident.id === residentId)
      ? residentId
      : null;
    if (
      next === this.snapshot.selectedResidentId
      && !this.snapshot.selectedHumanTraceId
      && !this.snapshot.selectedSettlementId
      && !this.snapshot.focusedObservationId
    ) {
      return;
    }

    this.snapshot = {
      ...this.snapshot,
      selectedResidentId: next,
      selectedHumanTraceId: null,
      selectedSettlementId: null,
      focusedObservationId: null,
      revision: this.snapshot.revision + 1,
    };
    this.emit();
  }

  selectHumanTrace(id: string | null): void {
    const next = visibleHumanTraces(this.snapshot.terrain).some(trace => trace.id === id) ? id : null;
    this.snapshot = {
      ...this.snapshot,
      selectedHumanTraceId: next,
      selectedResidentId: null,
      selectedSettlementId: representativeSettlementForTrace(
        visibleHumanTraces(this.snapshot.terrain).find(trace => trace.id === next), this.snapshot.civilization,
      )?.id ?? null,
      focusedObservationId: null,
      revision: this.snapshot.revision + 1,
    };
    this.emit();
  }

  selectSettlement(id: string | null): void {
    const next = this.snapshot.civilization.available === true
      && this.snapshot.civilization.settlements?.some(entry => entry.id === id) ? id : null;
    this.snapshot = {
      ...this.snapshot, selectedSettlementId: next, selectedResidentId: null,
      selectedHumanTraceId: null, focusedObservationId: null,
      revision: this.snapshot.revision + 1,
    };
    this.emit();
  }

  focusObservation(eventId: string, residentId: string | null): void {
    const eventExists = this.snapshot.observations.some(
      (event) => event.id === eventId,
    );
    if (!eventExists) return;

    const selectedResidentId = residentId
      && this.snapshot.residents.some((resident) => resident.id === residentId)
      ? residentId
      : null;

    this.snapshot = {
      ...this.snapshot,
      focusedObservationId: eventId,
      selectedResidentId,
      selectedHumanTraceId: null,
      selectedSettlementId: null,
      revision: this.snapshot.revision + 1,
    };
    this.emit();
  }

  clearObservationFocus(): void {
    if (!this.snapshot.focusedObservationId) return;
    this.snapshot = {
      ...this.snapshot,
      focusedObservationId: null,
      revision: this.snapshot.revision + 1,
    };
    this.emit();
  }

  beginFastForward(requestedDays: number, totalMinutes: number): void {
    this.snapshot = {
      ...this.snapshot,
      fastForward: {
        status: 'running',
        requestedDays,
        completedMinutes: 0,
        totalMinutes,
        progress01: 0,
        summary: null,
        errorMessage: null,
      },
      revision: this.snapshot.revision + 1,
    };
    this.emit();
  }

  updateFastForwardProgress(completedMinutes: number): void {
    if (this.snapshot.fastForward.status !== 'running') return;
    const totalMinutes = Math.max(1, this.snapshot.fastForward.totalMinutes);
    const bounded = Math.max(0, Math.min(totalMinutes, completedMinutes));
    this.snapshot = {
      ...this.snapshot,
      fastForward: {
        ...this.snapshot.fastForward,
        completedMinutes: bounded,
        progress01: bounded / totalMinutes,
      },
      revision: this.snapshot.revision + 1,
    };
    this.emit(true);
  }

  completeFastForward(summary: FastForwardSummary): void {
    this.snapshot = {
      ...this.snapshot,
      fastForward: {
        status: 'complete',
        requestedDays: summary.requestedDays,
        completedMinutes: Math.max(0, summary.endMinute - summary.startMinute),
        totalMinutes: Math.max(0, summary.endMinute - summary.startMinute),
        progress01: 1,
        summary,
        errorMessage: null,
      },
      revision: this.snapshot.revision + 1,
    };
    this.emit();
  }

  failFastForward(message: string): void {
    this.snapshot = {
      ...this.snapshot,
      fastForward: {
        ...this.snapshot.fastForward,
        status: 'error',
        errorMessage: message,
      },
      revision: this.snapshot.revision + 1,
    };
    this.emit();
  }

  clearFastForwardResult(): void {
    if (this.snapshot.fastForward.status === 'running') return;
    this.snapshot = {
      ...this.snapshot,
      fastForward: INITIAL_FAST_FORWARD_STATE,
      revision: this.snapshot.revision + 1,
    };
    this.emit();
  }

  setRuntime(status: RuntimeStatus, errorMessage: string | null = null): void {
    this.snapshot = {
      ...this.snapshot,
      runtime: { status, errorMessage },
      revision: this.snapshot.revision + 1,
    };
    this.emit();
  }

  resetWorld(): void {
    this.snapshot = {
      ...this.snapshot,
      world: {},
      earthScenario: UNBOUND_EARTH_SCENARIO,
      earthSolar: UNBOUND_EARTH_SOLAR,
      residents: [],
      terrain: null,
      environment: null,
      socialEvents: {
        available: false,
        count: 0,
        events: [],
      },
      civilization: {
        available: false,
        resources: [],
        storages: [],
        facilities: [],
        recentDiscoveries: [],
      },
      worldObjects: {
        available: false,
        smartObjects: [],
        sanitationSites: [],
      },
      simulationSpeed: SIMULATION_TIME_CONTRACT.defaultSpeed,
      selectedResidentId: null,
      selectedHumanTraceId: null,
      selectedSettlementId: null,
      focusedObservationId: null,
      observations: [],
      fastForward: INITIAL_FAST_FORWARD_STATE,
      camera: {
        ...INITIAL_STATE.camera,
      },
      revision: this.snapshot.revision + 1,
    };
    this.emit();
  }

  private emit(progressOnly = false): void {
    if (!progressOnly) this.presentationSnapshot = this.snapshot;
    for (const listener of this.listeners) listener();
  }
}

export const observerStore = new ObserverStore();
