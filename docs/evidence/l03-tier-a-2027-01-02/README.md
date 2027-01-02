# L03 Phase 2-A Tier A — 그림자 관측 독립 하네스 증거 패키지 (2027-01-02 KST)

- **승인 근거:** #1179 `8301554774` (2027-01-02 16:13:58 KST, 대표 “그림자 관측 Tier A 승인 (추천)”) · Phase 1 설계 요약 #1179 `8301483993`.
- **범위 준수:** Tier A ONLY. 제품 코드·저장 포맷·정책·계수 **0건 변경**. `Pregnancy.h` **무변경(HOLD 유지)**. 병합/PR Ready/Pages 배포 **없음**. 이 패키지는 `docs/evidence/` 문서·증거만 추가한다.
- **Phase 1 설계 전문:** 이 폴더의 `L03_UNIFIED_DESIGN_2027-01-02.md` (원본 `/workspace/l03-design/L03_UNIFIED_DESIGN_2027-01-02.md`의 바이트 동일 사본; GitHub `docs/evidence/l03-phase1-design/L03_UNIFIED_DESIGN_2027-01-02.md`에도 동일 사본 게시).
- **하네스:** `/workspace/l03-tier-a/harness/l03_tier_a.cpp` — 제품 소스 밖 독립 실행 파일. **미변경 `origin/main` LifeLensCore 공개 헤더·정적 라이브러리**에만 링크(GCC 14.2, `-O1 -ffp-contract=off`, C++17). 빌드 정보·소스 해시 `hashes/build_info.txt`.

## 0. 결론 먼저

1. **결정론·무영향 100% 통과:** 36개 실행군(임신 기질 24 + 산후 분기 9 + 자연 장기 3)에서 **Shadow Observation OFF(순수 `step()` 루프) vs ON(수면 진단·이벤트 콜백·분 단위 공개 관측 전부 켬)** 의 제품 스냅샷·재저장 바이트가 **125/125 체크포인트에서 SHA-256까지 100% 동일**했다. 체크포인트 재저장 왕복 바이트 동일 **125/125**, 저장→복원→+1분 동일 **83/83**(ON 체크포인트·OFF 체크포인트 양쪽, next1 OFF/ON 동일 포함). 출생 스냅샷에서 분기한 산후 시작 바이트 = 연속 장기 실행의 출생 체크포인트, 산후 1/7/30일 체크포인트 = 연속 장기 실행 같은 시점과 **3/3 시드 바이트 동일**.
2. **기존 인과 공백 기준선 재현:** 재구성한 동일 임신 시작 저장에서 6시드×4군=24군 전부, 1일·7일·30일 임신 기존 4지수 궤적이 **완전히 동일**했다(각 시점 24군 모두 단일 튜플).
   - 1일: `stage=FirstTrimester, health=1, fatigue=0.22199999999999206, nutrition=0.813999999999924, stress=0.1`
   - 7일: `stage=FirstTrimester, health=1, fatigue=0.6539999999999445, nutrition=0.5979999999994682, stress=0.1`
   - 30일: `stage=FirstTrimester, health=0.3639700000005408, fatigue=1, nutrition=0, stress=0.1` (Phase 1이 기록한 `0.363970000000541`과 동일한 IEEE-754 double)
   - **그와 동시에 실제 관측 행동은 군별로 뚜렷이 달랐다**(아래 §2 예: seed 874213954 30일 긴급 허기 분 3661 (IDLE) vs 2200 (EAT) vs 2050 (SLEEP) vs 4857 (NOFOOD), 작업 상호작용 분 1486/1670/2231/1499, 보호 수면 분 1604/5930/1144/721).
