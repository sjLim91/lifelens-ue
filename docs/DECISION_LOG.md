# LifeLens Decision Log

> 목적: 쭌과 AI가 대화 중 확정한 **의미 있는 제품/설계/개발 원칙**을 저장소에 남겨, 새 세션이나 장기 작업 재개 시 다시 설명하지 않아도 되게 한다.
>
> Truth order: **actual GitHub > canonical repository docs > chat/memory/local guess**.

## 문서 역할

- `docs/LIFELENS_SPEC_v1.1.md` — 제품 최상위 요구사항 / 불변조건.
- `docs/DEVELOPMENT_MILESTONES.md` — 장기 개발 순서 / milestone acceptance.
- `tasks/WORK_STATE.md` — 현재 ACTIVE / WAITING_CI / READY_NOW / BLOCKED 상태.
- `tasks/TEAM_BOARD.md` — ownership / locks / Integration Requests.
- `tasks/HANDOFF_LOG.md` — 의미 있는 merge / failure root cause / ownership transition.
- **`docs/DECISION_LOG.md` — 대화 중 합의된 설계·정리·작업 판단 원칙.**

이 문서는 모든 대화 문장을 복사하지 않는다. 향후 구현 선택을 바꾸거나, 세션이 바뀌면 잊기 쉬운 결정만 기록한다.

결정이 기존 Master Spec을 바꾸는 수준이면 이 로그만 수정하지 않고 Master Spec에도 반영한다. 현재 진행상태가 바뀌면 `WORK_STATE`, ownership/lock이 바뀌면 `TEAM_BOARD`도 별도로 갱신한다.

---

# 2026-09-15

## D-001 — 리뷰 요청은 실제 영향 기준으로 판단한다

**결정**
- `Config/**` 등 shared file을 수정했다는 이유만으로 다겸 리뷰를 기계적으로 요청하지 않는다.
- 다겸 소유 영역, 공개 인터페이스, 실제 presentation 동작에 영향을 주거나 상대 작업을 깨뜨릴 가능성이 있을 때만 리뷰/확인을 요청한다.
- 쭌 lane 내부 작업은 정의된 CI/validation gate가 충족되면 쭌 측에서 진행한다.

**배경**
- #96은 production map 연결 + observer camera/config 작업으로 쭌 lane이었고, Dagyeom WorldPresentation 구현을 수정하지 않았다.
- 불필요한 리뷰 요청은 협업 지연과 알림 노이즈만 만든다.

---

## D-002 — 긴 UE Compile 동안 안전한 병렬 작업을 계속한다

**결정**
- 긴 Unreal compile/package가 도는 동안 계속 polling하거나 손 놓고 기다리지 않는다.
- 현재 PR/branch와 파일 충돌이 없는 read-only 조사, 다음 milestone 설계, 독립된 Core 분석을 진행한다.
- long build의 결과가 필요한 merge/closeout만 기다린다.

**예시**
- #96 compile 동안 `SimulationRuleset` / Needs / UtilityAI / snapshot 영향범위를 조사한다.

---

## D-003 — Hardcoding Cleanup의 기본 순서를 유지한다

**결정**
- A: UE runtime Config foundation.
- B: pure Core `SimulationRuleset` + Needs / UtilityAI.
- C: LifeStage / Relationship / Romance / Pregnancy / Family.
- D: legacy projection / Social / Fun / outcome compatibility 정리.
- E: names / assets / content catalogs.

**원칙**
- Core는 pure C++17/표준 라이브러리 기반을 유지한다.
- 안정적 protocol/determinism invariant는 코드에 남을 수 있다.
- 변경 가능한 제품 규칙은 versioned immutable ruleset으로 이동한다.
- Unreal presentation/runtime tuning은 Config/Data Asset 등으로 외부화한다.

---

## D-004 — 출시 전에는 과거 Save/Snapshot 호환을 제품 요구사항으로 취급하지 않는다

**결정**
- 현재 LifeLens는 실제 사용자에게 배포된 버전이 없으므로, 과거 개발 중 SaveVersion / Snapshot binary version과의 하위호환을 보존할 제품 요구사항이 없다.
- 구버전 migration/backward compatibility 코드는 현재 구조를 복잡하게 만들거나 활성 작업과 직접 겹칠 때 제거할 수 있다.
- 새 구조 도입 시 과거 개발 포맷을 살리기 위한 migration layer를 새로 만들지 않는다.

**주의**
- 이름에 `Legacy` / `Compatibility`가 붙었다는 이유만으로 무조건 삭제하지 않는다.
- 현재 Unreal presentation/WorldDirector가 실제로 소비하는 Core→UE adapter는 소비처가 제거되기 전까지 runtime contract일 수 있다.

---

## D-005 — 중간에 발견한 문제는 세 등급으로 판단한다

새 작업 중 발견한 코드 부채/설계 문제를 무조건 미루거나 무조건 즉시 처리하지 않는다.

### NOW — 지금 처리
- 지금 안 고치면 2~3단계 뒤 수정 비용이 크게 증가한다.
- authority/ownership 오류, 구조적 중복, 현재 milestone 기반을 왜곡하는 문제.

### WITH CURRENT WORK — 현재 작업에 포함
- 같은 파일/구조를 곧 다시 뜯어야 하며 현재 milestone을 완결하려면 같이 고치는 편이 더 싸다.
- 현재 작업 목적과 같은 layer/validation scope에 속한다.

### DEFER — 기록 후 보류
- 현재 milestone 품질에 영향이 작다.
- 다른 ownership lane까지 불필요하게 건드린다.
- CI/충돌 위험만 키우고 지금 해결해도 미래 비용 감소가 작다.

**핵심 판단 질문**
> 지금 안 하면 2~3단계 뒤에 더 비싸지는가?

그렇다면 NOW/WITH CURRENT WORK 후보로 본다. 아니면 계획된 milestone을 우선한다.

---

## D-006 — 계획을 유지하되 코드청소를 맹목적으로 미루지 않는다

