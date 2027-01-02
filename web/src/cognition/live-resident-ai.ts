import type { CognitiveCausalJournal } from './cognitive-causal-journal';
import type {
  CognitiveIntent, CognitiveProposalDto, CognitiveRequestDto, CognitiveTrigger,
} from './cognitive-contract';
import { CognitionScheduler } from './cognition-scheduler';
import type { CognitiveProvider } from './cognitive-provider';
import { ResidentAISessionAudit } from './resident-ai-session-audit';
import { buildResidentAIDeviceEvidenceReport } from './resident-ai-device-evidence';
import { createBrowserResidentCognition, BUILTIN_RESIDENT_MODEL } from './browser-cognition-provider';
import type { Resident, WorldOverview } from '../runtime/core-types';
import { useMobilePerformanceProfile } from '../runtime/device-performance';

// One shared free-local model. Each resident gets a separate, bounded
// Core-authored personality/Need/memory/belief/relationship context.
export const BROWSER_MODEL_RETRY_MS = 5 * 60 * 1000;
// A single transient inference failure must not restart a heavyweight model.
// Three provider failures in a row indicate a broken free-local connection.
export const INFERENCE_RECOVERY_FAILURE_THRESHOLD = 3;

export const LIVE_AI_BUDGET = Object.freeze({
  maxConcurrent: 1,
  maxQueued: 0,
  timeoutMs: 6000,
  staleAfterSimulationMinutes: 96,
  wallCadenceMs: 5000,
  maxResidents: 32,
});

export const MOBILE_AI_PACING = Object.freeze({
  wallCadenceMs: 15000,
  minRestMs: 5000,
  maxRestMs: 30000,
});

// On-device GPU inference may need several seconds to compile kernels and
// generate JSON, especially on Android. A fixed 6-second network budget
// would cancel nearly every legitimate resident thought. This is still ONE
// resident cognition stream, not a second planner or a separate AI mode.
export function residentAIExecutionBudget(provider: CognitiveProvider) {
  return provider.name === 'resident-browser-webgpu'
    ? { ...LIVE_AI_BUDGET, timeoutMs: 24000 }
    : LIVE_AI_BUDGET;
}

export interface ResidentAISource {
  cognitiveCausalJournal?(actor: string): CognitiveCausalJournal | null;
  worldOverview(): WorldOverview;
  cognitiveRequest(actor: string, trigger: 'Reflection' | 'ResourceScarcity' | 'RepeatedFailure'): CognitiveRequestDto | null;
  submitLocalCognitiveProposal(
    request: CognitiveRequestDto,
    proposal: CognitiveProposalDto,
    observedWorldSeed: string,
  ): boolean;
}

// Advertise only strategies that have a real, bounded Core execution lane.
// Other intents can still exist in the read-only Shadow system, but the live
// model must not waste scarce local inference on journal-only promises.
const EXECUTABLE_RESIDENT_AI_INTENTS: ReadonlySet<CognitiveIntent> = new Set([
  'ImproveFoodSecurity',
  'ImproveWaterSecurity',
  'AcquireMaterials',
  'CraftUsefulTools',
  'ExpandCultivation',
  'ExploreOpportunity',
  'CooperateWithResident',
  'ResolveConflict',
  // #798 introduced real Core opportunities for these four intentions.
  // They still require actual eligible residents, resources, locations and
  // completion evidence; the local model never grants success itself.
  'TeachKnowledge',
  'CareForDependent',
  'TradeWithResident',
  'MigrateHousehold',
]);

export function liveActionableCognitiveRequest(
  request: CognitiveRequestDto,
): CognitiveRequestDto {
  return {
    ...request,
    allowedIntents: request.allowedIntents.filter(
      (intent) => EXECUTABLE_RESIDENT_AI_INTENTS.has(intent),
    ),
  };
}

