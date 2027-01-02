import { parseCognitiveCausalJournal, type CognitiveCausalJournal } from '../cognition/cognitive-causal-journal';
import {
  parseAutonomousGoalPreview,
  type AutonomousGoalPreview,
} from '../cognition/autonomous-goal-preview';
import {
  parseCognitiveRequest,
  type CognitiveRequestDto,
  type CognitiveProposalDto,
  type CognitiveTrigger,
} from '../cognition/cognitive-contract';
import type {
  CivilizationWorldPayload,
  CoreModule,
  DynamicEnvironment,
  HumanTracesWindowPayload,
  RecentSocialEventsPayload,
  Resident,
  ResidentsPayload,
  RuntimeClient,
  TerrainWindow,
  WorldObjectsPayload,
  WorldOverview,
} from './core-types';

import {
  connectRuntimeSources,
  DEFAULT_RUNTIME_LOAD_POLICY,
  emscriptenRuntimeOptions,
  readRuntimeResponse,
  verifyRuntimeCandidate,
  withRuntimeDeadline,
  type RuntimeBytes,
  type RuntimeLoadPolicy,
} from './runtime-loading';
import { readResidents, readWorldOverview } from './core-response';
import { readCoreEarthScenario, UNBOUND_EARTH_SCENARIO,
  type CoreEarthScenarioObservation } from '../earth/core-earth-scenario';
import { readCoreEarthSolar, UNBOUND_EARTH_SOLAR,
  type CoreEarthSolarObservation } from '../earth/core-earth-solar';

interface RuntimePayload {
  js: string;
  wasmBase64: string;
}

function parseJson<T>(text: string, fallback: T): T {
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}