3. **자연 출산·산후·수유 영수증 확보:** 1차 3시드(42·77·874213954)에서 재구성 임신을 **분 단위로 280일 자연 진행**시켜 3/3 시드 모두 minute 403680에 실제 `performBirth` 출산 영수증(childId 5, parentA 4, parentB 2)을 얻었다. 누구의 생존·출산·사망도 강제하지 않았다: 자연 사망이 seed 42에서 1명, seed 874213954에서 3명 발생했고(874213954는 출산 전 아버지 사망 후 출산, 산모는 Critical 생존) seed 77은 사망 0명이었다. 산후 30일 동안 관측된 돌봄/수유 영수증과 거부 사건, `observePostpartumRecovery` 단계 전이를 원본 그대로 보존했다(예: seed 874213954 PP_IDLE 30일 누적 전원 수유 영수증 936건·거부 8건, 아동 30일 상태 Critical).
4. **관측 불가 물리량은 전부 `unknown`:** 모든 분 단위 원본 행과 요약에 `body_weight_g, food_mass_g, water_ml, energy_intake_kJ, energy_expenditure_kJ, nutrient_composition, milk_volume_mL, fetal_state` = `unknown`을 명시했다. g/mL/kJ·체중·영양 성분 환산·추정·참조계수 적용 **0건**(상세 `OBSERVABLE_SCOPE.md`).
5. **한계(정직):** 12/28 원본 Library 저장·원 시드 목록은 이 환경에서 열람 불가 → 공개 API로 재구성했고(Phase 1이 명시한 seed 874213954 + 표준 3시드 {42,77,874213954}, 보충 {17,76,27}), 원본 저장과의 바이트 동일성은 주장하지 않는다. Native만 실행(WASM/Chrome 미실행). 전체 L03 인수 아님.

## 1. 산출물 위치

| 항목 | 위치 |
|---|---|
| Phase 1 설계 전문 | `L03_UNIFIED_DESIGN_2027-01-02.md` (= `/workspace/l03-design/L03_UNIFIED_DESIGN_2027-01-02.md`) |
| 하네스 | `/workspace/l03-tier-a/harness/l03_tier_a.cpp`, 빌드 `/workspace/l03-tier-a/build/l03_tier_a` |
| 실행 오케스트레이터 | `/workspace/l03-tier-a/scripts/run_all.py`, `merge_long42.py`, `build_evidence.py` |
| 관측 가능/불가능 범위 | `OBSERVABLE_SCOPE.md` |
| 임신 기질 1·7·30일 표 | `results/pregnancy_matrix_all.csv` (72행 = 24군×3시점) |
| 산후/장기 표 | `results/postpartum_summary.csv` (36행) |
| 결정론 검증 | `results/determinism_checks.csv`, `results/determinism_checks.json` (36군·125 체크포인트) |
| 체크포인트 SHA 전체 | `raw/checkpoints_all.csv` (ON/OFF 전부) |
| 실행별 요약 원본 | `raw/summaries/*.json` (ON/OFF 전부) |
| 분 단위 원본 원장 | `raw/minute_ledgers/*.csv.gz` (1차 3시드×4군 + 산후 분기 9 + 장기 3) + `hashes/raw_ledgers.sha256` (보충 시드 원본 경로·해시 포함, 로컬 `/workspace/l03-tier-a/work/...`) |
| 시작 저장·해시 | `hashes/fixtures.sha256`, `raw/fixture_*_meta.txt` |
| 빌드/소스 해시 | `hashes/build_info.txt` |

### 재현 명령 (요약)

```sh
# 0) 미변경 origin/main Core 빌드 (제품 소스 체크아웃: cc943e89, 제품 파일은 Phase1 기준 bd0728a8과 동일)
cd /workspace/l03-tier-a/build
PATH=/workspace/.tools/k02toolchain/bin:$PATH cmake -DCMAKE_BUILD_TYPE=Release \
  -DCMAKE_CXX_COMPILER=/workspace/.tools/k02toolchain/bin/g++ \
  -DCMAKE_CXX_FLAGS_RELEASE="-O1" ../repo/Source/LifeLensCore
PATH=/workspace/.tools/k02toolchain/bin:$PATH make -j1 lifelens_core
/workspace/.tools/k02toolchain/bin/g++ -std=c++17 -O1 -ffp-contract=off \
  -I ../repo/Source/LifeLensCore/include ../harness/l03_tier_a.cpp liblifelens_core.a -o l03_tier_a

# 1) 전체 실행·검증·집계
cd /workspace/l03-tier-a
python3 scripts/run_all.py fixtures   # 6시드 재구성 임신 시작 저장 + 군별 입력 픽스처
python3 scripts/run_all.py matrix     # 24군×OFF/ON, 1/7/30일
python3 scripts/run_all.py long       # 1차 3시드 자연 280일+산후 30일 (seed42는 분할 후 scripts/merge_long42.py)
python3 scripts/run_all.py pp         # 출생 스냅샷 분기 PP_IDLE/EAT/NOFOOD × OFF/ON
python3 scripts/run_all.py verify     # OFF/ON·왕복·복원+1·분기 연속성 검증
python3 scripts/run_all.py report     # 결과 표 생성
python3 scripts/build_evidence.py     # 증거 번들 재생성
```