// An autonomous resident's ONE mind must receive a distinct reflection event
// when its own attempted strategies repeatedly fail. Only actual firsthand
// Core outcome memories can trigger it; narrated or inferred failure cannot.
// Source exhaustion/removal remains a higher-priority factual scarcity event.
export function residentAIObservedTrigger(
  request: CognitiveRequestDto,
): Extract<CognitiveTrigger, 'Reflection' | 'ResourceScarcity' | 'RepeatedFailure'> {
  const outcomes = new Map<string, Map<number, 'success' | 'failure'>>();
  const latestLost = new Map<string, { minute: number; lost: boolean }>();
  for (const memory of request.memories) {
    const key = memory.tags?.[1];
    // Core context attempts reference the real TARGET in "who", unlike
    // self-targeted civilization attempts. Their exact token provenance,
    // firsthand source and fixed Core action key are all required; hearsay
    // must never trigger another reflection as if we performed the action.
    const livedContext = (key === 'CoreContext:Teaching'
      || key === 'CoreContext:Trade' || key === 'CoreContext:Parenting')
      && (memory.where.startsWith('core-context-token:')
        // The Core also executes immediate local barter without a pending
        // context token. Its registered exchange fact is a distinct honest
        // successful outcome, not a fabricated pending action.
        || (key === 'CoreContext:Trade'
          && memory.tags[2] === 'success'
          && memory.where.startsWith('core-local-exchange-fact:')));
    if ((!livedContext && memory.who !== request.actor)
      || memory.source !== 'DirectWitness' || memory.witnessed !== true
      || memory.minute < 0 || memory.minute > request.minute
      || request.minute - memory.minute > 1440
      || memory.tags?.length !== 3
      || memory.tags[0] !== 'action_experience'
      || (!livedContext && !key?.startsWith('Civilization:'))
      || (memory.tags[2] !== 'failure' && memory.tags[2] !== 'success')) continue;

    // A claimed firsthand flag and action_experience tag are not enough.
    // For Civilization actions the actual Core writer has a finite set of
    // exact descriptions. Model narrative must never create two "failures"
    // or invent a success that erases a REAL failure streak. Social context
    // tokens are validated by their distinct existing contract above.
    if (livedContext) {
      // Exactly match the Core's stored outcome code AND resident target.
      // A model-authored narrative with a plausible token and witnessed flag
      // is not another attempted trade, teaching or care action.
      const token = /^core-context-token:([1-9][0-9]{0,19})$/.exec(memory.where);
      const localFact = key === 'CoreContext:Trade'
        && /^core-local-exchange-fact:([1-9][0-9]{0,19})$/.exec(memory.where);
      const id = token?.[1] ?? (localFact ? localFact[1] : null);
      if (!id || BigInt(id) > 18446744073709551615n
        || !/^[1-9][0-9]{0,19}$/.test(memory.who)) continue;
      if (localFact) {
        if (memory.tags[2] !== 'success'
          || memory.what !== '실제 지역 교역 대상 ' + memory.who
            + ' 물품 교환 완료 (Core exchange fact)') continue;
      } else {
        const completed = {
          'CoreContext:Teaching': 'teaching-advanced',
          'CoreContext:Parenting': 'parenting-performed',
          'CoreContext:Trade': 'trade-exchanged',
        } as const;
        const failed = {
          'CoreContext:Teaching': [
            'comprehension-failed', 'clarity-or-trust-failed',
            'teaching-core-rejected',
          ],
          'CoreContext:Parenting': ['parenting-core-rejected'],
          'CoreContext:Trade': ['trade-core-rejected'],
        } as const;
        const context = key as keyof typeof completed;
        const code = memory.what.startsWith(
          '실제 행동 ' + key + ' 대상 ' + memory.who + ' 결과: ',
        ) ? memory.what.slice(
          ('실제 행동 ' + key + ' 대상 ' + memory.who + ' 결과: ').length,
        ) : '';
        if (memory.tags[2] === 'success'
          ? code !== completed[context]
          : !(failed[context] as readonly string[]).includes(code)) continue;
      }
    } else {
      const prefix = '실제 문명 행동 ' + key;
      const validSuccess = memory.tags[2] === 'success'
        && memory.what === prefix + ' 수행에 성공했다';
      const failed = prefix + ' 수행을 시도했지만 실패했다';
      const validFailure = memory.tags[2] === 'failure'
        && (memory.what === failed || [
          'source-removed', 'source-exhausted',
          'container-missing', 'access-unavailable',
        ].some(cause => memory.what === failed
          + ' (직접 확인한 원인: ' + cause + ')'));
      if (!validSuccess && !validFailure) continue;
    }

    const kind = memory.tags[2];
    // Actual Core social/economic attempts name the OTHER resident in
    // "who". Failed attempts with two different partners must not be
    // misreported as repeatedly failing with the same counterpart.
    const experienceGroup = livedContext ? `${key}:target:${memory.who}` : key;
    let byMinute = outcomes.get(experienceGroup);
    if (!byMinute) {
      byMinute = new Map();
      outcomes.set(experienceGroup, byMinute);
    }
    // Same-minute success wins independent of memory iteration order.
    if (kind === 'success' || byMinute.get(memory.minute) !== 'success')
      byMinute.set(memory.minute, kind);

    if (key !== 'Civilization:Gather:PlantFood'
      && key !== 'Civilization:Gather:Water') continue;
    const prefix = '실제 문명 행동 ' + key +
      ' 수행을 시도했지만 실패했다 (직접 확인한 원인: ';
    const lost = kind === 'failure'
      && (memory.what === prefix + 'source-exhausted)'
        || memory.what === prefix + 'source-removed)');
    // An authentic success at node B never restores a lost node A.
    // Core writes resource-node:<id> for executed Gather outcomes; keep
    // older generic memories in their own legacy bucket rather than
    // pretending their missing source ID names the same physical place.
    const source = /^resource-node:[1-9][0-9]*$/.test(memory.where)
      ? memory.where : 'legacy-unspecified-source';
    const sourceKey = key + ':' + source;
    const prior = latestLost.get(sourceKey);
    if (!prior || memory.minute > prior.minute
      || (memory.minute === prior.minute && (!lost || prior.lost))) {
      latestLost.set(sourceKey, { minute: memory.minute, lost });
    }
  }

  if ([...latestLost.values()].some(item => item.lost))
    return 'ResourceScarcity';

  for (const byMinute of outcomes.values()) {
    let consecutiveFailures = 0;
    for (const [_, outcome] of [...byMinute.entries()].sort((a,b)=>a[0]-b[0])) {
      consecutiveFailures = outcome === 'success' ? 0 : consecutiveFailures + 1;
    }
    if (consecutiveFailures >= 2) return 'RepeatedFailure';
  }
  return 'Reflection';
}