**결정**
- LifeLens의 milestone 순서는 유지한다.
- 다만 활성 milestone과 강하게 결합된 기술부채는 같이 제거할 수 있다.
- '계획 밖'이라는 이유만으로 미래 비용이 커질 문제를 방치하지 않는다.
- 반대로 '발견했다'는 이유만으로 unrelated cleanup을 새 milestone처럼 확대하지 않는다.

**현재 적용**
- #96 마무리 후 Cleanup B가 기본 다음 단계다.
- B에서 `SimulationRuleset` 도입과 직접 충돌하는 snapshot/save legacy 구조는 필요한 범위까지 정리할 수 있다.
- Social/Fun projection 전체 제거처럼 B와 직접 관계없는 cleanup은 D 단계 또는 별도 적절한 milestone까지 보류한다.

---

## D-007 — 대화로 확정한 결정은 canonical docs에 남긴다

**결정**
- 향후 쭌과 대화 중 구현 방향/제품 원칙/협업 방식이 확정되면, 세션 기억에만 의존하지 않는다.
- 의미 있는 결정은 이 Decision Log에 추가한다.
- 제품 요구사항 변경이면 Master Spec에도 반영한다.
- 현재 상태 변경이면 WORK_STATE에도 반영한다.
- ownership/lock/Integration Request 변경이면 TEAM_BOARD에도 반영한다.

**목적**
- 새 세션에서 사용자가 요구사항을 다시 설명하지 않게 한다.
- AI가 과거 대화 기억만 믿고 실제 저장소와 다른 방향으로 가는 것을 방지한다.

---

## D-008 — 사용자 UI는 한국어 기본, 사회행동은 실제로 관찰 가능해야 한다

**결정**
- 일반 사용자용 LifeLens UI의 기본 표시 언어는 한국어로 한다.
- Core의 enum/action/event id는 언어 중립 식별자를 유지하고, Presentation/localization layer에서 사용자 언어로 변환한다.
- `UseToilet`, `Comfort`, `Argue` 같은 raw English identifier를 최종 사용자 UI에 그대로 노출하지 않는다.
- 주민 간 사회행동은 관계 수치만 바꾸고 끝나서는 안 된다. Core에서 실제로 발생한 actor/target/intent/outcome을 Presentation이 접근, facing/gaze, animation, 아이콘/말풍선, Event Feed/History로 관찰 가능하게 표현한다.
- 모든 일상 대화를 큰 말풍선으로 도배하지 않는다. 일상/의미 있는 사회행동/중요 사건의 중요도 단계에 따라 표현 강도를 나눈다.
- 대사는 초기부터 유료 LLM/API에 의존하지 않는다. social intent + personality + relationship + emotion + memory/context를 조합한 deterministic/data-driven 한국어 표현으로 기본 기능이 완전하게 동작해야 한다.
- Presentation은 Core에서 발생하지 않은 고백/다툼/위로/관계변화를 꾸며내지 않는다.

**구현 기준**
- canonical companion: `docs/SOCIAL_COMMUNICATION_LOCALIZATION_v1.md`.
- Jjun/Core lane: social action/event authority, outcome/read contract, presentation에 필요한 deterministic context.
- Dagyeom presentation lane: localization 표시, speech bubble/Event Feed, gaze/body/animation 표현.
- shared contract가 실제로 필요할 때만 Integration Request를 연다.

**목적**
- LifeLens의 핵심 경험을 "내부 숫자가 변하는 시뮬레이션"이 아니라 "사람들이 서로 소통하며 살아가는 사회를 관찰하는 경험"으로 유지한다.

---

## D-009 — 화장실/사적 행동은 Privacy Mask 기반으로 표현한다

**결정**
- 화장실 행동을 위해 의상별 바지 내리기/올리기 애니메이션을 V1 필수요건으로 두지 않는다.
- `Toilet`은 단일 `Sit` 모션이 아니라 `approach -> align -> enter pose -> use loop -> completion ACK -> exit`의 context sequence로 표현한다.
- 사적 구간에는 캐릭터 전체/화면 전체 블러가 아니라 **골반~상부 허벅지 영역의 재사용 가능한 Privacy Mask/Occluder**를 표시한다.
- 모바일 성능을 위해 무거운 full-screen Gaussian blur보다 lightweight material/pixelation/frosted-noise 계열 presentation을 우선한다.
- 실제 변기가 없으면 가짜 시설 상호작용을 만들지 않고 outdoor fallback pose + 기존 sanitation/environment 결과를 사용한다.
- 실제 변기가 있으면 명시적 interaction point/socket/transform에 정렬해서 허공이나 변기 옆에 앉는 표현을 허용하지 않는다.
- V1에서는 성별에 상관없이 indoor seated / outdoor squat-low pose를 공통 fallback으로 사용할 수 있으며, 성별 전용 variant는 이후 개선사항이다.
- Privacy Mask는 Presentation 전용이며 Core 행동의 시작/완료/취소 authority를 가지지 않는다.
- 같은 시스템을 향후 샤워/목욕, 옷 갈아입기, 출산 등 다른 사적 context action에 재사용할 수 있다.

**구현 기준**
- canonical companion: `docs/CHARACTER_CONTEXT_MOTION_v1.md`의 Toilet / sanitation presentation section.
- 목표는 노골적 묘사가 아니라 **관찰자가 상황을 즉시 이해하면서도 의상/리깅 비용을 과도하게 만들지 않는 표현**이다.

---

# 2026-09-16

## D-010 — Observer 카메라는 PC/Android에서 직접 orbit/zoom/pan 가능해야 한다

**결정**
- 현재 production observer camera의 고정 프레이밍은 bootstrap/검증 단계로 보고, 실제 제품 카메라는 사용자가 직접 조작할 수 있어야 한다.
- PC 입력은 `mouse wheel = zoom`, `right-drag = orbit rotate`, `middle-drag = pan`, `left click = 기존 선택`으로 한다.
- Android 입력은 `one-finger tap = 선택`, `one-finger drag = orbit rotate`, `pinch = zoom`, `two-finger translate = pan`으로 한다.
- 모바일에서 touch pressed 순간 선택하지 않고 `Pressed -> movement tracking -> Released`로 tap과 gesture를 구분한다.
- 주민 선택만으로 카메라가 자동 점프하거나 강제 추적하지 않는다.
- zoom distance와 elevation은 제품 tuning 범위로 clamp하고 모든 camera transform 변경은 smoothing한다.
- 카메라 조작은 Presentation이며 Core/World authority와 deterministic simulation을 바꾸지 않는다.

