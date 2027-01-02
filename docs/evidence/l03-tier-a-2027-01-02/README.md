# L03 Phase 2-A Tier A — 그림자 관측 독립 하네스 증거 패키지 (2027-01-02 KST)

- **승인 근거:** #1179 `8301554774` (2027-01-02 16:13:58 KST, 대표 “그림자 관측 Tier A 승인 (추천)”) · Phase 1 설계 요약 #1179 `8301483993`.
- **범위 준수:** Tier A ONLY. 제품 코드·저장 포맷·정책·계수 **0건 변경**. `Pregnancy.h` **무변경(HOLD 유지)**. 병합/PR Ready/Pages 배포 **없음**. 이 패키지는 `docs/evidence/` 문서·증거만 추가한다.
- **개정 이력:** ① 2027-01-02 17:43 KST 최초 번들 = commit `5a704f25ac1504c2eb40e3ba9a77de813f6d9fa5` (`docs/evidence/` 117파일 추가만). ② **2027-01-02 18:30 KST 재현·정정 부록** = 같은 Draft PR #2061 branch의 후속 commit — `docs/evidence/`만 수정·추가(제품 변경 0 유지). 정정 2건과 보존 요청 이행은 바로 아래 절 및 §8.
- **Phase 1 설계 전문:** 이 폴더의 `L03_UNIFIED_DESIGN_2027-01-02.md` (원본 `/workspace/l03-design/L03_UNIFIED_DESIGN_2027-01-02.md`의 바이트 동일 사본; GitHub `docs/evidence/l03-phase1-design/L03_UNIFIED_DESIGN_2027-01-02.md`에도 동일 사본 게시).
- **하네스:** 이 폴더의 `harness/l03_tier_a.cpp` (원본 `/workspace/l03-tier-a/harness/l03_tier_a.cpp`의 바이트 동일 사본, SHA-256 `8fd16697…`) — 제품 소스 밖 독립 실행 파일. **미변경 `origin/main` LifeLensCore 공개 헤더·정적 라이브러리**에만 링크(GCC 14.2, `-O1 -ffp-contract=off`, C++17). 빌드 정보·소스 해시 `hashes/build_info.txt`, 툴체인 식별 `hashes/toolchain.sha256`, 재현 절차 `REPRODUCE.md`.

## 정정·보존 기록 (2027-01-02 18:30 KST — Dot `8303175036`·Muse `8303451571` 반영)

### A. 정정 2건

