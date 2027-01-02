# L03 통합 설계 패키지 — 임신·출산·산후·수유 (P07·P08·P11·L02·L03·L04·L05·L06)

- 작성: 2027-01-02 KST (Phase 1 — DESIGN + EVIDENCE + SHADOW-OBSERVATION + TEST MATRIX)
- 기준 `origin/main`: **`bd0728a8abaf8f8f731381e36d10bd69bb06218c`** (2027-01-02 16:02:52 KST, PR #2051). 직전 기록 시점 `1c1881150dbbc03243b322ea305ac7af7e1873cf`와 이 문서가 인용하는 제품 소스 전수는 **동일**하다(두 커밋 사이 변경은 `docs/AUTONOMOUS_ARTIFICIAL_LIFE_PROGRESS.md` 1개뿐 — `git diff --name-only 1c1881150..bd0728a8a` 확인). 아래 모든 줄 번호는 `bd0728a8a` 기준이며 `1c1881150` 스냅샷(`l03-design/snapshot/1c1881150/`)과 바이트 동일하다.
- 지위: **승인 전 설계 문서**. `Source/LifeLensCore/include/lifelens/Pregnancy.h`는 대표 확정 **STRICT HOLD**(#1179 `8278286509`) 유지. 이 문서 작성으로 제품 코드·저장 포맷·장부 문서·브랜치·PR·병합·배포 변경은 **0건**이다. 그림자 관측조차 아직 구현하지 않았고, 설계·파일 목록·위험도만 제시한다.
- 선행 기록: #1179 `8301159410`(보류 해소 운영계획), `8301175742`(읽기 전용 소스 대조), `8301250135`(대표: L03 원인 분석·통합 설계를 넘어 승인 후 실제 구현·검증까지 Pickle 담당 확정).

---

## 결론 먼저

1. **원인은 하나의 결함이 아니라 끊어진 인과 사슬 5곳이다.** ①`advancePregnancy`는 산모 욕구를 쓰기만 하고 읽지 않으며(`Pregnancy.h:274-299`, 읽기 0·`needs.apply` 1곳 `:286-292`), `state.stress`는 코어 어디에서도 쓰이지 않아 `:297`이 사문이다. ②임신 `health/fatigue/nutrition/stress`는 출산(`Birth.h:68-177`)·사망·산후 어느 제품 판단에서도 읽히지 않는다(관찰 DTO `WebClientBridge.cpp:2212-2215`, 저장 코덱 `SimulationSnapshotCodecLegacy.cpp:512-520`, 테스트 전용). ③P07/P08/P11 선행 계약은 물리량(g/mL/kJ)이 아니라 0~1 지수(허기·갈증·수면)이고 노동 부담 벡터가 없다(실제 작업 시간은 간접 지연으로만 작용). ④L04에는 태아 상태·임신 손실 경로 자체가 없고, 출산은 `geneticPartner`·`dueMinute`만 검사한다(`Birth.h:94-106`). ⑤L05 `PostpartumRecovery.h`는 출산 영수증+시간(1일~7일)+긴급 욕구·건강 단계의 **순수 조회**로 재번식만 지연하며, L06 수유는 모체 비용을 고정 지수(`+0.018/+0.024`, `ContextActionRuntime.cpp:1212-1217`)로, 아동 섭취를 고정 완화(`-0.58/-0.42`, `Parenting.h:329-332`)로 처리하고 실제 모유 생산량·이행량·아동 흡수량은 없다.
2. **기존 실증은 그대로 재사용한다.** 12/28 동일 임신 저장 3시드 9군 1·7·30일 실증(식사·수면·대기 계획만 구분)에서 seed 874213954의 30일 실제 수면 14,498/14,562/13,780분, 자원 작업 1,729/1,226/589분으로 크게 달랐는데도 임신 영양 0·피로 1·건강 `0.363970000000541`이 **동일**했다(Library `libfile_1be64830ba6881919e4cd3d4bb6cd312`; Native 27/27·390×844 Chrome 54/54·복원+1; 8군 30일 및 seed17 식사군 25일 4시간 사망은 별도 결과). 이 수치를 새 계수로 재계산하지 않고, **그림자 관측이 기존 제품 결과를 1비트도 바꾸지 않은 채 새 인과 지표만 병행 기록**하는 기준선으로 쓴다.
3. **계수는 과학적 근거가 있는 것만 "참조 원장(reference ledger)"으로 채택하고, 제품 권위 채택은 전부 보류한다.** 재사용 근거는 저장소의 재설계 검토 문서 `docs/rearchitecture/LifeLens_rearchitecture_2026-12-10_final_review.md`(§27.2, §31.2, §32.3, §35.1, §36)와 K10 모델 카드 F01–F28(원문 ZIP은 저장소 트리에 없고 Library `libfile_7350301d1ab4819187b658fa841b0cec`, #1179 `8055132655`로만 확인 — 이 문서 §3에 위치 확인 결과를 명시). FAO 2004 임신 평균 +1.168 MJ/일·수유 +2.100 MJ/일, Schofield BMR, NASEM/EFSA 총수분, AASM/CDC 수면, 모유 2.8 kJ/g·효율 0.8(가정) 같은 **참조값만** 근거로 쓰고, 임의의 0.5 중립선·새 사망/유산 확률·저장 상수는 넣지 않는다. 기존 `advancePregnancy` 고정 계수(`0.000025/0.00005/0.00003/0.00002`)와 S1 0.5 중립선 안은 **기각 유지**.
4. **그림자 관측은 제품 상태·난수·이벤트·저장에 쓰지 않는다.** 기존 `enableSleepDiagnostics`/`observeSleepRuntimeDiagnostic`(`Simulation.h:70-74`, `SimulationSleepDiagnostics.h:9-37` — "Never saved, serialized to the Web, consulted by AI, or used to change decisions")와 `onCoreContextOutcome`(수유 Feed 관찰)이라는 선례를 재사용해, **옵트인 관측 헤더 1개(+기본 꺼짐 훅)**로 1차 구현하고, 제품 `Pregnancy.h`는 그림자 단계에서 **여전히 무변경**으로 둔다.
5. **전체 L03 인수 후보 여부 = NO.** 이 문서는 승인 전 설계 단계다. 승인 대상은 §7에 분리했고, 그 승인 전까지 Phase 2 구현(특히 `Pregnancy.h`)은 시작하지 않는다.

---

## 1. 실제 결함 대조 (기준 `bd0728a8a`)

### 1.1 L03 직접 결함 — `Pregnancy.h`

| # | 위치(기준 main) | 코드 사실 | 결과 |
|---|---|---|---|
| D1 | `Pregnancy.h:274-299` (`advancePregnancy`) | 산모 `needs`는 `:286-292`의 `needs.apply({0.00016·sf·Δ, 0.00012·sf·Δ, 0.00013·sf·Δ, 0.00015·sf·Δ, 0.00003·Δ})`로 **쓰기만** 함 | 실제 섭취·수면·노동이 임신 상태로 전달되는 경로 0 |
| D2 | `Pregnancy.h:294-297` | `fatigue += 0.00005·sf·Δ`, `nutrition -= 0.000025·sf·Δ`, `nutrition<0.30`이면 `health -= 0.00003·Δ`, `stress>0.70`이면 `health -= 0.00002·Δ` | 단방향 고정 누적, 회복항 없음. Δ=1분 입력에서만 30일 영양0·피로1·건강 `0.3639700000005408`(부동소수점까지 재현) |
| D3 | `Pregnancy.h:137,297` | `stress=0.10` 초기값만 있고 코어 어디에서도 쓰이지 않음(`git grep` 결과 `:297`·코덱 `:515,520`뿐) | `if(state.stress>0.70)`는 **도달 불가 사문** |
| D4 | `Pregnancy.h:281-284` | `stageFactor` First 1.0 / Second 1.10 / Third 1.35 / Due 1.45 | 게임 정책 상수, 문헌 근거 없음 — 새 증거 없이 유지 |
| D5 | `Pregnancy.h:128-141` | 상태는 `health/fatigue/stress/nutrition` 4개 지수만 보유. 태아 크기·체중·체수분·에너지 비축·유산 위험 필드 없음 | L04 태아 상태의 단일 권위가 **존재하지 않음** |
| D6 | `Pregnancy.h:197-271` (`applyPregnancyAttempt`) | 시도는 `activeFor` 중복 차단, 적격·준비도·확률·roll 순. 관계·의도·생리 건강이 여러 단계에 중복 반영 | L02 확률·자격 계약은 게임 정책. L03과 혼합 계산 금지 |

### 1.2 인과 사슬이 제품 판단에서 끊기는 지점

- **`Birth.h:68-177`**: `performBirth`는 `activeFor`(`:94-98`), `geneticPartner`(`:99-102`), `currentMinute < dueMinute`(`:103-106`)만 검사하고 임신 `health/fatigue/nutrition/stress`를 **한 번도 읽지 않는다**. 출산은 실패 시에도 `pregnancies.complete`(`:156-160`)·`births.add`(`:147-154`)·계보 등록(`:167-172`)·`parentIds`/`childrenIds`(`:162-165`)을 원자적으로 처리하며, 태아 사망·산모 사망·이환아 분기 없음.
- **소비처 전수**: 임신 4지수는 ① 관찰 DTO `WebClientBridge.cpp:2212-2215`, ② 바이너리 저장 `SimulationSnapshotCodecLegacy.cpp:512-520`, ③ `test_pregnancy.cpp`뿐. 제품 판단(출산·사망·재번식·돌봄)에서 읽힘 0 → **write-only 상태**.
- **호출 순서**: `Simulation.cpp:5869-5870`(욕구 decay+건강 압력) → `:6143` `advanceAction`(실제 식사·음수·수면 적용 `:4106-4121`, `:4337-4348`) → `:6153` `++world_.minute` → `:6165` 환경 압력 → `:6208` `advanceAutonomousFamilyProgression()` → `:5788` `updatePregnanciesAndBirths()`(`:5060-5142`) → `:5070` `advancePregnancy`. 즉 임신 갱신은 **그 분의 실제 섭취·수면·노동이 이미 반영된 뒤** 도는데도 입력을 읽지 않는다. 이 순서는 새 권위 전환 시에도 보존해야 한다(이중 정산 방지의 기준선).
- **일일 건강과의 중복 위험**: `advanceDailyPopulationHealth`(`Simulation.cpp:5144-5211`)가 하루 1회 `needs.hunger/thirst/sleep/hygiene` 표본(`:5178-5181`)으로 결핍 사망 확률(`Health.h:189-206` `deprivationFatalChance`)을 계산한다. 새 임신·수유 부담이 같은 `needs` 지수를 두 번째로 깎거나 별도 사망 hazard를 추가하면 **같은 결핍을 두 번 처벌**한다. 그래서 새 물리 권위는 기존 지수와 "이중 소비 금지" 경계를 명시해야 한다.

### 1.3 선행 계약(P07/P08/P11/L02)과 L04/L05/L06의 현재 실태

| 계약 | 현재 단일 기록 권위(실제) | 물리량 여부 | 결함/공백 |
|---|---|---|---|
| P07 영양·에너지 | `Needs.h:5-24`(hunger 0~1), `SimulationRuleset.h:12-16`(decay/min), `PhysiologyBalance.h:9-49`(구제량), `Planner.h:32-53` | **없음** | 식사 1회=PlantFood 1단위 제거(`Simulation.cpp:4081-4092`)·허기 완화 0.42(`PhysiologyBalance.h:15`). g/kJ 없음. 노동 에너지 벡터 없음(실제 작업 비용은 `ArtifactInvention.h:216,233,304-305,319`의 소수 sleep 증가와 환경 `perMinuteNeedsDelta` `EnvironmentalConsequences.h:84-92`가 전부) |
| P08 체수분 | `Needs.thirst` + 휴대 물 count(`Civilization.h:175-199`), 수원 node `quantity` | **없음** | 음수 1회=물 1단위 제거·갈증 완화 0.46(`PhysiologyBalance.h:16`, `Planner.h:37-38`). mL·흡수·손실(배뇨/피부/호흡/변)·모유 수분 없음 |
| P11 수면·회복 | `Needs.sleep` + `SettlementProgression.h:246-271` `sleepRecoveryPerMinuteAt` + `SleepEnvironment.h:35-65` | **없음** | 선형 회복 0.00230(야외)/0.00300+0.00020·효능(쉼터) /분, 환경 배율 최대 −15%. 실제 수면 분·중단·순 회복은 `SimulationSleepDiagnostics.h` 옵트인 계측으로만 관찰됨 |
| L02 번식 의사·적격 | `FamilyProgression.h:19-20,167-199`(관계 30일 후 7일 간격 정오 슬롯, 의도), `Pregnancy.h:55-125,223-271`, `Simulation.cpp:5639-5784` | 지수·확률 | `RomancePair` 활성(Dating/Engaged/Married)과 30일 경과·정오 슬롯 필수(`Simulation.cpp:5640-5641`, `FamilyProgression.h:188-199`). 동의·철회·시도 분모 계측 없음(자연 3시드 100일 적격 기회 0 기록) |
| L04 태아·출산 | `PregnancyState.conceptionMinute/dueMinute` + `BirthBook`/`GenealogyBook`(`Birth.h`) | **없음** | 태아 성장·손실 경로 0, 임신 결과는 280일(`Pregnancy.h:14-15`) 도래 시 무조건 출생(부모 생존 시) |
| L05 산후 회복 | `PostpartumRecovery.h:50-97` 순수 조회, 사용처 `Simulation.cpp:5662-5663, 5719-5720` | 지수 | 최소 1일(1440분)·최대 7일(10080분)·긴급욕구 0.70(`SimulationRuleset.h:21`) 또는 `HealthStage::Ill/Injured/Critical`이면 `NeedsSupport`로 재번식만 지연. 실제 영양·수분·수면 회복량과 무관, 상태 변이·비용 없음 |
| L06 수유 | `Parenting.h:68-76, 94-105`(수유 자격), `Parenting.h:329-332`(아동 완화), `ContextActionRuntime.cpp:1130-1217`(비용) | 지수 | 수유 자격은 `child.lifeStage==LifeStage::Baby`(0~2세, `LifeStage.h:52-53`, 연령 임계 `:50-61` — 사실상 ~730일)와 출산 영수증 `parentA`. 모체 비용은 Feed 성공 1회당 hunger +0.018/thirst +0.024(`:1216`)뿐이고 모체 에너지·수분 재고·생산량·아동 실제 흡수 없음. 음식·물 스택을 만들지 않음(`:1212-1215` 주석) |

### 1.4 기존 3시드 9군 1/7/30일 실증 재사용 (재계산 아님)

| 항목 | 기록된 사실 | 출처 |
|---|---|---|
| 12/25 통제 | 3시드 동일 임신 입력 9군, 실제 음식 1→0·수면 3분 회복에도 임신 영양·피로·건강 동일. Native 27/27, 공개 WASM 9/9 동일 실행 복원 | #1179 `8054694866`, Library `libfile_136e2ae4fd048191a19576a984aa116c` |
| 12/28 1/7/30일 | 동일 임신 저장에서 식사/수면/대기 계획만 구분, 3시드 9군 1·7·30일 Native 및 390×844 Chrome 54/54·복원+1. 예: seed 874213954 30일 수면 14,498/14,562/13,780분, 자원 작업 1,729/1,226/589분 → 임신 영양0·피로1·건강 `0.363970000000541` 동일. 8군 30일 및 seed17 식사군 25일4시간 사망은 별도 | 장부 L03 행(2027-01-02 15:02 스냅샷), Library `libfile_1be64830ba6881919e4cd3d4bb6cd312` |
| 정적 재현 | Δ=1분·초기값(health 1.0, fatigue .15, nutrition .85)에서 1일 영양 .814·피로 .222·건강 1.0 / 7일 .598·.654·1.0 / 30일 0·1·`0.3639700000005408`. 4조합(허기 0.05/0.95 × 수면 0.05/0.95) 모두 동일 | `lifelens-audit/l03-k03-audit-2027-01-01.md` §1.2 |
| 해석 한계 | 장부 수치는 분당 Δ=1 호출과 일치. Δ=1440 일괄 호출이면 30일 health≈0.352로 달라짐 → 새 시험도 분 단위 루프 필수 | 같은 감사 §1.2 |

**이 실증의 용도:** 새 계수·새 정책을 옛 데이터에 끼워 넣어 "차이가 났다"고 주장하지 않는다. 그림자 관측이 켜져도 이 9군의 **제품 저장 바이트·이벤트·RNG가 기준선과 완전히 같아야** 하고, 그림자 원장에서만 섭취·수면·노동에 따른 새 지표가 달라져야 한다. 30일 동일값은 "기존 제품 인과 공백"의 기준선으로 보존한다.

### 1.5 금지된 우회 패치 (NO workaround)

- `Pregnancy.h`를 건드리지 않으면서 `Simulation.cpp`·`Health.h`·`Parenting.h` 등 다른 파일에서 임신 지표를 대신 보정하거나, `needs`·사망·출산 결과에 별도 보너스/페널티를 넣는 것 **전부 금지**(#1179 `8301250135`, 장부 L03 행).
- 계수 없이 `0.5 중립선` 같은 값을 넣는 것, 생존·임신·출산 성공률을 목표로 맞추는 것 **금지**.
- 이 문서는 설계·근거·시험안·승인 목록만 제시한다.

---

## 2. 인과관계 & 단일 Core 권위 표

### 2.1 전체 인과 사슬

```
[실제 행동·환경 시간]
  실제 식사(PlantFood 단위 차감) · 실제 음수(물 단위/수원 차감) · 실제 수면 분(회복률×환경)
  · 실제 노동 시간(작업 행동 수행 분) · 환경 노출(열/한/습) · 실제 수유 Feed 사건
        │ (기존 관측 receipt; 새 물리량은 아직 unknown)
        ▼
[P07 에너지 수지]   E_store' = E_store + E_intake − (BMR + 활동 + 임신 침착 + 수유 생산)
[P08 체수분 수지]   W' = W + 섭취수 + 음식수 + 대사수 − (배뇨+피부+호흡+변+모유수)
[P11 수면·회복]     S_sleep' = f(실제 수면 분, 중단, 환경, 회복 가능량) → 순 회복
        │
        ▼
[L03 산모 상태·부담·회복]  ← 위 세 수지의 부족/충족만으로 파생 (고정 누적 금지)
        │
        ▼
[L04 태아 상태] → 임신 손실/출산 → BirthBook·GenealogyBook 원자 기록
        │
        ▼
[L05 산후 회복·재번식 의사/적격]  ← 실제 회복(에너지·수분·수면·건강) + 의사/동의
        │
        ▼
[L06 모유 생산·이행] → 아동 실제 섭취·성장 (모체 비용은 생산 시 1회만)
```

### 2.2 단일 Core 권위 표 (상태별 write authority 1곳)

| # | 상태/양 | 현재 단일 기록 권위(기준 main) | 허용 입력(실제 관측) | 수지/식 | 시간 | 중복 소비·손상 차단 규칙 | 새 권위 필요 여부 |
|---|---|---|---|---|---|---|---|
| A1 | 음식·물 재고·소비 | `Character.civilization.inventory` / 수원 `ResourceNode.quantity` — 실제 차감 `Simulation.cpp:4081-4092`(Eat), `4093-4095`(휴대 물), `4234,4249`(수원), `4256-4258`(휴대 물). `Civilization.h:175-199` | 실제 섭취 사건 1건=차감 1건 | 질량 아님(count). 단위 물리량 unknown | 소비 시점의 분 | 계획·예약을 소비로 간주 금지. 수유는 현재 재고 스택을 만들지 않음(`ContextActionRuntime.cpp:1212-1215`) | X (기존 보존) |
| A2 | 욕구 지수 `Needs` | `Character.needs` (`Needs.h:5-24`). 쓰기: decay `Simulation.cpp:5869`, 건강압력 `:5870`, 수면회복 `:4110,4342,4543`, 식사·음수·세척 `:4121,4348,4345`, 임신압력 `Pregnancy.h:286-292`, 환경 `EnvironmentalConsequences.h:101`, 돌봄 `Parenting.h:329-351,420`, 수유비용 `ContextActionRuntime.cpp:1216`, 발명 `ArtifactInvention.h:216,233,304-305,319` | 각 지수 완화/증가 | 0~1 지수. g/mL/kJ로 **환산 금지** | 매분 | 같은 사건을 `Needs`와 새 물리 권위가 동시에 차감/완화하지 않는다. 새 권위 승격 시 `Needs`는 파생 또는 단일 잔여로만 | 그림자 후 판단 |
| A3 | 에너지 비축·섭취·소비 (P07) | **없음** (unknown) | 실제 섭취 receipt + 성분(아직 unknown) · BMR(Schofield, 체중 필요) · 노동 분×PAR · 임신 침착 · 수유 생산 | `E' = E + E_in − (BMR + 활동 + 임신 침착 + 수유 생산)`, `E≥0`; 미충족 수요는 별도 누적, 음수 재고 금지 | 분(에너지는 J/kJ) | 기존 고정 임신 `nutrition` 감소(`Pregnancy.h:295`)·`Health.h` 결핍 사망(`Health.h:189-206`)과 **삼중 계산 금지**. PAL에 BMR 재가산 금지. 전달 시점 재차감 금지 | 필요(§7 승인) |
| A4 | 체수분 (P08) | **없음**. 근사는 `Needs.thirst`뿐 | 음수·음식 수분(unknown) · 대사수 · 배뇨/피부/호흡/변 · 모유 수분 | `W' = W + 흡수수 + 음식수 + 대사수 − (배뇨+피부+호흡+변+모유수)`; 부족을 무료 제공 금지 | 분(mL) | `thirst` 지수 감소를 mL로 역산 금지. 모유 수분은 생산 시 1회 차감, 전달은 milk lot에서만. 배설 지수와 수분 손실 비율 강제 금지 | 필요(§7 승인) |
| A5 | 수면·회복 (P11) | `Character.needs.sleep` + `SettlementProgression.h:246-271` + `SleepEnvironment.h:35-65`. 진단 `SimulationSleepDiagnostics.h`(비저장·비권위) | 실제 수면 분, 중단사유, 환경 배율, 회복률 | `S_next=S_limit+(S−S_limit)·exp(−Δt/τ)` 후보(§3). 기존 선형 회복과 **동시 적용 금지** | 분 | 기존 선형 회복과 새 수면압 동시 적용 금지. 병환 sleep 압력(`Health.h` `healthNeedsPressurePerMinute`)과 이중 가산 금지. 수면압을 `Needs.sleep`과 동일시 금지 | 그림자 후 판단 |
| A6 | 노동 부담 | **직접 벡터 없음**. 실제 작업 분은 행동 상태로 존재, 환경 `outdoorWorkFriction`(`EnvironmentalConsequences.h:85`)만 | 실제 작업 행동 수행 분(이동·대기 제외, `Simulation.cpp:59` 주석) | 에너지 소비 `PAR_work × BMR × 작업분/1440`의 입력 | 작업 행동 실제 분 | 이동·대기를 노동으로 계산 금지(`Simulation.cpp:59`). 임신 부담 고정항·환경 압력과 같은 비용 이중 가산 금지 | 그림자 후 판단 |
| A7 | 임신 상태·부담·회복 (L03) | `PregnancyState` (`Pregnancy.h:128-141`; 쓰기 `advancePregnancy` `:274-299`; 저장 `SimulationSnapshotCodecLegacy.cpp:512-520`; DTO `WebClientBridge.cpp:2212-2215`) | A3·A4·A5·A6의 실제 충족/부족(그림자 원장) | 새 모델: 부담·회복은 실제 섭취−비용, 수면 순 회복, 노동 부담의 함수. 고정 누적(`:294-297`) 대체 또는 파생 전환 | 매분, 기존 `updatePregnanciesAndBirths`(`Simulation.cpp:5060-5142`) 끝 | 같은 분에 두 번 갱신 금지(Δ=0 항등). 기존 `needs.apply` 임신 압력(`:286-292`)과 새 부담 중복 금지. 다른 파일에서 임신 지표 우회 보정 금지 | **필요(승인 전 구현 금지)** |
| A8 | 태아 상태·성장·손실 (L04) | **없음** (경과는 `conceptionMinute`/`dueMinute`/`stage`뿐) | 산모 실제 수지·임신 부담의 누적, 태아 침착 참조값 | 태아 침착·성장은 산모 에너지에서 1회 이전. 손실/사망 확률은 승인된 모델 없으면 **산출 금지**(fail-closed) | 분(임신 280일) | 산모 부담과 태아 비용 이중 계상 금지. 태아 상태 없이 새 유산 확률만 얹지 않음 | **필요(승인 전 구현 금지)** |
| A9 | 출산·계보 | `performBirth` (`Birth.h:68-177`) → `BirthBook.add`(`:147-154`), `PregnancyBook.complete`(`:156-160`), `parentIds/childrenIds`(`:162-165`), `GenealogyBook.registerBirth`(`:167-172`) | 위 권위의 최종 상태 | 출산 결과는 단일 트랜잭션: 실패 시 가계부·계보·임신 롤백(이미 구현) | 출산 분 1회 | 같은 출산의 중복 `births.add`·`complete` 금지. 새 태아/산모 결과 필드는 optional로만 추가, 기존 `BirthResult` 호환 | 기존 계약 확장 |
| A10 | 산후 회복·재번식 적격 (L05) | `observePostpartumRecovery` (`PostpartumRecovery.h:50-97`) — 순수 조회, 상태 변이 없음. 게이트 `Simulation.cpp:5662-5663, 5719-5720` | `BirthBook` 최신 영수증(산모=`parentA`) + 현재 산모 상태 | 현재: 경과 1~7일 + 긴급욕구 0.70 또는 건강 단계. 새 모델: 실제 에너지·수분·수면·건강 회복의 함수 | 분 | `BirthRecord` 변이 금지. `Health.h` 일일 건강·`Needs`와 같은 판정을 중복 계산하지 않음. 산후 판정을 재번식 외 제품 결과에 몰래 쓰지 않음 | 그림자 후 판단 |
| A11 | 번식 의사·시도 (L02) | `FamilyProgression.h:167-199`(의도·슬롯) + `Simulation.cpp:5639-5784`(제안/수락/재확인) + `Pregnancy.h:64-125,223-271` | 관계·의도·동의·생리 적격·기회·결정론 roll 1회(`Simulation.cpp:5729-5730`) | 준비도·확률은 게임 정책. 시도 1회=roll 1회 | 정오 7일 슬롯(현행) | 확률을 두 번 굴리지 않음. 결혼·연애 단계와 생물학적 적격을 같은 것으로 취급하지 않음. 사회 상태 독립은 정책 변경·승인 필요 | 현행 보존, 분리 정책은 승인 |
| A12 | 모유 생산·이행 (L06) | **생산 lot 없음**. 자격 `Parenting.h:68-76,94-105`, 이행 `ContextActionRuntime.cpp:1130-1215`, 모체 비용 `:1216`, 아동 완화 `Parenting.h:329-332` | 실제 수유 사건, 모체 에너지·수분, 아동 월령/흡수 | `milk_lot`: 생산 시 모체 E−, W− 1회; 실제 전달 시 lot −; 아동 흡수는 별도. 부족량 무료 제공 0 | 수유 사건 분 | 모체 비용을 생산 시·전달 시 두 번 차감 금지. 현재 고정 `+0.018/+0.024`와 새 생산 비용 동시 적용 금지. 아동 완화 `-0.58/-0.42`와 새 흡수 에너지 이중 적용 금지 | **필요(승인 전 구현 금지)** |

### 2.3 물질·에너지 수지 공통 규칙

- 질량·물·에너지 보존: `q(t+dt)=q(t)+Σin−Σout` (재설계 검토 §27.1). 잔차 carry·checked arithmetic·음수/중복 거절.
- **가용 에너지와 비축량 구분**: 부족은 "미충족 수요(진단)"로 기록하고 실제 재고를 음수로 만들지 않는다(§32.3).
- **단위를 이름만 바꾸지 않는다**: 기존 `mass`, `quality`, `hunger`, 물 count를 g/mL/kJ로 개명·환산하지 않는다(§27.1). 물 count 1단위→mL 환산 금지.
- **실제 시간만**: 이동·예약·대기를 노동으로 세지 않고, 동시 행동을 시간 합계에 두 번 더하지 않는다(§27.3, `Simulation.cpp:59`).
- **이행/영수증**: 실제 지급과 실제 흡수를 분리하고, 소비 1건은 receipt 1건으로 exactly-once(§32.2).

---

## 3. 계수 근거표 (28 모델 카드·재설계 검토 재사용)

### 3.1 모델 카드 위치 확인 결과 (사실 그대로)

- 저장소 `origin/main` 트리에서 `F01`~`F28` 개별 카드 파일·ZIP·TSV는 **발견되지 않았다**(`git ls-tree -r origin/main` 전수 검색; `docs/research`, `docs/ecology`, `docs/rearchitecture`에도 없음).
- 저장소 안의 유일한 권위 요약은 **`docs/rearchitecture/LifeLens_rearchitecture_2026-12-10_final_review.md`**이며, 28 카드의 내용을 §27.2(초기 교정 기준), §31.2(과학적 계수 참조 교정), §32.3(인체 생리·생애), §35.1(연령별 BMR·수면·수분), §36(통합 검산)에 인용한다.
- 카드 원문 패키지는 #1179 `8055132655`가 기록한 Library `libfile_7350301d1ab4819187b658fa841b0cec`(F01–F28 고유 28, 12/25 재검산)이며, 이 작업 환경에서는 ZIP에 접근할 수 없다. 따라서 아래 표는 **저장소 문서에 명시된 값만** 사용하고, 카드 원문과 대조할 수 없는 세부 계수는 전부 "보류"로 둔다. 이는 숨기지 않고 명시한다.

### 3.2 계수·참조값 근거표

표기: **참조 채택** = 그림자 원장의 계산 참조로만 사용(제품 값 아님) / **현행 보존** = 기존 게임 정책, 새 근거 없이 유지 / **보류** = 제품 계수 채택 금지, 승인 전 미사용.

| ID (계약) | 계수/양 | 출처(카드·검토 문서) | 단위 | 적용 범위 | 불확실성 | 민감도 시험 | 실패 조건(폐기/차단) | 채택 구분 |
|---|---|---|---|---|---|---|---|---|
| C01 (P07) | 성인 기초대사 Schofield: 여 18–30 `BMR=62×체중g+2,036,000`; 여 30–60 `34×체중g+3,538,000`; 남 18–30 `63×…+2,896,000`; 남 30–60 `48×…+3,653,000` (J/일) | FAO/WHO/UNU 2004 Table 5.2, 검토 §35.1(연령별_BMR.tsv 12식) | J/일 | 성인 비교 참조. 소아 행은 기초대사 비교값이며 TEE에 그대로 쓰지 않음 | 인구 회귀식, 개인차·체구성 미반영. **현재 저장에 체중(g) 없음** | 체중·연령 경계(30/60세) 변화, BMR×0.9/1.1은 실험 가정(§31.2)이며 문헌 분산 아님 | 체중 unknown이면 계산 금지(임의 역산 금지 — §35.1). 기존 `metabolismMultiplier`와 동시 적용 금지 | **참조 채택** |
| C02 (P07) | 활동 대사 `E_day=BMR_day×Σ(PAR_i×min_i)/1440`; 예시 PAL 1.75, 18–30 남 1.70m ≈11.7 MJ/일 | FAO 2004, 검토 §27.2·§31.2 | kJ/일 | 실제 행동 시간 배분과 함께만. PAR는 총대사 배수 | 행동별 PAR 미교정, 게임 행동 분류 매핑 미확정 | 활동 시간 ±2시간 대조(§31.2: 14,764.21 / 16,408.06 / 18,051.91 kJ/일) | PAL 전체 비용과 per-minute 비용 **이중 합산 금지** | **참조 채택** |
| C03 (P07) | 식품 가용 에너지 `16700×(단백질g+가용탄수화물g)+37700×지방g` (J) | FAO 일반 대사에너지, 검토 §27.2·§31.2 | J | 식품별 성분·소화성 있을 때만 | 현행 식품은 count 단위(PlantFood 1), 성분 없음 | 성분 조성 변화 | 성분 unknown인 현행 식품에 적용 금지(1단위를 kcal로 환산 금지). 식품별 Δ 적용 금지 | **보류**(그림자에서 성분 unknown 표기만) |
| C04 (L03/L04/L06) | 임신 추가 에너지 평균 **1.168 MJ/일**(=811.11 J/분, 280일 균등 시) | FAO Annex 예시, 검토 §27.2("임신/수유 L03/L06") | J/일 | 평균 계획 참조. 임신 단계·모체 실제 에너지·조직 침착과 분리 | 모집단 평균 1값. 분기별 분해·개체차·활동 증가 미반영 | FAO 평균값의 분기 분포 미확정 → 균등 배분(참조) vs 0(하한) 대조만 가능 | "고정 제공 금지"(§27.2). 실제 섭취 없이 태아 비용을 무한 차감하지 않음. 모체 유지대사와 중복 금지 | **참조 채택**(제품 보류) |
| C05 (L06) | 수유 추가 에너지 평균 **2.100 MJ/일** | FAO Annex 예시, 검토 §27.2 | J/일 | 출산 후 6개월 평균 계획 참조 | 평균값, 생산량·수유 기간 변동 미반영 | 생산량 0~800g/일 가정 범위 | 고정 제공·아동 이중 비용 금지 | **참조 채택**(제품 보류) |
| C06 (L06) | 모유 에너지 **2.8 kJ/g**, 전달 가능 2,240 kJ/800g, 생산 비용 2,800 kJ(효율 0.8), 수분 87% | 검토 §32.5·§36 픽스처(§31.2: 807g→2,259.6 kJ 전달/2,824.5 kJ 비용) | kJ, g | 생산 시 모체 차감 1회 + lot 전달 | **효율 0.8·수분 87%는 픽스처 가정**(§36 명시), 실제 성분 미교정 | 효율 0.8 고정 시 생산비/전달비 차이 564.9 kJ을 민감도 경계로 확인 | 전달 시 재차감 금지. 900g 요청에 800g만 공급 시 100g 미충족 보존 | **참조 채택**(제품 보류) |
| C07 (P08) | 성인 여 총수분 **2.7 L/일**(NASEM, 음식 포함) / EFSA 중간활동 14+ 여 **2,000 mL/일**, 남 2,500 mL/일 | NASEM, EFSA 2010, 검토 §27.2·§35.1 | mL/일 | 관측 기준. food water 포함 | 집단 참고치, 실제 손실(노동·열·수유)·개체차 미반영 | 수원·음료 공급 0/1/2배 대조 | **강제 음수량·탈수 사망 임계값으로 사용 금지**(§27.2) | **참조 채택** |
| C08 (P08) | 체수분 1회 손실량·음식 수분·대사수·수유 수분 | 검토 §32.3(수분 수지식), §35.1 | mL | 실제 손실 모델 | **미교정** — 문헌 수치 미확정 | 감수성 시험 불가(값 없음) | 값 없이 제품 계수로 확정 금지 | **보류** |
| C09 (P11) | 수면 회복 포화식 `S_next=S_limit+(S−S_limit)·exp(−Δt/τ)`, 각성 τ 14.1–26.4h, 수면 τ 1.2–2.9h | 두 과정 모델 1연구의 EEG proxy, 검토 §32.3 | 시간(h), 무차원 | 성인 민감도 범위 | 단일 연구, 개인차·나이·질병 미반영. **보편 상수 아님** | τ 사거리(14.1–26.4/1.2–2.9) 전체 대조 | 기존 `Needs.sleep` 선형 회복과 **동시 적용 금지**. S를 0~1 욕구와 동일시 금지 | **보류**(참조 계산만) |
| C10 (P11) | 성인 18–60세 정기 수면 ≥7시간; 아동 연령별 상이 | AASM 성인/아동, 검토 §27.2 | 시간/일 | 관측·비교 기준 | 개체차, 분절 수면 | — | 게임 수면 강제·사망 임계값으로 사용 금지 | **참조 채택** |
| C11 (L03 현행) | `stageFactor` 1.0/1.10/1.35/1.45, `fatigue +5e-5`, `nutrition −2.5e-5`, `health −3e-5/−2e-5` /분 | `Pregnancy.h:281-297` — 기존 게임 정책 | /분, 무차원 | 현행 제품 로직 | **과학 근거 없음**(고정 누적) | 기존 4조합 실증이 전부 동일함을 보임 | 새 근거 없이 "참조 계수"로 포장 금지. 대표 HOLD 대상 | **현행 보존**(제품 HOLD) |
| C12 (P07/P08/P11 현행) | `needs` decay 0.0010/0.0013/0.0008/0.0011/0.0007 /분; Eat 완화 .42/분·1분, Drink .46·1분, sleep 회복 .00230(야외)/.00300+.00020·eff(쉼터), `.075/.085` 스마트오브젝트 | `SimulationRuleset.h:12-16`, `PhysiologyBalance.h:9-49`, `Planner.h:13-53` | 지수/분 | 현행 제품 | 게임 정책(테스트가 일일 3~4.5끼·3.5~5음수·8~9h 수면을 보장, `test_daily_physiology_budget.cpp:145-161`) | 기존 일일 예산 시험 | 지수를 물리량으로 환산하지 않음. 새 모델과 이중 적용 금지 | **현행 보존** |
| C13 (L05 현행) | 최소 1,440분(1일), 최대 10,080분(7일), 긴급욕구 0.70, 건강 Ill/Injured/Critical | `PostpartumRecovery.h:18-28`, `SimulationRuleset.h:21` | 분, 지수 | 현행 재번식 지연 게이트 | 게임 정책("not clinical timings" 주석 `:20-24`) | 긴급욕구 임계 ± 경계 대조 | 임상 기준으로 주장 금지. 실제 회복과 혼동 금지 | **현행 보존** |
| C14 (L06 현행) | 수유 1회 모체 hunger +.018/thirst +.024; 아동 hunger −.58/thirst −.42 | `ContextActionRuntime.cpp:1216`, `Parenting.h:329-332` | 지수/사건 | 현행 제품 | 게임 정책, 생산량·월령·체중 무관 | — | 새 모유 lot·아동 흡수와 이중 적용 금지 | **현행 보존** |
| C15 (L02 현행) | 임신 확률 `0.32×ageFactor×fertility×lifeFertility×biologicalHealth`; readiness 가중치 | `Pregnancy.h:55-125` | 무차원 | 현행 제품 | 게임 정책. 문헌 보정 아님 | 기존 통제(3시드 12관계) | 확률 상승을 해결책으로 먼저 채택 금지(§41.2) | **현행 보존** |
| C16 (L04 손실·사망) | 유산·태아 손실·산모 사망 확률 | **승인된 모델 없음** | — | — | — | — | 근거 없이 확률 생성 금지(§32.3 "새 사망률 확정 금지") | **보류(금지)** |

### 3.3 민감도·실패 조건의 공통 원칙

1. 문헌 참조값은 평균/권장/관측 기준이며 **게임 사망 임계값·보장 생존 조건이 아니다**(§27.2).
2. 민감도는 사전 등록한 범위(예: C09 τ 범위, C02 활동 시간 ±2시간, C01 체중 0.9/1.0/1.1 실험 가정)에서만 수행하고, 어느 값이든 생존률·출산율 목표로 맞추지 않는다(§36·§44).
3. 값이 없거나 저장에 없는 입력(체중·성분·mL)은 **unknown**으로 두고 계산을 차단한다. 0으로 간주하지 않는다.
4. 실패 조건은 "수치가 마음에 안 듦"이 아니라 ①단위·범위 위반, ②보수·음수 재고, ③기존 제품 결과(생존·출산·저장 바이트)가 승인 없이 변함, ④결정론(Native↔WASM) 불일치, ⑤근거 없는 계수 도입이다.

---

## 4. 기존 저장 호환성 & 영속 영향

### 4.1 현행 저장 사실(기준 main)

- `SimulationSnapshotVersions.h`: 상태 v3, 기본 바이너리 v8, 가족 계획 활성 토큰 전용 v9(재설계 §28.1).
- `PregnancyState` 직렬화: `SimulationSnapshotCodecLegacy.cpp:512-520` — `gestationalParent(u64)`, `geneticPartner(u64)`, `conceptionMinute(i32)`, `dueMinute(i32)`, `lastUpdateMinute(i32)`, `stage(enum)`, `health/fatigue/stress/nutrition(real=double)` 순서. `BirthRecord`: `:522-529` (`childId, parentA, parentB, birthMinute, householdId`).
- 읽기 검증: `SimulationSnapshot.cpp:247-250` 임신의 두 부모 ID가 캐릭터에 존재해야 통과. `rebuildPregnancyBook` `SimulationSnapshotCodecLegacy.cpp:734-741`, `rebuildBirthBook` `:742-750`.
- `PostpartumRecovery.h`는 저장 필드가 **전혀 없다** — `BirthBook`+현재 상태에서 매번 파생(`observePostpartumRecovery`).

### 4.2 이번 설계의 영속 원칙

1. **그림자 단계(Phase 2-A)는 저장을 1바이트도 바꾸지 않는다.** 그림자 원장은 하네스 메모리·별도 로그(JSONL/CSV)로만 남기고 `SimulationStateSnapshot`·`encodeSimulationSnapshot`·codec·`SimulationSnapshotVersions.h`에 추가 필드 0. 그림자 켬/끔 어느 쪽도 `captureSnapshot()` 바이트가 같은지 시험한다.
2. **알 수 없는 기존 저장 물리량에 임의 값 부여 금지(fail-closed).** 현행 저장의 `needs` 지수·식품 1단위·물 1단위·임신 4지수는 물리량(g/mL/kJ)이 아니므로 ①0으로 보지 않고 ②역산·환산하지 않으며 ③새 권위의 `unknown`으로 둔다. 변환 불가 항목이 필수면 승격을 차단한다(§37.2 unknown 규칙).
3. **제품 권위 전환 시(Phase 2-B, 별도 승인)** 새 필드는 `optional/explicit unknown` 태그로만 추가하고 새 포맷 번호를 별도 승인으로 부여한다. 구형 v8/v9는 원본 바이트 불변 백업·읽기 호환·재저장 동일 경계를 유지한다.
4. **중립 이행(neutral migration) 규칙:** 구형 저장을 새 모델로 열 때 물리 상태를 모르면 `legacy-index-only` 모드로 동작하고 새 부담/회복 계산은 "unknown"으로 표시한다. **기존 제품 결과(임신 진행·출산·사망·재번식 게이트)는 구형과 동일**해야 하며, 새 값이 생기기 전까지 어떤 판단도 바꾸지 않는다.
5. **경계 검증**: 저장→복원→+1분 byte-identical(기존 `test_pregnancy.cpp`·`test_postpartum_recovery.cpp`·`test_snapshot_codec.cpp`가 이미 수행), 3시드 1/7/30일 즉시 왕복 및 중도 복원 동일성(§6).

### 4.3 저장 영향 요약

| 변경 종류 | 이번 설계에서 | 승인 후 Phase 2-A(그림자) | 승인 후 Phase 2-B(권위 전환) |
|---|---|---|---|
| `Pregnancy.h` 상태 필드 | 변경 없음(HOLD) | **변경 없음** | 4지수 파생/대체 여부 승인 필요 |
| codec/v8·v9 포맷 | 변경 없음 | **변경 없음** | 새 optional 필드·새 포맷 번호 승인 필요 |
| `PostpartumRecovery.h` | 변경 없음 | 변경 없음(관측만) | 실제 회복 기준으로 교체 승인 필요 |
| 수유 lot/아동 흡수 | 없음 | 관측만 | 새 영속 상태 승인 필요 |
| RNG·난수 소비 | 변경 없음 | **변경 없음**(관측은 난수 미소비) | L02 분리 시 별도 승인 |

---

## 5. 그림자 관측(Shadow Observation) 우선 설계안

### 5.1 목표와 불변식

**목표:** 기존 제품 규칙(건강·임신·출산·산후·수유 결과)을 **1비트도 바꾸지 않고**, 실제 섭취·수면·노동·수유 사건으로부터 새 인과 지표를 병행 관측해 ①실제 입력으로 임신 부담·회복이 달라지는지, ②어떤 계수 범위가 타당한지, ③기존 경직로직과의 차이를 정량화한다.

**불변식(위반 시 즉시 실패):**
- I1. 그림자 켬/끔에서 1·7·30일 각 체크포인트의 `captureSnapshot()` 바이트가 **동일**.
- I2. 그림자 코드는 `world_`, `runtime_`, `Character`, `Needs`, `HealthState`, `PregnancyState`, `BirthBook`, `pregnancies_`, RNG 상태, `world_.minute`, 방출 이벤트를 **쓰지 않는다**.
- I3. 그림자 계산은 난수를 소비하지 않고 반복 순서를 바꾸지 않는다.
- I4. 그림자 값은 저장·Web DTO·AI 판단·계획에 쓰지 않는다(선례 `SimulationSleepDiagnostics.h:9-10`).
- I5. 그림자 원장은 재실행(replay) 시 동일해야 하며, 연속 실행과 저장·복원 후 실행의 원장이 동일해야 한다.

### 5.2 최소 격리 2단계

**Tier A — 제품 코드 무변경 하네스(권장 1순위, 위험도 최저).** 기존 공개 API만으로 관찰:
- `Simulation::enableSleepDiagnostics/observeSleepRuntimeDiagnostic` (`Simulation.h:70-74`) → 실제 수면 세션·gross 회복·중단사유.
- `Simulation::onCoreContextOutcome` → 수유 Feed 수행 사건(actor/target/action; `test_postpartum_recovery.cpp:26-50`가 이미 사용).
- `Simulation::captureSnapshot()` 분 단위 차분 → `needs`, `pregnancies().all()`, `births().all()`, 재고 count, `lifeStage`, `health` 단계.
- `observeResidentPresentation`/공개 조회 API → 위치·수면 맥락·건강 단계.
- 그림자 원장(`ReproductiveShadowLedger`)은 하네스가 소유하는 순수 구조체(저장 안 함). 실제 사건(식사 1단위·음수 1단위·수면 분·Feed 1회)은 공개 사건/진단/증분으로 귀속하고, 부족한 "노동 분"은 기존 P18 시간 분류(`docs/evidence/p18/README.md`, `Tools/p18_budget.py`)를 재사용해 행동 유형별 실제 분을 센다.
- 한계: "그 분의 식사 1회"와 "욕구 decay"를 스냅샷 차분만으로 100% 분리하기 어려운 경우가 있을 수 있다. 이 경우 Tier B로 간다.

**Tier B — 옵트인 관측 훅(필요 시, 기본 꺼짐).** `SimulationSleepDiagnostics`와 동일한 승인 패턴으로:
- 새 순수 헤더 `Source/LifeLensCore/include/lifelens/ReproductivePhysiologyShadow.h` — 원장 구조체·순수 누적 함수·unknown 처리.
- `Simulation.h`에 `enableReproductiveShadow(bool)` + `observeReproductiveShadow(CharacterId) const`(SleepDiagnostics와 동일 형태).
- `Simulation.cpp`의 기존 이벤트 지점(식사 차감 `:4081-4092`, 음수 `:4093-4095,4234,4249,4256-4258`, 수면 회복 `:4106-4111,4337-4342`, 수유 완료 `ContextActionRuntime.cpp:1212-1217`, 임신 갱신 직후 `Simulation.cpp:5070` 뒤)에 `if(reproductiveShadowEnabled_)` 관측 호출만 추가. **상태·분기·RNG·이벤트 문자열 불변.**
- 이 단계에서도 `Pregnancy.h`는 건드리지 않는다.

### 5.3 그림자 원장이 기록할 필드(제안, 논리)

| 필드 | 의미 | 단위/형식 | unknown 처리 |
|---|---|---|---|
| `actualMeals`, `actualDrinks` | 실제 식사·음수 완료 횟수 | count/사건 | 0과 unknown 구분(관측 시작 전 unknown) |
| `intakeFoodUnits`, `intakeWaterUnits` | 실제 차감된 식품·물 단위 | count | g/mL 변환 금지, `referenceOnly` 플래그 |
| `referenceEnergyIn_kJ` | C03/C01 참조로 계산한 참고 섭취 에너지 | kJ | 성분 unknown이면 `unknown` |
| `maternalEnergyStore_kJ` | 산모 에너지 비축 | kJ | **항상 unknown으로 시작**(현행 저장에 없음) |
| `energyBalance_kJ` | 참고 수지(섭취−BMR−활동−임신−수유) | kJ | 알 수 없는 항목 있으면 `partial` |
| `sleepMinutesCredited` | 실제 수면 회복이 적용된 분 | 분 | 0과 구분 |
| `sleepGrossRecoverySum`, `sleepNetRecovery` | 수면 회복 합/순 | 지수 | — |
| `workMinutes` | 실제 노동 행동 분(이동·대기 제외) | 분 | — |
| `referenceWork_kJ` | C02 참조 노동 비용 | kJ | PAR 미확정 표시 |
| `gestationalWeek`, `stageFactor` | 임신 경과(기존 값) | 주, 무차원 | — |
| `legacyPregnancy{nutrition,fatigue,health,stress}` | 기존 제품 값 그대로(읽기만) | 지수 | — |
| `derivedBurden{energy,water,sleep,load}` | 실제 입력에서 파생한 부담 진단 | 지수/참고 | 입력 unknown이면 unknown |
| `derivedRecovery{...}` | 실제 충족에서 파생한 회복 진단 | 지수/참고 | 동일 |
| `deficitMinutes`, `cumulativeDeficit_kJ` / `_mL` | 부족 지속 분·누적 부족 | 분, kJ/mL | 값 없으면 unknown |
| `pregnancyOutcome` | 진행/출산/사망/중단(기존 사실) | enum | — |
| `postpartumPhase` | `observePostpartumRecovery` 결과(읽기만) | enum | — |
| `nursingFeeds`, `nursingCaregiverCost` | 수유 Feed 횟수·현행 모체 지수 비용 | count, 지수 | — |
| `referenceMilkProduction_kJ`, `referenceMilkWater_mL` | C05/C06 참조 생산 비용(실제 생산 없음) | kJ, mL | 생산 lot 없음 → 참고 계산만 |

### 5.4 예상 수정 파일 목록과 위험도 (Phase 2-A, 승인 후)

| 파일 | 변경 | 위험도 | 이유/충돌 |
|---|---|---|---|
| `Source/LifeLensCore/include/lifelens/ReproductivePhysiologyShadow.h` (신규) | 순수 원장·누적 함수·unknown 태그 | **낮음** | 신규 파일, 기존 의존 없음 |
| `Source/LifeLensCore/tests/test_reproductive_shadow_observation.cpp` (신규) | 그림자 켬/끔 제품 바이트 동일·원장 차이·복원 동일 | 낮음 | 신규 |
| `Source/LifeLensCore/CMakeLists.txt` | 신규 테스트 등록(1줄) | 낮음 | 다른 PR과 1줄 충돌 가능 |
| `Source/LifeLensCore/include/lifelens/Simulation.h` | 옵트인 플래그·조회 API(기본 꺼짐) | 중간 | 공개 헤더, 다른 PR과 hunk 충돌 가능 |
| `Source/LifeLensCore/src/Simulation.cpp` | 관측 훅(기본 꺼짐, 상태·RNG 불변) | **높음** | 6천 줄 핫 파일, 열린 PR #1747/#1650/#1646/#1623/#1615 등이 수정 중 — 반드시 최신 main rebase 및 해당 PR 소유 hunk 분리 |
| `Source/LifeLensCore/src/ContextActionRuntime.cpp` | 수유 완료 관측 훅 1곳(기본 꺼짐) | 중간 | #1747 등 수정 PR과 분리 확인 필요 |
| `Tools/verify_l03_shadow_matrix.*` (신규 하네스) | 3시드×군×1/7/30일·저장복원·원장 비교 | 낮음 | 신규 |
| `Source/LifeLensCore/include/lifelens/Pregnancy.h` | **변경 없음(HOLD)** | — | 승인 전 절대 수정 금지 |
| `Source/LifeLensCore/src/SimulationSnapshot*.{h,cpp}` / codec | **변경 없음** | — | 그림자 비저장 |
| `docs/AUTONOMOUS_ARTIFICIAL_LIFE_PROGRESS.md`, `tasks/WORK_STATE.md` | 장부 등록은 Dot/총괄 절차 | 낮음(문서) | 열린 PR이 편집 중 — 별도 조율 |

**Tier A만으로 쓰면 위 표 중 제품 소스 수정은 0개**(하네스·문서만). 권장 순서: Tier A로 1차 실증 → 부족한 사건 귀속만 Tier B로 보강.

### 5.5 그림자 관측의 금지 사항

- 그림자 계산 결과를 기존 `PregnancyState.health/fatigue/nutrition/stress`에 덮어쓰기(금지).
- 기존 `needs`·`HealthState`·`BirthOutcome`·`PregnancyBook` 변이(금지).
- 그림자 로그를 Web DTO·UI·AI 목표·의사결정에 연결(금지).
- 그림자 켬 상태로 저장 파일을 만들어 배포(금지).
- 실패·사망·출산 성공을 하네스가 강제(금지).

---

## 6. 1·7·30일 통제 대조 시험 매트릭스

### 6.1 공통 조건

- **동일 시작 저장**: 각 시드의 기준 임신 저장(byte-identical)을 모든 군에 복원한 뒤 개입만 다르게 준다. 개입은 기존 입력 경로(제공·계획·시설·수원 유무)로만 주고, `PregnancyState`·`HealthState`·`Needs`를 직접 쓰지 않는다.
- **성공/생존 강제 금지**: 사망·유산·미임신·실패는 결과로 기록한다(사망 시 중단·관측 종료로 표시). 확률·계수 조정 금지.
- **시점**: 1일(1,440분)·7일(10,080분)·30일(43,200분). 프로덕션과 동일하게 **분 단위 step** 루프(일괄 Δ 호출 금지).
- **저장·복원 동일성**: 각 시점에서 ①연속 실행 vs ②중도 저장→복원→+1분 실행의 `captureSnapshot()` 바이트 동일, 그림자 원장 동일.
- **그림자 무해성**: 그림자 꺼짐 vs 켜짐의 제품 저장 바이트·이벤트·RNG 다음 표본 동일(I1~I3).
- **시드**: 기존 12/28 3시드 9군 원본을 1차 기준선으로 재사용하고, 같은 3시드로 아래 군을 추가한다. 신규 시드는 사전 등록(holdout) 후 별도 실시.

### 6.2 군별 대조표

| 군 | 축 | 대조 입력(동일 저장에서) | 정상군 | 부족/과부하군 | 그림자에서 기대하는 관측 차이(제품 결과는 불변) |
|---|---|---|---|---|---|
| G0 | 기준선 | 12/28 기존 9군(식사·수면·대기 계획) | 기존 기록 | 기존 기록 | 그림자 켜도 제품 바이트 동일 재확인. 기존 식사·수면 완료가 실제로는 임신 지수에 전달되지 않음(기준선) |
| G1 | 정상 섭취 vs 영양 결핍 | 실제 식품 접근·재고: 정상 경로 유지 vs 실제 접근 가능한 식품 재고 제거(먹을 수 없음) | 실제 식사·음수 완료 누적, 결핍 분 0에 가까움 | 식사 0·허기 상승, 결핍 분·누적 부족 증가 | `actualMeals`, `deficitMinutes`, `referenceEnergyIn` 차이. **임신 4지수는 기존과 동일해야 함**(그림자 단계) |
| G2 | 충분한 수면 vs 수면 부족 | 실제 수면 기회: 침상/쉼터 접근 정상 vs 부재로 야외·분절 수면 | 수면 회복 분·순 회복 정상 | 수면 분 감소·중단 증가·수면 부채 누적 | `sleepMinutesCredited`, `sleepNetRecovery`, 파생 수면 부담 차이 |
| G3 | 낮은 노동 부담 vs 과부하 | 실제 작업 계획: 자발적 작업 목표 최소 vs 지속적 실작업(채집·운반·제작 등) | 작업 분 낮음 | `workMinutes` 높음, 섭취·수면 시간 감소 | `workMinutes`, `referenceWork_kJ`, 수면·섭취 지연으로 인한 부담 차이 |
| G4 | 정상 임신 vs 건강 악화 | 기준 임신 저장(건강 양호) vs 실제 기존 경로로 만든 건강 악화 상태(오염 음수 노출·질병/부상 진행 등 기존 `HealthState` 경로; `PregnancyState` 직접 수정 금지) | `HealthStage::Well`, 임신 경과 정상 | Ill/Injured/Critical 단계, `health` 압력으로 욕구 증가 | `legacyPregnancy` vs 파생 부담의 괴리, 결핍·수면·건강 상호작용 관측. 출산·사망 결과는 강제하지 않음 |
| G5 | 출산 이후 정상 회복 vs 회복 부족 | 실제 출산 영수증이 있는 동일 저장에서 산후 수분·영양·수면 공급 정상 vs 부족 | `PostpartumRecoveryPhase`가 `Recovered`로 이동 | `NeedsSupport` 지속·회복 지연 | `postpartumPhase`, 실제 회복 지표·모체 부족 분 차이. 현행 게이트(1~7일·0.70)와 실제 회복의 불일치 관찰 |
| G6 | 수유(연결 경계) | 수유 가능 저장(출산 영수증·Baby)에서 실제 Feed 수행 vs 중단/대체 | `nursingFeeds`·모체 비용·아동 완화 관측 | 수유 감소 시 아동 섭취·모체 부담 변화 | 모체 고정 비용·아동 완화의 실제 이행 경계 확인. 새 lot·아동 흡수 계산은 참고 only |
| G7 | 교차 | G1×G2×G3의 대표 조합(저부담·충분 섭취·충분 수면 vs 고부담·결핍·수면부족) | 3요인 충족 | 3요인 결핍 | 요인별·상호작용 기여 분리, 이중 계산 없는지 확인 |

(필요 시 G4는 기존 건강 경로로 재현이 어려우면 독립 시드·실제 1/7/30일 관찰로 대체하고, 억지로 건강 상태를 주입하지 않는다. 재현 불가는 숨기지 않고 기록한다.)

### 6.3 시점별 관측·판정표

| 시점 | 필수 관찰 | 그림자 단계 합격 기준 | 실패(차단) 기준 |
|---|---|---|---|
| 0분 | 시작 저장 SHA, 그림자 초기 unknown 표시 | 양 군 시작 바이트 동일 | 시작 저장 차이 |
| 1일 | 섭취/수면/노동 사건 수, 결핍 분, 기존 임신 4지수, 저장 바이트, 원장 | G1·G2·G3 그림자 지표가 군별로 갈라짐. 그림자 켬/끔 제품 바이트 동일 | 그림자 지표가 전 군 동일(관측 실패) 또는 제품 바이트 변함 |
| 7일 | 위 + 중단 사유·수면 세션·수유 횟수(해당 군) | 1일 추세 유지·누적 부족·회복 관측 | 제품 결과(RNG·이벤트·지수)가 기준선과 달라짐 |
| 30일 | 위 + 사망/출산/산후 단계(발생 시), 복원+1 동일 | 30일까지 원장 차이 유지, 연속 vs 복원 바이트 동일, Native(필요 시 공개 WASM·390×844 Chrome) 동일 | 강제 생존 보정·임의 계수 도입·복원 불일치·2회 소비 |
| 저장/복원 | 각 시점 즉시 왕복 + +1분 | `captureSnapshot()` byte-identical, 원장 동일 | 1바이트라도 다름 |

### 6.4 반드시 함께 기록할 것

- 군별 **결과 분모**: 임신 시도·임신·출산·사망·중단 수. 성공률을 목표로 하지 않되, 자연 결과는 그대로 기록한다.
- 기존 12/28 증거와의 **비교 가능성**: G0은 기존 Library `libfile_1be64830ba6881919e4cd3d4bb6cd312`의 입력·조건을 그대로 재사용한다.
- 변경하지 않은 것: RNG 소비 순서·이벤트 문자열·저장 포맷·제품 계수.

---

## 7. 승인 필요 항목 목록 (Dot 검토 + 대표 명시 승인 경계)

### 7.1 Dot 검토 항목 (설계·계약 검토, 제품 변경 아님)

| # | 검토 대상 | 확인 요청 |
|---|---|---|
| R1 | 8계약 통합 경계(P07·P08·P11·L02·L03·L04·L05·L06)와 §2 단일 권위 표 | 상태별 write authority 1곳·이중 소비 차단 규칙이 타당한지 |
| R2 | §3 계수 근거표 | 참조 채택 vs 보류 구분, 저장소에 카드 원문이 없어 재설계 문서 §27.2/§31.2/§32.3/§35.1/§36만 인용한 한계 확인 |
| R3 | §4 저장 호환·unknown 처리·중립 이행 | v8/v9 바이트 불변·fail-closed·새 포맷 번호는 별도 승인 원칙 확인 |
| R4 | §5 그림자 관측(Tier A/B) | "1비트도 안 바꿈" 불변식·옵트인 훅 선례(SleepDiagnostics) 적합성, 예상 파일·위험도 확인 |
| R5 | §6 통제 매트릭스 | 군 정의(동일 시작 저장·성공/생존 강제 금지)·1/7/30일·복원 동일성·시드 재사용 타당성 |
| R6 | 장부·인계 절차 | 이 설계의 장부 L03/K10 반영 방식, Phase 2 착수 전 등록·C14 순서(Dot/총괄 절차) |
| R7 | Phase 2 구현 담당·범위 | 대표 지시(#1179 `8301250135`)에 따라 승인 후 Pickle이 `Pregnancy.h`·관련 최소 경로 구현·검증·Draft PR 인계; Dot은 검토·독립 검증·병합·배포·장부 |

### 7.2 대표님 명시 승인 항목 (이 항목들이 승인되어야 L03 STRICT HOLD를 범위 한정 해제)

| # | 승인 사항 | 선택지/권고 | 승인 전 상태 |
|---|---|---|---|
| A1 | **물리량 모델 채택 여부**: 에너지(kJ)·체수분(mL)·수면압을 새 단일 권위로 도입하고 기존 `needs` 지수와의 관계를 정한다 | ①그림자 참조 원장만 먼저(권고) → ②측정·교정 후 권위 전환 | 미승인 |
| A2 | **계수 제품 채택**: C04 임신 +1.168 MJ/일, C05 수유 +2.100 MJ/일, C06 모유 2.8 kJ/g·효율 0.8·수분 87%, C01 Schofield BMR 등 문헌 참조값을 제품 계수로 쓸지(범위·단계 포함) | 그림자 단계에서는 참조만. 제품 채택은 범위·분기 분해·체중 입력 확보 후 별도 | 미승인 |
| A3 | **임신 부담·회복 대체 정책**: `advancePregnancy`의 고정 누적(`Pregnancy.h:294-297`)을 실제 입력 파생으로 대체하는 시점·방식(기존 4지수 표시/DTO/저장 유지 여부 포함) | 그림자 실증 후 단계적 전환. 기존 S1·0.5 중립선은 기각 유지 | 미승인 |
| A4 | **L04 태아 상태·출산 결과 연결**: 태아 성장·손실·산모 상태를 출산 결과에 연결할지, 연결한다면 위험(유산·사망) 확률 모델은 별도 근거·승인을 받는다. 근거 없는 확률 생성 금지 | 1차는 진단만. 결과 연결은 별도 승인 | 미승인 |
| A5 | **L05 산후 회복 기준**: 현행 시간+긴급욕구 게이트(`PostpartumRecovery.h`)를 실제 회복(에너지·수분·수면·건강) 기반으로 바꿀지, 1~7일·0.70 경계는 유지/조정할지 | 현행 보존 → 그림자 실증 후 전환 | 미승인 |
| A6 | **L06 수유 비용·이행 경계**: 모체 비용을 생산 시 실제 에너지·수분 차감으로 바꾸고 milk lot→아동 실제 흡수로 연결할지, 수유 가능 월령(Baby 0~2세 = 사실상 730일)과 현행 지수 비용(`+0.018/+0.024`, 아동 `-0.58/-0.42`)을 대체할지 | 물질 이행 경계 먼저 설계·실증. 현행 지수와 이중 적용 금지 | 미승인 |
| A7 | **L02 사회 상태 분리 정책**: 결혼·연애 단계와 생물학적 임신을 분리할지(관계 30일·7일 정오 슬롯·RomancePair 요건 변경은 난수·이벤트 순서 변경을 동반) | 이번 L03 범위에서는 현행 보존, 별도 승인 | 미승인 |
| A8 | **저장 변경**: 새 필드·새 포맷 번호·마이그레이션 규칙(v8/v9 원본 보존, unknown fail-closed, 중립 이행) 승인 | 그림자 단계 비저장. Phase 2-B 별도 승인 | 미승인 |
| A9 | **Phase 2-A 그림자 구현 착수 승인**(제품 동작 0 변경): Tier A/B 범위·예상 파일·시험 매트릭스 | 승인 시 `Pregnancy.h` 무변경으로 착수 | 미승인 |
| A10 | **Phase 2-B 제품 구현 착수 승인**(HOLD 범위 한정 해제): `Pregnancy.h`·연결 경로 수정, 검증·Draft PR 인계 | Phase 2-A 실증·계수·정책 승인 후 | 미승인 |

> **HOLD 해제 경계:** A1~A10 중 어느 것도 자동 승인되지 않는다. L03 `Pregnancy.h` STRICT HOLD(#1179 `8278286509`)는 A8·A9·A10(및 관련 A3·A4)이 명시 승인되고 장부·C14 절차가 끝나기 전까지 유지한다. 이 문서와 향후 그림자 관측(Tier A/B)은 HOLD를 해제하지 않는다.

---

## 8. 최종 인수 6항목 요약 (Section 5 형식)

| # | 항목 | 내용 |
|---|---|---|
| 1 | **전체 조건** | L03(및 선행 P07·P08·P11·L02, 후속 L04·L05·L06)가 ①실제 섭취·노동·수면·수유 → 산모 부담·회복 → 태아 → 출산 → 산후 → 수유·아동 섭취의 단일 Core 권위 인과를 갖고, ②계수가 근거(28 카드·문헌 참조)와 민감도·실패 조건을 가지며, ③기존 저장 v8/v9 호환·무손실·fail-closed이고, ④그림자 관측으로 제품 1비트 변경 없이 검증되며, ⑤3시드 1·7·30일 통제·복원 동일성·Native/WASM/Chrome을 통과하고, ⑥대표 승인 후 구현·정식 인수를 거치는 것 |
| 2 | **기존 충족** | ①L03 원인 정적 증거(감사 2027-01-01, 줄 번호 최신 main과 일치 확인), ②3시드 9군 1·7·30일 실증(12/25·12/28, Native 27/27·WASM 9/9·Chrome 54/54·복원+1), ③28 카드·과학 참조 요약(재설계 검토 §27.2·§31.2·§32.3·§35.1·§36, Library `libfile_7350301d1ab4819187b658fa841b0cec`), ④P07/P08/P11/L02 기존 계약·시험(`test_daily_physiology_budget`, `test_sleep_saturation_recovery`, `test_family_planning_choice`), ⑤L04 기존 출산·계보·유전(`Birth.h`, `test_birth_genetics`), ⑥L05 기존 `PostpartumRecovery.h`·`test_postpartum_recovery`, ⑦L06 기존 수유 자격·비용·아동 완화(`Parenting.h`, `ContextActionRuntime.cpp`, `test_parenting`) |
| 3 | **이번 설계 충족** | ①실제 결함 대조(§1, 최신 줄 번호·기존 실증 재사용·우회 금지), ②인과관계·단일 Core 권위 표(§2, 12행·수지·이중 소비 차단), ③계수 근거표(§3, 출처·단위·범위·불확실성·민감도·실패·채택/보류), ④저장 호환·영속 영향(§4, fail-closed·중립 이행·바이트 경계), ⑤그림자 관측 설계(§5, 불변식·Tier A/B·파일·위험도), ⑥1·7·30일 통제 매트릭스(§6, 동일 저장·강제 금지·복원 동일), ⑦승인 목록(§7, Dot 검토 R1~R7·대표 승인 A1~A10) |
| 4 | **남은 구현·검증 조건** | ①Dot 검토(R1~R7)와 대표 승인(A1~A10), ②Phase 2-A 그림자 구현·3시드 1/7/30일·복원·제품 1비트 불변 실증, ③계수 채택 범위·민감도 실측(체중·성분·mL 등 unknown 해소), ④Phase 2-B `Pregnancy.h`·연결 경로 구현, ⑤v8/v9 호환·새 포맷(승인 시)·결정론 Native/WASM·390×844 Chrome·장기 100/365일·실제 자연 검증, ⑥공식 CI·C14·Dot 독립 검증·병합·배포·장부 반영 |
| 5 | **정확한 `origin/main` SHA & 근거 파일** | `bd0728a8abaf8f8f731381e36d10bd69bb06218c`(2027-01-02 16:02:52 KST; 제품 소스 동일 `1c1881150dbbc03243b322ea305ac7af7e1873cf`). 근거(줄 번호 `bd0728a8a`): `Pregnancy.h:14-15,55-125,128-141,143-152,197-271,274-299`; `Birth.h:68-177`; `PostpartumRecovery.h:11-28,30-45,50-97`; `Needs.h:5-24`; `Health.h:118-158,189-206`(147-158 건강 욕구 압력, 189-206 결핍); `LifeStage.h:50-70`(52-53 Baby, 54-55 Toddler, 66-69 단계 프로필); `SimulationRuleset.h:12-16,21`; `PhysiologyBalance.h:9-49`; `Planner.h:13-57`; `Civilization.h:175-199`; `SettlementProgression.h:246-271`; `SleepEnvironment.h:8-65`; `Parenting.h:68-76,94-105,329-332,420`; `ContextActionRuntime.cpp:1130-1217`; `Simulation.cpp:4081-4095,4106-4121,4234-4258,4337-4348,4543,5060-5142,5144-5211,5639-5784,5869-5870,6143,6153,6208`; `SimulationSnapshotCodecLegacy.cpp:512-529,734-750`; `WebClientBridge.cpp:2212-2215`; `docs/rearchitecture/LifeLens_rearchitecture_2026-12-10_final_review.md` §27.2/§31.2/§32.3/§35.1/§36; `docs/evidence/p18/README.md`; `lifelens-audit/l03-k03-audit-2027-01-01.md`; #1179 `8054694866`·`8055132655`·`8278286509`·`8301159410`·`8301175742`·`8301250135`; Library `libfile_1be64830ba6881919e4cd3d4bb6cd312`, `libfile_136e2ae4fd048191a19576a984aa116c`, `libfile_7350301d1ab4819187b658fa841b0cec` |
| 6 | **전체 인수 후보 여부** | **NO** — 승인 전 설계 단계. 기존 L03는 여전히 "조건 불일치 · 대표 HOLD, 제품 미변경"이고, 이 문서는 설계·증거·시험안·승인 목록만 제출한다. 전체 L03(및 L04~L06) 인수는 승인·구현·검증(Dot 독립 검증·병합·배포·장부) 이후 별도 판정 |

---

## 부록 A. 이 문서가 하지 않은 것

- `Pregnancy.h`·`Birth.h`·`PostpartumRecovery.h`·`Needs.h`·`Health.h`·`Parenting.h`·`Simulation.cpp`·코덱·장부 문서 수정 **0건**.
- 브랜치·PR·댓글 외 GitHub 쓰기 0(이 문서에 대한 #1179 인계 댓글 1건만 게시).
- 임의 계수·새 사망/유산 확률·저장 포맷 변경·생존/출산 보장 0건.
- 기존 실증 수치 재계산·덮어쓰기 0건(기록 인용).

## 부록 B. 참고 문서·증거 위치

- 감사: `/workspace/lifelens-audit/l03-k03-audit-2027-01-01.md`
- 기준 소스 스냅샷(읽기 전용 사본): `/workspace/l03-design/snapshot/1c1881150/` (`Pregnancy.h`, `Birth.h`, `PostpartumRecovery.h`, `Needs.h`, `Health.h`, `Character.h`, `LifeStage.h`, `FamilyProgression.h`, `Romance.h`, `Relationship.h`, `Genealogy.h`, `Genetics.h`, `LifeCycle.h`, `SleepEnvironment.h`, `SimulationRuleset.h`, `SimulationSnapshotVersions.h`, `SimulationSnapshot.h`, `DependentRest.h`, `SimulationSleepDiagnostics.h`, `PhysiologyBalance.h`, `Parenting.h`, `Simulation.cpp`, `ContextActionRuntime.cpp`, `rearch_final_review.md`)
- 장부 스냅샷: `/workspace/l03-design/refs/` (최근 #1179 댓글 인덱스)