**구현 기준**
- canonical companion: `docs/OBSERVER_CAMERA_CONTROL_v1.md`.
- `Source/LifeLens/UI/LLObserverPlayerController.*`는 Dagyeom 소유영역이므로 Jjun 구현 시 별도 assist branch + TEAM_BOARD Assist Lock을 사용한다.
- HUD polish/old stacked UI PR 정리와 camera control을 같은 PR에 섞지 않는다.

---

# 2026-09-18

## D-011 — 문명은 현재를 넘어 미지의 미래까지 열린 구조로 간다

**결정**
- LifeLens 문명은 원시 생존/정착에서 끝나지 않고 현대 문명 수준을 지나 현실에 아직 없는 미래까지 발전 가능해야 한다.
- `StoneAge -> BronzeAge -> Modern -> Future` 같은 시간 기반 단일 강제 트리를 Core 진실로 사용하지 않는다.
- 시대/문명 단계는 실제 Knowledge / Capability / Technology / 사회상태를 Observer가 요약한 결과다.
- 같은 시간이 흘러도 세계마다 발전 속도, 경로, 쇠퇴, 지식 소실과 재발견이 달라질 수 있다.
- 미래 기술 역시 자원/에너지/지식/제조능력/조직/유지보수 조건을 실제로 만족해야 한다.

**Canonical companion**
- `docs/OPEN_ENDED_CIVILIZATION_NORTH_STAR.md`.

---

## D-012 — 충돌 회피를 위해 구조를 꼬지 않는다

**결정**
- 파일 충돌을 피하는 것 자체를 아키텍처 목표로 삼지 않는다.
- 같은 책임의 변경은 같은 canonical source/file에 들어가는 것이 맞다면 그 파일을 수정한다.
- 상대 작업과 겹치면 별도 우회 클래스/중복 source를 만드는 대신 상태 확인, 리뷰, rebase/merge로 해결한다.
- "파일이 안 겹친다"보다 "책임이 올바른 곳에 있다"가 우선이다.

**협업 적용**
- Dagyeom active work와 exact file overlap이 없으면 Jjun lane 작업은 정상 진행한다.
- overlap이 있으면 실제 hunk/책임을 확인하고 coordination 후 통합한다.
- stale branch의 whole-file snapshot으로 최신 main을 덮어쓰지 않는다.

---

## D-013 — Jjun PR의 standing merge rule

**결정**
Jjun-owned PR은 다음 조건을 모두 만족하면 매번 별도 확인을 받지 않고 병합할 수 있다.

1. PR exact head를 다시 확인한다.
2. 요구되는 exact-head CI가 모두 green이다.
3. 최신 main / mergeability를 확인한다.
4. Dagyeom의 현재 open PR과 changed filename을 새로 확인한다.
5. unresolved ownership/overlap이 없다.
6. merge 시 `expected_head_sha`를 사용한다.

Dagyeom 소유 변경 또는 실제 overlap/불확실성이 있으면 자동 병합하지 않고 먼저 coordination한다.

---

## D-014 — Presentation Catch-up 이후 C1 Settlement를 본선으로 진행한다

**결정**
- #142~#151에서 time/weather chrome, scrolling, lifecycle visibility, context motion, canopy/readability, weather fallback, adaptive UI까지 1차 Presentation Catch-up을 통합했다.
- 이후 Presentation polishing은 Core 진행을 막는 기본 blocker로 취급하지 않는다.
- 현재 본선은 **C1 Settlement & Subsistence**다.

C1 세부 순서:
1. **C1-A Facility Authority** — WorkSurface / SleepingPlace / Shelter의 실제 material/work/persistence. #152 완료.
2. **C1-B Autonomous Need Recognition** — sleep/environment/crafting pressure가 건설 Utility를 만든다.
3. **C1-C Facility Effects & Maintenance** — 실제 sleep/weather/work 효율 및 durability.
4. **C1-D Durable Subsistence** — water/food storage, spoilage, cultivation, seasonal production.
5. **C1-E Emergent Settlement Form** — 실제 사용/동선/제약으로 생활 중심과 공간 분화가 나타난다.
6. **C1-F Early material expansion** — Tin/Bronze는 실제 선행조건 뒤에 진행한다.

**불변조건**
- New Game에 정착 시설을 공짜로 지급하지 않는다.
- 시설 생성/완료 authority는 Core다.
- settlement milestone 이름이 facility spawn trigger가 되어서는 안 된다.

---

## D-015 — Whole-source audit P0 fixes outrank C1-B until stabilized

**Decision**
- 2026-09-18 whole-source audit findings are promoted above the current feature roadmap.
- C1-B remains the next product feature milestone, but it is blocked until AUDIT-0A/B/C are complete and green.

**AUDIT-0A**
- duplicate time/weather/speed UI responsibility must be consolidated to one canonical production surface.

**AUDIT-0B**
- per-minute environmental Need pressure must use each resident's authoritative location/chunk, not one shared start-region climate.

**AUDIT-0C**
- after 0A/0B: Core Tests + deterministic harness + Preflight + Unreal Compile + PIE smoke.

**P1 follow-up**
- WorldPresentation / obstacle collision must eventually consume an explicit materialized chunk coordinate read contract instead of inferring coordinates from count + initial-region ring scanning.

**Reason**
- 0A is a same-responsibility duplication that increases every future UI maintenance cost.
- 0B is a simulation-causality bug that would make Shelter/migration/environment-driven settlement decisions wrong if C1-B were built on top of it.
- Fixing these first is not roadmap drift; it is foundation stabilization.

**Canonical evidence**
- `docs/SOURCE_AUDIT_2026-09-18.md`.

