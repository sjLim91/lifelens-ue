import type { LifeLensCoreBridge } from './core-bridge';
import { readAdjacentFieldTerrain } from './field-terrain-rebase';
import {
  OBSERVER_RUNTIME_CONTRACT,
  WORLD_GRID_CONTRACT,
} from './lifelens-contract';
import type {
  CivilizationWorldPayload,
  DynamicEnvironment,
  RecentSocialEventsPayload,
  Resident,
  TerrainWindow,
  WorldObjectsPayload,
  WorldOverview,
} from './core-types';
import type { ResidentContinuity } from './resident-continuity';
import type { CoreEarthScenarioObservation } from '../earth/core-earth-scenario';
import type { CoreEarthSolarObservation } from '../earth/core-earth-solar';

export interface WorldSessionSnapshot {
  overview: WorldOverview;
  earthScenario: CoreEarthScenarioObservation;
  earthSolar: CoreEarthSolarObservation;
  residents: Resident[];
  // Full Core records, including deceased residents, for explicit captures.
  // The render-facing list above remains filtered by ResidentContinuity.
  residentDetails: Resident[];
  terrain: TerrainWindow;
  terrainStaticChanged: boolean;
  environment: DynamicEnvironment;
  socialEvents: RecentSocialEventsPayload;
  civilization: CivilizationWorldPayload;
  worldObjects: WorldObjectsPayload;
  centerX: number;
  centerY: number;
  followResidents: boolean;
}

export class WorldSession {
  private centerX = 0;
  private centerY = 0;
  private followResidents = false;
  private stableTerrain: TerrainWindow | null = null;
  private stableTerrainCenterKey: string | null = null;
  private stableTerrainMinute: number | null = null;
  private recenterRequested = false;
  private residentDetailRefreshCountdown = 0;
  private residentDetailSnapshot: Resident[] = [];
  private worldActivityRefreshCountdown = 0;
  private worldActivityWindowKey: string | null = null;
  private civilizationSnapshot: CivilizationWorldPayload = {
    available: false,
    resources: [],
    storages: [],
    facilities: [],
    recentDiscoveries: [],
  };
  private worldObjectsSnapshot: WorldObjectsPayload = {
    available: false,
    smartObjects: [],
    sanitationSites: [],
  };

  constructor(
    private readonly core: LifeLensCoreBridge,
    private readonly continuity: ResidentContinuity,
    private readonly canReuseAdjacentFieldTerrain: () => boolean = () => false,
  ) {}

  createWorld(seed: string): void {
    this.core.createWorld(seed, '', 4);
    this.resetObservation();
  }

  restoreWorld(snapshotBase64: string): boolean {
    if (!this.core.restoreSnapshotBase64(snapshotBase64)) return false;
    this.resetObservation();
    return true;
  }

  saveWorld(): string {
    return this.core.saveSnapshotBase64();
  }


  createEarthWorld(seed: string, latitude: number, longitude: number): boolean {
    if (!this.core.createEarthWorld(seed, latitude, longitude, 4)) return false;
    this.resetObservation();
    return true;
  }

  private resetObservation(): void {
    this.centerX = 0;
    this.centerY = 0;
    this.followResidents = false;
    this.stableTerrain = null;
    this.stableTerrainCenterKey = null;
    this.stableTerrainMinute = null;
    this.recenterRequested = true;
    this.residentDetailRefreshCountdown = 0;
    this.residentDetailSnapshot = [];
    this.worldActivityRefreshCountdown = 0;
    this.worldActivityWindowKey = null;
    this.civilizationSnapshot = {
      available: false,
      resources: [],
      storages: [],
      facilities: [],
      recentDiscoveries: [],
    };
    this.worldObjectsSnapshot = {
      available: false,
      smartObjects: [],
      sanitationSites: [],
    };
    this.continuity.reset();
  }

  runMinutes(minutes: number): void {
    this.core.runMinutes(minutes);
  }

  forceWorldActivityRefresh(): void {
    // Fast-forward captures must read resident history/family/inventory at the
    // same boundary as world activity, even when resident identities are stable.
    // Reset only the cadence: retain cached detail if Core is unavailable and
    // retry on the next refresh without regenerating static terrain.
    this.residentDetailRefreshCountdown = 0;
    this.worldActivityRefreshCountdown = 0;
  }

  moveObserver(dx: number, dy: number): void {
    this.followResidents = false;
    this.centerX += dx;
    this.centerY += dy;
  }

  recenterToResidents(): void {
    this.followResidents = false;
    this.recenterRequested = true;
  }