export type ResidentAIDecisionStatus =
  'recorded' | 'stale' | 'rejected' | 'unavailable' | 'error';

export interface ResidentAIPersonalExperience {
  minute: number;
  what: string;
  kind: 'action' | 'social';
}

// This is the Core-provided evidence the local model *saw*, not a model
// claim about executing or completing any goal.
export function latestFirsthandAIExperience(
  request: CognitiveRequestDto,
): ResidentAIPersonalExperience | null {
  let latest: ResidentAIPersonalExperience | null = null;
  for(const memory of request.memories){
    if(memory.source !== 'DirectWitness' || memory.witnessed !== true
      ||memory.minute < 0 ||memory.minute > request.minute
      ||request.minute-memory.minute > 1440
      ||!Array.isArray(memory.tags)) continue;
    const kind = memory.tags[0];
    if(kind !== 'action_experience'
      &&kind !== 'goal_action_feedback'
      &&kind !== 'social_self_outcome') continue;
    if(latest === null || memory.minute > latest.minute){
      latest = {
        minute: memory.minute,
        what: memory.what.slice(0, 160),
        kind: kind === 'action_experience' ? 'action' : 'social',
      };
    }
  }
  return latest;
}

export interface ResidentAIDecision {
  actor: string;
  minute: number;
  status: ResidentAIDecisionStatus;
  intent: string | null;
  target: string | null;
  latestPersonalExperience?: ResidentAIPersonalExperience | null;
}

export interface ResidentAIState {
  enabled: boolean;
  automatic: boolean;
  discovering: boolean;
  suspended: boolean;
  pendingActor: string | null;
  configuration: { baseUrl: string; model: string } | null;
  accepted: number;
  rejected: number;
  // Wall-clock local inference evidence; not proof of a Core action.
  inferenceAttempts: number;
  lastInferenceMs: number | null;
  maxInferenceMs: number | null;
  inferenceTimeouts: number;
  modelLoadMs: number | null;
  lastDecision: ResidentAIDecision | null;
  byResident: Readonly<Record<string, ResidentAIDecision>>;
}

function worldIdentity(world: WorldOverview): string {
  return JSON.stringify([
    world.worldSeed, world.populationSeed, world.generationVersion,
  ]);
}

export function residentAIStatusText(state: ResidentAIState): string {
  if (state.suspended) return 'Qwen 추론 일시 중지 · 화면 비활성 또는 Core 고속 진행 중';
  if (state.discovering) return 'Qwen 모델 준비 중 · 첫 실행에는 다운로드가 필요합니다';
  if (state.enabled && state.configuration) return 'Qwen 연결됨 · 주민별 판단을 순서대로 처리합니다';
  return 'Qwen 추론 미연결 · 다른 모델로 전환하지 않습니다';
}

