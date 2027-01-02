# L03 Phase 2-A Tier A — 분 단위 관측 가능 / 불가능 범위 카탈로그 (2027-01-02 KST)

이 문서는 Tier A 독립 하네스(`/workspace/l03-tier-a/harness/l03_tier_a.cpp`)가 **미변경 `origin/main` LifeLensCore 공개 헤더·라이브러리**만으로 매 분 기록한 원본(`raw/minute_ledgers/*.csv.gz`)의 컬럼 의미와, 기록하지 못한 물리량을 명시한다.

## 1. 매 분 관측 가능(observable) — 공개 API/공개 상태 읽기만 사용

| 범주 | 원본 컬럼 | 단일 출처(공개 인터페이스·공개 필드) | 비고 |
|---|---|---|---|
| 시계 | `minute,day,min_of_day` | `Simulation::world().minute` (step마다 1분) | 시작 m=480, 1일=1440분 |
| 생존/상태 | `alive` | `World::characters[].alive` (id=4 산모) | 사망 시 이후 행은 alive=0 |
| 행동 목표 | `goal,pres_kind,pres_phase,pend_kind,civ_intent,pend_material,parenting_action,social_intent` | `observeResident(id)`, `observeResidentPresentation(id)`, `observePendingContextAction(id)` (모두 const 읽기) | `pres_phase`(Idle/Moving/Interacting)로 이동·상호작용 구분 |
| 욕구 지수(0~1) | `h,thirst,sleep,bladder,hygiene` | `Character::needs` (`Needs.h`) | 물리량 아님(g/mL/kJ 환산 금지) |
| 건강 상태 | `hs,pathogen,illness,injury,envstress` | `healthStage(Character::health)` + `HealthState`의 `pathogenLoad, illnessSeverity, injurySeverity, environmentalStress01` | 단계 문자열 + 0~1 지수 |
| 휴대 재고(count) | `food_cnt,water_cnt,containers` | `Inventory::count(RawMaterial, PlantFood)`, `portableWaterCount`, `simpleContainerCount` (`Civilization.h`) | 단위 개수(count)일 뿐 g/mL 아님 |
| 자연 자원 재고(count) | `water_node_stock,food_node_stock` | `world().resourceNodes[].quantity` 합(Water/PlantFood) | count 합 |
| 임신 기존 상태 | `preg_active,preg_stage,preg_health,preg_fatigue,preg_nutrition,preg_stress` | `Simulation::pregnancies().activeFor(4)` / `all()` (`PregnancyState`, `Pregnancy.h`) | 제품 4지수 원문 그대로(읽기만), 단계 0=First…3=Due |
| 실제 섭취 완료 영수증 | `meal_event,drink_event` | `Simulation::onEvent` 로그에서 산모 이름 + `completed Eat` / `completed Drink` 문구(제품 `emit` 그대로) | `Eat`은 1분 내 완료되어 사후 `goal`에는 안 남으므로 **영수증 이벤트로만** 집계 |
| 수면 회복(분) | `sleep_rec_delta,sleep_protected_delta,sleep_outdoor_delta,sleep_exposed_delta` | `Simulation::enableSleepDiagnostics(true)` + `observeSleepRuntimeDiagnostic(4)`의 `recoveryMinutes[3]`/`grossRecoverySum` 분당 차분 | 비저장·비권위(제품이 명시한 옵트인 진단) |
| 수면 세션/실패 | `wake_event` (및 체크포인트 JSON의 `sleep_session_*`, `sleep_end_*`, `failed_plans_*`) | `onEvent`의 `woke from Sleep`, `observeSleepRuntimeDiagnostic` 카운터 | 세션 종료사유 Rested/UrgentNeed/Budget/Replan/Failure/Death |
| 돌봄 영수증 | `care_event,feed_event,care_reject_event`(산모 actor=4) + 요약 `all_caregivers.{care_events,feed_events,reject_events}`·원본 `raw/outcomes/*_outcomes.csv.gz`(전원) | `Simulation::onCoreContextOutcome` (`ParentingPerformed`/`ParentingRejected` = 코드명 `parenting-core-rejected`, `CoreContextOutcomeEvidence.h`) + 콜백 안에서 `observePendingContextAction(actor).parentingAction` 읽기 | 공식 시험 `test_postpartum_recovery.cpp:26-50`과 동일 패턴. **주의(2027-01-02 18:30 KST 정정):** 분 단위 원장의 `care_reject_event`는 **actor==4(산모) 거부만** 센다. 전원(모든 돌봄자) 거부는 요약 JSON의 `all_caregivers.reject_events`(actor 무관)이며, 관측된 거부는 행동별로 Play(5)·PutToSleep(1)뿐이고 Feed(0) 거부는 0건이다. “수유 거부”라는 표현은 쓰지 않는다. |
| 출생/사망 사건 | `birth_event,death_event` + `events_filtered.log` | `onEvent`의 `birth: <name> child of ...`, `<name> died from illness` 등 제품 `emit` 로그 | 사건 원문 그대로 보존 |
| 산후 회복 관찰 | 체크포인트 JSON `postpartum_*` | `observePostpartumRecovery(sim.births(), *mother, minute)` (`PostpartumRecovery.h`) 순수 조회 | phase/elapsed/urgent 3종/acuteHealth/blocksConception |
| 출산 영수증 | `summary.json` `birth_records` | `sim.births().all()` (`BirthRecord`: childId, parentA, parentB, birthMinute, householdId) | 제품 권위 그대로 |
| 저장 바이트 해시 | 체크포인트 `sha256` | `captureSnapshot()` → `encodeSimulationSnapshot()` (공개 코덱) | 제품 재저장 바이트 SHA-256 |