  refresh(requireFreshActivity = false): WorldSessionSnapshot {
    if (requireFreshActivity) this.forceWorldActivityRefresh();
    const overview = this.core.worldOverview();
    // Existing Web tests and older Core bridge implementations may not
    // implement the new optional Earth observation capability yet.
    const earthScenario = typeof this.core.earthScenario === 'function'
      ? this.core.earthScenario(overview)
      : { available: false };
    const earthSolar = typeof this.core.earthSolar === 'function'
      ? this.core.earthSolar(overview, earthScenario)
      : { available: false };
    let freshResidentDetails = false;
    let residentRuntimePayload = this.core.residentRuntime();
    if (residentRuntimePayload.available === false) {
      residentRuntimePayload = this.core.residents();
    }

    const runtimeResidents = residentRuntimePayload.residents ?? [];
    const detailIds = new Set(
      this.residentDetailSnapshot.map((resident) => resident.id),
    );
    const runtimeIds = new Set(
      runtimeResidents.map((resident) => resident.id),
    );
    const identityChanged = runtimeResidents.some(
      (resident) => !detailIds.has(resident.id),
    ) || this.residentDetailSnapshot.some(
      (resident) => !runtimeIds.has(resident.id),
    );

    if (
      residentRuntimePayload.available !== false
      && (
        this.residentDetailSnapshot.length === 0
        || this.residentDetailRefreshCountdown <= 0
        || identityChanged
      )
    ) {
      const detailPayload = this.core.residents();
      if (
        detailPayload.available !== false
        && Array.isArray(detailPayload.residents)
      ) {
        if (requireFreshActivity) {
          const livingDetails = detailPayload.residents.filter(
            (resident) => resident.alive !== false,
          ).length;
          if (
            livingDetails !== overview.livingResidents
            || (overview.totalResidents !== undefined
              && detailPayload.residents.length !== overview.totalResidents)
          ) {
            throw new Error('주민 상세 기록이 현재 인구와 일치하지 않아 고속 진행 요약을 만들 수 없습니다.');
          }
        }
        this.residentDetailSnapshot = detailPayload.residents;
        freshResidentDetails = true;
        this.residentDetailRefreshCountdown = Math.max(
          0,
          OBSERVER_RUNTIME_CONTRACT.residentDetailRefreshEverySnapshots - 1,
        );
      }
    } else if (this.residentDetailRefreshCountdown > 0) {
      this.residentDetailRefreshCountdown -= 1;
    }

    if (requireFreshActivity && !freshResidentDetails) {
      throw new Error('최신 주민 상세 기록을 읽지 못해 고속 진행 요약을 만들 수 없습니다.');
    }

    const detailsById = new Map(
      this.residentDetailSnapshot.map(
        (resident) => [resident.id, resident] as const,
      ),
    );
    const mergedResidents = runtimeResidents.map((runtimeResident) => {
      const detail = detailsById.get(runtimeResident.id);
      if (!detail) return runtimeResident;
      return {
        ...detail,
        ...runtimeResident,
        emotion: {
          ...detail.emotion,
          ...runtimeResident.emotion,
        },
        needs: {
          ...detail.needs,
          ...runtimeResident.needs,
        },
        presentation:
          runtimeResident.presentation ?? detail.presentation,
      };
    });
    const residentPayload = {
      available: residentRuntimePayload.available,
      residents: mergedResidents,
    };

    const expectedLiving = Math.max(
      0,
      Number(overview.livingResidents) || 0,
    );
    const residents = this.continuity.stabilize(
      residentPayload,
      expectedLiving,
    );

    const visiblePositions = residents
      .map((resident) => this.continuity.positionFor(resident))
      .filter((position): position is { x: number; y: number } => (
        position !== undefined
      ));

    if (this.recenterRequested && visiblePositions.length > 0) {
      const chunkXs = visiblePositions.map(
        (position) => Math.floor(position.x / WORLD_GRID_CONTRACT.gridCellsPerChunk),
      );
      const chunkYs = visiblePositions.map(
        (position) => Math.floor(position.y / WORLD_GRID_CONTRACT.gridCellsPerChunk),
      );

      this.centerX = Math.round(
        (Math.min(...chunkXs) + Math.max(...chunkXs)) * 0.5,
      );
      this.centerY = Math.round(
        (Math.min(...chunkYs) + Math.max(...chunkYs)) * 0.5,
      );
      this.recenterRequested = false;
    }

    const residentRadius = visiblePositions.reduce((radius, position) => {
      const chunkX = Math.floor(position.x / WORLD_GRID_CONTRACT.gridCellsPerChunk);
      const chunkY = Math.floor(position.y / WORLD_GRID_CONTRACT.gridCellsPerChunk);
      return Math.max(
        radius,
        Math.abs(chunkX - this.centerX),
        Math.abs(chunkY - this.centerY),
      );
    }, 8);

    const queryRadius = Math.max(8, Math.min(16, residentRadius + 2));
    const centerKey =
      `${this.centerX}:${this.centerY}:${queryRadius}`;
    let terrainStaticChanged = false;
    let terrain: TerrainWindow;

    if (
      this.stableTerrain === null
      || this.stableTerrainCenterKey !== centerKey
    ) {
      // The optional field renderer may reuse only a neighboring window
      // observed in the same simulation minute. Fresh activity and unknown
      // shapes always use the original authoritative full read.
      const observedMinute = Number(overview.minute);
      const prior = this.stableTerrain;
      const adjacent = !requireFreshActivity && prior && this.canReuseAdjacentFieldTerrain()
        && Number.isSafeInteger(observedMinute) && observedMinute === this.stableTerrainMinute
        ? readAdjacentFieldTerrain(prior, this.centerX, this.centerY, queryRadius, String(overview.worldSeed ?? ''),
            (x, y, r) => this.core.terrainWindow(x, y, r),
            (x, y, r) => this.core.humanTracesWindow(x, y, r))
        : null;
      const candidate = adjacent ?? this.core.terrainWindow(this.centerX, this.centerY, queryRadius);
      const candidateValid = candidate.available === true
        && Array.isArray(candidate.chunks)
        && candidate.chunks.length > 0;

      if (candidateValid) {
        this.stableTerrain = candidate;
        this.stableTerrainCenterKey = centerKey;
        this.stableTerrainMinute = Number.isSafeInteger(observedMinute) ? observedMinute : null;
        terrainStaticChanged = true;
        terrain = candidate;
      } else if (
        this.stableTerrain
        && this.stableTerrainCenterKey === centerKey
      ) {
        terrain = this.stableTerrain;
      } else {
        terrain = {
          ...candidate,
          available: false,
          chunks: Array.isArray(candidate.chunks)
            ? candidate.chunks
            : [],
        };
      }
    } else {
      terrain = this.stableTerrain;
    }

    // Terrain/elevation/ecology is deterministic for a fixed window. Only the
    // small human-trace tail is dynamic, so never regenerate hundreds of
    // procedural chunks on every 500 ms observer refresh.
    if (!terrainStaticChanged && terrain.available === true) {
      const traces = this.core.humanTracesWindow(
        this.centerX,
        this.centerY,
        queryRadius,
      );
      if (
        traces.available !== false
        && traces.humanTraces
      ) {
        terrain = {
          ...terrain,
          humanTraces: traces.humanTraces,
          ...(traces.wildlife === undefined ? {} : { wildlife: traces.wildlife }),
        };
      }
    }

    const environment = this.core.dynamicEnvironment(
      this.centerX,
      this.centerY,
    );
    const socialEvents = this.core.recentSocialEvents(32);

    // Civilization/object payloads are materially larger than the normal
    // resident/environment snapshot. Keep them off the 500 ms hot path while
    // still refreshing often enough for observation UI. A viewport move must
    // refresh immediately so a windowed resource payload never lags behind the
    // terrain currently on screen.
    const worldActivityWindowKey =
      `${this.centerX}:${this.centerY}:${queryRadius}`;
    if (
      this.worldActivityRefreshCountdown <= 0
      || this.worldActivityWindowKey !== worldActivityWindowKey
    ) {
      this.civilizationSnapshot = this.core.civilizationWorldWindow(
        16,
        this.centerX,
        this.centerY,
        queryRadius,
      );
      this.worldObjectsSnapshot = this.core.worldObjects();
      this.worldActivityWindowKey = worldActivityWindowKey;
      this.worldActivityRefreshCountdown = Math.max(
        0,
        OBSERVER_RUNTIME_CONTRACT.worldActivityRefreshEverySnapshots - 1,
      );
    } else {
      this.worldActivityRefreshCountdown -= 1;
    }

    if (requireFreshActivity && (
      this.civilizationSnapshot.available !== true
      || this.worldObjectsSnapshot.available !== true
    )) {
      throw new Error('최신 문명·시설 기록을 읽지 못해 고속 진행 요약을 만들 수 없습니다.');
    }

    return {
      overview,
      earthScenario,
      earthSolar,
      residents,
      residentDetails: this.residentDetailSnapshot,
      terrain,
      terrainStaticChanged,
      environment,
      socialEvents,
      civilization: this.civilizationSnapshot,
      worldObjects: this.worldObjectsSnapshot,
      centerX: this.centerX,
      centerY: this.centerY,
      followResidents: this.followResidents,
    };
  }
}