function decodeBase64(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

declare const __LIFELENS_RUNTIME_READER_FLOOR__: string | undefined;

const RAW_GITHUB_RUNTIME_BASE =
  'https://raw.githubusercontent.com/sjLim91/lifelens-ue/gh-pages/';

function runtimeCompatibilityBase(base: string, commit: unknown): string | null {
  return typeof commit === 'string' && /^[0-9a-f]{40}$/.test(commit)
    ? `${base}runtime-compat/${commit}/` : null;
}

async function loadRuntimeFromDirectory(directory: string, policy: RuntimeLoadPolicy): Promise<RuntimeBytes> {
  // The fallback needs a complete pair. Don't keep downloading the surviving half.
  const pair = new AbortController();
  try {
    const [js, wasmBuffer] = await Promise.all([
      readRuntimeResponse(`${directory}lifelens_core.js`, response => response.text(), policy.requestTimeoutMs, fetch, pair),
      readRuntimeResponse(`${directory}lifelens_core.wasm`, response => response.arrayBuffer(), policy.requestTimeoutMs, fetch, pair),
    ]);
    return { js, wasmBuffer, moduleUrl: `${directory}lifelens_core.js` };
  } catch (failure) {
    pair.abort();
    throw failure;
  }
}

async function loadBackendRuntime(policy: RuntimeLoadPolicy): Promise<RuntimeBytes> {
  const payload = await readRuntimeResponse('/api/runtime/core', async response => {
    const value: unknown = await response.json();
    if (!value || typeof value !== 'object') throw new Error('Core runtime payload unavailable');
    const candidate = value as RuntimePayload;
    if (typeof candidate.js !== 'string' || typeof candidate.wasmBase64 !== 'string') {
      throw new Error('Core runtime payload unavailable');
    }
    return candidate;
  }, policy.requestTimeoutMs);
  const bytes = decodeBase64(payload.wasmBase64);
  return {
    js: payload.js,
    wasmBuffer: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
  };
}

/** A detached replay. The caller owns the bridge and must dispose it if not adopted. */
export interface PreparedSeedReplay {
  readonly bridge: LifeLensCoreBridge;
  readonly worldSeed: string;
  readonly minute: number;
  readonly snapshotBase64: string;
}

export interface PreparedExplicitNewWorld extends PreparedSeedReplay {
  readonly earthOrigin: { latitudeDeg: number; longitudeDeg: number } | null;
}

export class LifeLensCoreBridge {
  private constructor(
    private readonly client: RuntimeClient,
    private readonly allocateClient: () => RuntimeClient,
    readonly usesCompatibilityFloor: boolean,
  ) {}

  static async connect(
    policy: RuntimeLoadPolicy = DEFAULT_RUNTIME_LOAD_POLICY,
    accept?: (core: LifeLensCoreBridge) => void,
  ): Promise<LifeLensCoreBridge> {
    const base = import.meta.env.BASE_URL || './';
    const floor = runtimeCompatibilityBase(base, typeof __LIFELENS_RUNTIME_READER_FLOOR__ === 'string'
      ? __LIFELENS_RUNTIME_READER_FLOOR__ : undefined);
    // Identify the selected source itself, not a URL or metadata in its payload.
    const compatibility = floor
      ? { name: 'compatible-reader', load: () => loadRuntimeFromDirectory(floor, policy) }
      : null;
    return connectRuntimeSources([
      { name: 'same-origin', load: () => loadRuntimeFromDirectory(`${base}runtime/`, policy) },
      // A release-built, immutable reader on the canonical Pages origin.
      // Keep it lazy: a healthy primary makes no extra network requests.
      ...(compatibility ? [compatibility] : []),
      { name: 'github-raw', load: () => loadRuntimeFromDirectory(`${RAW_GITHUB_RUNTIME_BASE}runtime/`, policy) },
      { name: 'backend', load: () => loadBackendRuntime(policy) },
    ], async (payload, source) => verifyRuntimeCandidate(
      await this.initialize(payload, policy, source === compatibility), accept,
    ));
  }

  private static async initialize(
    payload: RuntimeBytes, policy: RuntimeLoadPolicy, usesCompatibilityFloor: boolean,
  ): Promise<LifeLensCoreBridge> {
    // Emscripten accepts an existing Uint8Array as wasmBinary. Supplying the
    // exact validated download avoids a SECOND fetch(blob:...) which can fail
    // in Android in-app browsers / restricted WebViews. It also prevents
    // a mismatched JS/WASM pair being loaded during a Pages publish.
    // Still supply locateFile: Emscripten's blob import.meta.url cannot
    // resolve a relative WASM URL. wasmBinary prevents network fetching.
    const options = emscriptenRuntimeOptions(payload);
    type ModuleFactory = (options?: unknown) => Promise<CoreModule>;
    type FactoryModule = { default?: ModuleFactory };
    let factoryModule: FactoryModule | null = null;
    let directImportFailure: string | null = null;

    // Import a same-origin real URL first. Native module URLs work in mobile
    // browsers that reject executable blob URLs. Loading validated byte pairs
    // remains mandatory; a remote raw GitHub module is NEVER executed here.
    if (payload.moduleUrl && typeof document !== 'undefined') {
      const absoluteUrl = new URL(payload.moduleUrl, document.baseURI);
      if (absoluteUrl.origin === window.location.origin) {
        try {
          factoryModule = await withRuntimeDeadline(
            import(/* @vite-ignore */ absoluteUrl.href) as Promise<FactoryModule>,
            policy.initializationTimeoutMs,
            'LifeLensCore same-origin module import',
          );
        } catch (error) {
          directImportFailure = error instanceof Error ? error.message : String(error);
        }
      }
    }

    let temporaryModuleUrl: string | null = null;
    try {
      if (!factoryModule) {
        temporaryModuleUrl = URL.createObjectURL(
          new Blob([payload.js], { type: 'text/javascript' }),
        );
        try {
          factoryModule = await withRuntimeDeadline(
            import(/* @vite-ignore */ temporaryModuleUrl) as Promise<FactoryModule>,
            policy.initializationTimeoutMs,
            'LifeLensCore fallback module import',
          );
        } catch (error) {
          const blobFailure = error instanceof Error ? error.message : String(error);
          throw new Error(directImportFailure
            ? `same-origin import: ${directImportFailure}; blob import: ${blobFailure}`
            : `blob import: ${blobFailure}`);
        }
      }
      if (typeof factoryModule.default !== 'function') {
        throw new Error('Emscripten module factory not found');
      }
      const module = await withRuntimeDeadline(
        factoryModule.default(options),
        policy.initializationTimeoutMs,
        'LifeLensCore WASM initialization',
      );

      const Client = module.LifeLensWebClient;
      if (!Client) {
        throw new Error('LifeLensWebClient binding unavailable');
      }
      const allocateClient = () => new Client();
      const client = allocateClient();
      try {
        for (const method of ['newGame', 'runMinutes', 'worldOverviewJson', 'residentsJson', 'terrainWindowJson'] as const) {
          if (typeof client[method] !== 'function') throw new Error(`Core binding missing: ${method}`);
        }
        return new LifeLensCoreBridge(client, allocateClient, usesCompatibilityFloor);
      } catch (error) {
        client.delete?.();
        throw error;
      }
    } finally {
      if (temporaryModuleUrl) URL.revokeObjectURL(temporaryModuleUrl);
    }
  }

  createWorld(
    worldSeed: string,
    populationSeed = '',
    generationVersion = 4,
  ): boolean {
    return this.client.newGame(worldSeed, populationSeed, generationVersion);
  }

  /**
   * Reuse this WASM module, but leave the current Core client untouched.
   * The detached client is not authoritative; this method does not persist or adopt it.
   */
  prepareSameSeedReplay(): PreparedSeedReplay {
    const current = this.worldOverview();
    const worldSeed = current.worldSeed;
    if (typeof worldSeed !== 'string' || !worldSeed)
      throw Error('현재 Core 월드 시드가 없습니다.');
    if (this.earthScenario(current).available)
      throw Error('지구 시작 위치가 연결된 월드는 이 방식으로 재현할 수 없습니다.');

    const candidate = new LifeLensCoreBridge(this.allocateClient(), this.allocateClient, this.usesCompatibilityFloor);
    try {
      if (!candidate.createWorld(worldSeed)) throw Error('새 Core 월드 재현에 실패했습니다.');
      const overview = candidate.worldOverview();
      const minute = overview.minute;
      if (overview.worldSeed !== worldSeed || typeof minute !== 'number'
        || !Number.isSafeInteger(minute) || minute < 0)
        throw Error('재현한 Core 월드의 시드 또는 시각이 일치하지 않습니다.');
      return { bridge: candidate, worldSeed, minute, snapshotBase64: candidate.saveSnapshotBase64() };
    } catch (error) {
      candidate.dispose();
      throw error;
    }
  }

  /** Create a detached Genesis candidate through the current Core's normal
   * seed or Earth path. Allocation does not grant the candidate save authority. */
  prepareExplicitNewWorld(
    worldSeed: string,
    earthOrigin: PreparedExplicitNewWorld['earthOrigin'],
  ): PreparedExplicitNewWorld {
    const candidate = new LifeLensCoreBridge(this.allocateClient(), this.allocateClient, this.usesCompatibilityFloor);
    try {
      const created = earthOrigin
        ? candidate.createEarthWorld(worldSeed, earthOrigin.latitudeDeg, earthOrigin.longitudeDeg)
        : candidate.createWorld(worldSeed);
      if (!created) throw Error('선택한 조건으로 새 월드를 생성하지 못했습니다.');
      const overview = candidate.worldOverview();
      const observedOrigin = candidate.earthScenario(overview);
      const minute = overview.minute;
      if (typeof overview.worldSeed !== 'string' || !overview.worldSeed
        || typeof minute !== 'number' || !Number.isSafeInteger(minute) || minute < 0
        || (earthOrigin ? (!observedOrigin.available
          || typeof observedOrigin.latitudeDeg !== 'number' || typeof observedOrigin.longitudeDeg !== 'number'
          || Math.abs(observedOrigin.latitudeDeg - earthOrigin.latitudeDeg) > 1e-10
          || Math.abs(observedOrigin.longitudeDeg - earthOrigin.longitudeDeg) > 1e-10)
          : observedOrigin.available)) throw Error('새 월드의 시드 또는 지구 시작 위치를 확인하지 못했습니다.');
      return {
        bridge: candidate, worldSeed: overview.worldSeed, minute,
        snapshotBase64: candidate.saveSnapshotBase64(), earthOrigin: earthOrigin ? { ...earthOrigin } : null,
      };
    } catch (error) {
      candidate.dispose();
      throw error;
    }
  }

  createEarthWorld(
    seed: string, latitudeDeg: number, longitudeDeg: number,
    generationVersion = 4,
  ): boolean {
    if (typeof this.client.newEarthGame !== 'function') return false;
    return this.client.newEarthGame(
      seed, latitudeDeg, longitudeDeg, generationVersion,
    );
  }

  earthScenario(overview: WorldOverview, restoring = false): CoreEarthScenarioObservation {
    // Legacy readers without this API can still open ordinary saves.
    if (typeof this.client.earthScenarioJson !== 'function')
      return UNBOUND_EARTH_SCENARIO;
    try {
      const raw: unknown = JSON.parse(this.client.earthScenarioJson());
      const scenario = readCoreEarthScenario(raw, overview);
      if (!restoring || scenario.available ||
          (raw !== null && typeof raw === 'object' && 'available' in raw && raw.available === false))
        return scenario;
    } catch {
      if (!restoring) return UNBOUND_EARTH_SCENARIO;
    }
    // A failed observation cannot certify that the restored world is unbound.
    throw Error('복원된 월드의 지구 시작 위치를 확인할 수 없습니다.');
  }

  earthSolar(
    overview: WorldOverview,
    scenario: CoreEarthScenarioObservation,
  ): CoreEarthSolarObservation {
    if (typeof this.client.earthSolarJson !== 'function')
      return UNBOUND_EARTH_SOLAR;
    try {
      return readCoreEarthSolar(
        JSON.parse(this.client.earthSolarJson()) as unknown, overview, scenario,
      );
    } catch {
      return UNBOUND_EARTH_SOLAR;
    }
  }

  runMinutes(minutes: number): void {
    const wholeMinutes = Math.max(0, Math.floor(minutes));
    if (wholeMinutes > 0) this.client.runMinutes(wholeMinutes);
  }

  // Exact Core snapshot; no observer-derived fake reconstruction.
  saveSnapshotBase64(): string {
    if (typeof this.client.saveSnapshotBase64 !== 'function') {
      throw Error('현재 Core 런타임은 영구 월드 저장을 지원하지 않습니다.');
    }
    const encoded = this.client.saveSnapshotBase64();
    if (!encoded || encoded.length < 16) throw Error('Core 월드 저장에 실패했습니다.');
    return encoded;
  }

  restoreSnapshotBase64(encoded: string): boolean {
    if (typeof this.client.restoreSnapshotBase64 !== 'function') {
      throw Error('현재 Core 런타임은 월드 복원을 지원하지 않습니다.');
    }
    return this.client.restoreSnapshotBase64(encoded);
  }

  worldOverview(): WorldOverview {
    return readWorldOverview(this.client.worldOverviewJson());
  }

  residents(): ResidentsPayload {
    return readResidents(this.client.residentsJson());
  }

  cognitiveCausalJournal(actor: string): CognitiveCausalJournal | null {
    if (typeof this.client.cognitiveCausalJournalJson !== 'function') return null;
    try {
      const raw = this.client.cognitiveCausalJournalJson(actor);
      return raw.length <= 262144 ? parseCognitiveCausalJournal(JSON.parse(raw), actor) : null;
    } catch { return null; }
  }

  cognitiveRequest(
    residentId: string,
    trigger: CognitiveTrigger,
  ): CognitiveRequestDto | null {
    if (typeof this.client.cognitiveRequestJson !== 'function') return null;
    try {
      return parseCognitiveRequest(
        JSON.parse(this.client.cognitiveRequestJson(residentId, trigger)) as unknown,
      );
    } catch {
      return null;
    }
  }

  // Core checks the issued observation receipt and validates the preference
  // against current legal actions before recording both contexts.
  submitLocalCognitiveProposal(
    request: CognitiveRequestDto,
    proposal: CognitiveProposalDto,
    observedWorldSeed: string,
  ): boolean {
    if (typeof this.client.submitLocalCognitiveProposal !== 'function'
        || request.worldSeed !== observedWorldSeed
        || !request.contextFingerprint
        || !request.populationSeed
        || request.generationVersion === undefined) return false;
    let digest = 2166136261;
    for (const point of proposal.rationale) {
      digest = Math.imul(digest ^ (point.codePointAt(0) ?? 0), 16777619) >>> 0;
    }
    try {
      return this.client.submitLocalCognitiveProposal(
        request.actor, request.minute, observedWorldSeed,
        proposal.intent, proposal.priority, proposal.targetResident ?? '',
        `local-${digest.toString(16).padStart(8, '0')}`, request.trigger,
        request.contextFingerprint,
      );
    } catch {
      return false;
    }
  }

  // Pure Core observation; it never supplies a plan or an execution
  // command. Older WASM builds without B3c safely return null.
  autonomousGoalCandidates(
    residentId: string,
    trigger: CognitiveTrigger = 'Reflection',
  ): AutonomousGoalPreview | null {
    if (typeof this.client.autonomousGoalCandidatesJson !== 'function') return null;
    try {
      const preview = parseAutonomousGoalPreview(
        JSON.parse(this.client.autonomousGoalCandidatesJson(residentId, trigger)) as unknown,
      );
      return preview.actor === residentId ? preview : null;
    } catch {
      return null;
    }
  }

  residentRuntime(readFullFallback?: () => ResidentsPayload): ResidentsPayload {
    if (typeof this.client.residentRuntimeJson !== 'function') {
      return readFullFallback ? readFullFallback() : this.residents();
    }
    return readResidents(this.client.residentRuntimeJson());
  }

  dynamicEnvironment(x: number, y: number): DynamicEnvironment {
    const fallback: DynamicEnvironment = {
      available: false,
      centerChunkX: x,
      centerChunkY: y,
      precipitationType: 'None',
      summary: 'Clear',
    };

    if (typeof this.client.dynamicEnvironmentJson !== 'function') {
      console.warn(
        'LifeLensCore runtime is older than the web client; weather projection is temporarily unavailable.',
      );
      return fallback;
    }

    return parseJson<DynamicEnvironment>(
      this.client.dynamicEnvironmentJson(x, y),
      fallback,
    );
  }

  recentSocialEvents(maxEvents = 32): RecentSocialEventsPayload {
    const fallback: RecentSocialEventsPayload = {
      available: false,
      count: 0,
      events: [],
    };
    if (typeof this.client.recentSocialEventsJson !== 'function') {
      return fallback;
    }
    return parseJson<RecentSocialEventsPayload>(
      this.client.recentSocialEventsJson(
        Math.max(0, Math.min(64, Math.floor(maxEvents))),
      ),
      fallback,
    );
  }

  civilizationWorld(
    maxRecentDiscoveries = 32,
  ): CivilizationWorldPayload {
    const fallback: CivilizationWorldPayload = {
      available: false,
      resources: [],
      storages: [],
      facilities: [],
      recentDiscoveries: [],
    };
    if (typeof this.client.civilizationWorldJson !== 'function') {
      return fallback;
    }
    return parseJson<CivilizationWorldPayload>(
      this.client.civilizationWorldJson(
        Math.max(0, Math.min(64, Math.floor(maxRecentDiscoveries))),
      ),
      fallback,
    );
  }

  civilizationWorldWindow(
    maxRecentDiscoveries: number,
    centerChunkX: number,
    centerChunkY: number,
    radiusChunks: number,
  ): CivilizationWorldPayload {
    if (typeof this.client.civilizationWorldWindowJson !== 'function') {
      return this.civilizationWorld(maxRecentDiscoveries);
    }

    const fallback: CivilizationWorldPayload = {
      available: false,
      resources: [],
      storages: [],
      facilities: [],
      recentDiscoveries: [],
    };
    return parseJson<CivilizationWorldPayload>(
      this.client.civilizationWorldWindowJson(
        Math.max(0, Math.min(64, Math.floor(maxRecentDiscoveries))),
        Math.trunc(centerChunkX),
        Math.trunc(centerChunkY),
        Math.max(0, Math.min(16, Math.floor(radiusChunks))),
      ),
      fallback,
    );
  }

  worldObjects(): WorldObjectsPayload {
    const fallback: WorldObjectsPayload = {
      available: false,
      smartObjects: [],
      sanitationSites: [],
    };
    if (typeof this.client.worldObjectsJson !== 'function') {
      return fallback;
    }
    return parseJson<WorldObjectsPayload>(
      this.client.worldObjectsJson(),
      fallback,
    );
  }

  supportsSplitTerrainObservation(): boolean {
    return typeof this.client.humanTracesWindowJson === 'function';
  }

  humanTracesWindow(
    x: number,
    y: number,
    radius: number,
  ): HumanTracesWindowPayload {
    if (typeof this.client.humanTracesWindowJson !== 'function') {
      const terrain = this.terrainWindow(x, y, radius);
      return {
        available: terrain.available,
        centerChunkX: terrain.centerChunkX,
        centerChunkY: terrain.centerChunkY,
        radiusChunks: terrain.radiusChunks,
        humanTraces: terrain.humanTraces,
        ...(terrain.wildlife === undefined ? {} : { wildlife: terrain.wildlife }),
      };
    }

    return parseJson<HumanTracesWindowPayload>(
      this.client.humanTracesWindowJson(x, y, radius),
      {
        available: false,
        centerChunkX: x,
        centerChunkY: y,
        radiusChunks: radius,
        humanTraces: { total: 0, entries: [] },
      },
    );
  }

  terrainWindow(x: number, y: number, radius: number): TerrainWindow {
    return parseJson<TerrainWindow>(
      this.client.terrainWindowJson(x, y, radius),
      {
        available: false,
        centerChunkX: x,
        centerChunkY: y,
        chunks: [],
      },
    );
  }

  residentList(): Resident[] {
    return this.residents().residents ?? [];
  }

  dispose(): void {
    this.client.delete?.();
  }
}