---

## D-016 — Roadmap display is grouped into four macro stages C / D / E / F

**Decision**
- The development roadmap is presented in four large stages for clarity.
- This is a naming/execution organization change only. Previously planned work is not removed.

**Mapping**
- **Stage C — Settlement, Survival & Early Civilization**
  - former C1-A~C1-F.
- **Stage D — Long-Run Simulation & Civilization Engine**
  - former C2 + C3.
- **Stage E — Human Society, Health, Education, Economy & Migration**
  - former C4 + C5 + C6.
- **Stage F — Historical Civilization to Open Future**
  - former F1~F8.

**Rules**
- Detailed acceptance criteria remain in the roadmap and are implemented in manageable PR-sized slices.
- A macro stage must not become one giant PR.
- C/D/E/F labels must never become forced Core era/time unlocks.
- Presentation, PIE/device QA, Android delivery, CI and audit follow-ups remain cross-cutting tracks.

**Immediate application**
- Current work is **Stage C / C-S1 Autonomous Settlement Need Recognition**.

---

# 2026-09-19

## D-017 — Windows PC는 Unreal cinematic renderer를 적극 활용하고 Android와 렌더링 티어를 분리한다

**결정**
- Android가 첫 실제 제품 타깃이라는 원칙은 유지한다.
- 그러나 Android 성능 예산을 Windows PC 그래픽의 품질 상한으로 사용하지 않는다.
- 동일한 Core/World/Save truth를 두고 Windows PC와 Android의 Presentation renderer tier를 분리한다.
- Windows PC 기본 고품질 경로는 DX12 + SM6 + Lumen GI/Reflections + Virtual Shadow Maps + TSR + Nanite eligible assets를 사용한다.
- PC Lumen은 우선 Software Ray Tracing을 baseline으로 하며 Hardware Ray Tracing은 이후 선택형 Ultra tier로 둔다.
- Android baseline은 Lumen/Nanite/VSM에 의존하지 않고 conventional LOD/HLOD/instancing/mobile shading으로 동작해야 한다.
- Nanite를 사용하는 PC asset도 Android fallback mesh/LOD를 잃으면 안 된다.
- Engine primitive 또는 명백한 prototype/low-poly geometry를 production local-view의 자동 fallback으로 사용하지 않는다.

**구현 기준**
- canonical companion: `docs/CINEMATIC_RENDERING_STRATEGY_v1.md`.
- `Config/Windows/WindowsEngine.ini`와 `Config/Android/AndroidEngine.ini`에서 platform renderer contract를 분리한다.
- `Config/DefaultEngine.ini`는 universal Android-safe baseline을 유지한다.
- 그래픽 표현은 Presentation이며 simulation/resource/facility/weather truth를 복제하거나 수정하지 않는다.

**이유**
- Unreal Engine을 선택한 핵심 가치 중 하나인 실시간 고품질 렌더링 능력을 활용하면서도 Android-first delivery와 동일한 자율 시뮬레이션을 유지하기 위함이다.

---

## D-018 — Unreal PCG와 Water System을 자연환경 presentation 기반으로 사용한다

**결정**
- LifeLens는 Unreal Engine 5.6 내장 `PCG`와 `Water` plugin을 project-level environment tool로 활성화한다.
- PCG는 나무/풀/바위/ground cover/biome dressing 같은 procedural **presentation placement**에 사용한다.
- PCG가 gameplay resource나 facility의 존재를 독자적으로 결정하지 않는다. interactable/resource state는 Core/World authority를 따른다.
- Water System은 강/호수/해안/바다의 mesh/shading/spline presentation에 사용하지만, 수계의 존재/종류/염도/흐름/가용성은 authoritative Hydrology read model을 따른다.
- Android에서 runtime PCG/고급 water rendering 비용이 크면 bake/cache/LOD/단순 material path로 낮출 수 있다. 동일 world truth는 유지한다.
- Experimental PCG extension/GPU 기능은 별도 validation 전에는 필수 production dependency로 두지 않는다.

**이유**
- 직접 만든 단순 scatter/cube 기반 환경을 계속 확장하는 대신 Unreal-native world-building 기능을 활용해 품질과 유지보수성을 동시에 높이기 위함이다.
- cinematic PC와 mobile Android의 표현 수준을 분리하면서도 한 개의 deterministic LifeLens world를 유지하기 위함이다.

**Canonical presentation doc**
- `docs/WORLD_VISUAL_ENVIRONMENT_v1.md`
- `docs/CINEMATIC_RENDERING_STRATEGY_v1.md`


## D-019 — PC 버전은 Windows와 macOS를 함께 진행한다

**결정**
- LifeLens PC 제품 타깃은 Windows + macOS다.
- 두 플랫폼은 같은 Core/World/Save truth와 같은 PC 기능/그래픽 로드맵을 공유한다.
- platform renderer capability 차이는 Config/DeviceProfile에서 분리한다.
- Windows baseline은 DX12/SM6 + Lumen + VSM + TSR + Nanite.
- macOS broad baseline은 Lumen software GI/reflections + TSR + Mesh Distance Fields이며 Nanite/VSM/Hardware RT는 모든 Mac의 필수 조건으로 두지 않는다.
- 공통 desktop presentation은 기능상 이유가 없으면 `PLATFORM_WINDOWS || PLATFORM_MAC`로 함께 진행한다.
- Windows/macOS 각각 native runtime visual QA를 통과해야 desktop graphics 완료로 본다.


## D-020 — 플랫폼별 최종 패키지는 필요한 Presentation payload만 포함한다

**결정**
- LifeLens는 한 저장소와 한 Core/World/Save truth를 유지하지만 Android APK와 Desktop 패키지는 서로의 전용 Presentation payload를 포함하지 않는다.
- 신규 플랫폼 전용 Content는 `/Game/Desktop/**`, `/Game/Mobile/**`, 공용은 `/Game/Shared/**` 경계를 우선 사용한다.
- 기존 binary asset은 대량 이동 대신 platform cook exclusion + compile-time asset reference 분리를 우선한다.
- Android는 desktop photoreal nature 및 desktop PCG payload를 cook하지 않는다.
- Windows/macOS는 future Mobile-only content를 cook하지 않는다.
- 작은 공용 facility hero asset은 mobile replacement 전까지 Shared exception으로 유지할 수 있다.
- Canonical policy: `docs/PLATFORM_CONTENT_COOK_POLICY_v1.md`.