## 2. 1차 3시드 핵심 결과 (1·7·30일)

### 2.1 임신 기존 4지수 — 24군 전부 동일 (제품 인과 공백 기준선)

| 시점 | stage | health | fatigue | nutrition | stress | 동일 군 수 |
|---|---|---|---|---|---|---|
| 1일 | FirstTrimester | 1 | 0.22199999999999206 | 0.813999999999924 | 0.1 | 24/24 |
| 7일 | FirstTrimester | 1 | 0.6539999999999445 | 0.5979999999994682 | 0.1 | 24/24 |
| 30일 | FirstTrimester | 0.3639700000005408 | 1 | 0 | 0.1 | 24/24 |

- 군(입력) 정의: `IDLE`=무개입, `EAT`=산모 휴대 인벤토리에 PlantFood 120·Water 120·SimpleContainer 120 지급(기존 재고 경로), `SLEEP`=산모 위치에 기존 `FacilityKind::Shelter`(Operational, requiredWork 14, Wood8/Fiber5 충족) 1기 추가, `NOFOOD`=기존 PlantFood 자원 노드 전부 수량 0.
- 모든 개입은 시작 저장 복원 후 **기존 영속 월드 필드(재고·시설·자원 노드)**만 사용했고 Needs/HealthState/PregnancyState/BirthBook/RNG는 직접 쓰지 않았다.
- 시드: 1차 `{42, 77, 874213954}` (seed_tier=primary), 보충 `{17, 76, 27}` (supplemental). 24군 = 6시드×4군.

### 2.2 실제 관측 행동 차이 (제품 결과는 위 표와 같이 불변)

예: **seed 874213954**, 30일 누적(ON 원장):

| 군 | 식사(영수증) | 음수(영수증) | 수면 적용 분 | 보호 수면 분 | 수면 세션 시작/종료 | 노동 상호작용/이동 분 | 긴급 허기 분(≥0.70) | 최대 허기 | 산모 건강단계 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| IDLE | 121 | 138 | 14,219 | 1,604 | 120 / 120 | 1,486 / 12,476 | 3,661 | 0.9035 | Well |
| EAT | 121 | 138 | 13,854 | 5,930 | 118 / 118 | 1,670 / 15,039 | 2,200 | 0.8687 | Well |
| SLEEP | 121 | 139 | 14,050 | 1,144 | 109 / 109 | 2,231 / 14,177 | 2,050 | 0.9172 | Well |
| NOFOOD | 121 | 138 | 14,363 | 721 | 127 / 127 | 1,499 / 11,991 | 4,857 | 0.9363 | Well |

1일 시점 예(seed 874213954): 수면 적용 분 583(IDLE)·559(EAT)·270(SLEEP, 전부 보호)·420(NOFOOD), 식사 4/4/3/3회.

다른 1차 시드 30일 예:
- seed 42: 작업 상호작용 분 1,004(IDLE)·2,189(EAT)·1,317(SLEEP)·1,057(NOFOOD), 긴급 허기 분 6,016·1,200·6,150·6,342, 보호 수면 150·0·1,571·519.
- seed 77: 수면 분 14,122·14,919·14,139·14,150, 긴급 허기 3,801·3,735·5,507·6,898. 산모 건강단계 EAT=Critical(생존, 자연 질병 진행) 등 자연 결과 그대로 기록.
- 전체 72행: `results/pregnancy_matrix_all.csv`. 분 단위 원본: `raw/minute_ledgers/matrix_*.csv.gz`.

## 3. 자연 280일 임신 → 출산 → 산후 30일 + 산후 입력 분기 (1차 3시드)

### 3.1 자연 장기 실행(무개입, IDLE 시작 저장에서 분 단위 446,400분)

