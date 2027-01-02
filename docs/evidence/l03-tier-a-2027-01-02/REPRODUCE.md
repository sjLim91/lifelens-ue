# L03 Phase 2-A Tier A — 독립 재현 절차 (REPRODUCE.md, 2027-01-02 18:30 KST)

이 문서는 `docs/evidence/l03-tier-a-2027-01-02/` 번들 **만으로** Tier A 그림자 관측 증거를 다시 실행·대조하기 위한 정확한 절차다. 제품 코드·저장·정책·`Pregnancy.h`는 바꾸지 않는다.

- **기준 커밋:** 제품 소스 체크아웃 `cc943e89f80cd0e2c24c6951034c289fb7c4a45f` (Phase 1 기준 main `bd0728a8…`, 증거 시점 main `f4de66d5…`와 제품 소스 동일 — 차이는 `docs/AUTONOMOUS_ARTIFICIAL_LIFE_PROGRESS.md`·`tasks/WORK_STATE.md` 문서 2개뿐). 증거 번들은 같은 branch의 commit `5a704f25ac1504c2eb40e3ba9a77de813f6d9fa5`(최초 117파일) + 재현·정정 부록 commit.
- **실행 범위:** Native Linux x86_64만. 공개 WASM·390×844 Chrome, 100/365일, 새 holdout 시드, G4/G7 매트릭스는 이 번들에 없다(미실행).
- **원본 12/28 Library 저장 대조:** `ORIGINAL_LIBRARY_SAVE_COMPARISON.md` — 원본 저장은 이 환경에서 접근 불가이며 Tier A 시작 저장은 공개 API로 **재구성**한 것이지 원본과 바이트 동일하지 않다.

## 0. 필요한 것

| 항목 | 값 / 위치 |
|---|---|
| 제품 체크아웃 | `sjLim91/lifelens-ue` @ `cc943e89f80cd0e2c24c6951034c289fb7c4a45f` (제품 파일은 `bd0728a8…`과 동일) |
| 컴파일러 | g++-14 (Ubuntu 14.2.0-4ubuntu2~24.04.2), 원본 환경은 `/workspace/.tools/k02toolchain/bin/g++` 래퍼. 파일 SHA-256은 `hashes/toolchain.sha256` |
| 빌드 도구 | cmake 3.31.6, GNU Make 4.3 (`hashes/toolchain.sha256`) |
| 파이썬 | python3 (표준 라이브러리만 사용) |
| 이 번들 | `docs/evidence/l03-tier-a-2027-01-02/` (하네스 원문 `harness/l03_tier_a.cpp`, 스크립트 `scripts/`, 픽스처 `fixtures/`, 아웃컴 `raw/outcomes/`, 매니페스트 `hashes/`) |

**스크립트의 경로 가정:** `scripts/run_all.py`·`scripts/merge_long42.py`·`scripts/build_evidence.py`는 원본 실행 환경 경로 `/workspace/l03-tier-a`를 하드코딩한다(`ROOT=/workspace/l03-tier-a`, `build/l03_tier_a`, `work/...`, `evidence/...`, `scripts/build_evidence.py`는 설계 원문을 `../l03-design/L03_UNIFIED_DESIGN_2027-01-02.md`에서 복사). 아래는 그 레이아웃을 그대로 재현하는 것을 가정한다. 다른 위치에서 돌리려면 각 스크립트 머리의 `ROOT`/경로 상수만 바꾸면 된다(스크립트 해시는 달라짐).

```sh
# 재현 작업 공간 예시
export WS=/workspace/l03-tier-a
mkdir -p $WS/build $WS/work $WS/l03-design
git clone https://github.com/sjLim91/lifelens-ue.git $WS/repo
git -C $WS/repo checkout cc943e89f80cd0e2c24c6951034c289fb7c4a45f
BUNDLE=<이 번들이 체크아웃된 경로>/docs/evidence/l03-tier-a-2027-01-02
cp -a $BUNDLE/harness $WS/harness
cp -a $BUNDLE/scripts $WS/scripts
cp -a $BUNDLE/fixtures $WS/fixtures_from_bundle
cp -a $BUNDLE/raw/outcomes $WS/outcomes_from_bundle
cp $BUNDLE/L03_UNIFIED_DESIGN_2027-01-02.md $WS/l03-design/
# 선택: 원본 툴체인 래퍼가 있으면 PATH 대신 그대로 사용. 없으면 시스템 g++-14를 쓴다.
#   원본 래퍼 예: /workspace/.tools/k02toolchain/bin/g++ -> root/usr/bin/g++-14 (--sysroot)
```

