# R2 — 자율 생산에서 보유 설계가 선택되는가

기준 main: `80da60845f4c2b894f30d3ddd04b345acb85bc8e`, 공식 다섯 진입점과 [#1179](https://github.com/sjLim91/lifelens-ue/issues/1179), [#1190](https://github.com/sjLim91/lifelens-ue/pull/1190) 참고. 로컬 CMake Release 아카이브의 실험 관련 `WildlifeEcology.h`, `ResidentProductionPlan.cpp`, `ArtifactInvention.h`, `CivilizationDecision.h` 파일 해시를 main과 대조했다. 제품 코드·설정 변경은 없다.

## 방법·재현

각각 신규 월드에서 생성한 4개 시드의 저장본을 두 군에 똑같이 사용했다. 주민 위치에 유한한 물 노드(20단위)를 두고 점토 12단위, 갈증 0.37, 호기심 0.45, 제작 숙련도 0.9로 맞췄다. 욕구 기본 누적만 멈추고, 기존 이동·자원·실패·우선순위 로직은 그대로 두었다. 보유군에만 이전 성공을 나타내는 점토 용기 설계 1건을 삽입했다. 다른 물자·대상 계획·직접 명령·행동 토큰은 주입하지 않는다. Core의 정상 `Simulation::step()`을 180분 진행한다. 저장 객체를 직접 복원한 실행과 인코딩·디코딩 후 복원 실행의 최종 저장 전체를 바이트 단위로 비교한다.

저장소 루트에서 `CORE_BUILD`를 같은 소스의 CMake Release 빌드 디렉터리로, `HARNESS`를 이 실험 파일이 있는 디렉터리로 지정한다.

```sh
c++ -std=c++17 -O2 -DNDEBUG -ffp-contract=off -I Source/LifeLensCore/include "$HARNESS/r2_autonomous_probe.cpp" "$CORE_BUILD/liblifelens_core.a" -o /tmp/lifelens-r2-autonomous-probe && /tmp/lifelens-r2-autonomous-probe
```

## 결과 — 통제 시드 내 미관측

8개 실행 모두 +1분에 Core에서 물 노드를 감지했다. 보유군만 `proposeArtifact`에서 용기 설계를 후보로 냈다(4/4 대 0/4). 그러나 180분 동안 어느 군에서도 대상 작업 토큰, 제작 시각, 작업/재료 영수증, 물체, 내구도 또는 대상 생산 계획이 나오지 않았다. 각 실행 내 재생은 바이트 일치했다. 아래 이동은 실제 그리드 위치의 분별 변화 합으로, 용기 제작을 위한 이동은 아니다.

| 시드 | 양쪽의 첫 실제 문명 행동 (+1분) | 각 군 이동량 | 각 군 점토 종결 |
| --- | --- | ---: | ---: |
| 874213954 | 재고 더미 구성 실험 (`OrganizeStockpile`) | 28칸 | 3 |
| 874213955 | 재고 더미 구성 실험 | 28칸 | 3 |
| 874213956 | 부싯돌 채집 (`Gather`) | 56칸 | 12 |
| 874213957 | 재고 더미 구성 실험 | 24칸 | 0 |

갈증 0.37과 물 감지는 용기 제작을 강제하지 않는다. 이 실험은 주민 위치에 접근 가능한 물을 두었으므로, 기존 Core가 용기 없이 직접 마실 수 있다. 따라서 이 설정은 운반이 필요한 물 부족을 재현하지 않으며, 별도 운반 실험은 개인이 알고 있는 유한 수원이 직접 마실 수 없는 거리일 때 검증한다. 초기 `urgentSurvivalProvisionDecisionAtPosition`은 모두 None이고, `Drink` 목표는 0틱이었다. 따라서 관측된 선택 차단을 갈증에 의한 긴급 생존 선점으로 돌릴 근거는 없다. 이 실행에서는 양쪽이 동일한 경쟁 작업을 선택했다. 점토 감소는 용기 비용으로 계상하지 않는다. 자연 시드 발생률, 다른 물 부족 정도, 재료 교체, 맥락 전이, 사용 마모 또는 일반적인 자율 제작 불가능은 이 결과가 입증하지 않는다.

## 두 경로와 다음 변경의 경계

1. `CivilizationDecision.h::bestExperimentDecisionAtPosition`: 대상 없는 경쟁 슬롯에서만 `ComposeMaterials` 후보를 구성한다. 설계 ID는 해당 명령의 `resourceNode`에 있고 `technique`는 `None`이다. 점수는 `proposeArtifact`의 물성·재료·숙련 근거이며, 그 설계가 현재 인지한 특정 생산 문제를 해결하는지를 명시적으로 목표에 묶지 않는다.
2. `ResidentProductionPlan.cpp::recordProductionStep/nextProductionStep`: 기존 #1032 생산 목표는 레시피가 있는 `TechniqueId`만 정식 목표로 받는다. `ResidentProductionPlan.h`의 목표 재고와 `ResidentProductionPlanCodec.h`의 검증도 그러하다. 따라서 우연히 통합 슬롯에서 구조 설계 실험이 선택되는 것과 지속되는 설계 기반 생산 목표는 다른 사실이다.
3. 가장 작은 제품 후보는 새 계획기를 추가하는 것이 아니라, 검증된 개인 설계가 현재 관찰한 부족(예: 물 운반)을 실제로 해결할 때만 기존 생산 목표에 **종류가 명시된 설계 ID**를 연결하는 것이다. 목표 재고는 해당 설계의 실제 사용 가능한 물체수를 세고, 작업은 기존 `ComposeMaterials`의 비용·시간·실패/생존 경로를 재사용한다. 동일 설계만 실행하려면 현재 `executeArtifactTrial`의 최우선 재제안 검증과 어떤 관계인지 명시해야 한다. 목표 ID는 저장 호환성·완료 영수증·관찰 API 의미에 영향이 있으므로 리팩터를 먼저 덮어쓰지 않는다. 기존 레시피 저장 복원, 새 목표 저장/중단/재개, 충분/부족 재료, 해결되지 않은 물 수요, 안전 선점 대조를 먼저 정의한다.

[원시 실행 자료](evidence/r2-autonomous-probe.log).