---

# 2026-09-21

## D-021 — 비용 0원 외부 에셋은 라이선스 검증 후 적극 사용할 수 있다

**결정**
- LifeLens의 시각 품질을 높이기 위해 비용 0원의 외부 에셋을 다운로드/가공/적용할 수 있다.
- 단순히 "무료 다운로드"라는 이유만으로 사용하지 않는다. 상업적 게임 packaging/배포가 가능한 명시적 라이선스를 확인한다.
- CC0 / Public Domain을 최우선으로 하고, permissive commercial-use license와 attribution 이행이 가능한 CC-BY 계열도 사용할 수 있다.
- NC / Personal Use Only / Editorial Only / 권리 불명 / ripped content는 사용하지 않는다.
- 신규 외부 에셋은 이름, 제작자/제공처, 원본 출처, 라이선스, 확인일, attribution, LifeLens 경로/용도, 플랫폼 tier를 추적 가능하게 남긴다.
- 기존 Poly Haven photoreal path와 Quaternius zero-cost nature path는 승인된 방향으로 유지한다.
- Windows/macOS desktop과 Android mobile의 asset/cook budget을 분리하며, desktop 고해상도 payload가 Android APK에 불필요하게 포함되지 않게 한다.
- 외부 에셋은 Presentation 품질을 개선하지만 Core/World의 resource/hydrology/facility/simulation truth를 독자적으로 결정하지 않는다.
- production local-view에서 저품질 Engine primitive를 "무료니까" 최종 fallback으로 남기는 방식은 허용하지 않는다.

**Canonical companion**
- `docs/ZERO_COST_ASSET_POLICY_v1.md`
- `docs/PROJECT_STATUS_2026-09-21.md`

**완료 기준**
- license/provenance 기록.
- platform content boundary 확인.
- relevant Preflight / Unreal compile / cook validation.
- 실제 runtime에서 시각 품질 확인.


## 2026-09-21 — World-first Continuous Earth / no starting settlement

Decision: `docs/WORLD_ARCHITECTURE_v2.md` is the canonical world architecture.

- The four founders spawn at one location on an already-existing Earth; the spawn point is not a settlement authority.
- Terrain/water/biome/resources exist independently of characters.
- Settlement/living areas emerge from repeated human activity and facilities.
- Start-centred terrain flattening and ecology clearing are deprecated for the natural baseline.
- Camera scrolling must reveal continuous deterministic world data through streaming, not a decorated local patch surrounded by a flat plate.
- SimulationInterest and ObserverInterest are separate.
- Existing WorldSeed / Planet / Region / Chunk / hydrology / Observer-scale foundations are preserved and migrated rather than rewritten.
- The latest environment source closeout is not accepted as visual completion; actual runtime screenshots are the acceptance source for visual world quality.
- Implementation is explicitly held until the user gives a separate start signal. Character audit is held behind World v2 visual foundation.

## 2026-09-21 — Human realism hooks + zero-cost motion reuse

Decision:
- `docs/HUMAN_REALISM_FOUNDATION_v1.md`을 인간적 행동 확장의 canonical companion으로 추가.
- World truth와 resident knowledge를 분리하고 Perception -> Memory -> Belief/Confidence 경계를 둔다.
- Place Memory/Attachment, Habit/Routine, Embodied state, Personal Space, Ownership/Reservation을 장기 구조에 포함한다.
- World에는 Ecological Succession, Fauna Population LOD, Regional Weather Cells, Persistent Historical Traces, sensory affordance hook을 예약한다.
- 행동별 적절한 motion이 기존 저장소에 없으면 상업적 배포가 가능한 비용 0원 animation/mocap asset을 검색/다운로드/retarget하여 사용할 수 있다.
- 외부 motion은 zero-cost asset policy의 license/provenance 및 character action-context truth를 반드시 지킨다.
- World v2 시작 사인 전에는 실제 Character 구현/외부 animation acquisition을 시작하지 않는다.

## 2026-09-21 — Integrated implementation ownership

Decision:
- retire the hard Jjun-vs-Dagyeom implementation ownership split.
- Jjun is the default end-to-end implementation owner across Core/World/Simulation/WorldPresentation/Character/UI/Content/platform work when needed for a milestone.
- Dagyeom is primarily a runtime visual QA, screenshot review and targeted visual-polish collaborator unless the user explicitly delegates a concrete implementation task.
- this changes human workflow ownership only; simulation authority boundaries do not change.
- Core/World remains truth; Presentation/Character remain consumers.
- active same-file branches must still be coordinated and never blindly overwritten.

## 2026-09-21 — LifeLens Core-first multi-client + Web/PWA

Decision:
- LifeLens를 Unreal 프로젝트 그 자체로 정의하지 않는다.
- `LifeLensCore`를 platform-neutral simulation truth로 유지한다.
- Unreal은 Android/Windows/macOS의 native/high-end presentation client로 유지한다.
- Web/PWA를 같은 Core를 WASM으로 소비하는 정식 client로 추가한다.
- Legacy LOCAL OBSERVER HTML/JS runtime은 부활시키지 않는다. 새 Web client는 현재 Core contracts를 기준으로 새로 만든다.
- 동일 WorldSeed/PopulationSeed/GenerationVersion/save는 client가 달라도 동일 logical world를 의미한다.
- 64-bit seed/entity ID는 JavaScript Number 정밀도 손실을 피하도록 string/명시적 BigInt contract로 전달한다.
- WASM이 없으면 Web은 fake simulation을 표시하지 않고 fail-closed한다.
- baseline Web/PWA는 유료 API/클라우드 없이 로컬 실행 가능해야 한다.
- Web client는 World v2 Unreal 작업과 독립 가능한 부분을 병렬 진행한다.