## 1. Core 정적 라이브러리 빌드 (제품 무변경)

```sh
cd $WS/build
CXX=${CXX:-/workspace/.tools/k02toolchain/bin/g++}
cmake -DCMAKE_BUILD_TYPE=Release \
  -DCMAKE_CXX_COMPILER=$CXX \
  -DCMAKE_CXX_FLAGS_RELEASE="-O1" \
  ../repo/Source/LifeLensCore
make -j1 lifelens_core
```

- 실제 컴파일 플래그(`build/CMakeFiles/lifelens_core.dir/flags.make`): `-O1 -std=c++17 -ffp-contract=off` (NDEBUG 미정의).
- 산출물: `$WS/build/liblifelens_core.a`, 기대 SHA-256 `5626e43503607288ce4666e08bac575730c49af6718717fa1f59ff561b9553cb` (원본 실행 환경 기준, `hashes/build_info.txt`).
- 참고: 이 환경에서 원본은 병렬 빌드가 메모리 부족으로 종료되어 `make -j1`로 빌드했다.

## 2. 하네스 빌드

```sh
cd $WS/build
$CXX -std=c++17 -O1 -ffp-contract=off \
  -I $WS/repo/Source/LifeLensCore/include \
  $WS/harness/l03_tier_a.cpp liblifelens_core.a -o l03_tier_a
sha256sum l03_tier_a
```

- 소스: `harness/l03_tier_a.cpp` SHA-256 `8fd16697be12565a7791e669334fe74a5aafa820c1d82b5d7fe53ac521f4aa3f` (= `/workspace/l03-tier-a/harness/l03_tier_a.cpp`와 바이트 동일).
- 기대 바이너리 SHA-256: `5bec46bf11467b48813f6b50e681d8aefa37c037c4ff5170585f4427300f24a8`. **2027-01-02 18:20 KST에 보존 소스 + 위 플래그 + `liblifelens_core.a`로 재컴파일해 이 해시와 일치함을 확인했다.**

## 3. 보존 픽스처 해제 (또는 하네스로 재생성)

보존 픽스처는 결정론적 gzip(`mtime=0`, level 9, 파일명 미저장)이다. `hashes/repro_raw_mapping.sha256`이 `gz ↔ raw 경로·raw SHA-256·바이트 수` 매핑을 담는다. 압축 해제 후 SHA-256은 `hashes/fixtures.sha256`과 대조된다.

```sh
cd $WS
mkdir -p work/fixtures/{42,77,874213954,17,76,27}
# 시작 임신 저장 6시드 × 4군
for s in 42 77 874213954 17 76 27; do for g in IDLE EAT SLEEP NOFOOD; do
  gzip -dc $BUNDLE/fixtures/pregnancy_start/seed_${s}_start_${g}.bin.gz > work/fixtures/$s/start_${g}.bin
done; done
# 산후 분기 입력 1차 3시드 × 3군
for s in 42 77 874213954; do for g in PP_IDLE PP_EAT PP_NOFOOD; do
  gzip -dc $BUNDLE/fixtures/postpartum_start/seed_${s}_pp_start_${g}.bin.gz > work/fixtures/$s/pp_start_${g}.bin
done; done
# 무결성 대조(예): raw sha가 fixtures.sha256의 같은 줄과 같은지
sha256sum work/fixtures/42/start_IDLE.bin   # 기대 60585e771cf00df17b90b0ddad52e9d883b8cd03ba94bea251cffef252790e48
sha256sum work/fixtures/42/pp_start_PP_IDLE.bin  # 기대 ed3b732603bee3b6601e8a6cc555c95a74444547bf758150980af7c26239bd58
```

