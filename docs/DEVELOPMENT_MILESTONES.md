# LifeLens Development Milestones

## 2026-12-08 현재 실행 우선순위 (#1179)

현재 실행 순서와 리소스 배분은 [작업 목록](../tasks/WORK_STATE.md)의 [#1179](https://github.com/sjLim91/lifelens-ue/issues/1179) 항목을 따릅니다. 주민 AI·창발적 문명 40%, 자연생태계 30%, Core 성능·안정성 20%, 그래픽·UI 10%입니다. 이는 독립 트랙의 작업 시간 목표입니다. P0 장애·저장·정합성 및 인과 단계의 선행 조건은 우선합니다.

아래 기록의 G1/AL 단계·인수 기준과 기존 설계 원칙을 유지합니다. 2026-10-26의 일괄 착수 보류는 과거 실행 정책이며, 현재는 선행 계약을 지키는 독립 작업을 병렬로 진행합니다. 통합 인수나 검증되지 않은 기능을 이 문서 변경으로 완료 처리하지 않습니다.


## 2026-10-26 CURRENT — 자율인공생명체 최우선

사용자 지시에 따른 현재 실행 기준은 [자율 인공생명 마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md)의 **2026-10-26 우선순위 개정**이다. **G1 개인 자율 생명**이 최우선 제품 목표이며, AL-1 실제 주민 폐루프 → AL-2 다단계 계획·재계획 → AL-3 개인 학습·저장 지속성 → AL-4 통합 인수 순서로 진행한다.

COG는 별도 병렬 연구가 아닌 핵심 제품 경로다. 아래 DU-01/Earth structural priority/COG parallel lane 및 과거 순서는 범위·역사 참조로 보존하며 현재 우선순위를 덮어쓰지 않는다. G1 전에는 그래픽·지구·생태·범용 발명·대규모 확장 신규 착수를 보류하고, 자율행동 루프를 직접 막는 생존·인과·저장 결함만 P0 의존성으로 처리한다. Core 권위와 검증 계약은 유지한다.


2026-11-15: [AL-2 Core 제작 목표 납품 체크포인트](../tasks/AL2_PRODUCTION_GOALS_2026-11-15.md)는 #1032의 실제 다단계 실행·실패 회복·생존 재개·저장·공개 배포 검증으로 완료했다. M2/M3/G1 전체를 승격하지 않으며 기존 86단위 인수 장부를 유지한다.

2026-11-16: [M1 주민 AI 인수](../tasks/M1_RESIDENT_MIND_2026-11-16.md)의 M1-01~06 구현·통합·1000일·저장·공개 배포 검증 완료. M1-07은 실제 Qwen 초기화/추론 검증 미완으로 유지한다. M1 6/7, 기존 86단위의 완료 조건·M2/M3/G1은 변경하지 않는다.

이 문서는 **LifeLens의 canonical execution roadmap**이다.

## Runtime platform note — 2026-09-29

현재 실행/검증 제품 경로는 **LifeLensCore -> WASM -> Web Observer**다. Unreal/Android-native/desktop-engine 관련 과거 milestone과 CI 언급은 역사 기록이며 현재 acceptance gate가 아니다. 새로운 기능 milestone은 Core authority와 Web 관찰 가능성을 기준으로 완료한다. 미래 native engine client는 별도 재도입 결정이 있을 때 현재 Core 계약 위에 다시 연결한다.

- 장기 제품/문명 방향: `docs/OPEN_ENDED_CIVILIZATION_NORTH_STAR.md`
- 지구/인간 확장 구조: `docs/EARTH_AND_HUMAN_FOUNDATION.md`
- 시간/배속/환경 계약: `docs/TIME_AND_DYNAMIC_ENVIRONMENT.md`
- 현재 실행 상태: `tasks/WORK_STATE.md`
- 현재 고정 실행순서: `docs/CURRENT_EXECUTION_ORDER_2026-10-04.md`
- ownership / locks / IR: `tasks/TEAM_BOARD.md`
- 2026-09-17 통합감사: `docs/INTEGRATED_AUDIT_2026-09-17.md` — historical point-in-time evidence로 보존

---

# 1. Product North Star

> **초기 인간 4명으로 시작하여, 외부 스크립트가 시대를 강제하지 않고 생존·지식·발견·사회 변화의 결과로 원시사회부터 현재 인류 수준을 지나 아직 현실세계가 마주하지 않은 미지의 미래문명까지 자율적으로 발전할 수 있는 관찰형 시뮬레이션.**

시대 이름은 Observer 요약일 뿐 Core의 강제 진행 게이트가 아니다.
장기 발전의 실제 기반은 다음이다.

`Environment / Needs / Social pressure`
→ `Knowledge`
→ `Capability`
→ `Technology`
→ `Civilization Transformation`

시간과 환경은 장식이 아니라 위 발전 루프의 핵심 입력이다.

---

# 2. Delivery / Authority Rules

> Same purpose + same layer + same validation scope = one milestone-sized PR.

고정 원칙:

- Core / World is the sole simulation authority.
- Presentation consumes read/action contracts and never fabricates outcomes.
- stale branch는 wholesale merge하지 않는다.
- latest `main`에서 실제로 빠진 변화만 안전하게 재적용한다.
- 기능 PR의 merge evidence는 exact-head CI를 기준으로 한다.
- 시간 경과만으로 기술/시대를 무료 해금하지 않는다.
- 자원/에너지/시설/지식/운영 능력이 없는 기술은 실제 Capability가 아니다.
- 쇠퇴, 지식 소실, 붕괴, 재발견을 허용한다.
- 시간 가속은 causality를 생략해서는 안 된다.
- 날씨/계절은 visual-only effect가 아니라 Core 생활/자원/행동에 실제 영향을 줘야 한다.

---

# 2A. Active milestone packaging — DU-01 Living Settlement

Canonical unit: `docs/DU01_LIVING_SETTLEMENT.md`.

DU-01 deliberately packages the next settlement-quality pass across Core authority, Web observability and regressions rather than creating many micro-PRs. The product target is not merely more facility code; it is an observable causal loop where lived pressure selects reuse/repair/new construction, real local materials move through storage and residents, spatial work completes the change, and the resulting facility is actually used.

Development uses targeted tests per changed contract and one full integration gate before merge. Documentation updates are part of the same unit.

---

# 3. Current Baseline / Completed Foundations

Completed major authority/correctness chain:

- #115 Lifecycle Core Correctness.
- #116 Action Completion Unification.
- #117 Social Communication & Localization.
- #118 Facilities / Tools / PrimitiveStorage.
- #119 Tool Effectiveness.
- #120 DiggingStick / StoneHammer.
- #121 Fire / Heat / FirePit.
- #122 Furnace / Copper Smelting.
- #123 World / Facility / Obstacle Authority Normalization.
- #124 Legacy Authority Removal.
- #125 Lifecycle Presentation v1.
- #130 Knowledge Transmission Spatial Authority.
- #132 Emotion Runtime Integration.
- #134 World readability current-main reapplication.

Time/environment foundation is now implemented:

- #135 Simulation Time Authority & Variable Speed.
- #136 Calendar + Day/Night Authority.
- #137 Seasons + Dynamic Weather Core.
- #138 Environmental Consequences.
- #139 Dynamic Environment Presentation Foundation.
- #140 Visual Catch-up v2.
- #142 Observer runtime time/weather/speed chrome.
- #147 Observer time/weather/speed controls.
- #148 Dynamic Observer Canopy Visibility.
- #149 Visual Catch-up v3 packaged rain/snow fallback.

Presentation catch-up is substantially integrated:

- #143 Context Motion v2a.
- #144 Detail Scrolling v1.
- #145 Character Context Motion v2.
- #146 lifecycle live event feed.
- #150 Lifecycle Presentation v2 persistent family/life card and observed timeline.
- #151 Adaptive Observer Information Density.

Settlement foundation has started:

- #152 **C1-A Settlement Facility Authority Foundation** — MERGED.
  - WorkSurface / SleepingPlace / Shelter are now real constructible Core facilities.
  - no free starting infrastructure.
  - deterministic site selection.
  - real material delivery + construction work.
  - weather-sensitive work friction.
  - save/load persistence.

Historical PR #100 remains superseded by #134.
Stale PR #98 remains selective-salvage only and must not overwrite current HUD/controller wholesale.
Former Android/Unreal Gate B is retired from the active roadmap.

# 4. Macro Execution Model — C / D / E / F

The roadmap is now presented as four large execution stages. Existing milestone content remains authoritative inside these stages; nothing is deleted.

## Stage C — Settlement, Survival & Early Civilization
Maps former C1-A~C1-F:
- facility authority.
- autonomous need recognition.
- facility effects/maintenance.
- water/food persistence, storage, spoilage, cultivation.
- emergent settlement shape.
- Tin/Bronze and early material progression.

## Stage D — Long-Run Simulation & Civilization Engine
Maps former C2+C3:
- long-run scale/history fast-forward/cleanup.
- Knowledge / Capability / Technology / CivilizationTransformation.
- discovery, reproducibility, diffusion, adoption, loss and rediscovery.

## Stage E — Human Society, Health, Education, Economy & Migration
Maps former C4+C5+C6:
- health/disease/population resilience.
- education/recording/specialization/economy/institutions.
- exploration/migration/multiple settlements/trade networks.

## Stage F — Historical Civilization to Open Future
Maps former F1~F8:
- advanced metallurgy/urban/science.
- industrial.
- electrical/chemical/modern.
- digital/network.
- AI/robotics/automation.
- advanced energy/materials/biotech.
- planetary/space.
- open future/unknown civilization.

**Important:** C/D/E/F are planning labels only, never simulation-time era gates.


## Cognitive Agent parallel R&D lane — COG

Canonical spec: `docs/COGNITIVE_AGENT_LAYER_v1.md`.

The project now has a parallel cognition track for GPT-like resident reasoning without
making an LLM the simulation authority. COG foundation work may proceed alongside
C6/C7 when files/authority do not overlap, but runtime activation must not bypass the
current settlement/population correctness gates.

- **COG-0** — ✅ #628 typed Core request/proposal/fail-closed validation contract.
- **COG-1** — ✅ #629 free-local Web adapter + deterministic fake reasoner + bounded scheduler/timeout/stale handling.
- **COG-2** — 🟡 #634 Core-owned bounded read-only Personality/Emotion/Memory/Belief/Relationship bridge; latest-main closeout pending.
- **COG-3** — accepted cognition event persistence + deterministic replay. **Must precede behavior influence.**
- **COG-4** — validated strategic intent as bias/input to existing Utility/Civilization decisions.
- **COG-5** — relevant memory retrieval / reflection quality and local-model evaluation.
- **COG-6** — population cognition scheduler, batching and cognition LOD at 100/300/1000 residents.

Hard rules:

- no paid API is required for the default product path.
- immediate survival never waits for an LLM.
- model free text is never executable authority.
- Core supplies the allowed-intent set and validates every proposal.
- missing/unavailable model falls back to existing Core AI with no simulation stall.

---

# 4A. Earth & Human Foundation — CURRENT STRUCTURAL PRIORITY

Canonical architecture:
- `docs/EARTH_AND_HUMAN_FOUNDATION.md`

This foundation is inserted before the remaining Stage C expansion. It preserves completed settlement work and prevents the project from hardening around a tiny flat local world.

## EH-0 — World hierarchy / observer scale / Simulation LOD

- Planet identity.
- Surface Region identity.
- existing Chunk compatibility.
- Local Surface compatibility.
- authoritative materialized region/chunk enumeration.
- deterministic seed derivation per hierarchy layer.
- Observer scales: Local / Regional / Planetary / Orbital / Interplanetary.
- deterministic promotion/demotion of remote simulation detail.

## EH-1 — Terrain / Hydrology

- elevation/topography foundation.
- watershed/drainage.
- Spring / Stream / River / Lake / Wetland / Groundwater / Coast / Ocean.
- Fresh / Brackish / Salt water.
- water flow/recharge/capacity/contamination contracts.
- visible water presentation consumes Core hydrology.

## EH-2 — Water-driven survival

- thirst resolves to real freshwater.
- travel to source.
- drink/collect.
- carry/store.
- boiling/filtering foundations.
- settlement pressure emerges around reliable water.

## EH-3 — Ecology

- plant lifecycle/regeneration.
- animal population foundations.
- fish/hunting/fishing.
- food web and human ecological pressure.

## EH-4 — Human physiology / health

- hydration/nutrition/body temperature/fatigue.
- injury/infection/disease/immunity.
- pregnancy/postpartum physical consequences.
- aging-related decline and cause-specific mortality.

## EH-5 — Language / culture / ordinary life

- richer conversation and information transfer.
- records/writing.
- customs/traditions.
- play/leisure/visiting/celebration/grief.

## EH-6 — Society / economy / institutions

- specialization.
- property/shared resources.
- exchange/markets/trade.
- organizations/education/law/dispute resolution.

## EH-7 — Planetary / orbital observer

- Regional representation.
- globe/sphere representation.
- planetary curvature transition.
- orbit/moons/satellites/stations.
- no million-kilometer single Unreal coordinate space.

## EH-8 — Interplanetary civilization

Only after actual capability prerequisites:
- launch.
- life support.
- off-world industry.
- permanent settlements.
- interplanetary logistics.

# 5. New Priority Order

## Priority -1 — Whole-Source Audit Stabilization — DONE

Canonical audit:
`docs/SOURCE_AUDIT_2026-09-18.md`

C1-B보다 먼저 다음을 끝낸다.

### AUDIT-0A — Observer time/weather/speed duplicate UI consolidation — DONE (#156)

Current main contains both:
- `ALLRuntimeObserverHUD::DrawRuntimeChrome()`.
- `ULLObserverTimeWeatherOverlay` auto-created by its presentation subsystem.

Both render time/weather/speed and both can change the simulation speed preset.

Acceptance:
- exactly one production control surface.
- one input/hit path.
- Core time authority unchanged.
- PC/Android interaction checked.
- Preflight + Unreal Compile + PIE smoke green.

### AUDIT-0B — Resident-local environmental Need pressure — DONE (#157)

Current per-minute environmental Need pressure samples the initial start region once and applies it to all living residents.

Acceptance:
- resident authoritative GridPos -> chunk -> DynamicEnvironment.
- different chunks can produce different Need pressure in the same simulation minute.
- deterministic snapshot continuation remains valid.
- Core regression added.

### AUDIT-0C — Whole regression — DONE (#158 automated gate)

Before resuming C1-B:
- Core Tests.
- deterministic harness.
- Structural Preflight.
- Unreal Linux Compile.
- PIE visual/input smoke checklist.

### AUDIT-1A — Materialized chunk enumeration — P1 follow-up

WorldPresentation / obstacle collision currently infer materialized coordinates from count + initial-region ring scanning.

Before migration / multi-settlement:
- expose authoritative materialized chunk coordinate list through Core read bridge.
- consume the list directly.
- remove count-based coordinate guessing.

**Closeout:** AUDIT-0A/B/C automated source gates are green. Interactive PIE/device smoke remains runtime QA.

After this stabilization, return to the existing C1 sequence without reordering its product intent.

# 6. P0 Core / World Foundation Track

## Milestone T1 — Simulation Time Authority & Variable Speed

Owner: Jjun Core/World + Dagyeom Observer control consumer.
Canonical spec: `docs/TIME_AND_DYNAMIC_ENVIRONMENT.md`.

### Target rule

**기본 1x = 현실 8분 / LifeLens 1일.**

현재 main의 기존 값 `0.6 real sec / simulation minute`는 약 14분 24초/일이므로,
T1에서 target `0.333333... real sec / simulation minute`로 전환한다.

### Required controls

- Pause — 0x
- Observe — 1x — 8분/일
- Fast — 4x — 2분/일
- Faster — 16x — 30초/일
- Rapid — 64x — 7.5초/일
- History — adaptive long-run mode

### Scope

- Core simulation clock authority 명확화.
- Unreal render clock과 simulation clock 분리.
- speed preset/runtime config.
- pause/resume.
- speed change 중 pending ACK/action correctness.
- Save/Load deterministic continuation.
- per-frame catch-up budget.
- History mode가 사용할 batching hook 준비.

### Acceptance

- 속도를 변경해도 Needs/action/lifecycle 결과 순서가 깨지지 않는다.
- Presentation FPS가 simulation truth를 결정하지 않는다.
- 1x target이 8분/일 기준으로 동작한다.
- 64x에서도 한 프레임 무한 catch-up이 발생하지 않는다.

---

## Milestone E1 — Calendar + Day/Night Authority

Owner: Jjun Core provider -> Dagyeom WorldPresentation/UI consumer.

Scope:

- total simulation minute.
- minute/hour of day.
- day/year index.
- annual phase.
- derived season summary.
- daylight/darkness state.
- deterministic Save/Load.
- Core read model / Bridge exposure.

Gameplay hooks:

- sleep/circadian utility.
- night visibility/risk.
- outdoor work/travel efficiency.
- fire/lighting/shelter utility.

Presentation:

- sun movement.
- sky/atmosphere transition.
- night lighting/moon path where justified.
- Observer date/time indicator.

---

## Milestone E2 — Seasons + Dynamic Weather Core v1

Owner: Jjun Core/World provider.

Existing baseline to preserve:

- biome / natural surface.
- elevation.
- moisture.
- temperature.
- water potential.
- fertility potential.
- traversal ease.
- hazard potential.
- renewable resource regeneration.

Add time-varying layer:

- local air temperature.
- precipitation intensity/type.
- cloud cover.
- wind.
- humidity/wetness tendency.
- visibility modifier.
- soil/surface moisture modifier.
- continuous seasonal modifier.

Derived Observer labels may include:
Clear / Cloudy / Rain / Snow / Fog / Storm / Heat / Cold.

Rules:

- labels are summaries, not authority.
- weather is deterministic from seed/time/ruleset/region state.
- real-world weather API is not simulation truth.
- Save/Load reproduces continuation.

---

## Milestone E3 — Environmental Consequences v1

Owner: Jjun Core/Simulation provider -> Dagyeom Presentation consumer.

Connect environment to actual life:

- heat/cold exposure.
- shelter/fire/clothing value hooks.
- rain/wetness work/travel friction.
- water availability/replenishment.
- seasonal plant-food regeneration.
- agriculture/fertility modifier.
- fire reliability.
- storm/extreme-condition hazard hooks.
- environment memory/avoidance extension.

Acceptance:

- 비/눈/계절이 화면만 바꾸고 Core 결과가 같아서는 안 된다.
- 환경 변화가 survival utility와 resource pressure를 실제로 바꾼다.
- future technologies can reduce or transform those pressures through real capabilities.

---

## Milestone E4 — Dynamic Environment Presentation v1

Owner: Dagyeom WorldPresentation.

Provider dependency: E1/E2 authoritative read contracts.

Scope:

- day/night light + sky.
- weather visual state.
- rain/snow/fog/cloud presentation.
- seasonal ground/vegetation readability where assets/budget permit.
- Observer current date/time/season/weather summary.

Android policy:

- scalable quality tiers.
- light/sky parameter changes first.
- Niagara/weather VFX budgeted separately.
- distant/unobserved areas do not require full visual weather simulation.
- high speed may reduce VFX/UI refresh frequency.

---

# 7. Stage C — Settlement, Survival & Early Civilization

## Milestone C1 — Settlement & Subsistence Foundation

Owner: Jjun Core/World provider -> Dagyeom presentation consumer.

Goal:
move from opportunistic gathering toward a durable, reproducible settlement economy without a forced era switch.

### C1-A — Settlement facility authority — DONE (#152)

- WorkSurface.
- SleepingPlace.
- Shelter.
- deterministic Core-authored construction sites.
- real material requirements.
- real construction work.
- environment work friction.
- operational state + snapshot persistence.
- no free New Game facility.

### C1-B — Autonomous settlement need recognition — DONE (#161)

Residents should choose settlement construction because their lived pressure makes it useful.

Required causal inputs:
- high/repeated sleep pressure or outdoor rest -> SleepingPlace value.
- rain/cold/heat exposure -> Shelter value.
- repeated craft/build demand -> WorkSurface value.
- incomplete project material requirements -> Gather demand for the missing materials.

Required action chain:
`Need/pressure -> Utility -> Plan -> spatial ContextAction -> DeliverMaterial -> Work -> ACK -> Operational`

Rules:
- facility does not appear because C1 is "unlocked".
- resident must possess/deliver actual material.
- Presentation never completes the facility.
- identical seed/snapshot continuation remains deterministic.

### C1-C — Facility effects and maintenance — DONE (#162)

- SleepingPlace improves sleep recovery/comfort versus outdoor fallback.
- Shelter reduces appropriate weather/environment penalties.
- WorkSurface improves relevant crafting/work throughput or success.
- durability and maintenance become meaningful.
- ruined/inactive facilities stop providing benefit.
- maintenance requires real material/labor rather than passive auto-repair.

### C1-D — Durable subsistence — DONE (#483/#485)

- water handling / carrying / storage.
- food storage and spoilage pressure.
- cultivation/agriculture foundation.
- renewable food production.
- season/moisture/fertility constraints.
- local scarcity can trigger search/migration pressure.
- farming never creates food without land/time/input constraints.

### C1-E — Emergent settlement form — DONE (#487)

- frequently used facilities form activity centers through actual use.
- storage/fire/work/sleep functions may cluster naturally.
- sanitation remains outside dense living space.
- household living space may differentiate.
- no hard-coded "town center" authority object is required.

### C1-F — Early material progression after settlement stability

- TinOre.
- Bronze and bronze tools only after physical prerequisites.
- no automatic Bronze Age transition.

Acceptance:
- New Game can progress from no facilities to autonomous construction/use of durable settlement infrastructure.
- settlement economy can fail/regress under weak resources, weather or maintenance.
- seasonal/resource shocks expose real settlement weaknesses.
- Save/Load does not duplicate projects, materials or completion.

# 8. Stage D — Long-Run Reliability

## Milestone C2 — Long-Run Scale, History Fast-Forward & Cleanup

Owner: Jjun.

This remains ahead of large historical/future content expansion.

Scope:

- deterministic multi-generation / multi-century headless harness.
- explicit per-frame simulation work budget.
- History-mode daily/weekly/monthly batching where equivalence is proven.
- event-aware slowdown hooks.
- population CPU/memory stability.
- snapshot size/restore cost review.
- residue/HISM/environment refresh profiling.
- inactive/distant simulation strategy.
- remove legacy snapshot/Preflight compatibility baggage after verification.

Acceptance:

- centuries can be simulated without a single-frame death spiral.
- acceleration does not silently skip causal outcomes.
- long-run optimization does not create a second authority.

---

# 9. Stage D — Open-Ended Civilization Engine

## Milestone C3 — Open-Ended Civilization Framework v1

Owner: Jjun Core/Simulation/Save/Bridge.
Status: ✅ Complete — C3-A~F foundation closed. Future technologies extend the same registries/contracts instead of reopening C3.
Canonical architecture: `docs/OPEN_ENDED_CIVILIZATION_NORTH_STAR.md`.

Core model:

1. Knowledge — what individuals/groups know.
2. Capability — what they can actually do.
3. Technology — reproducible invention/process.
4. CivilizationTransformation — measurable social/production consequence.

Scope:

- ✅ stable Capability/Technology identity/versioning.
- ✅ existing primitive Technique compatibility mapping.
- ✅ prerequisite/effect graph.
- ✅ survival/environment/resource pressure -> research/experiment motivation.
- ✅ experiment -> discovery -> reproducibility.
- ✅ physical knowledge diffusion.
- ✅ adoption separate from discovery, including acceptance/resistance/social establishment.
- ✅ loss/rediscovery with historical provenance.
- ✅ Observer/Web read model.
- ✅ deterministic snapshot roundtrip; C3 state remains derived from authoritative world/knowledge history.

Environment is now a first-class innovation driver:

- cold can pressure shelter/heating/clothing.
- drought can pressure storage/irrigation/wells/migration.
- night can pressure lighting.
- resource seasonality can pressure preservation/storage/trade.

---

# 10. Stage E — Human Society Foundations

## Milestone C4 — Health / Disease / Population Resilience

Owner: Jjun Core/Simulation/Save/Bridge/Web.
Status: ✅ Complete — C4 health authority foundation closed in #577.

Implemented scope:

- ✅ deterministic pathogen burden and infection episodes driven by real exposure rather than scripted disease events.
- ✅ human-waste soil/environment contamination contributes to pathogen exposure at the resident's authoritative position.
- ✅ direct natural-water drinking records contamination dose from the actual access position.
- ✅ sanitation knowledge mitigates contamination pressure and contributes to practical care knowledge.
- ✅ illness severity, recovery episodes, immunity/resilience and care-knowledge progression.
- ✅ temperature/wetness exposure becomes persistent health stress instead of remaining a visual-only condition.
- ✅ authoritative regional hazard potential can produce deterministic accidents and injuries.
- ✅ severe illness, injury and environmental exposure feed cause-specific mortality through the existing centralized death cleanup path.
- ✅ illness/injury/environment stress increase physiological Need pressure and reduce movement capacity.
- ✅ HealthState snapshot persistence with backwards-compatible optional extension.
- ✅ Web Observer resident health details and aggregate population-health summary.
- ✅ focused regression coverage for clean baseline, contaminated exposure, sanitation mitigation, recovery/resilience, environmental stress, accidents and snapshot roundtrip.

C4 authority rule:

`Environment / contamination / needs / genetics / lived health history`
→ `pathogen load / injury / exposure stress`
→ `illness / recovery / resilience`
→ `physical consequence / mortality`.

The browser only observes these Core-authored facts. It does not diagnose residents, invent infections, or fabricate recovery.

---

## Milestone C5 — Education / Recording / Specialization / Economy / Institutions

Owner: Jjun Core/Simulation/Observer/Web.
Status: ✅ Complete — C5-A~D education, specialization, exchange, resource policy, record-media and institution coordination foundation closed.

C5-A implemented foundation:

- ✅ family/household/apprenticeship context now affects autonomous technique teaching selection.
- ✅ educator specialization emerges from real teaching aptitude, practiced technologies and personality rather than an assigned job flag.
- ✅ forager/craftsperson/farmer/metallurgist/caregiver/storekeeper roles emerge from actual skills, knowledge, successful use and health-care experience.
- ✅ specialization changes real civilization utility, while shared material demand raises gather/explore/retrieve pressure.
- ✅ settlement production/storage demand signals are derived from living population, inventories, shared storage and unfinished facility requirements.
- ✅ reciprocal barter transfers real inventory only between physically nearby residents with mutual need and surplus.
- ✅ barter produces persistent SocialKnowledge facts and relationship effects instead of UI-only economy events.
- ✅ shared settlement resources remain physically stored while personal tools/use reserves remain individual; no currency is invented.
- ✅ learning/production/storage/care/exchange/inquiry institutions are derived from repeated real behavior and evidence.
- ✅ SocialKnowledge facts/receipts form an oral-tradition → repeated-tradition → proto-recordkeeping precursor without granting fictional writing.
- ✅ Web Observer exposes roles, demand pressure, exchange history, institutions and record stage.

C5-B/C/D closeout:

- ✅ child/teen education participation follows LifeStage learning capacity; toddler technical education is excluded.
- ✅ repeated technique teaching creates persistent apprenticeship relationships and feeds future autonomous teaching selection.
- ✅ production task coordination is derived from emergent role + settlement demand, with generalists providing fallback coverage; matching directives feed real Civilization utility rather than assigning fixed jobs.
- ✅ resource policy now protects personal reserve first and household reserve second, then distinguishes tradable surplus from StorageCommons-backed shared surplus; only real Store completion records a shared contribution.
- ✅ repeated reciprocal exchange creates persistent trade partnerships and feeds future exchange selection.
- ✅ proto-recordkeeping can create physical clay/wood RecordTablet media by consuming real material and preserving a selected SocialKnowledge fact. This is a durable-record precursor, not a free Writing Technology unlock; future writing remains gated by the Technology graph and causal prerequisites.
- ✅ active derived institutions create persistent qualifying membership facts; Learning/Exchange membership feeds those behaviors and Production/Storage/Inquiry membership now feeds actual production, resource and experiment coordination.
- ✅ institution-backed coordination is observable through resident task directives, contribution history and durable record counts.
- ✅ technology adoption/acceptance remains authoritative from C3-F and feeds this stage.

No one real-world political/economic system is a mandatory endpoint.

---

## Milestone C6 — Migration / Multiple Settlements / Trade Networks

Status: 🟡 **Feature foundation substantially integrated; canonical closeout now blocked by a small set of structural long-run issues.**

Canonical current order:
`docs/CURRENT_EXECUTION_ORDER_2026-10-04.md`

Integrated foundation:

- ✅ local resource scarcity + reserve state + travel burden -> resident migration pressure.
- ✅ high pressure can widen exploration to bounded long-range frontier targets.
- ✅ actual Core movement remains required; no migration teleport.
- ✅ distant infrastructure can form independent settlement-local storage/fire/furnace authority.
- ✅ facilities + storage + actual resident positions derive multiple settlement clusters.
- ✅ reciprocal inter-settlement trade is based on complementary real surplus/deficit.
- ✅ long-range trade uses actual resident travel, destination exchange and a Core-authored return phase.
- ✅ repeated inter-settlement exchange facts derive persistent trade-route observation.
- ✅ household/group migration + settlement decline foundation (#592).
- ✅ settlement-local knowledge/capability divergence (#594).
- ✅ settlement resource/production specialization (#595).
- ✅ cooperation/strain/hostility relation foundation between settlement groups (#596).
- ✅ actual infrastructure footprint attribution and ghost/daisy-chain growth suppression (#620/#622/#623).
- ✅ settlement-local sanitation creation/improvement (#625).
- ✅ Web Observer exposes migration pressure, settlements and trade routes; #631 adds in-world settlement/trade/frontier observation without fabricating outcomes.

R9 long-run findings after #623:

- seed 4242001 day365: living 4, marriage 1, pregnancy 1, settlements 1, facilities 21, chunks 4.
- seed 4242001 day1000: facilities 22, chunks 4, about 1m35s wall clock.
- this is a major improvement over R8b facilities 194 / chunks 281 / about 21m42s.
- seed 874213954 day100: living 4 but settlements 2 / migrationCandidates 0.
- seed 874213954 day365: tradeDepartures 8 / tradeExchanges 1 / tradeReturns 0.
- both baseline seeds still reach living 0 by day1000, with illness the dominant death cause.

Remaining canonical C6 closeout:

- ✅ #633 — snapshot validation accepts legitimate multiple settlement-local active sanitation sites with roundtrip/deterministic regression.
- ⬜ #626 — prevent accidental early founder split when migration pressure/household commitment does not justify a frontier settlement.
- ⬜ preserve inter-settlement **return obligation** across critical survival interruption; survival remains dominant, then return resumes.
- ⬜ R10 same-seed 100/365/1000 validation after the above.
- ⬜ if R10 still collapses, causally diagnose contamination / illness / dependent survival before changing mortality numbers.
- ⬜ formally close C6 only after settlement/trade/snapshot/performance gates are green.

Current fixed order:

`#634 -> #626 + split R10 -> trade return persistence -> full R10 -> health causal fix(if needed) -> C6 close -> C7`

C7 feature expansion remains blocked until this closeout completes.

---

## Milestone C7 — Population / Settlement Maturation

Status: ⏸ **BLOCKED until the 2026-10-04 C6 closeout order and R10 gate are complete.**

Goal:
turn the initial four-person survival camp into a visibly lived, multi-generation settlement before large historical content expansion.

Do not begin C7 feature expansion while #627/#626/trade-return/R10 remain open.

Target causal chain:

`4 founders -> relationships/families -> households -> children -> larger labor/demand base -> denser local infrastructure -> mature first settlement -> carrying pressure -> household/group migration -> second settlement`

Scope:

- population/family growth must create real housing, food, water, sanitation, care and production demand.
- settlement capacity should react to actual household/population pressure, not a scripted village level.
- first-settlement maturity should resist premature founder fragmentation.
- household/group relocation should preserve kinship, household and local-knowledge continuity.
- children/teens/adults contribute according to LifeStage capability rather than instant adult labor.
- settlement visual/observer summary should expose maturation from camp -> durable village without creating a Core era gate.
- population CPU/memory/snapshot growth must remain compatible with C2 long-run requirements.

C7 does **not** mean artificially increasing birth rate. Family outcomes remain autonomous and causal.

---

# 11. Presentation Track — Parallel, Not Blocking Core

The 2026-09-18 Presentation Catch-up sprint is substantially complete and no longer blocks C1.

## Milestone P2 — Character Context Motion v2 — DONE / ITERATIVE QUALITY

Merged:
- #143 tool-specific gather motion.
- #145 authority-directive-based Context Motion v2.

Covered presentation categories include gather/tool use, build/fire/smelt, sanitation, parenting/teaching/social where compatible clips exist.

Remaining quality gaps:
- authored sleep/lie/wake assets.
- better carry/eat/drink clips.
- higher-quality age/child-specific anatomy and animation.
- runtime visual QA.

Authority rule remains:
animation never fabricates completion or bypasses Core ACK.

## Milestone P3 — Observer Readability, Real Scrolling & Time Controls — DONE / ITERATIVE QUALITY

Merged:
- #142 runtime chrome.
- #144 true Detail scrolling: PC wheel + Android one-finger drag.
- #147 time/weather/speed controls.
- #148 dynamic canopy visibility.
- #151 adaptive information density.

Remaining:
- selective panel-opacity salvage from stale #98 if still beneficial.
- device-specific safe-area/layout tuning.
- camera/readability QA.

## Milestone P4 — Lifecycle Event Presentation v2 — DONE / ITERATIVE QUALITY

Merged:
- #146 pregnancy/birth/growth/death event feed.
- #150 selected-resident persistent family/lifecycle card + observed session timeline.

Remaining:
- persistent full historical LifeHistory read model when Core exposes it.
- deceased inspection polish.
- optional truthful death-specific animation.
- better child/life-stage visual assets.

## Milestone P5 — Dynamic Environment Visual Quality — HANDED TO DAGYEOM / ITERATIVE QUALITY

Merged:
- #139 environment presentation foundation.
- #140 surface weather/Niagara/post-process/HISM budget.
- #149 packaged code fallback for visible rain/snow when authored Niagara systems are absent.

Next quality path:
- authored Niagara systems/materials.
- stronger wet/snow surface art.
- fire/furnace light/smoke polish.
- Android LOD/performance validation.

Presentation quality may continue in parallel under Dagyeom ownership, but should not create a second simulation truth or block Core work unless a real contract gap is found.

2026-09-19 checkpoint:
- Jjun-side broad visual polishing is frozen by user direction.
- current baseline is main after #282.
- #281 / #283 / #284 are Dagyeom review/decision items.
- runtime screenshot acceptance is required before calling later visual work complete.

# 12. Stage F — Historical-to-Future Content Expansion

These are **content bands on top of C3**, not forced era gates.

## F1 — Advanced Metallurgy / Urban / Scientific Accumulation

- Bronze completion.
- Iron/high-temperature metallurgy.
- construction/material sophistication.
- urban infrastructure pressure.
- measurement/recording.
- structured experimentation.

## F2 — Mechanical / Industrial Civilization

- mechanical power.
- precision tooling.
- pumps/engines.
- scalable manufacturing.
- transport infrastructure.
- industrial externalities.

## F3 — Electrical / Chemical / Modern Infrastructure

- electricity generation/transmission/storage.
- advanced chemistry/materials.
- sanitation/medical infrastructure.
- mass production.
- motorized transport.
- high-throughput communications.

## F4 — Digital / Network / Information Civilization

- computation.
- electronics.
- data storage.
- communication networks.
- software/control abstractions as simulation capabilities.
- automation prerequisites.

## F5 — AI / Robotics / Advanced Automation

- machine perception/control.
- autonomous robotics.
- automated production.
- AI-assisted research/education.
- labor/production structure transformation.

No scripted singularity date.

## F6 — Advanced Energy / Materials / Biotechnology

- high-density energy.
- advanced materials.
- closed-loop production.
- genetics/regenerative medicine/artificial organs.
- longevity with demographic/social consequences.

## F7 — Planetary / Space / Interplanetary Civilization

- launch capability.
- orbital infrastructure.
- closed-loop life support.
- autonomous off-world industry.
- moon/planet/asteroid settlements.

## F8 — Open Future / Unknown Civilization

- compositional innovation from Capability + Knowledge + material + energy constraints.
- deterministic stable technology identity.
- concrete measurable effects.
- multiple future trajectories.
- acceleration, stagnation, collapse and rediscovery.

LifeLens should eventually surprise the observer **without abandoning causality**.

---

# 13. Reconciliation With Previous Roadmap

| Previous item | New disposition | Reason |
|---|---|---|
| Dagyeom #100 closeout | DONE via #134 | validated WorldPresentation source reapplied on current main |
| Character Context Motion v2 | KEEP HIGH / parallel | truthful action embodiment still needed |
| Observer Readability/Scrolling | EXPANDED | now also owns time-speed and environment readouts |
| Lifecycle Event Presentation | KEEP HIGH / parallel | multigeneration observation requires it |
| Civilization Phase 2 | EXPANDED -> Settlement & Subsistence | agriculture/shelter/water are long-run prerequisites |
| Time scale | PROMOTED TO P0 T1 | every lifecycle/environment/long-run system depends on authoritative speed |
| Day/Night / Seasons / Weather | PROMOTED TO P0 E1~E4 | environment must shape life before agriculture/long civilization grows |
| Cleanup / long-run performance | KEEP EARLY | centuries/future simulation requires scale before content explosion |
| Open-Ended Civilization Framework | KEEP BEFORE CONTENT BANDS | prevents hardcoded era ceiling |
| Health/Disease | KEEP AFTER CORE ENVIRONMENT | health can consume real environmental exposure |
| Education/Economy/Institutions | KEEP BEFORE INDUSTRIAL EXPANSION | coordination/knowledge scaling prerequisite |
| Migration/Multi-settlement | AFTER LOCAL FOUNDATION | depends on settlement/economy/long-run reliability |
| AI/advanced energy/biotech/space | LONG-RANGE CONTENT | built on open-ended capability framework |
| Unknown future innovation | NORTH STAR | progression beyond present humanity |

---

# 14. Current Parallel Dispatch

## Current mainline — LONG-RUN INTEGRATION GATE ACTIVE

Validated feature baseline entering this gate:

- C1 settlement/subsistence foundation — integrated.
- C3 open-ended civilization framework — complete foundation.
- C4 health/disease/resilience — complete foundation.
- C5 education/specialization/economy/institutions — complete foundation.
- C6-A/B/C migration/multiple-settlement/physical-trade foundation — integrated.
- #587 natural-reproduction biological eligibility correction — integrated.

The current mainline intentionally pauses new C7 feature expansion while the C2-style long-run reliability debt is measured on current main.

Immediate order:

1. rebuild the old balance-audit idea on latest main without stale runtime tuning.
2. run 100 / 365 / 1000-day checkpoints on baseline seeds.
3. classify survival/social/family/civilization starvation.
4. inspect settlement fragmentation, migration pressure and trade completion.
5. record runtime memory/time and snapshot growth.
6. fix only causal clusters that fail.
7. close/classify remaining C6 scope.
8. enter C7 Population / Settlement Maturation.

## Audit follow-up

- `audit/current-main-longrun-20261002` owns the current integration gate.
- #539 and #540 are stale/diverged evidence branches; do not wholesale merge them.
- `docs/SIMULATION_BALANCE_CONTRACT_V2.md` is the current behavioral contract.
- `tasks/CURRENT_MAIN_LONGRUN_AUDIT.md` is the execution checklist.
- AUDIT-1A materialized-chunk enumeration remains technical debt if any client still guesses materialized coordinates; it no longer blocks the already-integrated Core C6 contracts but must be removed before larger-scale observer/LOD work.

## Presentation quality lane

Presentation/Web quality may continue only when it does not interfere with the long-run Core gate. Highest-value remaining work is truthful action embodiment and visible accumulated world change, not presentation-authored simulation state.

## Platform / Web architecture lane

After the behavioral gate, scale-enabling infrastructure priorities are:

- Core simulation Web Worker.
- Web snapshot persistence through OPFS/IndexedDB.
- long-run population/entity LOD or coarse simulation.
- permanent GUID migration before population scale becomes large.
- device/mobile performance QA.

# 15. Immediate Next Feature

> **Do not start a new civilization-content band yet.**

Immediate task:
**current-main long-run audit -> C6 closeout classification -> C7 Population / Settlement Maturation.**

Stage F historical-to-future content remains the long-range sequence after population/settlement maturity and long-run scale are trustworthy.

## Late 2026-09-18 Presentation sprint reconciliation

Presentation quality continued substantially after the earlier P2~P5 snapshot. The canonical live list of merged #159~#224 is maintained in:

- `docs/PRESENTATION_WORK_STATE_2026-09-18.md`.

This does **not** replace the Stage C -> D -> E -> F roadmap above. It records the parallel observer/presentation lane only.

Execution rule update:
- the previous practical 4-item parallel batch cap is removed;
- independent files/responsibilities may run in larger parallel waves;
- do not split or duplicate canonical architecture merely to manufacture parallelism.


### Merged checkpoint #216~#224

The expanded Presentation/Observer wave completed with exact-head green Preflight + Unreal Linux Compile before merge:
- detail resident navigation.
- sleep-site posture distinction.
- resource depletion visuals.
- selected social counterpart labeling.
- snow accumulation/thaw.
- detailed daypart chrome.
- resident identity/age badges.
- offscreen current-action cue.
- world-event focus return.

#225 synchronizes the canonical documentation after this merge wave.


---

## Current Earth & Human dispatch

Immediate order:
1. EH-0 hierarchy-compatible world identity contracts.
2. explicit materialized region/chunk enumeration.
3. EH-1 deterministic hydrology types and water-body observations.
4. EH-2 thirst -> real freshwater travel/drink/collect.
5. C-S3 food/storage/cultivation on top of real geography.
6. C-S4 settlement geometry shaped by terrain/water/activity.
7. C-S5 geology-backed early metallurgy.

Local presentation checkpoint:
- #226 Far world visual envelope — MERGED.
- #227 Horizon atmosphere blend — MERGED.

These are Local Surface LOD fixes only, not an infinite-flat-world architecture.

## Parallel Client Track — Web/PWA

World v2 / Core 작업과 파일 충돌이 없는 범위에서 Web client는 병렬 진행한다.

### WEB-0 — Browser/PWA foundation
- `LifeLensCore` WebClientBridge.
- Emscripten/Embind target.
- PWA shell.
- real Core overview/resident/terrain/hydrology truth preview.
- fail-closed when WASM is absent.
- native Core regression tests.

### WEB-1 — WebGPU world surface
- continuous terrain mesh.
- observer-centered streaming.
- water rendering.
- pan/orbit/zoom.
- same logical world address as Unreal.

### WEB-2 — Ecology presentation
- biome coverage consumer.
- instanced vegetation.
- near/mid/far forest representation.

### WEB-3 — Human presentation
- glTF/GLB residents.
- semantic action/motion mapping.
- observer detail/family/relationship UI.

### WEB-4 — Product/PWA
- Core snapshot save/load through OPFS/IndexedDB.
- offline runtime cache.
- installable PWA.
- browser/mobile performance QA.

Canonical architecture: `docs/WEB_CLIENT_ARCHITECTURE_v1.md`.

Web client는 World v2 native critical path를 막는 새 직렬 gate가 아니다. Core/shared contract 변경이 필요한 합류점에서만 통합한다.
