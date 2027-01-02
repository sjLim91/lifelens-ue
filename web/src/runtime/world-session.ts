import { readAdjacentTerrainWindow, readContainedTerrainWindow, readExpandedTerrainWindow, readRecenteredTerrainWindow } from './terrain-window-edge';
import type { LifeLensCoreBridge } from './core-bridge';
import {
  OBSERVER_RUNTIME_CONTRACT,
  WORLD_GRID_CONTRACT,
} from './lifelens-contract';
import type {
  CivilizationWorldPayload,
  DynamicEnvironment,
  RecentSocialEventsPayload,
  Resident,
  ResidentMemory,
  ResidentPresentationDirective,
  TerrainWindow,
  WorldObjectsPayload,
  WorldOverview,
} from './core-types';
import type { ResidentContinuity } from './resident-continuity';
import { primitiveStorageDeliveryReceiptMinute, primitiveStorageDeliveryWitness } from './primitive-storage-delivery-evidence';
import { hasSettledPortableRepair, portableRepairSettlementHint } from './portable-repair-evidence';
import type { CoreEarthScenarioObservation } from '../earth/core-earth-scenario';
import type { CoreEarthSolarObservation } from '../earth/core-earth-solar';

export interface WorldSessionSnapshot {
  overview: WorldOverview;
  earthScenario: CoreEarthScenarioObservation;
  earthSolar: CoreEarthSolarObservation;
  residents: Resident[];
  // Exact compact Core death rows from the last observation interval; never live residents.
  confirmedResidentDeaths: Resident[];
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
  private readonly recentStaticTerrain = new Map<string, Omit<TerrainWindow, 'humanTraces' | 'wildlife'>>();
  private recenterRequested = false;
  private residentDetailRefreshCountdown = 0;
  private residentDetailSnapshot: Resident[] = [];
  private lastCompleteResidentMinute: { seed: string; minute: number } | null = null;
  private readonly observedWrapProduction = new Map<string, number>();
  private readonly observedPortableRepairSettlements = new Map<string, number>();
  private readonly observedStorageDelivery = new Map<string, { minute: number; witness?: ResidentMemory }>();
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
    restored = false,
  ) {
    if (restored) this.resetObservation();
  }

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

  private revisitTerrain(key: string, radius: number): TerrainWindow | null {
    const cached = this.recentStaticTerrain.get(key);
    if (!cached || this.core.supportsSplitTerrainObservation?.() !== true) return null;
    const fresh = this.core.humanTracesWindow(this.centerX, this.centerY, radius);
    if (fresh.available !== true || fresh.centerChunkX !== this.centerX
      || fresh.centerChunkY !== this.centerY || fresh.radiusChunks !== radius
      || !fresh.humanTraces || !fresh.wildlife) return null;
    return { ...cached, humanTraces: fresh.humanTraces, wildlife: fresh.wildlife };
  }

  private rememberStaticTerrain(key: string, terrain: TerrainWindow): void {
    if (this.core.supportsSplitTerrainObservation?.() !== true) return;
    // Native chunks depend only on the world's genesis identity. Keep neither
    // its dynamic tail nor more than three normal-sized windows' worth of grids.
    const { humanTraces: _traces, wildlife: _wildlife, ...statics } = terrain;
    this.recentStaticTerrain.delete(key);
    this.recentStaticTerrain.set(key, statics);
    let chunks = Array.from(this.recentStaticTerrain.values())
      .reduce((n, window) => n + window.chunks.length, 0);
    while (chunks > 1323 || this.recentStaticTerrain.size > 3) {
      const oldest = this.recentStaticTerrain.keys().next().value;
      if (oldest === undefined) break;
      chunks -= this.recentStaticTerrain.get(oldest)!.chunks.length;
      this.recentStaticTerrain.delete(oldest);
    }
  }

  private resetObservation(): void {
    this.centerX = 0;
    this.centerY = 0;
    this.followResidents = false;
    this.stableTerrain = null;
    this.stableTerrainCenterKey = null;
    this.recentStaticTerrain.clear();
    this.recenterRequested = true;
    this.residentDetailRefreshCountdown = 0;
    this.residentDetailSnapshot = [];
    this.lastCompleteResidentMinute = null;
    this.observedWrapProduction.clear();
    this.observedPortableRepairSettlements.clear();
    this.observedStorageDelivery.clear();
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
    let fallbackDetail: ReturnType<LifeLensCoreBridge['residents']> | undefined;
    const readFullFallback = () => {
      const result = this.core.residents();
      if (result.available !== false && Array.isArray(result.residents)) fallbackDetail = result;
      return result;
    };
    let residentRuntimePayload = this.core.residentRuntime(readFullFallback);
    if (residentRuntimePayload.available === false) {
      residentRuntimePayload = readFullFallback();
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

    const scheduledDetailRead = residentRuntimePayload.available !== false
      && (this.residentDetailSnapshot.length === 0
        || this.residentDetailRefreshCountdown <= 0
        || identityChanged);
    const newlyObservedWraps = new Set<string>();
    const newRepairHints = new Map<string, ResidentPresentationDirective>();
    const newStorageReceipts = new Map<string, number>();
    const observedMinute = overview.minute;
    const confirmedResidentDeaths: Resident[] = [];
    const worldSeed = overview.worldSeed;
    const nextCompleteResidentMinute = typeof worldSeed !== 'undefined'
      && residentRuntimePayload.available !== false && Array.isArray(residentRuntimePayload.residents)
      && typeof observedMinute === 'number' && Number.isSafeInteger(observedMinute) && observedMinute >= 0
      && typeof overview.totalResidents === 'number' && Number.isSafeInteger(overview.totalResidents)
      && runtimeIds.size === runtimeResidents.length && runtimeIds.size === overview.totalResidents
      ? { seed: String(worldSeed), minute: observedMinute } : null;
    const previousCompleteResidentMinute = this.lastCompleteResidentMinute;
    const deathWindowStart = nextCompleteResidentMinute && previousCompleteResidentMinute
      && previousCompleteResidentMinute.seed === nextCompleteResidentMinute.seed
      && previousCompleteResidentMinute.minute < nextCompleteResidentMinute.minute
      ? previousCompleteResidentMinute.minute : undefined;
    if (residentRuntimePayload.available !== false && typeof observedMinute === 'number'
      && Number.isSafeInteger(observedMinute)) {
      for (const id of this.observedWrapProduction.keys()) {
        if (!runtimeIds.has(id)) this.observedWrapProduction.delete(id);
      }
      for (const id of this.observedPortableRepairSettlements.keys()) {
        if (!runtimeIds.has(id)) this.observedPortableRepairSettlements.delete(id);
      }
      for (const id of this.observedStorageDelivery.keys()) {
        if (!runtimeIds.has(id)) this.observedStorageDelivery.delete(id);
      }
      for (const resident of runtimeResidents) {
        const deathMinute = resident.deathMinute;
        if (deathWindowStart !== undefined && resident.alive === false && typeof deathMinute === 'number'
          && Number.isSafeInteger(deathMinute) && deathMinute > deathWindowStart && deathMinute <= observedMinute) {
          confirmedResidentDeaths.push(resident);
        }
        const receiptMinute = primitiveStorageDeliveryReceiptMinute(resident);
        if (receiptMinute !== undefined && receiptMinute < observedMinute
          && receiptMinute > (this.observedStorageDelivery.get(resident.id)?.minute ?? -1)) {
          this.observedStorageDelivery.set(resident.id, { minute: receiptMinute });
          newStorageReceipts.set(resident.id, receiptMinute);
        }
        const action = resident.presentation;
        const repairHint = portableRepairSettlementHint(resident, action);
        if (action && repairHint && repairHint.minute < observedMinute
          && repairHint.minute > (this.observedPortableRepairSettlements.get(resident.id) ?? -1)) {
          this.observedPortableRepairSettlements.set(resident.id, repairHint.minute);
          const cached = this.residentDetailSnapshot.find(detail => detail.id === resident.id);
          if (!cached || !hasSettledPortableRepair(cached, action)) newRepairHints.set(resident.id, action);
        }
        const minute = action?.issuedMinute;
        // The compact post-execution event has zero token and duration. A
        // failed experiment does not emit a PrimitiveWrap output or quantity.
        // Use the paid output as a refresh cue, never as proof it was worn.
        if (resident.alive !== true || action?.active !== true || action.phase !== 'Interacting'
          || action.kind !== 'Civilization' || action.civilizationIntent !== 'Experiment'
          || action.civilizationTechnique !== 'PrimitiveWrap' || action.civilizationItem !== 'PrimitiveWrap'
          || action.civilizationMaterial !== 'Fiber' || action.civilizationQuantity !== 1
          || action.contextActionToken !== '0' || action.durationTicks !== 0
          || typeof minute !== 'number' || !Number.isSafeInteger(minute) || minute < 0
          || minute > observedMinute
          || minute <= (this.observedWrapProduction.get(resident.id) ?? -1)) continue;
        this.observedWrapProduction.set(resident.id, minute);
        newlyObservedWraps.add(resident.id);
      }
    }

    const captureDeliveryWitnesses = (details: Resident[]): void => {
      if (!newStorageReceipts.size) return;
      for (const detail of details) {
        const minute = newStorageReceipts.get(detail.id);
        if (minute === undefined) continue;
        const witness = primitiveStorageDeliveryWitness(detail, minute);
        if (witness) this.observedStorageDelivery.set(detail.id, { minute, witness });
      }
    };

    if (scheduledDetailRead) {
      const detailPayload = fallbackDetail ?? this.core.residents();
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
        captureDeliveryWitnesses(detailPayload.residents);
        freshResidentDetails = true;
        this.residentDetailRefreshCountdown = Math.max(
          0,
          OBSERVER_RUNTIME_CONTRACT.residentDetailRefreshEverySnapshots - 1,
        );
      }
    } else {
      if (this.residentDetailRefreshCountdown > 0) this.residentDetailRefreshCountdown -= 1;
      if (newlyObservedWraps.size > 0 || newStorageReceipts.size > 0 || newRepairHints.size > 0) {
        // Share one targeted detail read across newly observed settlements.
        // Keep the ordinary detail cadence and read only once per hint.
        const detailPayload = fallbackDetail ?? this.core.residents();
        if (detailPayload.available !== false && Array.isArray(detailPayload.residents)) {
          captureDeliveryWitnesses(detailPayload.residents);
          const fittedGarments = new Map(detailPayload.residents.flatMap((resident) => {
            const wornGarment = resident.civilization?.wornGarment;
            return newlyObservedWraps.has(resident.id) && wornGarment !== undefined
              ? [[resident.id, wornGarment] as const] : [];
          }));
          const repairedInventions = new Map(detailPayload.residents.flatMap((resident) => {
            const hint = newRepairHints.get(resident.id);
            const invention = resident.civilization?.invention;
            return hint && invention && hasSettledPortableRepair(resident, hint)
              ? [[resident.id, invention] as const] : [];
          }));
          // Advance only the verified resident's authoritative garment or
          // paid repair details. Everything else keeps the ordinary cadence.
          if (fittedGarments.size > 0 || repairedInventions.size > 0) {
            this.residentDetailSnapshot = this.residentDetailSnapshot.map((resident) => {
              const wornGarment = fittedGarments.get(resident.id);
              const invention = repairedInventions.get(resident.id);
              return resident.civilization && (wornGarment !== undefined || invention !== undefined)
                ? { ...resident, civilization: { ...resident.civilization,
                  ...(wornGarment !== undefined ? { wornGarment } : {}),
                  ...(invention !== undefined ? { invention } : {}),
                } }
                : resident;
            });
          }
        }
      }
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
      const observedDelivery = this.observedStorageDelivery.get(runtimeResident.id);
      const receiptMinute = primitiveStorageDeliveryReceiptMinute(runtimeResident);
      const receiptWitness = receiptMinute !== undefined && observedDelivery?.minute === receiptMinute
        && !primitiveStorageDeliveryWitness(detail, receiptMinute) ? observedDelivery.witness : undefined;
      return {
        ...detail,
        ...runtimeResident,
        // Never append this evidence after the live receipt ends. The full
        // Core detail record and all durable memory stay unmodified.
        ...(receiptWitness ? { memories: [...(detail.memories ?? []), receiptWitness] } : {}),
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

    let recentered = false;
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
      recentered = true;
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
      const reusedTerrain = this.revisitTerrain(centerKey, queryRadius)
        ?? (this.core.supportsSplitTerrainObservation?.() === true
          ? readContainedTerrainWindow(this.stableTerrain, this.centerX, this.centerY, queryRadius,
            (x, y, r) => this.core.humanTracesWindow(x, y, r))
            ?? readExpandedTerrainWindow(this.stableTerrain, this.centerX, this.centerY, queryRadius,
              (x, y, r) => this.core.terrainWindow(x, y, r),
              (x, y, r) => this.core.humanTracesWindow(x, y, r))
            ?? readAdjacentTerrainWindow(this.stableTerrain, this.centerX, this.centerY, queryRadius,
              (x, y, r) => this.core.terrainWindow(x, y, r),
              (x, y, r) => this.core.humanTracesWindow(x, y, r))
            ?? (recentered
              ? readRecenteredTerrainWindow(this.stableTerrain, this.centerX, this.centerY, queryRadius,
                (x, y, r) => this.core.terrainWindow(x, y, r),
                (x, y, r) => this.core.humanTracesWindow(x, y, r))
              : null)
          : null);
      const candidate = reusedTerrain ?? this.core.terrainWindow(this.centerX, this.centerY, queryRadius);
      const candidateValid = candidate.available === true
        && Array.isArray(candidate.chunks)
        && candidate.chunks.length > 0;

      if (candidateValid) {
        this.stableTerrain = candidate;
        this.stableTerrainCenterKey = centerKey;
        this.rememberStaticTerrain(centerKey, candidate);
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

    // Move the cursor only after a complete successful read. An unavailable
    // or partial payload never supplies death facts or hides later exact facts.
    if (nextCompleteResidentMinute) this.lastCompleteResidentMinute = nextCompleteResidentMinute;
    return {
      overview,
      earthScenario,
      earthSolar,
      residents,
      confirmedResidentDeaths,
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