매 분 원본 행 끝에는 아래 8개 불가능 물리량 컬럼이 **항상 문자열 `unknown`**으로 들어 있다:
`body_weight_g, food_mass_g, water_ml, energy_intake_kJ, energy_expenditure_kJ, nutrient_composition, milk_volume_mL, fetal_state`.

## 2. 관측 불가능(unobservable) — 모든 산출물에서 `unknown`으로 표기, 0·추정·환산 금지

| 물리량 | 원본 표기 | unknown인 이유(소스 사실) | 금지한 대체 계산 |
|---|---|---|---|
| 체중 g | `body_weight_g=unknown` | `Character`/`HealthState`/`GeneticsProfile`에 체중 필드 없음 | Schofield BMR(C01)은 체중(g) 필수 → 계산 차단 |
| 식품 질량 g | `food_mass_g=unknown` | 식품은 `MaterialKind::PlantFood` count + `quality`(신선도)뿐, 질량 필드 없음 | 1단위→g/kcal 환산 금지 |
| 영양 성분 | `nutrient_composition=unknown` | 단백질/탄수화물/지방/수분 성분 필드 없음 | C03 `16.7kJ/g 단백질…` 적용 금지 |
| 물 mL | `water_ml=unknown` | 물은 `SimpleContainer`+`Water` count(휴대) 또는 수원 `ResourceNode.quantity` count뿐, mL 없음 | 1단위→mL, thirst 지수→mL 역산 금지 |
| 섭취 에너지 kJ | `energy_intake_kJ=unknown` | 제품에 kJ/에너지 저장고·섭취 회계 없음 | 식사 횟수×임의 kcal 금지 |
| 소비 에너지 kJ | `energy_expenditure_kJ=unknown` | BMR·PAR·활동 에너지·임신 침착·수유 생산 필드 없음 | 노동 분×임의 대사량 금지 |
| 모유량 mL | `milk_volume_mL=unknown` | milk lot·생산량·이행량·아동 흡수 상태 자체가 없음(L06은 고정 지수 비용/완화) | Feed 횟수→mL 환산 금지 |
| 태아 상태 | `fetal_state=unknown` | 태아 크기·체중·손실 상태 필드 없음(`PregnancyState` 4지수+`stage`만) | 임신 지수→태아 체중 추정 금지 |