Canonical companion:
- `docs/WEB_CLIENT_ARCHITECTURE_v1.md`

---

# 2026-09-29

## D-022 — Unreal active client를 퇴역하고 Web/Core 경로로 단순화한다

**결정**
- 현재 제품 실행/시각 검증 경로를 `LifeLensCore -> WASM -> Web Observer`로 단일화한다.
- Unreal 프로젝트, Unreal bridge/client, UE Config/Content, UHT/UBT CI, Unreal Android APK pipeline은 active `main`에서 제거한다.
- 제거 직전 상태는 `archive/unreal-final-20260929`에 보존한다.
- LifeLensCore는 renderer-independent C++ authority로 유지하고 Web에 종속시키지 않는다.
- 미래에 Unreal 또는 다른 native engine을 다시 도입할 수 있다. 그 경우 archive를 참고하되 당시 최신 Core API/DTO에 맞는 선택적 presentation client로 다시 연결한다.
- 과거 Unreal 전용 수정 PR #497은 병합하지 않는다. Web/headless의 시간 기반 수면 causality는 #494 baseline을 유지한다.

**목적**
- 사용하지 않는 UE compile/asset/platform maintenance 비용 제거.
- 실제 확인하는 Web 화면과 Core causality에 개발 자원 집중.
- renderer를 바꿔도 LifeLens simulation/history/save truth가 유지되는 구조 보장.


---

# 2026-09-30

## D-023 — 먹기와 재배는 주민의 자율 의사결정이어야 한다

**결정**
- 음식이 존재한다고 해서 주민이 즉시 먹도록 스크립트로 강제하지 않는다.
- 먹기는 주민 자신의 Hunger, 다른 Needs, 감정/성향, 현재 행동, 실제 보유 식량과 접근 가능한 공급을 입력으로 하는 Utility 경쟁 결과여야 한다.
- 단, Hunger/Thirst가 생존 임계치에 도달한 경우 생존 확보가 다른 낮은 우선순위 행동을 선점할 수 있다. 이것은 외부 강제 이벤트가 아니라 주민 자신의 생리 상태에서 발생하는 emergency priority다.
- 재배도 `재배지/씨앗/물/도구/지식이 있음 = 자동 심기`로 처리하지 않는다.
- Plan / Plant / Water / Tend / Harvest는 모두 주민이 선택 가능한 Civilization 행동 후보이며, 실제 실행은 지역 식량 압박, 개인 성향/선호, 지식과 숙련도, 경험/습관, 현재 Needs, 다른 행동의 기회비용과 경쟁한 결과여야 한다.
- 동일한 세계 조건에서도 서로 다른 주민이 서로 다른 결정을 내릴 수 있어야 한다.
- Core가 존재하지 않는 음식/씨앗/물을 생성해서 선택을 성립시키는 것은 금지한다.

**검증 기준**
- 식량이 있어도 Hunger가 낮거나 다른 행동 가치가 높으면 먹지 않을 수 있다.
- 재배 조건이 갖춰져 있어도 모든 주민이 같은 시점에 Plant를 선택하지 않는다.
- 성향/경험이 다른 주민의 재배 선택이 결정론적으로 달라질 수 있음을 회귀 테스트로 증명한다.
- 생존 임계치에서는 실제 공급 확보/탐색/섭취가 우선될 수 있으나, 자원은 항상 authoritative inventory/world source에서 소비한다.

## D-024 — 관찰 기본 속도를 기존 4x 수준으로 재정의하고 16x 실시간 모드를 제거한다

**결정**
- 사용자가 체감한 기존 기본 1x는 너무 느리므로, 기존 4x 수준의 simulation 진행 속도를 새로운 제품 표시 `1x` 기준으로 사용한다.
- 시간 숫자만 빨라지고 캐릭터 행동/이동 표현이 그대로인 분리 가속은 허용하지 않는다. 관찰 속도 배율은 simulation 진행과 Web presentation의 행동 진행감이 일관되게 반영되어야 한다.
- 기존 `16x` 실시간 관찰 모드는 성능 회귀가 커서 제품 preset에서 제거한다.
- 장기 진행은 무리한 실시간 다중 배속 대신 별도의 검증된 History / fast-forward 경로로 처리한다.
- 추가 실시간 배속 preset은 실제 성능 검증 없이 canonical 값으로 가정하지 않는다.

**목적**
- 기본 관찰이 답답하지 않게 하면서도 고배속으로 인한 렉과 행동/시간 불일치를 피한다.
- 장기 발전 계산과 실시간 관찰 가속을 같은 문제로 취급하지 않는다.


## D-025 — 긴급 생활 욕구는 자기관리로 이어지고 폐허도 실제 공간을 차지한다

**결정**
- Hunger/Thirst의 critical preemption은 기존처럼 가장 강한 생존 우선순위로 유지한다.
- 그보다 아래 단계에서도 Sleep/Hygiene를 포함한 모든 생활 욕구가 urgent threshold를 넘으면 일반 사회행동보다 자기관리 해결을 우선한다.
- 씻기가 필요한데 휴대 가능한 물이 없으면 실제 수원 직접 사용이 가능할 때는 그 수원으로 이동하고, 그렇지 않으면 실제 저장소 회수/수원 탐색으로 물을 확보한다.
- urgent 생활 욕구를 해결하기 위한 Water/PlantFood 확보는 일반 15분 Civilization cadence를 기다리지 않고 5분 planning boundary에서 시작할 수 있다.
- 물/식량은 계속 authoritative inventory/storage/resource에서만 이동·소모하며 생성하지 않는다.
- Ruined 시설은 기능 용량은 제공하지 않지만 물리적 footprint는 남아 있다. 새 시설 배치가 폐허와 겹칠 수 없으며, 동일 시설의 복구는 기존 frame을 직접 재사용한다.