- 33개 gz ≈ 3.7 MB(24 시작 + 9 산후 분기). `start_IDLE.bin`은 `base_start.bin`과 바이트 동일해 1회만 보관했다. `pp_start_PP_IDLE.bin`은 연속 장기 실행의 출생 체크포인트 `ck_403200.bin`과 바이트 동일하다.
- `run_all.py fixtures` 스테이지를 대신 실행해 하네스로 시작 저장을 재생성해도 된다(`l03_tier_a fixture <seed> <dir>` + `l03_tier_a group-start ...`). 재생성 결과 SHA-256은 `hashes/fixtures.sha256`과 같아야 한다.
- 산후 분기 입력을 하네스로 재생성하려면 `scripts/run_all.py pp`가 연속 장기 실행의 `work/long/<seed>_ON/ck_403200.bin`에서 `group-start`로 만든다(같은 바이트).

## 4. 전체 실행 순서 (원본 오케스트레이터)

`work/`에 위 픽스처를 풀어 둔 상태에서:

```sh
cd $WS
python3 scripts/run_all.py matrix   # 6시드×4군×(ON,OFF) × 43,200분, 체크포인트 1440/10080/43200
python3 scripts/run_all.py long     # 1차 3시드 × (ON,OFF) 자연 장기 (seed 42는 분할 — 아래 §5)
python3 scripts/run_all.py pp       # 산후 분기 9군 × (ON,OFF) × 43,200분, 체크포인트 1440/10080/43200
python3 scripts/run_all.py verify   # OFF/ON SHA·재저장 왕복·복원+1·분기 연속성 → work/results/determinism_checks.{json,csv}
python3 scripts/run_all.py report   # → work/results/{pregnancy_matrix_all,postpartum_summary,determinism_checks}.csv
python3 scripts/build_evidence.py   # evidence/ 기본 번들 재생성 (주의: evidence/를 지우고 다시 만든다)
python3 scripts/package_repro.py --bundle evidence --source $WS  # 재현 부록(gz·매니페스트) 재생성
```

- **주의:** `scripts/build_evidence.py`는 `evidence/` 디렉터리를 `shutil.rmtree` 후 재생성한다. 체크아웃된 이 번들을 덮어쓰지 말고, 별도 복사본/작업공간에서 실행하거나, 이미 보존된 이 번들의 파일과 비교만 하라. `build_evidence.py`도 설계 원문을 `$WS/../l03-design/...`에서 복사하므로 `L03_UNIFIED_DESIGN_2027-01-02.md`를 `$WS/l03-design/`에 두어야 한다(§0).
- `package_repro.py`는 `--bundle`(기본: 스크립트 상위 디렉터리), `--source`(기본 `/workspace/l03-tier-a`), `--toolchain`(기본 `/workspace/.tools/k02toolchain`)를 받는다. 툴체인 트리가 없어도 픽스처·아웃컴 gz와 매니페스트는 재생성되고, `hashes/toolchain.sha256`의 버전 줄은 기록값으로 남는다.
- 실행 시간(2027-01-02 실측 기준, 43,200분 1회 ≈ 0.5~1.5초): matrix 48회 ≈ 1분 이내(4스레드), long 6회 ≈ 1분 이내, pp 18회 ≈ 30초 이내, verify ≈ 수십 초. 전체 2~4분 규모.

## 5. seed 42 자연 장기 실행의 7구간 분할 (원본과 동일 재현)

원본 실행에서는 단일 셸 호출 제한 때문에 seed 42의 446,400분을 7개 연속 구간으로 나눠 실행했고, `scripts/merge_long42.py`의 `SEGMENTS` 표 그대로 각 구간 종료 체크포인트를 다음 구간 시작 저장으로 복원했다(각 구간 시작 시각·시작 SHA는 아래와 같이 `checkpoints.txt`에서 확인된다). 같은 명령은 다음과 같다.

