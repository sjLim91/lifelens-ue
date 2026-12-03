# LifeLens 웹 관찰 화면 작업 현황

## 2026-09-29 정식 기준: 웹·Core 실행 환경

아래 과거 기록의 플랫폼 전제보다 이 절을 우선합니다.

- 활성 실행 경로: `LifeLensCore -> WASM -> React/TypeScript/Three.js Web Observer`.
- Unreal은 활성 `main`에서 제외했습니다. 최종 네이티브 상태는 `archive/unreal-final-20260929`에 보존합니다.
- Unreal 컴파일·APK·표시 검사는 더 이상 제품 인수 조건이 아닙니다.
- Core의 렌더러 독립성을 유지합니다. 나중에 네이티브 클라이언트를 도입할 때 그 시점의 Core 연결 규칙을 사용할 수 있습니다.
- GitHub Pages는 검증 가능한 정식 관찰 화면입니다.
- #496까지 반영된 P0 주민 생활의 인과 기준을 유지합니다.


## 2026-09-28 당시 정식 기준: 시간 가속·지역 성장·경작 (#481~#483)

아래의 더 오래된 웹 현황을 이 기록으로 대체하되 과거 맥락은 보존합니다.

### 기준
- 당시 main: `77b4dceb39eade6111e153682f235025ad2cfb35`(#483).
- 당시 정식 미리보기: https://sjlim91.github.io/lifelens-ue/?v=77b4dceb
- GitHub Pages 브랜치 기록: `preview: 77b4dceb...`.
- 웹은 LifeLensCore를 직접 보여 주는 제품 클라이언트입니다. 브라우저에서 미래 상태를 만들어 내지 않습니다.

### 장기 진행에서 관찰되는 변화
- #481의 하루 가속은 정상 Core 시간 흐름을 인과 순서대로 실행한 뒤 전후 저장 상태를 비교합니다.
- #482는 정착지 기반 시설의 수용력을 지역 주민 수요에 따라 늘립니다. 하나의 전역 시설만으로 영구 완료 처리하지 않습니다.
- #483은 Core에서 실제 경작을 구현합니다.
  - Core 지식·실험 선행 조건을 통해 경작(`Cultivation`)을 발견합니다.
  - 경작지(`CultivatedPlot`)를 만들려면 실제 재료와 작업이 필요합니다.
  - 파종은 식물성 식량(`PlantFood`) 종자 재고를, 물주기는 물(`Water`)을 소모합니다. 돌보기는 주민이 실제로 수행합니다.
  - 작물은 Core의 생태·기후·계절 값을 따라 성장하며 식물성 식량은 수확할 때만 생산합니다.
  - 작물 상태는 저장 형식 v6에서 저장·복원됩니다.
  - 웹은 Core DTO 및 `HumanTrace`를 통해 파종 여부·성장·수분·돌봄·수확 정보를 받습니다.
  - Three.js 시설 표현은 실제 Core 결과를 바탕으로 경작지와 작물 성장을 그립니다.
  - 한국어 UI 목록에 경작·경작지(`Cultivation`/`CultivatedPlot`)와 파종·물주기·돌보기·수확(`Plant`/`Water`/`Tend`/`Harvest`)이 포함됩니다.

### 검증
- #483 해당 커밋: 사전 검사, 웹 타입 검사, 실행 환경 장애 복구, 웹 WASM, Core 검사, Unreal Linux 컴파일을 통과했습니다.
- main 웹 실행 환경 릴리스·웹 미리보기·Pages 배포를 통과했습니다.
- 외부 미리보기 검사는 별도로 실패했습니다. 이 실패가 Pages 배포 실패를 뜻하지는 않습니다.

### 장기 생계에서 남은 일
- C-S3는 진행 중입니다. **지역 자원 부족 → 자원 탐색·탐험·이동 압력**의 명시적 연결은 아직 완성되지 않았습니다.
- 브라우저에서 탐색 목표, 농장, 정착지 중심 또는 예상 수확량을 만들어 내지 않습니다. Core 판단·탐색 규칙부터 작업합니다.


## 2026-09-27 당시 정식 기준: 소스 커밋 `c2e7a766`(#476)

아래의 더 오래된 웹 현황을 이 기록으로 대체하되 과거 맥락은 보존합니다.

### 제품·실행 환경
- 웹 관찰 화면은 LifeLensCore의 제품 클라이언트이며 별도 시뮬레이션을 실행하지 않습니다.
- GitHub `main`은 소스 기준이고, GitHub Pages는 검증 가능한 웹 미리보기입니다.
- 미리보기 주소 형식: https://sjlim91.github.io/lifelens-ue/?v=<current-main-short-sha>
- LifeLens 웹은 AppDeploy를 사용하지 않습니다.
- Core / World는 지형·수계·주민·목표·대상·생애 사건·시설·지속되는 생활 흔적을 결정하는 유일한 기준입니다.
- 화면은 실제 값의 위치를 보간하고 거리별 상세도를 조절하며 이름표와 애니메이션을 표시할 수 있습니다. 저장될 세계 상태나 행동의 의미를 만들어 내지는 않습니다.

### 한국어 화면 표시 규칙 (#477)
- 웹 관찰 화면에서 사용자에게 보이는 모든 문구는 한국어입니다. Core 열거형 이름과 내부 토큰은 프로그램끼리 값을 주고받을 때만 씁니다.
- 웹에 제공하는 모든 Core 열거형 및 구조화된 주민 상세 값은 병합 전에 `web/src/localization/korean.ts`에 등록합니다.
- `Tools/validate_web_korean_ui.py`가 현재 Core의 열거형과 한국어 목록을 대조합니다. 한국어 표기가 없는 값을 추가하면 사전 검사에 실패하고 누락된 값이 표시됩니다.
- 이미 한국어인 시뮬레이션 표시 값은 그대로 전달할 수 있습니다. 미등록 영어 내부 값을 대체 문구로 내보내지 않습니다.
- 실행 환경의 버전이 달라도 대체 표시는 한국어입니다. 누락을 숨기지 않도록 어떤 값이 빠졌는지 개발자 콘솔에 남깁니다.
- 새 패널·기능은 공통 한국어 계층을 사용하고 개별적으로 영어 열거형 값을 그대로 표시하는 대체 경로를 만들지 않습니다.

### Current renderer/presentation
- Unified Three.js `WorldScene` is the active Web world path for terrain, water, vegetation, atmosphere and resident actors.
- Resident actors are stable by GUID and retain presentation continuity through transient refresh gaps.
- Camera/touch fixes through #458 remain part of the baseline.
- Hydrology consumes Core downstream facts (#459); the browser does not rebuild a fake drainage graph.
- Environment density, three deterministic CC0 tree variants, weather/snow recovery, resident appearance diversity and water repairs from #452–#459 remain integrated.

### Observation-content chain
- **Event Visibility (#460):** compact observation feed derives only from changes between authoritative Core snapshots.
- **Action Context (#462):** Core emits presentation kind/phase, resident/object/grid targets and action metadata; in-world cues expose factual intent.
- **Human Trace v1 (#463):** Web inspects authoritative resource depletion, environmental residue and started facility work with bounded world markers and focus.
- **Semantic Motion (#464/#465):**
  - UAL1 remains the proven locomotion/action baseline.
  - UAL2 Standard is a pinned CC0 fail-soft secondary library.
  - Eat/Drink -> `Consume`.
  - PlantFood Gather -> `Farm_Harvest`.
  - facility `DeliverMaterial` while moving -> `Walk_Carry_Loop`.
  - Work/Repair and Craft/Experiment use reviewed kneeling work motion.
  - social/teaching motion requires a real nearby resident target.
  - unsupported or ambiguous action semantics fail closed to Idle/Walk.

### Social Cue v1 (#466)
- active authoritative `Interacting` Social / KnowledgeTeaching / Parenting pairs can render a subtle bounded world-space connector.
- `Avoid`, missing targets and duplicate reciprocal pairs do not create extra connectors.
- cue density is capped and connectors render only while the smoothed actors are visually near.
- the browser does not infer a relationship from relationship scores, emotions or memories.

### Observer Director / resident truth / world activity (#469–#471)
- **Observer Director (#469):** important authoritative events may be surfaced for observation without forcibly stealing camera control.
- **Focused resident truth (#470):** genetics, life condition, development, family/kinship, life history, memories, beliefs and civilization knowledge/inventory are exposed in focused inspection.
- **World activity observation (#471):** civilization resources, storages, facilities, discoveries and sanitation sites are sampled on a bounded low-rate path and exposed as inspectable factual activity.
- the first heavy world payload does not replay old history as new events.

### Spawn-independent lived world (#474/#475)
- **Core emergent activity anchor (#474):** storage, fire, furnace and settlement facility placement follows authoritative resident/activity positions rather than the NEW GAME spawn coordinate.
- **Unreal natural presentation (#475):** spawn/camera readability no longer creates a permanent ecology clearing; vegetation/resource thinning is facility-local only.
- #474 and #475 supersede the stale conflicting #472/#473 attempts. #472/#473 were closed without merge.

### Household / pregnancy truth (#476)
- focused resident inspection now carries authoritative household shared resources/assets, member contribution/responsibility facts, and active pregnancy role/stage/timing/health/fatigue/stress/nutrition.
- residents may legitimately have `household: null` or `pregnancy: null`; presentation must not invent either state.

### Authoritative day fast-forward (#481)
- Observer accepts a user-entered day count and advances the existing LifeLensCore simulation through the normal minute-by-minute `runMinutes` / `step()` path.
- This is **not** a direct clock jump and does not synthesize future state. Needs, action decisions, facilities, resources, knowledge, family progression, pregnancy/birth, aging/mortality and every other currently implemented Core rule execute in causal order.
- Web pauses the normal wall-clock simulation timer, runs Core in bounded 360-minute chunks, yields to the browser between chunks for mobile progress UI, and does not render intermediate world frames.
- After completion Web forces fresh heavy authority payloads, recenters to current residents, renders the final world, and compares pre/post authoritative snapshots.
- The completion summary may report only facts present in those snapshots: population, deaths/births, households, couples, pregnancies, facilities/state changes, knowledge/discoveries, life events, resources, storage and sanitation.
- Current Web input guard is 1–3650 days. Larger-scale history acceleration would need a separate Core optimization contract; it must not be faked by directly changing `world.minute`.

### Deliberate gaps
- Sleep has no accepted lie-down / sleep-loop / wake sequence yet.
- TreeChopping_Loop is present in UAL2 but is not bound from `Wood` alone; Core must expose enough source/tool semantics first.
- Ground gather, digging and more carry/build variants require reviewed clips plus authoritative action facts.
- Human Trace v1 does not yet fabricate worn paths, settlements or activity centers from browser heuristics.
- Full romance history, extended genealogy/birth-record inspection and deeper lived-space accumulation remain follow-up observer expansions; they must come from Core facts rather than browser inference.
- Actual Android/mobile visual acceptance remains open; automated tests/CPU geometry checks do not replace device review.

### Current validated baseline
For code baseline `c2e7a766` after #476:
- Preflight — PASS.
- Typecheck — PASS.
- Web Runtime Release — PASS.
- Web WASM — PASS.
- Core Tests — PASS.
- Unreal Linux Compile — PASS.
- Web Preview / GitHub Pages — PASS.
- External Preview Probe — known independent failure, not evidence that Pages publish failed.

### Immediate next work
1. review UAL2 / compatible zero-cost clips for Sleep, Dig, Chop, Ground Gather and carry variants.
2. bind only actions for which Core exposes enough authoritative semantics.
3. Social Cue v1 — DONE (#466).
4. Observer Director — DONE (#469); keep camera follow opt-in rather than forced.
5. motion tranche 2 can continue only where clip semantics and Core authority are both sufficient.
6. expand Human Trace only from persistent/accumulated Core facts.

Canonical motion handoff: `tasks/WEB_MOTION_HANDOFF_2026-09-27.md`.

---

Last updated: 2026-09-22

## Authority

The Web/PWA client is a presentation/observer client for the same `LifeLensCore` truth used by native clients.

Canonical priority for current web work:

1. `docs/LIFELENS_SPEC_v1.1.md`
2. domain canonical companions such as `WORLD_ARCHITECTURE_v2.md`, `TIME_AND_DYNAMIC_ENVIRONMENT.md`, `HUMAN_REALISM_FOUNDATION_v1.md`, and `OBSERVER_CAMERA_CONTROL_v1.md`
3. `docs/WEB_CLIENT_ARCHITECTURE_v1.md`
4. this working-state document

This file records implementation status only. It must not override canonical design contracts.

## Current implementation baseline

- React 19 + TypeScript observer UI.
- LifeLensCore C++ WASM remains simulation authority.
- Three World is the normal integrated terrain/water/vegetation/resident presentation path; Legacy Canvas remains an emergency presentation fallback only.
- One Three.js world coordinate system is used for Three World terrain, water, vegetation and residents.
- Core-backed focused resident detail exposes needs, emotion, personality/traits, genetics, life condition, development, directional relationships, family/kinship, household facts, pregnancy state, life history, memories, beliefs and civilization knowledge.
- Dynamic weather presentation consumes Core weather state.
- Resident continuity prevents transient payload gaps from destroying actors.
- Normal NEW GAME generates a WorldSeed automatically. Explicit Seed entry is secondary deterministic replay UI.
- Normal user-facing Observer UI defaults to Korean; diagnostics and renderer switching remain development-only.
- Mobile observer chrome uses safe-area padding and a 48 logical-pixel touch-target baseline.

## Canonical time contract

The web clock follows `docs/TIME_AND_DYNAMIC_ENVIRONMENT.md`.

- Pause: 0x
- Observe: 1x
- Fast: 4x
- Faster: 16x
- Rapid: 64x
- 1x target: 8 real minutes per LifeLens day
- no +10 minute / +1 hour direct-clock-jump controls
- user-entered day fast-forward is allowed only when it executes the authoritative Core timeline in causal order; it may skip rendering but never skip simulation rules
- catch-up is bounded; render refresh failure must not stop Core time
- History mode is not faked as a large multiplier; future coarse/adaptive history stepping requires a separate authoritative Core contract

## Canonical camera contract

The web camera follows `docs/OBSERVER_CAMERA_CONTROL_v1.md` while respecting the newer World v2 no-start-settlement rule.

Android:
- short one-finger tap: resident selection
- one-finger drag: orbit yaw/elevation
- two-finger movement together: pan
- pinch: zoom

Desktop:
- left click: resident selection
- right drag: orbit
- middle drag: pan
- wheel: zoom

Orbit elevation and distance are bounded and presentation motion is smoothed. Panning changes ObserverInterest only; it must not materialize simulation state or redefine Core world truth. The recenter affordance means current resident group, not a pre-authored settlement/living-area center.

## World v2 presentation alignment

Web presentation must not manufacture geography.

- Terrain subdivision may interpolate Core-provided elevation, but presentation-only synthetic ridge/relief height is forbidden.
- Vegetation placement may use deterministic presentation hashes from Core ecology coverage, but tree ground height uses the same authoritative elevation sampler as terrain/residents.
- Hydrology topology comes from Core observations.
- Observer movement requests different deterministic Core windows instead of revealing a decorated finite board.
- The initial spawn coordinate is not a settlement or permanent living-area authority. Core facility placement follows lived activity (#474), and Unreal ecology readability is facility-local rather than spawn-centered (#475).

More detailed continuous surface sampling, regional/planetary representation and persistent human world deltas remain World v2 follow-up work.

## Human motion truth

The browser must follow `docs/HUMAN_REALISM_FOUNDATION_v1.md`.

- movement may use locomotion animation
- an activity label alone is not enough to play sit/use/tool interaction motion
- Sleep/UseToilet/Eat/Drink/Wash/Repair do not invent chairs, beds, toilets, tools or interaction slots
- unsupported/contextless object-bound actions fall back to neutral idle
- target-backed social motion may be shown only when the target/context is actually present
- future action/motion DTO work must carry authoritative target, slot, facing/distance and alignment context

## Reliability

- Core failure is explicit; no fake browser residents/world truth.
- Older runtime optional-feature skew may disable that presentation feature but must not fabricate simulation state.
- Runtime release/preview validation must keep JS/WASM assets version-compatible.
- stale async snapshots must not overwrite newer truth once the Worker path is active.

## Known canonical gaps / not complete yet

These are not approved deviations; they are outstanding implementation work.

1. **Permanent resident GUID contract**
   - Core currently uses `CharacterId = uint64_t` with sequential founder IDs.
   - Master Spec calls for permanent GUID identity.
   - This requires a deliberate Core/Save/Relationship/Family migration, not a browser-only patch.

2. **Experience-based place memory / living area**
   - World v2 correctly treats spawn as an initial coordinate only.
   - Human Realism defines place memory, attachment, routine and familiar routes.
   - A complete resident/household learned home-range model is not finished yet.

3. **Web Worker execution**
   - Worker protocol and `SnapshotSequencer` exist, but LifeLensCore still executes on the browser main thread.
   - Moving Core/query work into the Worker remains required by the web architecture roadmap.

4. **Web save/load persistence**
   - OPFS/IndexedDB transport around the shared Core save codec is not complete.

5. **Observer scale transitions**
   - Local/Regional/Planetary/Orbital/Interplanetary representation continuity is not complete.

6. **Rich object-bound motion alignment**
   - The authoritative Action Context DTO now exists and drives current semantic motion.
   - Rich object-bound actions still need stronger slot/alignment/tool/source facts before clips such as chopping, digging, ground pickup and sleep transitions can be bound safely.
   - Until those facts and reviewed clips exist, neutral fallback is intentional and canonical.

7. **World v2 visual completeness**
   - Near/mid/far ecology, coast/ocean material polish and richer structures/tools remain incomplete.
   - Human Trace v1 is present, but lived paths/activity centers require deeper authoritative accumulation.
   - Runtime screenshots/device QA remain the acceptance source; source/CI success alone is not visual completion.

## Deployment rule

GitHub is source truth and GitHub Pages is the canonical checkable Web preview. A merge may publish the Pages preview through the repository workflow. AppDeploy is not used for LifeLens Web.