**검증 기준**
- 높은 Hygiene + 사용 가능한 물 없음 + 가까운 실제 저장 물 조건에서 주민은 다음 planning boundary에 Water Retrieve를 시작하고 이후 실제 Water를 소비해 Wash한다.
- Sleep/Hygiene 등 urgent 생활 욕구 상태에서는 일반 사회행동이 먼저 끼어들지 않는다.
- Ruined SleepingPlace 위치에는 다른 종류 시설도 겹쳐 계획할 수 없다.
- 기존 수면 시간 기반 회복, 잠자리 capacity, 수리/복구 우선, 위생/용변 오염 authority는 유지한다.


## D-026 — 발전행동은 주민별 역할 성향과 실제 경험으로 갈라져야 한다

**결정**
- 재배/건설/수리/제작/탐색/채집을 조건 충족만으로 모든 주민이 같은 시점에 수행하게 만들지 않는다.
- 선택은 공통 world affordance 위에서 개인 Personality, derived Trait/Preference, skill, Technique 경험, 현재 Needs, 지역 수요와 결정론적 개인 선호가 Utility 경쟁한 결과여야 한다.
- Cultivation의 Plant/Water/Tend/Plan은 높은 고정 기본점수로 사실상 자동 실행되지 않게 하고, 식량 압박과 함께 patience/conscientiousness/orderliness/adaptability, 개인 선호, 실제 cultivation 성공 경험을 반영한다.
- 이미 착수된 건설/수리 프로젝트는 개인차 때문에 방치되지 않도록 완료/물류 utility를 상대적으로 강하게 유지한다.
- Craft 전체에 하나의 성향 보정을 쓰지 않고 Cultivation, 시설 건설·수리, Fire/Smelting처럼 성격이 다른 발전행동은 candidate 단위의 disposition affinity를 사용한다.
- Plant/Water/Tend/Harvest의 성공은 Cultivation의 lived successful-use evidence로 누적된다. 이 경험은 미래 선택 확률을 높이지만 직업 고정이나 강제 역할을 만들지 않는다.
- 무작위 거부/강제 역할 분배는 사용하지 않는다. 동일 seed와 동일 상태에서는 선택이 결정론적으로 재현되어야 한다.

**검증 기준**
- 동일한 world/plot/seed/tool/knowledge 조건에서도 성향과 숙련이 다른 두 주민이 결정론적으로 서로 다른 발전행동을 선택할 수 있어야 한다.
- 회귀 시나리오에서 재배 친화 주민은 Plant를 선택하고, 탐색·채집 친화 주민은 같은 조건에서 Plant를 따라 하지 않고 실제 Gather/Explore 계열 자원 확보를 선택한다. 특정 자원/행동을 테스트가 강제로 지정하지 않는다.
- 같은 상태를 다시 평가하면 같은 주민은 같은 선택을 재현한다.
- 실제 Plant 성공 후 Cultivation 경험이 증가하며 이후 Utility 입력으로 사용된다.


## D-027 — 비긴급 식사 타이밍은 개인 성향과 식량 여유에 따라 달라진다

**결정**
- PlantFood를 들고 있다는 사실만으로 즉시 Eat를 강제하지 않는다.
- Hunger가 생존 임계치 아래일 때 Eat Utility는 Hunger 자체에 더해 impulsiveness, patience, conscientiousness, orderliness에서 파생되는 즉시 섭취 성향과 비축 성향을 반영한다.
- 특히 마지막 1단위 식량은 성실하고 인내심이 높은 주민이 낮은 Hunger에서 보존할 수 있다. 반대로 충동성이 높고 인내심이 낮은 주민은 같은 Hunger/식량 조건에서도 더 일찍 먹을 수 있다.
- 식량의 실제 freshness도 기회비용이다. 신선한 마지막 식량은 보존 가치가 있지만, 상하기 직전 식량은 폐기 손실을 피하기 위해 Eat Utility가 올라가고 비축 보정은 약해진다.
- 다른 Needs는 기존 Physical Goal Utility 경쟁을 통해 계속 기회비용으로 작용한다.
- 실제 Eat 실행은 계속 authoritative inventory의 PlantFood 1단위를 소비해야 한다. UI나 SmartObject는 음식을 생성하지 않는다.
- Hunger가 urgent/critical 생존 구간에 도달하면 개인 비축 성향보다 자기 생존이 우선한다. 기존 critical survival preemption은 유지한다.
- 이 보정은 직업/고정 역할이나 무작위 거부가 아니라 영구 Personality 상태에서 계산되는 결정론적 Utility 입력이다.

**검증 기준**
- 동일한 중간 Hunger와 동일한 마지막 PlantFood 1단위 조건에서, 충동적인 주민은 Eat를 선택하고 비축 성향이 강한 주민은 Idle/다른 더 높은 Utility 행동을 선택할 수 있어야 한다.
- 같은 비축 성향 주민도 식량 freshness가 매우 낮아 폐기 위험이 커지면 중간 Hunger에서 Eat 쪽으로 기울 수 있어야 한다.
- 같은 비축 성향 주민도 Hunger가 생존 구간으로 올라가면 Eat를 선택해야 한다.
- 실제 음식이 없으면 Eat는 계속 선택/실행할 수 없다.


## D-028 — 동일 식량의 섭취·재배·저장은 실제 자원을 두고 경쟁한다