| 시드 | 출생 영수증 | 자연 사망(관측) | 최종 생존/전체 | 산모 최종 | 아동 +30일 | 산모 돌봄/수유 영수증(출생 후 30일, 산모) | 전원 수유/거부(출생 후 30일) | 수면 종료 Urgent/Budget/Failure | 실패 계획(수면/화장실 등) |
|---|---|---|---:|---|---|---:|---|---|---|
| 42 | child5, A4, B2, m403680 | 1명(Eunji, day197 illness) | 4/5 | Well | Well | 1,478 / 475 | 618 / 0 | 1,319 / 287 / 0 | Sleep 12, UseToilet 1 |
| 77 | child5, A4, B2, m403680 | 0명 | 5/5 | Well | Well | 775 / 240 | 352 / 0 | 1,434 / 80 / 0 | UseToilet 127 |
| 874213954 | child5, A4, B2, m403680 | 3명(Siwoo day147, Yerin day297, Taeyun day304; 산모 Hayun day229 발병 후 Critical 생존) | 2/5 | Critical | Critical | 3,740 / 936 | 936 / 8 | 884 / 217 / 0 | UseToilet 296 |

- 산후 회복 관찰(`observePostpartumRecovery`): 출생 직후 3/3 `MinimumRecovery`(blocks=1) → +1일 seed42/874 `NeedsSupport`, seed77 `Recovered` → +7일·+30일 3/3 `Recovered`(blocks=0). +1일 NeedsSupport 사유: seed42 긴급 갈증·수면, seed874 긴급 갈증·수면+acute health.
- 출생은 `performBirth`가 실제로 만든 `BirthRecord`만 기록했다. seed 874213954는 아버지(Siwoo)가 day147 사망 후 day281에 출생 영수증이 생성됨(제품 기존 계약 그대로, 하네스가 어떤 결과도 강제하지 않음).

### 3.2 출생 스냅샷 분기 산후 비교 (출생 시점 바이트 동일 시작 저장)

| 시드 | 군 | +1일 phase | +7일 phase | +30일 phase | +1일 산모 건강 | +30일 아동 상태 | 30일 산모 식사 | 30일 수면 분 | 30일 산모 수유 영수증 | 30일 전원 수유/거부 |
|---|---|---|---|---|---|---|---:|---:|---:|---|
| 42 | PP_IDLE | NeedsSupport | Recovered | Recovered | Well | Well | 134 | 10,208 | 475 | 618 / 0 |
| 42 | PP_EAT | Recovered | Recovered | Recovered | Well | Well | 129 | 12,860 | 346 | 458 / 0 |
| 42 | PP_NOFOOD | NeedsSupport | Recovered | Recovered | Well | Well | 132 | 11,153 | 433 | 559 / 0 |
| 77 | PP_IDLE | Recovered | Recovered | Recovered | Well | Well | 106 | 10,448 | 240 | 352 / 0 |
| 874213954 | PP_IDLE | NeedsSupport | Recovered | Recovered | Critical | Critical | 154 | 291 | 936 | 936 / 8 |
| 874213954 | PP_EAT | NeedsSupport | Recovered | Recovered | Critical | Critical | 135 | 6,634 | 529 | 529 / 11 |
| 874213954 | PP_NOFOOD | NeedsSupport | Recovered | Recovered | Critical | Critical | 151 | 256 | 888 | 888 / 9 |

- 산후 개입: `PP_EAT`=출생 스냅샷의 산모 인벤토리에 식량·물·용기 120씩 지급, `PP_NOFOOD`=PlantFood 자원 노드 수량 0. `PP_IDLE`=분기 기준선(연속 장기 실행과 1/7/30일 바이트 동일 확인).
- 77의 PP_EAT/PP_NOFOOD 표는 `results/postpartum_summary.csv`에 그대로 수록(지면상 생략). 전 36행: `results/postpartum_summary.csv`. 분 단위 원본: `raw/minute_ledgers/pp_*.csv.gz`, `raw/minute_ledgers/long_*.csv.gz`.

## 4. 결정론·무영향 검증 (핵심 요구)

| 검증 | 결과 |
|---|---|
| OFF(순수 step 루프) vs ON(공개 관측·수면 진단·콜백 전부) 체크포인트 제품 스냅샷 바이트 SHA-256 동일 | **125 / 125** (임신 72 + 산후 분기 27 + 자연 장기 26) |
| 체크포인트 `encode(decode(bytes))` 재저장 바이트 동일 | **125 / 125** |
| 중도 저장 → 복원 → +1분 실행 vs 연속 실행 +1분 바이트 동일 | **83 / 83** (ON·OFF 체크포인트 양쪽 모두, next1 OFF/ON 동일 포함) |
| 출생 스냅샷 분기 시작 바이트 = 연속 장기 실행 출생 체크포인트 | **3 / 3 시드** |
| 분기 산후 1/7/30일 체크포인트 = 연속 장기 실행 같은 시점 | **3 / 3 시드 × 3 시점 모두 true** |
| 36군 전부 `ok=true` | **36 / 36** |