추가로 관측하지 않은 항목: 체온·혈액량·수분화 %·수면 뇌파 구조·모유 성분·혈압 등(제품 상태에 해당 필드 없음).
Phase 1 §3의 참조 계수 C01–C16은 **제품 채택·수치 추정에 사용하지 않았다**. 입력(체중·성분·mL)이 unknown인 항목은 계산을 산출하지 않는다.

## 3. 분 단위 귀속의 정확한 한계(정직 보고)

1. **사후(post-step) 관측의 한계:** 하네스는 `sim.step()` 후 공개 읽기 API로 그 분 결과를 기록한다. `Eat`은 1분 안에 완료되어 사후 `goal`/`presentation`에는 남지 않는다 → `meal_event`(제품 `completed Eat` 영수증)만이 실제 식사 횟수다. `eat_goal_min` 같은 목표 체류 분은 별도 의미가 없으며 본 증거에서 식사량으로 쓰지 않는다.
2. **수면 분:** 옵트인 진단의 `recoveryMinutes` 분당 증가로만 집계했다(실제 회복이 적용된 분). 노출/야외/보호 해석은 제품 진단 버킷 그대로다.
3. **노동 분(`work_interacting_min`,`work_moving_min`):** `PendingContextAction.kind==Civilization` 활성 분을 `PresentationActionPhase`로 상호작용/이동으로 나눈 것이다. **채집·운반·제작의 실제 육체 노동 시간이나 PAR 대사 비용이 아니며**, A6 노동 에너지는 unknown이다.
4. **관측 개입의 무영향:** OFF(순수 `step()` 루프, 진단·콜백·관측 호출 없음) vs ON(위 모든 공개 관측·진단·콜백 켬)에서 125/125 체크포인트 저장 바이트가 SHA-256까지 동일했다. 즉 본 관측은 제품 상태·난수·이벤트를 1비트도 바꾸지 않았다.
5. **NOFOOD 군의 한계:** 기존 PlantFood 자원 노드 수량을 0으로 만들었지만, 자연 탐험(Explore)이 새 청크에서 새 PlantFood 노드를 발견할 수 있어 절식이 보장되지 않았다. 실제로 3시드 모두 30일 식사 횟수는 IDLE과 큰 차이가 없었고, 대신 작업/수면/긴급 허기 분에서 차이가 났다(원본 표 그대로).
6. **시드 재구성 한계:** Phase 1이 명시한 12/28 실증 원본 Library 저장(`libfile_1be64830ba6881919e4cd3d4bb6cd312`)과 원 시드 3개 목록 중 확인 가능한 것은 `seed 874213954` 하나뿐이다. 따라서 ①공개 API(`setupNewGame` + `PregnancyBook::start(4,2,480)`)로 동일 시드의 시작 임신 저장을 **재구성**했고, ②표준 자연 3시드 집합 `{42, 77, 874213954}`를 1차 군으로, `{17, 76, 27}`(Phase 1이 언급한 seed17, L01/L02 격리시험 시드 76·27 포함)을 보충 군으로 실행했다. 원본 저장 바이트와의 동일성은 주장하지 않는다.
7. **장기 자연 실행 분할:** seed 42의 280일+산후 30일 실행은 단일 셸 호출 제한으로 7개 복원 연속 구간(A/B/C1/C2/D1/D2/E)으로 나눠 실행했다. 각 구간은 직전 구간 종료 스냅샷을 그대로 복원해 이어갔고(복원+1 바이트 동일 83/83), ON/OFF 동일 구간·동일 체크포인트 SHA가 모두 일치하며, 출생 스냅샷에서 분기한 PP_IDLE의 1/7/30일 체크포인트가 연속 장기 실행의 같은 시점과 바이트 동일함을 확인했다. seed 77·874213954는 단일 연속 실행이다.
8. **범위:** Native(GCC 14.2 Release)만 실행했다. 공개 WASM·브라우저(390×844 Chrome) 재실행은 이번 Tier A 산출물에 포함하지 않았다(제품 코드 무변경이므로 선택 범위, 미검증으로 명시).
9. **거부(rejection) 집계 구분(정정):** `results/postpartum_summary.csv`의 `care_reject_mother_events`는 `raw/minute_ledgers/*.csv.gz`의 `care_reject_event` 합(actor==4 산모 거부), `all_parenting_rejected`는 `raw/outcomes/*_outcomes.csv.gz`의 `parenting-core-rejected` 행 수(actor 무관 전원 거부)다. 최초 README 표의 “전원 수유/거부”가 두 출처를 섞어 seed 42·77을 0으로 잘못 적었으며, 원자료 정정값은 자연 장기 30일 기준 2·4·8(산후 분기 9군은 README §3.2)이다. 전원 거부 중 Feed(0) 거부는 0건이다.
10. **재현 산출물 위치:** 하네스 원문 `harness/l03_tier_a.cpp`, 실행 스크립트 `scripts/`, 시작·산후 분기 픽스처 `fixtures/*.bin.gz`, 전원 돌봄자 아웃컴 `raw/outcomes/*.csv.gz`, 툴체인/매니페스트 `hashes/`로 이 카탈로그의 모든 컬럼을 재생성·재계수할 수 있다(`REPRODUCE.md`).

