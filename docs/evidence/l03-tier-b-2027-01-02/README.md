# L03 Tier B — 격리 완료 영수증 관측 증거 (2027-01-02)

- **승인:** 대표 승인 [#1179 8305754530](https://github.com/sjLim91/lifelens-ue/issues/1179#issuecomment-8305754530) (2027-01-02 20:27 KST, Tier B 격리 계측만).
- **사전등록(C14):** [#1179 8307857726](https://github.com/sjLim91/lifelens-ue/issues/1179#issuecomment-8307857726) (2027-01-02 22:25 KST).
- **제품 Draft PR:** [#2106](https://github.com/sjLim91/lifelens-ue/pull/2106), 브랜치 `dot/l03-tier-b-completion-receipts-jan02`, head `4b477289053a4830f46e2fac0bcfd9684d100190`, 기준 main `82ba881be15b58398472cb7837fe93c8cefc6f22`.
- **장부 Ready PR:** [#2107](https://github.com/sjLim91/lifelens-ue/pull/2107), `docs/AUTONOMOUS_ARTIFICIAL_LIFE_PROGRESS.md` L03 배정 등록 + `tasks/WORK_STATE.md`만 변경.
- **증거-only Draft:** 이 디렉터리는 `docs/evidence/`만 추가하며 원 Tier A 증거 #2061 및 그 브랜치와 별도입니다. 제품 코드·저장·정책을 바꾸지 않습니다.
- **STRICT HOLD:** `Pregnancy.h` 0바이트 변경, A1–A8/A10·임신/출산/재번식/사망/돌봄 계수·확률·정책·저장 형식·물리량 변환 변경 0. 제품 Ready/병합/배포 없음. `K04`/`UtilityAI.h`/`Civilization.h`/`Facility.h`/`#1623`/`#2078` 접촉 0.

## 1. 구현 범위 (제품 Draft #2106)

정확 4파일, +779/−12:

| 파일 | 역할 |
|---|---|
| `Source/LifeLensCore/include/lifelens/CompletionReceiptObservation.h` (신규 239줄) | 순수 관측 헤더. `CompletionReceipt`·kind/outcome/stage/reason/target enum, 이름 helper, `unknown` 물리량 표식. 상태 변이·저장 의존 없음. |
| `Source/LifeLensCore/include/lifelens/Simulation.h` | `SimulationSleepDiagnostics` 선례와 동일한 `enableCompletionReceiptObservation(bool)`/`observeCompletionReceipts()`(기본 OFF, enable 시 in-memory ledger clear), private 관측 저장소·helper 선언, private 정리 helper reason 기본 인자. 스냅샷·코덱 변경 없음. |
| `Source/LifeLensCore/src/Simulation.cpp` | 관측 helper와 기존 권위 경계의 읽기 전용 append: `advanceAction`의 `Use`/`EmergencyUse` Eat·Drink·Sleep 지급 첫 틱·수면 분 회복·완료·긴급 각성·Shelter replan·자연 수원 아동 급수, `failPlan`, `cancelRuntimeActivityForCriticalReplan`, `clearRuntimeActivity`, 사망 정리·의존자 사망 대기 Feed 정리. |
| `Source/LifeLensCore/src/ContextActionRuntime.cpp` | `completeContextAction` Parenting `Feed`의 기존 권위 경계: 역할 거부, `applyParentingAction` 거부/수락, 수락 후 식품·휴대 물 차감·수유 모체 비용·아동 완화 뒤, 만료, 타 돌봄 경합 취소. append는 상태·분기·난수·이벤트 순서를 바꾸지 않음. |

- **기본 OFF no-op:** OFF에서는 관측 저장소가 비어 있고 `appendCompletionReceipt`가 early return합니다. 원 main 라이브러리와 본 후보 OFF를 기존 Tier A 하네스로 4군(seed42 EAT/SLEEP/IDLE/NOFOOD, 1일) 비교해 시작·체크포인트·종료 스냅샷·이벤트·SleepDiagnostics가 전부 동일했습니다.
- **기록 계약:** 한 이벤트당 1영수증(exact-once append). actor/recipient/target(character/object/facility/tile/natural source), minute, goal/action/remaining before·after/duration, Feed token/issued/elapsed, nursing/consumed_food/consumed_water/consumed_natural_water/additional_recipient_unit/paid, 수유 nominal(0.018/0.024) vs actual delta, 원/후 Needs·식품·물 단위, 수면 gross/applied·protected/exposed, 물리량 8종 항상 `unknown`.
- **비영속 ledger:** 저장·복원하지 않습니다. 복원 후 ON 세션의 suffix receipt는 연속 ON 실행의 같은 분 receipt와 `sequence`만 제외하고 모든 필드가 동일합니다(120/120 검사, 154행).

## 2. 검증 환경

- Native: GCC 14.2 `/workspace/.tools/k02toolchain`, Release `-O1 -ffp-contract=off`, CMake. 산출물 `build/liblifelens_core.a`.
- Harness: 외부 `harness/l03_tier_b.cpp`(제품 소스 밖). 공개 Core API·스냅샷 코덱·새 관측 API만 사용.
- WASM: Emscripten 7.0.5 (`lifelens_web_core` 빌드), Node 24.19.0 및 headless Chromium 141.0.7390.37 viewport 390×844, `harness/wasm_probe.cpp`(fixture preload in-memory probe).
- 관련 CTest 9/9 PASS: `test_context_action_completion`, `test_context_action_competing_parenting`, `test_postpartum_recovery`, `test_family_planning_choice`, `test_daily_physiology_budget`, `test_determinism`, `test_sleep_saturation_recovery`, `test_sleep_environment`, `test_core_baseline_freeze`.

## 3. 실행 행렬과 결과

### 3.1 시작 fixture

- Tier A와 동일한 1/2 재구성 fixture(공개 API `setupNewGame`+`PregnancyBook::start(4,2,480)`), 6시드 42·77·874213954·17·76·27. Tier A 제공 fixture와 30/30 파일 SHA-256 동일. `raw/fixtures.tgz`, `raw/fixtures_sha256.txt` 참고.
- 시드별 `base_start.bin` SHA-256: 42 `60585e77…`, 77 `94517700…`, 874213954 `590ac1e6…`, 17 `b0097df0…`, 76 `2cfc0479…`, 27 `fac9bd4d…`.
- **한계:** 12/28 원본 Library 저장은 이 환경에서 직접 열지 않았고 재사용하지 않았습니다. 원본과 바이트 동일 주장은 하지 않습니다.

### 3.2 OFF/ON 바이트 동일성

- 6시드×4군(IDLE·EAT·SLEEP·NOFOOD) ×OFF/ON, 1/7/30일(`1440,10080,43200` offset) + seed42 원 `SleepDiagnostics` 동시 ON 6조합.
- 3시드 자연 장기 `480→446881분`(출생 minute 403680, 산후 30일 포함) OFF/ON, 체크포인트 `1440,10080,43200,403200,404640,413280,446400`.
- 출생 스냅샷 분기 산후 3시드×3군(PP_IDLE·PP_EAT·PP_NOFOOD) ×OFF/ON, 1/7/30일.
- 통제 SAT_NORMAL/NEAR/FULL·SUPPLY_SHORT·Feed 거부 2fixture OFF/ON.

**결과:**
- determinism **42/42 세포 PASS**: 시작 SHA, 모든 체크포인트 SHA, 각 next1 SHA, OFF/ON 종료 스냅샷 SHA, `logs_sha256`, `rng_state_sha256` 전부 동일.
- 체크포인트 비교 **120/120**, restore+1 스냅샷·다음 분 event·RNG 일치 **120/120**.
- 비영속 ledger suffix **120/120**(sequence 제외, 154행 비교).
- exact-once **42/42 실행**: sequence 0..n−1 연속, 중복 event key 0, Feed pending token당 종료 receipt 최대 1.
- ON_SLEEP(기존 SleepDiagnostics 동시 ON) 6/6: OFF와 스냅샷 동일, ON과 receipt 정렬(sequence 제외) 동일.

### 3.3 관측된 실제 receipt (ON 실행 전체)

| kind | outcome | reason | 건수 |
|---|---|---|---:|
| Eat | Completed | None | 28,774 |
| Drink | Completed | None | 34,137 |
| Drink | AtSourceWaterGrant | AtSourceWater | 465 |
| Drink | Interrupted | Death / DependentCarePreemption | 1 / 187 |
| Sleep | SleepMinuteCredit | None | 3,376,069 |
| Sleep | Completed | Budget / Rested | 7,814 / 59 |
| Sleep | Failed | PlanFailure | 78 |
| Sleep | Interrupted | UrgentNeed / CriticalSurvivalPreemption / DependentCarePreemption | 19,854 / 9,472 / 1,344 |
| Feed | Completed | None | 1,520 (수유 1,105 · 식품 389 · 물 26) |
| Feed | Rejected | CaregiverIneligible / ParentingRejected(UnavailableResources) | 1 / 1 (통제 fixture) |
| Feed | Expired | Expired | 77 |
| Feed | Interrupted | SupersededByCompetingCare / CriticalSurvivalPreemption | 357 / 49 |

- 자연 실행에서 Eat/Drink Failed는 관측되지 않았고(계획 단계에서 공급 탐색으로 분기), Sleep Failed·Feed 거부/만료/중단으로 실패 경계를 검증했습니다.
- 수유 완료 1,105건의 모체 actual delta는 모두 nominal과 일치했습니다. 모체 hunger/thirst가 임계 0.90 이상이면 기존 critical survival 선점이 먼저 Feed를 중단하므로 완료 수유에서 clamp가 관측되지 않았고, 이는 receipt가 그대로 드러냅니다.
- SAT_NORMAL/NEAR/FULL(seed42 출생 후 minute 403950 pre-Feed 상태 분기): 아동 hunger/thirst 0.32/0.42(normal), 0.36/0.06(near threshold/urgent), 0.98/0.98(full)에서 완화 −0.58/−0.42와 0 clamp를 receipt로 대조. Feed 거부 2건은 저장 필드 위 통제 대기 Feed fixture이며 자연 발생 주장이 아닙니다.
- SUPPLY_SHORT 통제(자연·휴대·저장 식량 제거)에서 Feed Expired/Interrupted가 관측되었고, 자연 PP_NOFOOD에서도 공급부족·자기 생존 선점·돌봄 경합 receipt가 관측되었습니다.

### 3.4 출생·산후 대조

- 자연 장기 3시드 모두 minute 403680 실제 `BirthBook` 영수증: child 5, parentA 4, parentB 2 (seed42·77 household 0, seed874213954 household 1).
- 출생 스냅샷(offset 403200 = minute 403680) 분기 PP_IDLE 1/7/30일 체크포인트가 연속 장기 실행과 **3/3 시드 × 3/3 시점 바이트 동일**. PP_EAT/PP_NOFOOD는 통제 입력(식량·자원)을 추가한 대조군입니다.
- 출생 주변 Feed/수유 receipt·기존 BirthBook·`observePostpartumRecovery` 상태를 같은 원장에서 대조할 수 있습니다(`raw/receipts_non_sleep`, `raw/receipts_full_long_sample`).

### 3.5 실제 WASM·Chromium

- Emscripten 7.0.5 WASM Core 빌드 성공(`build/liblifelens_core.a`, `lifelens_core.wasm`).
- 30일 EAT/SLEEP/PP_IDLE fixture를 Node WASM과 Chromium 390×844에서 OFF/ON 실행: OFF/ON 스냅샷, +1분, 다음 분 event, RNG 모두 동일, restore+1 연속 ON 일치, 비영속 suffix receipt 동일.
- 비용(같은 페이지 OFF→ON 순서, 후행 ON에 warm-up 유리):
  - Chromium 390×844 30일 EAT OFF 1,031.9/1,032.8/1,094.2ms vs ON 963.1/1,022.7/1,028.6ms(3회).
  - Chromium 390×844 30일 PP_IDLE OFF 10,355.8ms vs ON 10,131.4ms.
  - Node WASM 30일 EAT OFF 1,211.2ms vs ON 1,096.0ms, SLEEP 1,447.0/1,329.8ms, PP_IDLE 10,586.9/10,610.8ms.
  - 관측 ON의 추가 비용은 실행 간 잡음 이하로 측정되었습니다. 공식 PR CI의 apt Emscripten/전체 Web 경로와는 별개입니다.

## 4. 증거 파일

- `harness/l03_tier_b.cpp`, `harness/wasm_probe.cpp`, `harness/build_info.txt` — 하네스·프로브·해시/툴체인.
- `scripts/run_tier_b.py`, `scripts/build_evidence.py` — 전체 재현 오케스트레이션·증거 조립.
- `results/analysis.json` 및 CSV 요약 — determinism/suffix/exact-once/coverage 상세.
- `results/node_*_30d.jsonl`, `results/chromium_playwright.log`, `results/chromium_eat_repeats.log` — 실제 WASM/Chromium 결과.
- `raw/manifest_sha256.txt` — 모든 실행 `receipts.csv`(전체 raw)와 summary/checkpoint의 SHA-256/크기. 전체 raw는 재현 명령으로 바이트 동일 생성됩니다.
- `raw/receipts_non_sleep/*.csv.gz` — 모든 ON/ON_SLEEP 실행의 비-SleepMinuteCredit 원본 행.
- `raw/receipts_full_small/*.csv.gz` — SAT/통제군 전체 raw.
- `raw/receipts_full_long_sample/42_IDLE_ON_receipts.csv.gz` — 장기 42 시드 전체 raw 샘플(SHA-256 `404e56bf5b7a2f78cb9229810b6b4ebff626902ea7d9494da825cc173afd139e`).
- `raw/sleep_credit_totals.json` — SleepMinuteCredit 행 수·gross/applied/보호/노출 합(전체 raw 행은 재현 가능).
- `raw/summaries/`, `raw/fixtures.tgz`, `raw/fixtures_sha256.txt`.
- `REPRODUCE.md` — 빌드·실행 명령.

## 5. 잔여 위험·한계

1. 12/28 원본 저장 접근·재현은 Tier A 원본·Dot 검증에 맡기며, 이 패키지는 재구성 fixture만 사용합니다.
2. Feed 거부 2건은 통제 fixture입니다. 자연 발생률·전체 제품 거부율 주장이 아닙니다.
3. 물리량(g/mL/kJ·체중·성분·태아 state)은 항상 `unknown`이며 추정·환산하지 않습니다.
4. ledger는 비영속이므로 복원 직후 sequence는 0부터 다시 시작하고, 복원 전 이력은 저장되지 않습니다.
5. 전체 raw receipt 중 SleepMinuteCredit는 용량 때문에 원격에는 manifest 해시·비-SleepMinute 원본·장기 1시드 전체 샘플만 보존하고, 전 실행 전체 raw는 `scripts/run_tier_b.py`로 재생성합니다.
6. Emscripten 7.0.5·Chromium headless_shell 141·Node 24.19 로컬 검증이며 공식 CI의 apt Emscripten/Web 전체 경로·실기기 모바일은 Dot 공식 검토가 필요합니다.
7. 공유 파일 `Simulation.h/.cpp`·`ContextActionRuntime.cpp`는 열린 PR #2098/#1747/#1650/#1623/#1615 등과 hunk 조정이 필요합니다. 본 후보는 관측 append만 하며 제품 동작·저장·난수·로그를 바꾸지 않습니다.