- 상세: `results/determinism_checks.csv`(체크포인트별 SHA·불리언), `results/determinism_checks.json`.
- 해석: Tier A 공개 관측( `observeResident`, `observeResidentPresentation`, `observePendingContextAction`, `enableSleepDiagnostics`/`observeSleepRuntimeDiagnostic`, `onEvent`, `onCoreContextOutcome`, `captureSnapshot` )은 제품 상태·난수·이벤트·재저장 바이트를 **1비트도 바꾸지 않았다**. ON의 수면 진단 카운터는 제품이 명시한 비저장·비권위 옵트인 필드다.

## 5. 한계 (숨기지 않음)

- **원본 12/28 저장·원 시드 접근 불가:** Library `libfile_1be64830ba6881919e4cd3d4bb6cd312`·F01–F28 ZIP 열람 불가. 원 시드 3개 중 Phase 1에 명시된 것은 `874213954`뿐 → 표준 3시드 `{42,77,874213954}`를 1차, `{17,76,27}`을 보충으로 재구성 실행. 원본과의 바이트 일치·동일 시작 상태 주장 아님. 재구성 시작 저장은 `setupNewGame()` 후 공개 `PregnancyBook::start(4,2,480)`으로 만든 통제 픽스처다.
- **NOFOOD는 절식 보장 아님:** 자연 탐험이 새 PlantFood 노드를 발견해 30일 식사 횟수는 IDLE과 유사했다(원본 표 그대로).
- **분 단위 귀속 한계:** 사후 공개 관측으로는 1분 내 완료되는 `Eat` 목표를 볼 수 없어 식사는 `completed Eat` 영수증 이벤트로만 셌다. 노동 분은 Civilization 컨텍스트 활성 분(이동/상호작용 구분)이며 물리 노동·PAR 에너지가 아니다.
- **장기 실행 분할:** seed 42의 446,400분은 7개 복원 연속 구간으로 실행(각 구간은 직전 종료 스냅샷을 그대로 복원; ON/OFF 동일 구간, 분기 연속성, 복원+1 바이트 동일 83/83으로 동치 확인). seed 77·874213954는 단일 연속 실행.
- **미실행 범위:** 공개 WASM·390×844 Chrome 재실행, 100/365일, 새 holdout 시드, 모든 G4(건강 악화 통제) 매트릭스 군은 이번 Tier A에 포함하지 않았다.
- **참조 계수:** Phase 1 C01–C16은 제품 계수로 채택하지 않았고, 이번 관측에서 어떤 수치 추정에도 쓰지 않았다(입력 unknown 차단).

## 6. 다음 승인 제안

### 6.1 대표 승인 A1–A10 현황·제안 (모두 미승인 유지, 변경 없음)

| # | 항목 | 이번 Tier A 관측 후 제안 |
|---|---|---|
| A1 | 물리량(kJ/mL/수면압) 새 단일 권위 도입 | **보류 유지.** 체중·성분·mL가 unknown이므로 권위 전환 불가. 참조 원장 이상의 도입 근거 없음 |
| A2 | 참조 계수 제품 채택 | **보류 유지.** 제품 계수 채택 없음 |
| A3 | `advancePregnancy` 고정 누적 대체 | **보류 유지.** 24군에서 기존 4지수 궤적 동일(기준선 확보). 대체는 A1/A2의 unknown 해소·계수 승인 후 |
| A4 | L04 태아 상태·출산/손실 결과 연결 | **보류 유지.** 태아 상태 필드·손실 모델 없음. 확률 모델 별도 근거·승인 필요 |
| A5 | L05 산후 회복 기준 전환 | **보류 유지.** 관측만으로 `Recovered`/`NeedsSupport` 전이는 기록됨; 기준 변경은 별도 |
| A6 | L06 수유 비용·milk lot·아동 흡수 | **보류 유지.** Feed 영수증·거부·모체/아동 상태는 관측됨. 물질 이행 모델은 별도 설계·승인 |
| A7 | L02 사회 상태 분리 | **현행 보존** |
| A8 | 저장 변경·새 포맷 | **보류 유지.** Tier A는 저장 1바이트 무변경(125/125 SHA 동일로 확인) |
| A9 | Phase 2-A 그림자 착수 | **Tier A 완료.** Tier B는 아래 최소 범위 별도 승인 요청 |
| A10 | Phase 2-B `Pregnancy.h`·연결 경로 제품 구현 | **미승인 HOLD 유지** |