## 4. 결정론 검증(`results/determinism_checks.csv`) 열 정의와 분모 비대칭

`results/determinism_checks.csv`는 125행 = 임신 72(24군×3) + 산후 분기 27(9군×3) + 자연 장기 26(3시드, seed42는 7구간 분할)이다. 체크포인트 오프셋이 런/구간 종료이면 `i==ck+1` 분이 없어 `next1_*` 스냅샷이 없고, 이런 **종단 42행**은 `restore_plus1_identical`·`verify_sha`·`next1_sha`가 공란/`null`이다.

| 열 | 비교 정의 | 실제 비교 분모 | 결과 | 주의점 |
|---|---|---:|---|---|
| `off_on_byte_identical` | 같은 체크포인트의 ON vs OFF `ck_*.bin` SHA-256 동일 | 125 | 125/125 | 유효 |
| `resave_roundtrip_identical` | ON `ck_*.bin` `encode(decode(bytes))` == 원본 바이트 | 125 | 125/125 | 유효 |
| `restore_plus1_identical` | ON `ck_*.bin` 복원→1분 step→encode SHA == 같은 ON 연속 실행 `next1_<offset>` SHA | **83** | 83/83 | 종단 42행 공란 |
| `restore_plus1_from_off_identical` | OFF `ck_*.bin` 복원→1분 step→encode SHA == 같은 ON 연속 실행 `next1_<offset>` SHA | **83** | 83/83 | `run_all.py` `verify_cell()`이 `next1` 없는 42행에 `else: rp_off = True` 기본값을 넣어 CSV에는 **125/125**로 보인다. 실제 계산된 비교는 83건뿐이고 나머지 42건은 무비교 기본값이다. |
| `next1_off_on_identical` | ON 연속 `next1` SHA == OFF 연속 `next1` SHA | **83** | 83/83 | 위와 같은 기본값으로 종단 42행이 무비교 `True` — CSV 125/125 중 실제 비교 83건 |

종단 42행 = 임신 43200 오프셋 24 + 산후 분기 43200 오프셋 9 + 자연 장기 seed42 분할 구간 종료 7(100000·200000·250000·300000·350000·403200·446400) + seed77·874213954의 446400 오프셋 2. `results/summary_summary.json`의 `restore_plus1_checked=83`·`restore_plus1_identical=83`은 실제 분모(83)와 일치한다. `restore_plus1_from_off_identical`의 개별 OFF 복원 SHA는 저장되지 않고 불리언만 저장되지만, 같은 행의 `off_sha == on_sha`(125/125)이므로 ON 체크포인트 바이트로 같은 검증을 재실행할 수 있다. **“복원+1 125/125”로 표현하지 않는다.**