```sh
cd $WS
BIN=build/l03_tier_a; SEG=work/long/42_seg
# 구간 A: 시작 → 100,000분 (오프셋 1440/10080/43200/100000 체크포인트)
$BIN run work/fixtures/42/start_IDLE.bin IDLE ON  $SEG/A_ON  100000 1440,10080,43200,100000
$BIN run work/fixtures/42/start_IDLE.bin IDLE OFF $SEG/A_OFF 100000 1440,10080,43200,100000
# 구간 B: A의 ck_100000에서 재시작 → +100,000분 (총 오프셋 200000)
$BIN run $SEG/A_ON/ck_100000.bin  IDLE ON  $SEG/B_ON  100000 100000
$BIN run $SEG/A_OFF/ck_100000.bin IDLE OFF $SEG/B_OFF 100000 100000
# C1: B의 ck_100000 → +50,000 (오프셋 250000) / C2 → +50,000 (300000) / D1 → +50,000 (350000)
$BIN run $SEG/B_ON/ck_100000.bin  IDLE ON  $SEG/C1_ON  50000 50000
$BIN run $SEG/B_OFF/ck_100000.bin IDLE OFF $SEG/C1_OFF 50000 50000
$BIN run $SEG/C1_ON/ck_50000.bin  IDLE ON  $SEG/C2_ON  50000 50000
$BIN run $SEG/C1_OFF/ck_50000.bin IDLE OFF $SEG/C2_OFF 50000 50000
$BIN run $SEG/C2_ON/ck_50000.bin  IDLE ON  $SEG/D1_ON  50000 50000
$BIN run $SEG/C2_OFF/ck_50000.bin IDLE OFF $SEG/D1_OFF 50000 50000
# D2: D1의 ck_50000 → +53,200 (오프셋 403200 = 출생 체크포인트)
$BIN run $SEG/D1_ON/ck_50000.bin  IDLE ON  $SEG/D2_ON  53200 53200
$BIN run $SEG/D1_OFF/ck_50000.bin IDLE OFF $SEG/D2_OFF 53200 53200
# E: D2의 ck_53200에서 재시작 → +43,200 (출생 후 30일)
$BIN run $SEG/D2_ON/ck_53200.bin  IDLE ON  $SEG/E_ON  43200 1440,10080,43200
$BIN run $SEG/D2_OFF/ck_53200.bin IDLE OFF $SEG/E_OFF 43200 1440,10080,43200
python3 scripts/merge_long42.py   # work/long/42_ON, work/long/42_OFF 의 checkpoints.txt·summary.json·outcomes 병합
```

- `run_all.py long`는 3시드를 모두 단일 446,400분 실행으로 시도하는 코드다. 원본 환경에서는 단일 셸 호출 제한 때문에 seed 42만 위 7구간 분할로 실행해 `scripts/merge_long42.py`로 `work/long/42_ON`·`work/long/42_OFF`를 만들었고(seed 77·874213954는 단일 연속 실행), `verify`·`report`는 그 `work/long/42_*` 산출물을 읽는다. 호출 제한이 없는 환경에서는 `run_all.py long`의 단일 446,400분 실행으로도 같은 바이트가 나와야 한다(분할 경로는 `merge_long42.py` `SEGMENTS` 표와 위 명령으로 그대로 재현 가능).
- seed 42 구간 경계의 무결성은 `verify` 스테이지에서 `restore_plus1_identical`(비종단 83개)·분기 연속 9/9로 확인된다(정의·분모는 README §4.2).
- seed 77·874213954 장기 실행 명령 예: `$BIN run work/fixtures/77/start_IDLE.bin IDLE ON work/long/77_ON 446400 1440,10080,43200,403200,404640,413280,446400` (OFF도 동일).

## 6. 산후 분기 입력·실행

- `run_all.py pp`는 각 1차 시드의 `work/long/<seed>_ON/ck_403200.bin`(= 출생 스냅샷)에서 `group-start`로 `work/fixtures/<seed>/pp_start_{PP_IDLE,PP_EAT,PP_NOFOOD}.bin`을 만든 뒤(§3의 보존 픽스처와 바이트 동일), 9군 × ON/OFF를 43,200분(체크포인트 1440/10080/43200) 실행한다.
- 개별 실행 예: `$BIN run work/fixtures/42/pp_start_PP_IDLE.bin PP_IDLE ON work/runs/42_PP_IDLE_ON 43200 1440,10080,43200`.

## 7. 검증·대조 명령 (보존 번들 기준)

```sh
cd <번들 루트>   # docs/evidence/l03-tier-a-2027-01-02
sha256sum -c hashes/evidence_files.sha256     # 번들 전체 무결성(자기 자신 제외)
sha256sum -c hashes/repro_artifacts.sha256    # 하네스·스크립트·gz·매니페스트 무결성
# 픽스처 raw SHA는 hashes/fixtures.sha256(이름+seed 줄)과 hashes/repro_raw_mapping.sha256(raw↔gz)으로 대조
```