### 6.2 요청할 다음 최소 범위 (택1, 대표·Dot 판단)

- **옵션 1 (권장): Tier B 최소 옵트인 관측 훅 승인 검토** — `SimulationSleepDiagnostics` 선례와 동일한 “기본 꺼짐·비저장·비권위” 관측만 추가한다. 신규 순수 헤더 1개 + `Simulation.h/.cpp`·`ContextActionRuntime.cpp`의 관측 지점(식사·음수·수면·Feed 완료 시 receipt 1건 기록; 상태·분기·RNG·이벤트 문자열 불변). 목적: Tier A의 사후 관측으로는 불가능한 “그 분의 Eat/Drink/경로 분리”를 정확히 귀속하고, 3시드 1/7/30일·출생/산후 원장을 다시 OFF/ON 바이트 동일로 재검증. `Pregnancy.h`·저장·정책은 여전히 무변경.
- **옵션 2: Tier A로 추가 반복(제품 무변경)** — 새 holdout 시드 사전 등록, G4 건강악화·G7 교차군, 공개 WASM/390×844 Chrome 재현, 100/365일 관측을 같은 하네스로 확장.
- **옵션 3: 현행 HOLD 유지** — 추가 제품 작업 없이 이 증거 기준선만 보존.

## 7. 최종 인수 6항목 (Section 5 형식)

| # | 항목 | 내용 |
|---|---|---|
| 1 | **전체 조건** | L03(선행 P07·P08·P11·L02, 후속 L04·L05·L06)이 실제 섭취·노동·수면·수유 → 산모 부담·회복 → 태아 → 출산 → 산후 → 수유·아동 섭취의 단일 Core 권위 인과, 근거·민감도 계수, v8/v9 저장 호환, 그림자 검증, 3시드 1·7·30일·복원·결정론, 대표 승인 후 구현·정식 인수를 갖추는 것 |
| 2 | **기존 충족** | Phase 1 설계·감사·12/25·12/28 기록 인용, P07/P08/P11/L02·L04·L05·L06 기존 계약·시험 |
| 3 | **이번 Tier A 충족** | ①Phase 1 전문 GitHub 공유(이 패키지·`docs/evidence/l03-phase1-design/`) ②독립 Tier A 하네스(제품 무변경 링크) ③1·7·30일 24군+산후분기9+자연장기3 실행 ④OFF/ON 125/125 SHA 동일·복원+1 83/83·분기 연속 3/3 ⑤실제 섭취·음수·수면·노동·돌봄/수유 영수증·산후/출산 receipt 원본 보존 ⑥관측/불가능 범위 카탈로그 및 `unknown` 표기 |
| 4 | **남은 구현·검증 조건** | Tier B 최소 관측 훅(선택), A1–A8·A10 별도 승인, 물리량 unknown 해소(체중·성분·mL), Phase 2-B 제품 구현, WASM·Chrome·100/365일, Dot 독립 검증·장부 반영 |
| 5 | **정확한 기준 SHA & 근거** | Phase 1 기준 main `bd0728a8abaf8f8f731381e36d10bd69bb06218c`; 증거 시점 main `f4de66d5d1a31148100e1337ecdd1d73de5ccd65` (둘 사이 변경은 `docs/AUTONOMOUS_ARTIFICIAL_LIFE_PROGRESS.md`·`tasks/WORK_STATE.md`뿐 — 제품 소스 동일); 빌드 체크아웃 `cc943e89f80cd0e2c24c6951034c289fb7c4a45f`. 하네스 `l03_tier_a.cpp` SHA-256 `8fd16697…`(전체 `hashes/build_info.txt`), 라이브러리 `liblifelens_core.a` SHA-256 `5626e435…`, `Pregnancy.h` SHA-256 `195b592d…` 무변경. #1179 `8301483993`·`8301554774`. |
| 6 | **전체 인수 후보 여부** | **NO** — Tier A 그림자 관측 증거만 완료. `Pregnancy.h` STRICT HOLD 유지, 전체 L03 인수 아님 |