export class ResidentAIController {
  private readonly listeners = new Set<() => void>();
  // Keep only a bounded visible history; inference fairness covers ALL living
  // residents, not permanently the first N founders.
  private readonly residentHistory = new Map<string, ResidentAIDecision>();
  private readonly sessionAudit = new ResidentAISessionAudit();
  private observedWorld: WorldOverview | null = null;
  private observedResidents: readonly Resident[] = [];
  private state: ResidentAIState = {
    enabled: false, automatic: false, discovering: false,
    suspended: false, pendingActor: null,
    configuration: null, accepted: 0, rejected: 0,
    inferenceAttempts: 0, lastInferenceMs: null, maxInferenceMs: null,
    inferenceTimeouts: 0, modelLoadMs: null,
    lastDecision: null, byResident: {},
  };
  private source: ResidentAISource | null = null;
  private hasCoreWriterAuthority: () => boolean = () => true;
  private scheduler: CognitionScheduler | null = null;
  private epoch = 0;
  private cursor = 0;
  private lastSelectedActor: string | null = null;
  private lastCall = -Infinity;
  private inferenceRestUntil = -Infinity;
  private identity: string | null = null;
  private lastMinute = -1;
  private disposed = false;
  private automaticallyRunning = false;
  private lastBrowserModelAttempt = -Infinity;
  private browserModelLoading = false;
  private activeProviderName: string | null = null;
  private consecutiveInferenceFailures = 0;
  private lastAutoDiscovery = -Infinity;
  private autoDiscoveryGeneration = 0;
  // Cancel the one currently INITIALIZING model when Core is replaced.
  // This is distinct from the active scheduler's ordinary inference abort.
  private modelLoadAbort: AbortController | null = null;
  // A finished Qwen worker may still have GPU allocations pending release.
  // Serialize disposal across Core reattachments and recovery attempts so
  // mobile devices never initialize a replacement before the old one exits.
  private pendingProviderCleanup: Promise<void> | null = null;

  constructor(
    private readonly now: () => number = () => Date.now(),
    private readonly browserReasoningFactory:
      (signal?: AbortSignal) => Promise<CognitiveProvider | null> =
        (signal) => createBrowserResidentCognition(undefined, undefined, signal),
    private readonly mobilePerformance = useMobilePerformanceProfile(),
  ) {}
  getSnapshot = (): ResidentAIState => this.state;
  getAuditReport = () => this.sessionAudit.snapshot();
  getDeviceEvidenceReport = () => buildResidentAIDeviceEvidenceReport(
    this.state, this.sessionAudit.snapshot(),
  );
  beginAuditSession(): boolean {
    if (this.disposed || this.state.suspended || !this.observedWorld) return false;
    const mode = this.state.enabled && this.scheduler ? 'local-ai' : 'baseline';
    if (!this.sessionAudit.begin(this.observedWorld, mode,
      this.state.configuration?.model ?? null)) return false;
    this.sessionAudit.observe(this.observedWorld, this.observedResidents, mode);
    this.update({});
    return true;
  }
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  private latestResidentDecisions(decision: ResidentAIDecision): Readonly<Record<string, ResidentAIDecision>> {
    this.residentHistory.delete(decision.actor);
    this.residentHistory.set(decision.actor, decision);
    while (this.residentHistory.size > LIVE_AI_BUDGET.maxResidents) {
      const oldest = this.residentHistory.keys().next().value;
      if (oldest === undefined) break;
      this.residentHistory.delete(oldest);
    }
    return Object.fromEntries(this.residentHistory);
  }
  private update(delta: Partial<ResidentAIState>): void {
    this.state = { ...this.state, ...delta };
    for (const listener of this.listeners) listener();
  }
  inspectCoreCausalJournal(actor: string): CognitiveCausalJournal | null {
    return this.source?.cognitiveCausalJournal?.(actor) ?? null;
  }