**결정**
- `PlantFood`는 현재 Core에서 식용 자원과 재배 씨앗 권한을 함께 나타내므로, 같은 단위를 Eat와 Plant가 동시에 무료로 주장할 수 없다.
- 마지막으로 지역에서 접근 가능한 `PlantFood` 1단위를 씨앗으로 소비하려는 경우, 주민의 **개인 식량 보존 claim**과 **재배 투자 claim**을 비교한다.
- 식량 보존 claim은 현재 Hunger, impulsiveness, patience, conscientiousness, orderliness, 실제 carried-food freshness를 사용한다. 상하기 직전 식량은 보존 가치가 낮아진다.
- 재배 투자 claim은 cultivation stewardship, 지역 식량 부족 압력, 실제 Cultivation 성공 경험, 결정론적 개인 선호, 현재 Hunger를 사용한다.
- 개인 식량 보존 claim이 재배 투자 claim 이상이면 마지막 지역 식량은 씨앗으로 소비하지 않는다. 동률에서는 되돌릴 수 있는 식량 보존 쪽을 유지한다.
- 반대로 미래 지향적 재배 성향/경험이 충분히 높으면 같은 Hunger와 같은 마지막 식량 조건에서도 다른 주민은 Plant를 선택할 수 있다.
- 가까운 실제 Storage에 추가 `PlantFood`가 있으면 그 재고가 실제 지역 reserve로 계산되어 “마지막 식량” 기회비용이 해소된다. UI나 가상 reserve는 사용할 수 없다.
- Store는 실제 Storage에 실제 surplus만 이동하는 가역적 자원배분 경로로 유지한다. 마지막 휴대 식량을 없애기 위해 Store를 사용하지 않는다.
- 이 규칙은 고정 직업/역할 배정이나 무작위 거부가 아니다. 동일 seed와 동일 상태에서는 같은 주민의 판단이 결정론적으로 재현되어야 한다.

**검증 기준**
- 동일한 중간 Hunger, 동일한 PlantFood 1단위, 동일한 Cultivation 지식/도구/빈 재배지에서도 미래 지향적 grower는 Plant를 선택할 수 있고, 충동적 resident는 해당 마지막 식량을 Plant에 쓰지 않고 Eat를 선택할 수 있어야 한다.
- 실제 가까운 Storage에 추가 식량을 넣으면 같은 충동적 resident도 마지막 식량 위험이 해소되어 Plant를 다시 후보로 고려할 수 있어야 한다.
- Storage 경로는 실제 surplus PlantFood만 보관하고 원본 수량보다 적은 양을 이동해야 한다.
- Eat/Plant/Store 어느 경로도 Core에 존재하지 않는 PlantFood를 생성해서 결정을 성립시키면 안 된다.

## A-08 보호자 접촉 후 영유아 수면 및 저장 승인

- **범위:** 2026-12-09 13:32 KST 대표님 승인. 기존 보호자의 실제 접촉·재우기에서 Baby/Toddler의 새 수면 진행을 기록한다. 성인 수면·생애 단계·기존 회복/기상 정책의 일반 변경 승인이 아니다.
- **저장:** 지원하는 기존 저장은 새 코드로 읽는다. 과거 재우기/돌봄 기록에서 활성 수면을 추론하거나 이전 회복을 재적용하지 않는다. 실제로 시작한 새 수면만 상태와 진행을 기록한다. 새 저장을 구버전이 읽는 역방향은 이번 호환 범위가 아니다.
- [협업 기록](https://github.com/sjLim91/lifelens-ue/issues/1179#issuecomment-7540353219), [#1298](https://github.com/sjLim91/lifelens-ue/pull/1298) 및 [검증 계약](VALIDATION.md#a-08-생애가족인구-인수). 승인·구현 후보·검증·병합·배포는 별도로 기록한다.

## 현실성·물리량·실내 생활 범위 승인

- 2026-12-09 14:28 KST 대표님 직접 승인. 153을 상한으로 쓰지 않고, 실제 독립 범위를 [단일 장부](AUTONOMOUS_ARTIFICIAL_LIFE_PROGRESS.md#현실성물리량실내-생활-범위-재산정-2026-12-09)에서 재산정한다. 기존 생존·승인·회귀 및 원래 완료는 보존한다.
- 이 승인으로 기존 소스 조사·재현·안전한 기존 계약 결함 수정·범위 편입·독립 검증을 지속한다. 새 영속 물리/신체/공간 상태, 물량·수질 단위와 이전 저장 환산, 중대한 생리·사망/화재 정책, 임의 계수 및 Core 권위 변경은 영향과 근거를 제시하고 필요한 승인을 별도로 받는다. 원시 쉼터/화덕 현행 회귀를 유지하며 미래 실내 화덕을 영구 금지하지 않는다. 실제 실내 표현은 Core 계약 전에는 대기다.
- 근거: [물량](https://github.com/sjLim91/lifelens-ue/issues/1179#issuecomment-7522250615), [후천 적응](https://github.com/sjLim91/lifelens-ue/issues/1179#issuecomment-7522432569), [미해결 인수](https://github.com/sjLim91/lifelens-ue/issues/1179#issuecomment-7538157884), [생리·가족](https://github.com/sjLim91/lifelens-ue/issues/1179#issuecomment-7538311464), [실내 생활](https://github.com/sjLim91/lifelens-ue/issues/1179#issuecomment-7538407637), [생활 수지](https://github.com/sjLim91/lifelens-ue/issues/1179#issuecomment-7539870415), [잉여·문명](https://github.com/sjLim91/lifelens-ue/issues/1179#issuecomment-7539950412), [ISSUE-SYNC](https://github.com/sjLim91/lifelens-ue/issues/1179#issuecomment-7540805531). 감사 권고 자체가 제품·저장 시행 승인이나 완료 증거는 아니다.

## 장기 창발 문명 설계·소유권 재산정 승인

- 2026-12-09 14:42 KST 대표님 직접 지시. 실제 기존 범위를 먼저 대조한 뒤 건축·주거·에너지·산업·교통·과학·가축을 [원본](OPEN_ENDED_CIVILIZATION_NORTH_STAR.md#21-장기-창발-문명의-부문과-통합-조건)과 [장부](AUTONOMOUS_ARTIFICIAL_LIFE_PROGRESS.md#장기-창발-문명-설계소유-재산정-2026-12-09)에 반영한다. 기존 M 완료, 승인 및 기존 P0 실행을 유지한다.
- 이번 범위는 장기 설계·소스 대조·소유 분류·검증 계약이다. 실제 신규 물리 상수, 공통 단위/권위, 새로운 영속 자료·구버전 환산·처리주기/근사, 중대한 생리·사망·번식·안전 규칙, 고도 미래 기술 시행은 영향을 밝힌 뒤 별도 승인을 받는다. 지원되지 않는 개체·시설·에너지·과학 결과를 허위로 생성하지 않는다.