1. **산후 거부(rejection) 건수 표 정정 (Muse `8303451571` 미충족 ②):**
   - 최초 보고의 §3.1·§3.2 “전원 수유/거부” 열에서 seed 42·77의 거부를 `0`으로 적었으나, 이는 **산모(actor=4)만의 거부**(`care_reject_mother_events`)를 전원(모든 돌봄자) 거부 자리에 넣은 오기였다. 원자료 `raw/summaries/*.json`의 `all_caregivers.reject_events` 기준으로 **seed 42 = 2, 77 = 4, 874213954 = 8**(자연 장기 30일)이고, 표에 실렸던 42/77의 0은 각각 산모 단독 거부 `0`·`2`였다. 산후 분기 9군의 정확한 값은 §3.2에 전 9행으로 수록했다(예: 42 PP_IDLE 2, 42 PP_EAT 11, 42 PP_NOFOOD 16, 77 PP_IDLE 4, 77 PP_EAT 10, 77 PP_NOFOOD 8, 874 PP_IDLE 8, 874 PP_EAT 11, 874 PP_NOFOOD 9).
   - 추가 정확화: 관측된 거부는 모두 `CoreContextOutcomeCode::ParentingRejected`(`parenting-core-rejected`)이며 **행동별로는 Play(5)·PutToSleep(1)뿐이고 Feed(0) 거부는 12개 실행 전부 0건**이다. 따라서 이 열을 “수유 거부”라고 부르지 않고 **“전원(전원 돌봄자) 돌봄/수유/거부”**와 **“산모(actor=4) 돌봄/수유/거부”**로 분리해 표기한다. 전원 거부는 `all_caregivers.reject_events`(actor 무관), 산모 거부는 `care_reject_mother_events`(actor==4)다. 근거 원본: `raw/summaries/*_ON.json`, `raw/outcomes/*_outcomes.csv.gz`(거부 행 actor·action 포함). 최초 완료 보고 댓글(#1179 `8303043700`)은 수정하지 않고, 정정은 #1179 후속 댓글로 기록한다.
2. **`restore_plus1_from_off_identical` 열 정의·분모 비대칭 명시 (Muse `8303451571` 미충족 ③):**
   - 이 열은 “OFF 체크포인트 바이트를 복원→1분 실행한 스냅샷 SHA == 같은 실행의 ON 연속 `next1_<offset>` SHA”다. 그런데 `scripts/run_all.py` `verify_cell()`은 `next1`이 없는 **종단 42행**에 비교 없이 기본값 `True`를 넣으므로(`else: rp_off = True`) CSV에는 125행 모두 `True`(125/125)로 보인다. **실제 계산된 비교는 비종단 83행의 83/83뿐**이다. 같은 이유로 `next1_off_on_identical`도 실제 비교 83/83 + 무비교 기본값 42행이다. 반면 `restore_plus1_identical`은 종단 42행을 공란으로 둔다. 전체 열 정의·분모는 §4.2에 표로 명시했다. “복원+1 125/125”라는 표현은 쓰지 않는다.

### B. 독립 재현 산출물 보존 (Dot `8303175036`·Muse `8303451571` 미충족 ①)

최초 번들에는 `/workspace` 로컬 경로·SHA만 있고 하네스 C++ 원본·스크립트·픽스처 바이트가 없었던 문제를 이 패키지 안에 다음과 같이 보존해 해소했다. 제품 파일은 수정하지 않았다.

| 보존 항목 | 이 패키지 경로 | 비고 |
|---|---|---|
| 하네스 C++ 전문 | `harness/l03_tier_a.cpp` | `/workspace/l03-tier-a/harness/l03_tier_a.cpp` 바이트 동일(SHA-256 `8fd16697be12565a7791e669334fe74a5aafa820c1d82b5d7fe53ac521f4aa3f`) |
| 실행 스크립트 | `scripts/run_all.py`, `scripts/merge_long42.py`, `scripts/build_evidence.py` | 원본 바이트 동일. 재현 부록 패키저 `scripts/package_repro.py` 추가 |
| 빌드 플래그·라이브러리/툴체인 식별 | `hashes/build_info.txt`, `hashes/toolchain.sha256` | `-O1 -std=c++17 -ffp-contract=off`, `liblifelens_core.a` SHA-256 `5626e435…`, g++-14.2·cmake 3.31.6·make 4.3 및 실제 바이너리/패키지 SHA-256 |
| 재구성 임신 시작 저장 | `fixtures/pregnancy_start/seed_{seed}_start_{GROUP}.bin.gz` | 6시드×4군(24개), 결정론적 gzip. 압축 해제 후 SHA-256이 `hashes/fixtures.sha256`과 일치(`hashes/repro_raw_mapping.sha256`) |
| 산후 분기 입력 스냅샷 | `fixtures/postpartum_start/seed_{seed}_pp_start_{PP_GROUP}.bin.gz` | 1차 3시드×3군(9개). `PP_IDLE`은 연속 장기 실행 출생 체크포인트 `ck_403200.bin`과 바이트 동일. 결정론적 gzip |
| 전원 돌봄자 결과 원본 | `raw/outcomes/*_outcomes.csv.gz` | 산후 분기 9 + 자연 장기 3 (ON) = 12개. §A 정정 수치의 원자료 |
| 해시·매핑 | `hashes/repro_artifacts.sha256`, `hashes/repro_raw_mapping.sha256`, `hashes/evidence_files.sha256` | `sha256sum -c` 가능, `evidence_files.sha256` 재계산 |
| 12/28 원본 Library 저장 대조 | `ORIGINAL_LIBRARY_SAVE_COMPARISON.md` | 원본 접근 불가·공개 API 재구성·바이트 동일 아님 명시 |
| 재현 절차 | `REPRODUCE.md` | 빌드·픽스처 해제·전 스테이지·스모크 검증 명령 |

## 0. 결론 먼저

1. **결정론·무영향 100% 통과:** 36개 실행군(임신 기질 24 + 산후 분기 9 + 자연 장기 3)에서 **Shadow Observation OFF(순수 `step()` 루프) vs ON(수면 진단·이벤트 콜백·분 단위 공개 관측 전부 켬)** 의 제품 스냅샷·재저장 바이트가 **125/125 체크포인트에서 SHA-256까지 100% 동일**했다. 체크포인트 재저장 왕복 바이트 동일 **125/125**, 저장→복원→+1분 바이트 동일은 **비종단 83개 체크포인트에서 83/83**(ON 체크포인트 복원 83/83, OFF 체크포인트 복원 83/83, 연속 next1 ON/OFF 상호 동일 83/83 — 종단 42개는 next1 미생성으로 공란/무비교 기본값, §4.2). 출생 스냅샷에서 분기한 산후 시작 바이트 = 연속 장기 실행의 출생 체크포인트, 산후 1/7/30일 체크포인트 = 연속 장기 실행 같은 시점과 **3/3 시드 바이트 동일**.
2. **기존 인과 공백 기준선 재현:** 재구성한 동일 임신 시작 저장에서 6시드×4군=24군 전부, 1일·7일·30일 임신 기존 4지수 궤적이 **완전히 동일**했다(각 시점 24군 모두 단일 튜플).
   - 1일: `stage=FirstTrimester, health=1, fatigue=0.22199999999999206, nutrition=0.813999999999924, stress=0.1`
   - 7일: `stage=FirstTrimester, health=1, fatigue=0.6539999999999445, nutrition=0.5979999999994682, stress=0.1`
   - 30일: `stage=FirstTrimester, health=0.3639700000005408, fatigue=1, nutrition=0, stress=0.1` (Phase 1이 기록한 `0.363970000000541`과 동일한 IEEE-754 double)
   - **그와 동시에 실제 관측 행동은 군별로 뚜렷이 달랐다**(아래 §2 예: seed 874213954 30일 긴급 허기 분 3661 (IDLE) vs 2200 (EAT) vs 2050 (SLEEP) vs 4857 (NOFOOD), 작업 상호작용 분 1486/1670/2231/1499, 보호 수면 분 1604/5930/1144/721).
3. **자연 출산·산후·수유 영수증 확보:** 1차 3시드(42·77·874213954)에서 재구성 임신을 **분 단위로 280일 자연 진행**시켜 3/3 시드 모두 minute 403680에 실제 `performBirth` 출산 영수증(childId 5, parentA 4, parentB 2)을 얻었다. 누구의 생존·출산·사망도 강제하지 않았다: 자연 사망이 seed 42에서 1명, seed 874213954에서 3명 발생했고(874213954는 출산 전 아버지 사망 후 출산, 산모는 Critical 생존) seed 77은 사망 0명이었다. 산후 30일 동안 관측된 돌봄/수유 영수증과 거부 사건(`ParentingRejected` — 전부 Play/PutToSleep 거부, Feed 거부 0건), `observePostpartumRecovery` 단계 전이를 원본 그대로 보존했다(예: seed 874213954 PP_IDLE 30일 누적 전원 돌봄/수유/거부 3,740 / 936 / 8, 산모 동일 3,740 / 936 / 8, 아동 30일 상태 Critical).
4. **관측 불가 물리량은 전부 `unknown`:** 모든 분 단위 원본 행과 요약에 `body_weight_g, food_mass_g, water_ml, energy_intake_kJ, energy_expenditure_kJ, nutrient_composition, milk_volume_mL, fetal_state` = `unknown`을 명시했다. g/mL/kJ·체중·영양 성분 환산·추정·참조계수 적용 **0건**(상세 `OBSERVABLE_SCOPE.md`).
5. **한계(정직):** 12/28 원본 Library 저장·원 시드 목록은 이 환경에서 열람 불가 → 공개 API로 재구성했고(Phase 1이 명시한 seed 874213954 + 표준 3시드 {42,77,874213954}, 보충 {17,76,27}), 원본 저장과의 바이트 동일성은 주장하지 않는다(`ORIGINAL_LIBRARY_SAVE_COMPARISON.md`). Native만 실행(WASM/Chrome 미실행). 전체 L03 인수 아님.

## 1. 산출물 위치

| 항목 | 위치 |
|---|---|
| Phase 1 설계 전문 | `L03_UNIFIED_DESIGN_2027-01-02.md` (= `/workspace/l03-design/L03_UNIFIED_DESIGN_2027-01-02.md`) |
| 하네스(저장소 보존) | `harness/l03_tier_a.cpp` (= `/workspace/l03-tier-a/harness/l03_tier_a.cpp`, SHA-256 `8fd16697…`), 빌드 정보 `hashes/build_info.txt`, 툴체인 `hashes/toolchain.sha256` |
| 실행 스크립트(저장소 보존) | `scripts/run_all.py`(`5ae2b215…`), `scripts/merge_long42.py`(`c1851397…`), `scripts/build_evidence.py`(`52edeec3…`) + 부록 패키저 `scripts/package_repro.py` |
| 재현 절차·명령 | `REPRODUCE.md` |
| 재구성 시작 저장·산후 분기 입력 | `fixtures/pregnancy_start/*.bin.gz`(24), `fixtures/postpartum_start/*.bin.gz`(9), 매핑 `hashes/repro_raw_mapping.sha256` |
| 전원 돌봄자 결과 원본 | `raw/outcomes/*_outcomes.csv.gz`(12 = 산후 분기 9 + 자연 장기 3, ON) |
| 12/28 원본 저장 대조 | `ORIGINAL_LIBRARY_SAVE_COMPARISON.md` |
| 관측 가능/불가능 범위 | `OBSERVABLE_SCOPE.md` |
| 임신 기질 1·7·30일 표 | `results/pregnancy_matrix_all.csv` (72행 = 24군×3시점) |
| 산후/장기 표 | `results/postpartum_summary.csv` (36행) |
| 결정론 검증 | `results/determinism_checks.csv`, `results/determinism_checks.json` (36군·125 체크포인트) |
| 체크포인트 SHA 전체 | `raw/checkpoints_all.csv` (ON/OFF 전부) |
| 실행별 요약 원본 | `raw/summaries/*.json` (ON/OFF 전부) |
| 분 단위 원본 원장 | `raw/minute_ledgers/*.csv.gz` (1차 3시드×4군 + 산후 분기 9 + 장기 3) + `hashes/raw_ledgers.sha256` (보충 시드 원본 경로·해시 포함, 로컬 `/workspace/l03-tier-a/work/...`) |
| 시작 저장·해시 | `hashes/fixtures.sha256`, `raw/fixture_*_meta.txt` |
| 빌드/소스 해시 | `hashes/build_info.txt`, `hashes/toolchain.sha256`, `hashes/repro_artifacts.sha256` |

### 재현 명령 (요약 — 전체 절차·검증은 `REPRODUCE.md`)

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
python3 scripts/package_repro.py      # 재현 부록(gz 픽스처·아웃컴·매니페스트) 재생성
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

| 시드 | 출생 영수증 | 자연 사망(관측) | 최종 생존/전체 | 산모 최종 | 아동 +30일 | 산모 돌봄/수유/거부(출생 후 30일) | 전원 돌봄/수유/거부(출생 후 30일) | 수면 종료 Urgent/Budget/Failure | 실패 계획(수면/화장실 등) |
|---|---|---|---|---|---:|---|---|---:|---|
| 42 | child5, A4, B2, m403680 | 1명(Eunji, day197 illness) | 4/5 | Well | Well | 1,478 / 475 / 0 | 2,900 / 618 / **2** | 1,319 / 287 / 0 | Sleep 12, UseToilet 1 |
| 77 | child5, A4, B2, m403680 | 0명 | 5/5 | Well | Well | 775 / 240 / 2 | 1,631 / 352 / **4** | 1,434 / 80 / 0 | UseToilet 127 |
| 874213954 | child5, A4, B2, m403680 | 3명(Siwoo day147, Yerin day297, Taeyun day304; 산모 Hayun day229 발병 후 Critical 생존) | 2/5 | Critical | Critical | 3,740 / 936 / 8 | 3,740 / 936 / 8 | 884 / 217 / 0 | UseToilet 296 |

- **정정(2027-01-02 18:30 KST):** 위 “전원 돌봄/수유/거부”의 거부는 `raw/summaries/natural_long_<seed>_IDLE_ON.json`의 `all_caregivers.reject_events`이고, “산모 돌봄/수유/거부”는 `lanes.care_mother_events / feed_mother_events / care_reject_mother_events`다. 최초 보고에서 전원 거부 자리에 산모 거부(42=0, 77=2)를 잘못 적었던 것을 원자료 기준(42=**2**, 77=**4**, 874=8)으로 정정했다.
- **거부의 정확한 의미:** 전원 거부 2 / 4 / 8건은 전부 `ParentingRejected`(`parenting-core-rejected`)이며 행동별로는 Play(5) 2 / 4 / 8건, PutToSleep(1) 0건, **Feed(0) 0건**이다(seed 42는 actor 2가 2건, seed 77은 actor 2가 2건·actor 4가 2건, 874는 actor 4가 8건). 원자료 `raw/outcomes/*_outcomes.csv.gz`의 `code,parenting_action,actor` 열로 재계산 가능하다.
- 산후 회복 관찰(`observePostpartumRecovery`): 출생 직후 3/3 `MinimumRecovery`(blocks=1) → +1일 seed42/874 `NeedsSupport`, seed77 `Recovered` → +7일·+30일 3/3 `Recovered`(blocks=0). +1일 NeedsSupport 사유: seed42 긴급 갈증·수면, seed874 긴급 갈증·수면+acute health.
- 출생은 `performBirth`가 실제로 만든 `BirthRecord`만 기록했다. seed 874213954는 아버지(Siwoo)가 day147 사망 후 day281에 출생 영수증이 생성됨(제품 기존 계약 그대로, 하네스가 어떤 결과도 강제하지 않음).

### 3.2 출생 스냅샷 분기 산후 비교 (출생 시점 바이트 동일 시작 저장, 전 9군)

| 시드 | 군 | +1일 phase | +7일 phase | +30일 phase | +1일 산모 건강 | +30일 아동 상태 | 30일 산모 식사 | 30일 수면 분 | 30일 산모 돌봄/수유/거부 | 30일 전원 돌봄/수유/거부 |
|---|---|---|---|---|---|---|---:|---:|---|---|
| 42 | PP_IDLE | NeedsSupport | Recovered | Recovered | Well | Well | 134 | 10,208 | 1,478 / 475 / 0 | 2,900 / 618 / **2** |
| 42 | PP_EAT | Recovered | Recovered | Recovered | Well | Well | 129 | 12,860 | 1,064 / 346 / 7 | 2,007 / 458 / **11** |
| 42 | PP_NOFOOD | NeedsSupport | Recovered | Recovered | Well | Well | 132 | 11,153 | 1,352 / 433 / 2 | 2,643 / 559 / **16** |
| 77 | PP_IDLE | Recovered | Recovered | Recovered | Well | Well | 106 | 10,448 | 775 / 240 / 2 | 1,631 / 352 / **4** |
| 77 | PP_EAT | NeedsSupport | Recovered | Recovered | Well | Well | 103 | 11,998 | 529 / 184 / 1 | 1,214 / 288 / **10** |
| 77 | PP_NOFOOD | Recovered | Recovered | Recovered | Well | Well | 104 | 10,631 | 646 / 214 / 2 | 1,580 / 352 / **8** |
| 874213954 | PP_IDLE | NeedsSupport | Recovered | Recovered | Critical | Critical | 154 | 291 | 3,740 / 936 / 8 | 3,740 / 936 / 8 |
| 874213954 | PP_EAT | NeedsSupport | Recovered | Recovered | Critical | Critical | 135 | 6,634 | 2,143 / 529 / 11 | 2,143 / 529 / 11 |
| 874213954 | PP_NOFOOD | NeedsSupport | Recovered | Recovered | Critical | Critical | 151 | 256 | 3,589 / 888 / 9 | 3,589 / 888 / 9 |

- **정정(2027-01-02 18:30 KST):** 최초 표는 77 PP_EAT·PP_NOFOOD 두 행을 생략했고, “30일 전원 수유/거부”의 거부로 산모 거부를 적어 42 PP_IDLE/PP_EAT/PP_NOFOOD·77 PP_IDLE을 0으로 잘못 표기했다. 원자료 기준 정확한 전원 거부는 **2 / 11 / 16 / 4**(Muse `8303451571`이 지적한 2/11/16/4와 일치)이며, 위 표에 9군 전부를 실었다. “산모 돌봄/수유/거부”와 “전원 돌봄/수유/거부”의 거부는 각각 `care_reject_mother_events`(actor==4), `all_caregivers.reject_events`(actor 무관)다.
- 전원 거부 9군의 행동 구성(원자료 `raw/outcomes/`): 42 PP_IDLE Play 2(actor 2) / PP_EAT Play 11(actor 4: 7, actor 2: 4) / PP_NOFOOD Play 6 + PutToSleep 10(actor 2: 14, actor 4: 2); 77 PP_IDLE Play 4(actor 2: 2, actor 4: 2) / PP_EAT Play 4 + PutToSleep 6(actor 4: 1, 그 외: 9) / PP_NOFOOD Play 8(actor 4: 2, 그 외: 6); 874 PP_IDLE Play 8 / PP_EAT Play 5 + PutToSleep 6 / PP_NOFOOD Play 9(전부 actor 4). **Feed 거부는 전 9군 0건.**
- 산후 개입: `PP_EAT`=출생 스냅샷의 산모 인벤토리에 식량·물·용기 120씩 지급, `PP_NOFOOD`=PlantFood 자원 노드 수량 0. `PP_IDLE`=분기 기준선(연속 장기 실행과 1/7/30일 바이트 동일 확인).
- 전 36행(분기 27 + 장기 9): `results/postpartum_summary.csv`. 분 단위 원본: `raw/minute_ledgers/pp_*.csv.gz`, `raw/minute_ledgers/long_*.csv.gz`.

## 4. 결정론·무영향 검증 (핵심 요구)

### 4.1 결과 요약

| 검증 | 실제 비교 수 | 결과 |
|---|---:|---|
| OFF(순수 step 루프) vs ON(공개 관측·수면 진단·콜백 전부) 체크포인트 제품 스냅샷 바이트 SHA-256 동일 | 125 (임신 72 + 산후 분기 27 + 자연 장기 26) | **125 / 125** |
| 체크포인트 `encode(decode(bytes))` 재저장 바이트 동일 | 125 | **125 / 125** |
| ON 체크포인트 저장 → 복원 → +1분 vs 같은 실행 연속 +1분(next1) 바이트 동일 (`restore_plus1_identical`) | **83** (비종단) | **83 / 83**, 종단 42행 공란 |
| OFF 체크포인트 저장 → 복원 → +1분 vs ON 연속 +1분(next1) 바이트 동일 (`restore_plus1_from_off_identical`) | **83** (비종단) | **83 / 83** — CSV의 125/125는 42행 무비교 기본값 포함(§4.2) |
| 연속 next1 ON vs OFF 바이트 동일 (`next1_off_on_identical`) | **83** (비종단) | **83 / 83** — CSV의 125/125는 42행 무비교 기본값 포함(§4.2) |
| 출생 스냅샷 분기 시작 바이트 = 연속 장기 실행 출생 체크포인트 | 3 시드 | **3 / 3** |
| 분기 산후 1/7/30일 체크포인트 = 연속 장기 실행 같은 시점 | 3 시드 × 3 시점 | **9 / 9 true** |
| 36군 전부 `ok=true` | 36군 | **36 / 36** |

- 상세: `results/determinism_checks.csv`(체크포인트별 SHA·불리언), `results/determinism_checks.json`.
- 해석: Tier A 공개 관측( `observeResident`, `observeResidentPresentation`, `observePendingContextAction`, `enableSleepDiagnostics`/`observeSleepRuntimeDiagnostic`, `onEvent`, `onCoreContextOutcome`, `captureSnapshot` )은 제품 상태·난수·이벤트·재저장 바이트를 **1비트도 바꾸지 않았다**. ON의 수면 진단 카운터는 제품이 명시한 비저장·비권위 옵트인 필드다.

### 4.2 `determinism_checks.csv` 열 정의와 분모 비대칭 (정정)

`results/determinism_checks.csv`는 `scripts/run_all.py`의 `verify_cell()`이 만든 **125행**(임신 72 = 24군×3오프셋, 산후 분기 27 = 9군×3, 자연 장기 26 = 3시드)이다. 런 종료 지점(또는 seed 42 분할 구간 종료 지점)은 `i==ck+1` 분이 없어 `next1_*` 스냅샷이 생성되지 않는다. 이런 **종단 42행**은 `restore_plus1_identical`·`verify_sha`·`next1_sha`가 빈 값/`null`이다.

종단 42행 구성: 임신 24군의 43200 오프셋 24 + 산후 분기 9군의 43200 오프셋 9 + 자연 장기 seed42 분할 구간 종료 7(100000·200000·250000·300000·350000·403200·446400) + seed77·874213954의 446400 오프셋 2 = **42**.

| CSV 열 | 코드상 비교 정의 (`run_all.py` `verify_cell()`) | 실제 비교 분모 | 실제 결과 | CSV 값과 주의점 |
|---|---|---|---:|---|
| `off_on_byte_identical` | 같은 (family, seed, group, offset)의 ON `ck_*.bin` SHA-256 == OFF `ck_*.bin` SHA-256 | 125 | 125/125 | 125행 모두 `True` — 그대로 유효 |
| `resave_roundtrip_identical` | ON `ck_*.bin` 바이트 `encode(decode(bytes))` == 원본 바이트 (`l03_tier_a digest`) | 125 | 125/125 | 125행 모두 `True` — 그대로 유효 |
| `restore_plus1_identical` | ON `ck_*.bin` 복원→1분 step→encode SHA == 같은 ON 연속 실행의 `next1_<offset>` SHA (`verify_sha == next1_sha`) | **83** | **83/83** | `True` 83행, 종단 42행 공란 |
| `restore_plus1_from_off_identical` | OFF `ck_*.bin` 복원→1분 step→encode SHA == 같은 ON 연속 실행의 `next1_<offset>` SHA | **83** | **83/83** | **비대칭 정정:** `next1`이 없는 42행에 비교 없이 `rp_off = True`를 넣는다(`run_all.py` `else: rp_off = True`). 따라서 CSV는 125행 전부 `True`(125/125)지만 **실제로 계산된 비교는 83건(83/83)뿐**이고 42건은 무비교 기본값이다. |
| `next1_off_on_identical` | ON 연속 `next1_<offset>` SHA == OFF 연속 `next1_<offset>` SHA | **83** | **83/83** | 위와 같은 코드 경로의 기본값으로 종단 42행이 무비교 `True` — CSV 125/125 중 실제 비교 83건 |
| `ok` (셀 단위) | 위 검사들 + 시작 SHA 동일 | 36군 | 36/36 | — |

- `results/summary_summary.json`의 `restore_plus1_checked=83`, `restore_plus1_identical=83`은 위 실제 분모(83)와 일치한다. 이 파일에는 `restore_plus1_from_off_identical`·`next1_off_on_identical` 집계 필드는 없다.
- `restore_plus1_from_off_identical`의 개별 OFF 복원 SHA는 CSV·JSON에 저장되지 않고 불리언만 저장된다(OFF 체크포인트는 OFF 실행 중에만 생성). 다만 같은 행에서 `off_sha == on_sha`(125/125)가 확인되어 OFF 체크포인트 바이트가 ON과 동일하므로, ON `ck_*.bin`으로 같은 복원+1 검증을 재실행하면 동일 결과를 얻는다.
- 체크포인트 `ck_*.bin` 125개의 바이트 자체는 저장소에 넣지 않았다(수백 MB 규모). 각 체크포인트 SHA-256·바이트 수는 `raw/checkpoints_all.csv`에 보존했고, 시작·산후 분기 픽스처 `fixtures/`와 하네스 `harness/l03_tier_a.cpp`로 동일 바이트를 재생성할 수 있다(`REPRODUCE.md`, 2027-01-02 재현 스모크 확인은 §8).
- **표현 원칙:** 이 열들을 근거로 “복원+1 125/125”라고 쓰지 않는다. 정확한 표현은 “비종단 83개 체크포인트에서 ON 복원+1 83/83, OFF 복원+1 83/83, 연속 next1 ON/OFF 동일 83/83”이다.

## 5. 한계 (숨기지 않음)

- **원본 12/28 저장·원 시드 접근 불가(원본 대조):** 상세는 `ORIGINAL_LIBRARY_SAVE_COMPARISON.md`. 요약: 12/28 실증의 Library 원본 저장 `libfile_1be64830ba6881919e4cd3d4bb6cd312`(및 K10 카드 ZIP `libfile_7350301d1ab4819187b658fa841b0cec`)은 저장소 트리에 없고 이 작업 환경에서 열람·재사용할 수 없었다. 따라서 Tier A 시작 저장은 원본 복원이 아니라 공개 API `setupNewGame()` + `PregnancyBook::start(4,2,480)`으로 새로 만든 **재구성 픽스처**이며, **원본 저장과 바이트 동일하지 않다**(원본 바이트 자체가 없어 바이트 비교도 불가). 원 시드 목록도 확인 불가 → Phase 1에 명시된 `874213954` + 표준 3시드 `{42,77,874213954}`를 1차, `{17,76,27}`을 보충으로 실행. 12/28 기록과 일치하는 것은 seed 874213954의 30일 임신 4지수 double(`0.3639700000005408` vs 기록 `0.363970000000541`) 등 산술 결과뿐이며, 원본 저장 재사용의 증명이 아니다.
- **NOFOOD는 절식 보장 아님:** 자연 탐험이 새 PlantFood 노드를 발견해 30일 식사 횟수는 IDLE과 유사했다(원본 표 그대로).
- **분 단위 귀속 한계:** 사후 공개 관측으로는 1분 내 완료되는 `Eat` 목표를 볼 수 없어 식사는 `completed Eat` 영수증 이벤트로만 셌다. 노동 분은 Civilization 컨텍스트 활성 분(이동/상호작용 구분)이며 물리 노동·PAR 에너지가 아니다.
- **장기 실행 분할:** seed 42의 446,400분은 7개 복원 연속 구간으로 실행(각 구간은 직전 종료 스냅샷을 그대로 복원; ON/OFF 동일 구간, 분기 연속성, 비종단 복원+1 바이트 동일 83/83으로 동치 확인). seed 77·874213954는 단일 연속 실행.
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
| 3 | **이번 Tier A 충족** | ①Phase 1 전문 GitHub 공유(이 패키지·`docs/evidence/l03-phase1-design/`) ②독립 Tier A 하네스(제품 무변경 링크) ③1·7·30일 24군+산후분기9+자연장기3 실행 ④OFF/ON 125/125 SHA 동일·왕복 125/125·비종단 복원+1 83/83(ON 복원 83/83·OFF 복원 83/83·next1 ON/OFF 83/83)·분기 연속 9/9 ⑤실제 섭취·음수·수면·노동·돌봄/수유 영수증·산후/출산 receipt 원본 보존 + 재현 부록(하네스 C++·스크립트·픽스처·아웃컴) ⑥관측/불가능 범위 카탈로그 및 `unknown` 표기 |
| 4 | **남은 구현·검증 조건** | Tier B 최소 관측 훅(선택), A1–A8·A10 별도 승인, 물리량 unknown 해소(체중·성분·mL), Phase 2-B 제품 구현, WASM·Chrome·100/365일, Dot 독립 검증·장부 반영 |
| 5 | **정확한 기준 SHA & 근거** | Phase 1 기준 main `bd0728a8abaf8f8f731381e36d10bd69bb06218c`; 증거 시점 main `f4de66d5d1a31148100e1337ecdd1d73de5ccd65` (둘 사이 변경은 `docs/AUTONOMOUS_ARTIFICIAL_LIFE_PROGRESS.md`·`tasks/WORK_STATE.md`뿐 — 제품 소스 동일); 빌드 체크아웃 `cc943e89f80cd0e2c24c6951034c289fb7c4a45f`; 최초 번들 commit `5a704f25ac1504c2eb40e3ba9a77de813f6d9fa5` + 같은 branch의 재현·정정 부록 commit(본 개정). 하네스 `l03_tier_a.cpp` SHA-256 `8fd16697…`(전체 `hashes/build_info.txt`), 라이브러리 `liblifelens_core.a` SHA-256 `5626e435…`, `Pregnancy.h` SHA-256 `195b592d…` 무변경. #1179 `8301483993`·`8301554774`. |
| 6 | **전체 인수 후보 여부** | **NO** — Tier A 그림자 관측 증거만 완료. `Pregnancy.h` STRICT HOLD 유지, 전체 L03 인수 아님 |

## 8. 재현 부록 (2027-01-02 18:30 KST 추가)

- **하네스 소스:** `harness/l03_tier_a.cpp` — `/workspace/l03-tier-a/harness/l03_tier_a.cpp`와 바이트 동일(SHA-256 `8fd16697be12565a7791e669334fe74a5aafa820c1d82b5d7fe53ac521f4aa3f`). 같은 툴체인(g++-14.2)과 플래그 `-std=c++17 -O1 -ffp-contract=off`로 `liblifelens_core.a`(`5626e435…`)에 링크해 재컴파일한 바이너리 SHA-256이 원본 바이너리 `5bec46bf11467b48813f6b50e681d8aefa37c037c4ff5170585f4427300f24a8`과 **일치함을 2027-01-02 확인**했다.
- **실행 스크립트:** `scripts/run_all.py`(SHA-256 `5ae2b215…`), `scripts/merge_long42.py`(`c1851397…`), `scripts/build_evidence.py`(`52edeec3…`) 원본 바이트 동일. 재현 부록 생성용 `scripts/package_repro.py`(신규)가 픽스처 `gz`·아웃컴 `gz`·매니페스트를 만든다.
- **픽스처:** `fixtures/pregnancy_start/seed_{s}_start_{G}.bin.gz`(6시드×4군=24, `start_IDLE.bin`은 `base_start.bin`과 바이트 동일해 1회만 보관) + `fixtures/postpartum_start/seed_{s}_pp_start_{G}.bin.gz`(1차 3시드×3군=9, `PP_IDLE`은 연속 장기 실행 출생 체크포인트 `ck_403200.bin`과 바이트 동일). 결정론적 gzip(`mtime=0`, level 9, 파일명 미저장), 압축 해제 후 SHA-256은 `hashes/fixtures.sha256`·`hashes/repro_raw_mapping.sha256`과 대조 가능. 전체 33개 gz ≈ 3.7 MB.
- **전원 돌봄자 아웃컴 원본:** `raw/outcomes/*_outcomes.csv.gz`(12개 ≈ 97 KB gz) — `code,parenting_action,actor`로 §A/§3의 거부 수치를 그대로 재계수할 수 있다.
- **재현 스모크(2027-01-02 18:20~18:35 KST, 보존 픽스처 gz 해제본 + 재컴파일 바이너리):** ① seed 42 `start_IDLE` 43,200분 ON 실행 → 체크포인트 `ck_1440`·`ck_10080`·`ck_43200` SHA-256 **3/3 일치**, ② seed 42 `pp_start_PP_IDLE` 1,440분 ON → `ck_1440` SHA 일치, ③ seed 874213954 `pp_start_PP_EAT` 1,440분 ON → `ck_1440` SHA 일치. 명령 전문은 `REPRODUCE.md`.
- **해시 재계산:** `hashes/evidence_files.sha256`은 이 개정 번들의 모든 파일(자기 자신 제외, 170개)을 덮도록 재계산했다. 무결성은 번들 루트에서 `sha256sum -c hashes/evidence_files.sha256`.