  attach(source: ResidentAISource, hasCoreWriterAuthority: () => boolean = () => true): void {
    this.modelLoadAbort?.abort();
    this.modelLoadAbort = null;
    this.disposed = false;
    this.autoDiscoveryGeneration += 1;
    this.lastBrowserModelAttempt = -Infinity;
    this.browserModelLoading = false;
    this.resetWorld();
    this.source = source;
    this.hasCoreWriterAuthority = hasCoreWriterAuthority;
    this.rebuildScheduler();
    if (this.automaticallyRunning) void this.discoverAutomatically();
  }
  // Production LifeLens always starts ONE resident cognition stream when the
  // Core becomes available. No operator-facing on/off switch or model setup.
  // Unavailable Qwen is reported honestly; no alternative model takes over.
  // Existing Core survival and physical execution continue independently.
  startAutomatically(): void {
    if (this.disposed || !this.source) return;
    this.automaticallyRunning = true;
    this.update({ enabled: true, automatic: true });
    void this.discoverAutomatically();
  }
  private async discoverAutomatically(): Promise<void> {
    if (!this.automaticallyRunning || this.disposed || !this.source
      || this.state.suspended || this.scheduler || this.browserModelLoading) return;
    this.lastAutoDiscovery = this.now();
    // Production has exactly one language model. Never scan localhost or
    // silently replace Qwen with the first model installed on this device.
    await this.prepareBrowserReasoning();
  }
  private async prepareBrowserReasoning(): Promise<void> {
    if (!this.automaticallyRunning || this.disposed || !this.source
      || this.state.suspended || this.scheduler || this.browserModelLoading
      || this.now() - this.lastBrowserModelAttempt < BROWSER_MODEL_RETRY_MS)
      return;
    // A transient GPU/weight/network error cannot permanently disable the
    // resident's single reasoning stream. Retry only on subsequent automatic
    // discovery cycles with a five-minute cooldown; no paid/remote fallback.
    this.lastBrowserModelAttempt = this.now();
    this.browserModelLoading = true;
    const source = this.source;
    const generation = this.autoDiscoveryGeneration;
    const loadingStartedAt = this.now();
    const loadAbort = new AbortController();
    this.modelLoadAbort = loadAbort;
    this.update({ discovering: true, modelLoadMs: null });
    try {
      // A synchronous Core restart cannot wait on GPU memory teardown, but
      // the *new model* must. Abort while waiting if its Core world is
      // replaced again, without allocating any new GPU buffers.
      if (this.pendingProviderCleanup) await this.pendingProviderCleanup;
      if (loadAbort.signal.aborted || this.disposed
        || !this.automaticallyRunning || this.source !== source
        || this.autoDiscoveryGeneration !== generation) return;
      const provider = await this.browserReasoningFactory(loadAbort.signal);
      // A previous asynchronous download cannot install a model into a
      // replaced Core/runtime attachment, even if it finishes much later.
      if (provider && !loadAbort.signal.aborted
        && !this.disposed && this.automaticallyRunning
        && this.source === source && this.autoDiscoveryGeneration === generation
        && !this.scheduler) {
        // setProvider resets transient Core observation state. The successful
        // worker is no longer an initialization promise and must survive it.
        if (this.modelLoadAbort === loadAbort) this.modelLoadAbort = null;
        this.setProvider(provider);
        const loadElapsed = this.now() - loadingStartedAt;
        this.update({
          configuration: {
            baseUrl: 'browser-webgpu', model: provider.modelId ?? BUILTIN_RESIDENT_MODEL,
          },
          modelLoadMs: Number.isFinite(loadElapsed) && loadElapsed >= 0
            ? Math.round(loadElapsed) : null,
        });
      } else if (provider) {
        // A Core reattach can happen while hundreds of MB are downloading.
        // A completed OLD engine must be unloaded, not merely ignored:
        // otherwise the orphaned model keeps occupying mobile GPU memory.
        try { await provider.dispose?.(); } catch {
          // An obsolete GPU failure cannot affect the new Core source.
        }
      }
    } catch {
      // Hardware/weight failures cannot stop physical resident agency.
    } finally {
      if (this.modelLoadAbort === loadAbort) this.modelLoadAbort = null;
      if (this.source === source && this.autoDiscoveryGeneration === generation){
        this.browserModelLoading = false;
        this.update({ discovering: false });
      }
    }
  }
  // Compatibility guard for old callers: external models are no longer a
  // production configuration option, even when their name contains Qwen.
  configure(_baseUrl: string, _model: string): boolean {
    return false;
  }
  // Provider injection is retained for deterministic contract tests. The
  // production factory above always loads the one pinned Qwen model.
  setProvider(provider: CognitiveProvider): void {
    this.retireScheduler();
    this.resetWorld();
    this.scheduler = this.source && !this.disposed
      ? new CognitionScheduler(provider,
        () => this.source?.worldOverview().minute ?? NaN,
        residentAIExecutionBudget(provider))
      : null;
    this.activeProviderName = this.scheduler ? provider.name : null;
    this.consecutiveInferenceFailures = 0;
  }
  private retireScheduler(): void {
    const scheduler = this.scheduler;
    if (!scheduler) return;
    this.scheduler = null;
    const teardown = scheduler.disposeWithProviderCleanup();
    // Await every predecessor, even if two Core reattachments happen before
    // the first GPU worker has exited. Teardown itself remains nonblocking
    // for physical Core simulation and observer rendering.
    this.pendingProviderCleanup = this.pendingProviderCleanup
      ? this.pendingProviderCleanup.then(() => teardown, () => teardown)
      : teardown;
  }