**재현 스모크(2027-01-02 18:20~18:35 KST에 실제 수행, 보존 픽스처 gz 해제본 + 보존 소스로 재컴파일한 바이너리):**

```sh
# ① 시작 픽스처 seed 42 start_IDLE, 30일 ON → 체크포인트 3개 SHA가 raw/summaries/pregnancy_matrix_42_IDLE_ON.json과 일치
./l03_tier_a run start_42_IDLE.bin IDLE ON out42 43200 1440,10080,43200
#   ck_1440  f8143b853e9e0f463e2b893b3606529fdbe188ab8bc5537f4bfa3a204903149d  (일치)
#   ck_10080 7b9785ea7a2b3d7837085125936b27c6c00277cf43d5bc68f89f33e31649a26b  (일치)
#   ck_43200 6cf8b3a0f4380cd110759f2dfd559c6fc953daef8bf0a4c818fe70d57f72eaac  (일치)
# ② 산후 분기 입력 seed 42 pp_start_PP_IDLE, 1,440분 ON → ck_1440 b9ce0a757c9d291855e02618c7e9f0fa52a0911869ecdf36b389761201739f9a (일치)
# ③ 산후 분기 입력 seed 874213954 pp_start_PP_EAT, 1,440분 ON → ck_1440 e606b0a49a2ddc63df3c85f372b20a9eb7ee460943a8191bdc06ef4d5fe8c2e9 (일치)
```

**기대 최종 수치(커밋된 `results/`와 동일해야 함):**

- `results/determinism_checks.csv`: 125행, `ok`·`off_on_byte_identical`·`resave_roundtrip_identical` 125/125 `True`; `restore_plus1_identical` 83 `True` + 42 공란; `restore_plus1_from_off_identical`·`next1_off_on_identical` CSV상 125 `True`(그중 42행은 무비교 기본값, 실제 비교 83/83).
- `results/pregnancy_matrix_all.csv`: 72행 = 24군 × 1/7/30일. 임신 4지수는 24군 전부 동일(30일 `0.3639700000005408, 1, 0, 0.1`).
- `results/postpartum_summary.csv`: 36행(산후 분기 27 + 자연 장기 9).
- `raw/summaries/`: 72개(=임신 24군×2 + 산후 분기 9군×2 + 장기 3×2), `raw/minute_ledgers/`: 24개 ON 원장, `raw/outcomes/`: 12개 ON 아웃컴.
- `raw/checkpoints_all.csv`: ON/OFF 체크포인트 SHA 전체.

## 8. 알려진 재현 주의점

1. `scripts/run_all.py`의 `verify_cell()`은 `next1`이 없는 종단 42행에 `restore_plus1_from_off_identical`·`next1_off_on_identical`을 비교 없이 `True`로 기본값 처리한다. CSV를 다시 만들어도 같은 125/125가 나오며, **실제 비교 분모는 83**이다(README §4.2, `OBSERVABLE_SCOPE.md` §4). 산출물을 고치려면 스크립트를 바꿔야 하지만, 이 번들은 원 실행 스크립트를 바이트 동일 보존하고 문서로 정의·분모를 명시하는 방식을 택했다.
2. `results/postpartum_summary.csv`의 `care_reject_mother_events`는 actor==4(산모) 거부만, `all_parenting_rejected`는 actor 무관 전원 거부다. 혼용 금지(README §3.1·§3.2 정정).
3. `scripts/run_all.py`의 `stage_verify()`는 `work/runs`·`work/long`의 ON/OFF 산출물이 모두 있어야 하며, 산후 분기·장기 산출물이 없으면 해당 셀을 건너뛴다(36군이 모두 나와야 함).
4. `build_evidence.py`는 `evidence/`를 삭제 후 재생성하므로 체크아웃 번들에서 직접 실행하지 말 것(§4). 재현 부록은 그 뒤에 `package_repro.py`로 다시 붙인다.
5. 해시·압축은 결정론적이다(픽스처 gz는 Python `gzip.compress(data, 9, mtime=0)`; 같은 입력이면 같은 gz SHA-256).