  private rebuildScheduler(): void {
    this.retireScheduler();
    this.activeProviderName = null;
    this.consecutiveInferenceFailures = 0;
    this.update({ configuration: null, modelLoadMs: null });
  }
  setEnabled(enabled: boolean): boolean {
    if (enabled && (!this.scheduler || !this.source || this.disposed)) return false;
    if (enabled !== this.state.enabled) {
      this.sessionAudit.finish(enabled ? 'mode-changed' : 'stopped');
    }
    if (!enabled) this.resetWorld();
    this.update({ enabled });
    return true;
  }
  suspend(
    suspended: boolean,
    reason: 'fast-forward' | 'stopped' = 'fast-forward',
  ): void {
    if (this.state.suspended === suspended) return;
    if (suspended) {
      // Pausing the authoritative Core must also invalidate in-flight model
      // results. Otherwise an answer can arrive after the tab is hidden and
      // still submit a proposal against the frozen Core minute.
      this.sessionAudit.finish(reason);
      this.resetWorld();
    }
    this.update({ suspended });
    // When a page first boots in the background, do not start heavyweight
    // local model discovery until the observer actually returns.
    if (!suspended && this.automaticallyRunning && !this.scheduler) {
      void this.discoverAutomatically();
    }
  }
  resetWorld(): void {
    // Reserve rest synchronously: resetting/resuming in this same event must
    // not start a replacement thought before the cancelled Promise settles.
    if (this.state.pendingActor !== null) this.restAfterInference(this.lastCall);
    this.sessionAudit.finish('world-changed');
    this.observedWorld = null;
    this.observedResidents = [];
    this.epoch += 1;
    this.consecutiveInferenceFailures = 0;
    this.scheduler?.reset();
    this.identity = null;
    this.lastMinute = -1;
    this.cursor = 0;
    this.lastSelectedActor = null;
    this.residentHistory.clear();
    this.update({
      pendingActor: null, accepted: 0, rejected: 0,
      lastDecision: null, byResident: {},
      inferenceAttempts: 0, lastInferenceMs: null, maxInferenceMs: null,
      inferenceTimeouts: 0,
    });
  }
  dispose(): void {
    this.modelLoadAbort?.abort();
    this.modelLoadAbort = null;
    this.browserModelLoading = false;
    this.disposed = true;
    this.automaticallyRunning = false;
    this.lastBrowserModelAttempt = -Infinity;
    this.autoDiscoveryGeneration += 1;
    this.resetWorld();
    this.retireScheduler();
    this.activeProviderName = null;
    this.consecutiveInferenceFailures = 0;
    this.source = null;
    this.hasCoreWriterAuthority = () => false;
    this.update({ enabled: false, automatic: false, discovering: false, configuration: null });
  }
  // Called from the existing 500ms observer refresh, never the render loop.
  observe(world: WorldOverview, residents: readonly Resident[]): void {
    if (this.disposed) return;
    const identity = worldIdentity(world);
    const minute = Number(world.minute);
    if (this.identity !== null
      && (identity !== this.identity || minute < this.lastMinute)) {
      this.resetWorld();
    }
    this.identity = identity;
    this.lastMinute = minute;
    this.observedWorld = world;
    this.observedResidents = residents;
    // The deployed UI previously exposed a session audit that never started:
    // beginAuditSession() was only called in tests. Start real observations
    // automatically once the ONE resident Qwen is actually connected. New
    // world/fast-forward resets produce a new honest observation window.
    const mode = this.state.enabled && this.scheduler ? 'local-ai' : 'baseline';
    const previousAudit = this.sessionAudit.snapshot();
    if (mode === 'local-ai' && !this.state.suspended
      && (!previousAudit || previousAudit.endedReason !== 'running')) {
      this.sessionAudit.begin(world, 'local-ai',
        this.state.configuration?.model ?? null);
    }
    this.sessionAudit.observe(world, residents, mode);
    if (this.automaticallyRunning && !this.scheduler
      && !this.browserModelLoading
      && this.now() - this.lastAutoDiscovery >= 60000)
      void this.discoverAutomatically();
    if (!this.state.enabled || this.state.suspended || !this.scheduler
      || !this.source || this.state.pendingActor
      || !this.inferenceReady()) return;

    // Rotate across every living resident who can independently decide.
    // Core refuses suggestions from Babies and Toddlers (requiresDirectCare);
    // do not spend scarce local-model inference on guaranteed rejections.
    // Missing lifeStage remains eligible for older save/observer contracts;
    // Core still performs the final authoritative age and intent checks.
    const candidates = residents.filter((resident) => resident.alive === true
      && resident.lifeStage !== 'Baby'
      && resident.lifeStage !== 'Toddler');
    if (candidates.length === 0) return;
    // Anchor the next turn to the previous ACTOR, not the index of a
    // changing eligible subset. When infants mature or residents die, an
    // index-only cursor can select the same resident twice in succession.
    const previousIndex = candidates.findIndex(
      (candidate) => candidate.id === this.lastSelectedActor);
    const nextIndex = previousIndex >= 0
      ? (previousIndex + 1) % candidates.length
      : this.cursor % candidates.length;
    const resident = candidates[nextIndex];
    this.cursor += 1;
    if (resident) {
      this.lastSelectedActor = resident.id;
      void this.sample(resident.id);
    }
  }
  private inferenceReady(): boolean {
    const now = this.now();
    const cadenceMs = this.mobilePerformance
      ? MOBILE_AI_PACING.wallCadenceMs : LIVE_AI_BUDGET.wallCadenceMs;
    return now - this.lastCall >= cadenceMs && now >= this.inferenceRestUntil;
  }
  private restAfterInference(startedAt: number): void {
    if (!this.mobilePerformance) return;
    const now = this.now();
    const restMs = Math.max(MOBILE_AI_PACING.minRestMs, Math.min(
      MOBILE_AI_PACING.maxRestMs, now - startedAt,
    ));
    this.inferenceRestUntil = Math.max(this.inferenceRestUntil, now + restMs);
  }
  async sample(actor: string): Promise<void> {
    if (!this.state.enabled || this.state.suspended
      || this.disposed || !this.source || !this.scheduler || !this.hasCoreWriterAuthority()
      || this.state.pendingActor
      || !this.inferenceReady()) return;
    const source = this.source;
    let world: WorldOverview;
    let request: CognitiveRequestDto | null;
    try {
      world = source.worldOverview();
      let observed = source.cognitiveRequest(actor, 'Reflection');
      if (observed !== null) {
        const trigger = residentAIObservedTrigger(observed);
        if (trigger !== 'Reflection') {
          const context = source.cognitiveRequest(actor, trigger);
          // Core must re-authorize the same resident, simulation minute and
          // factual trigger. A model never chooses its own retrospective proof.
          if (context && context.actor === observed.actor
            && context.minute === observed.minute
            && context.trigger === trigger) observed = context;
        }
      }
      request = observed === null ? null : liveActionableCognitiveRequest(observed);
    } catch {
      // The Core may be resetting while the observer refreshes. A failed
      // source read must NOT become an unhandled rejected Promise on the
      // renderer's fire-and-forget loop, or submit a fabricated request.
      this.lastCall = this.now();
      const lastDecision: ResidentAIDecision = {
        actor, minute: -1, status: 'error', intent: null, target: null,
      };
      this.sessionAudit.result('error');
      this.update({
        pendingActor: null, rejected: this.state.rejected + 1,
        lastDecision,
        byResident: this.latestResidentDecisions(lastDecision),
      });
      return;
    }
    const initialIdentity = worldIdentity(world);
    this.lastCall = this.now();
    if (!request || request.actor !== actor
      || request.minute !== world.minute
      || request.allowedIntents.length === 0) return;

    const epoch = this.epoch;
    this.sessionAudit.inference(request);
    this.update({ pendingActor: actor });
    const inferenceStartedAt = this.now();
    const result = await this.scheduler.submitObserved(request);
    // A revoked Web Lock sets active=false before its async loss listener
    // can suspend this controller. An already-resolved inference cannot
    // write a Core proposal across that microtask boundary.
    if (this.disposed || epoch !== this.epoch || this.source !== source || !this.hasCoreWriterAuthority()) return;
    // A slow inference leaves the GPU idle before the next resident, without
    // changing context, fairness, Core time or authoritative validation.
    this.restAfterInference(inferenceStartedAt);
    const elapsed = this.now() - inferenceStartedAt;
    const validElapsed = Number.isFinite(elapsed) && elapsed >= 0
      ? Math.round(elapsed) : null;

    let status: ResidentAIDecisionStatus = result.status === 'validated'
      ? 'rejected'
      : result.status === 'rejected' ? 'rejected'
      : result.status === 'stale' || result.status === 'cancelled'
        ? 'stale'
        : result.status === 'error' || result.status === 'timeout'
          ? 'error'
          : 'unavailable';

    try {
      const latest = source.worldOverview();
      const latestMinute = Number(latest.minute);
      if (worldIdentity(latest) !== initialIdentity
        || !Number.isFinite(latestMinute)
        || latestMinute < request.minute
        || latestMinute - request.minute
          > LIVE_AI_BUDGET.staleAfterSimulationMinutes) {
        status = 'stale';
      } else if (result.proposal !== null && result.status === 'validated') {
        if (!this.hasCoreWriterAuthority()) return;
        status = source.submitLocalCognitiveProposal(
          request, result.proposal, String(world.worldSeed),
        ) ? 'recorded' : 'rejected';
      }
    } catch {
      status = 'error';
    }

    // Recovery is about the ONE inference provider, never about creating a
    // second agent or invalidating the Core resident's goals and memories.
    // A physically rejected Core plan, a stale world, and a deliberately
    // empty model response are not evidence of provider malfunction.
    const providerFailure = result.status === 'timeout'
      || result.status === 'error'
      || (result.status === 'rejected'
        && (result.reason === 'invalid_json' || result.reason === 'invalid_schema'));
    if (result.status === 'validated' || result.status === 'unavailable') {
      this.consecutiveInferenceFailures = 0;
    } else if (providerFailure) {
      this.consecutiveInferenceFailures++;
    }
    const recycleProvider = this.automaticallyRunning && providerFailure
      && this.consecutiveInferenceFailures >= INFERENCE_RECOVERY_FAILURE_THRESHOLD;

    const lastDecision: ResidentAIDecision = {
      actor, minute: request.minute, status,
      intent: result.proposal?.intent ?? null,
      target: result.proposal?.targetResident ?? null,
      latestPersonalExperience: latestFirsthandAIExperience(request),
    };
    this.sessionAudit.result(status);
    this.update({
      pendingActor: null,
      inferenceAttempts: this.state.inferenceAttempts + 1,
      lastInferenceMs: validElapsed,
      maxInferenceMs: validElapsed === null ? this.state.maxInferenceMs
        : Math.max(this.state.maxInferenceMs ?? 0, validElapsed),
      inferenceTimeouts: this.state.inferenceTimeouts
        + (result.status === 'timeout' ? 1 : 0),
      accepted: this.state.accepted + (status === 'recorded' ? 1 : 0),
      rejected: this.state.rejected + (status === 'recorded' ? 0 : 1),
      lastDecision,
      byResident: this.latestResidentDecisions(lastDecision),
    });
    if (recycleProvider) {
      const failedProvider = this.activeProviderName;
      // Scheduler disposal cancels late completions. The existing resident
      // keeps behaving through Core while discovery resumes automatically.
      this.retireScheduler();
      this.activeProviderName = null;
      this.consecutiveInferenceFailures = 0;
      this.lastAutoDiscovery = -Infinity;
      // WebGPU needs a bounded retry interval after a runtime failure too:
      // otherwise the same damaged GPU/model is reloaded on every refresh.
      if (failedProvider === 'resident-browser-webgpu')
        this.lastBrowserModelAttempt = this.now();
      this.update({ configuration: null, modelLoadMs: null });
    }
  }
}

export const residentAI = new ResidentAIController();


