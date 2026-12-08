# LifeLens 검증 및 완료 기준 — 통합 진입점

상태: 정식 검증 진입점. 기존 테스트와 승인 범위를 낮추지 않는다. 이 문서 자체는 제품 기능을 구현·검증했다는 증거가 아니다.

## 완료 판정의 공통 계약

| 단계 | 요구 근거 |
| --- | --- |
| 구현 | 실제 Core/Web 코드 경로 및 변경 diff |
| 격리 검증 | 재현 명령, 입력/시드/저장, 대조군, 결과 및 실패 로그 |
| 공식 CI | 정확한 PR head의 필수 workflow 결과 |
| 병합 | 실제 main의 커밋 및 변경 트리 |
| 배포 | 기존 승인 범위 내 GitHub Pages 배포 및 실제 공개 런타임 출처 |
| 관찰 검증 | 실제 브라우저에서 대상 시나리오와 오류/저장/표시 정합성 |

문서만 바뀐 PR은 제품 동작 인수나 성능 검증을 주장하지 않는다. 해당 문서의 링크·참조·장부 정합성, 적용되는 공식 CI를 검증한다. 코드 변경 시 아래의 원래 게이트를 적용한다.

- Core: CMake/CTest, 결정론 및 대상 인과 회귀.
- Web/Core 경계: Preflight, Web WASM, Web Typecheck/build, runtime resilience/contract.
- 배포: 해당 변경에 적용되는 Web Runtime Release, Pages Preview, External Probe. 문서 전용 PR은 불필요한 새 제품 배포를 요구하지 않는다.
- 통제 fixture와 자연 무개입 관측을 구분한다. 한 시드의 성공으로 문명 전체를 완료 처리하지 않는다. 100/365/1000일 및 계산 여건에 맞춘 장기 결과, 실패·지식 소실·멸종도 기록한다.
- 성능만 수정한다면 동일 조건 결과 및 저장/결정론 동등성을 입증한다. 의도적인 규칙 변경은 인과 차이와 승인 범위를 기록한다. Core 연산/렌더 비용을 분리하고 고속 진행에서 인과를 생략하지 않는다. 기존 모바일 프레임 간격 50ms 목표 및 물리 실기기·발열 제외 승인을 유지한다. 목표 미달 개선 배포는 기존 승인 범위에서만 허용하며 완료와 구분한다.

기존 M 인수와 연구/그래픽 후속 인수를 분리한다. 새로운 인수 상태는 통합 장부에 해당 ID·근거·선행 조건과 함께 기록하며, 자연 발생이나 물리 기기 검증을 요구하지 않는 항목에는 해당하지 않는 게이트를 강제하지 않는다. 기존 승인으로 보류된 항목은 활성 완료율의 실패로 취급하지 않는다. 장부 합계는 기존 M 호환 집계만 유지하고 R/G/하위 항목을 더하지 않는다.

## 개발 단위 정밀화 인수 계약

통합 장부의 시스템 소유 색인은 전체 ID를 정확히 한 번 분류해야 한다. 보강 행의 선행 ID는 존재해야 하며 새 행 사이에 순환 의존성을 만들지 않는다. 기존 기능의 후속 인수는 현행 실행점과 검증 범위부터 확인한다. 실제 PR에는 해당 ID, 현재 실행 경로/미지원, 고정 입력·대조·측정·실패 조건, CI/병합/배포 범위와 잔여 한계를 기록한다. 자연 결과/통제 fixture/검증 도구/문서만 변경을 분리한다. 정책 보류와 장기 확장 후보는 활성 완료의 실패나 임의 구현 승인으로 계산하지 않는다.

## 소스 건전성 검증

- **후보는 증거가 아니다.** 고정한 최신 main과 열린 PR의 범위를 기록한다. Web/Core/WASM 소스와 의존성, 중복 로직·분기, 실험 잔재, 자산·모션, 테스트·빌드·CI 및 Unreal/AppDeploy 흔적을 분담해 점검한다. 컴파일/번들·동적 참조·ABI/보존 저장·자산 패키징/런타임·테스트/수동 워크플로 진입점을 교차 확인한다. 근거가 없거나 미확인 경로가 있으면 유지한다.
- **정리의 인수.** 전후 파일 수/바이트, 배포 번들 및 WASM 크기, 실제 실행/성능 또는 해당 없음의 이유를 기록한다. 적용 범위에서 동일 저장·시드 인과/결정론·복원, 그래픽/모션, 모바일 프레임·메모리, 빌드·공식 CI·실제 브라우저를 비교한다. 복구·안전 모드·호환성·계획 기반·유효한 검증·연구와 이력은 보존한다. 삭제량을 품질이나 기능 완료로 환산하지 않는다.
- **지속 검사.** 첫 단계인 [Source Health Report](../.github/workflows/source-health-report.yml)는 Git 추적 원본의 바이트/파일과 바이트 동일 경로를 보고하고, PR 결과를 해당 PR 기준 트리와 비교한다. 리포트는 배포 크기·메모리나 미사용 판정이 아니며 개발을 차단하지 않는다. 이후 Web 호출/의존, Core/WASM 링크·ABI, 자산 로딩, 빌드·CI 및 중복 로직에 맞는 검사를 각각 검증한 후 확장한다. 기존 후보와 신규 유입을 분리하고, 오탐의 보호 근거와 수동 검증을 확인한 검사만 차단 대상으로 승격한다.

## 상세 기준과 증거의 정식 위치

| 검증 분야 | 원본 |
| --- | --- |
| 전체 개발 인수/통합 장부 및 기존 86단위 | [로드맵](DEVELOPMENT_MILESTONES.md), [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md), [통합 개발 장부](AUTONOMOUS_ARTIFICIAL_LIFE_PROGRESS.md), [장부 검사 도구](../Tools/validate_masterplan_tracking.py) |
| 인과/권위 | [권위 경계 계약](architecture/AUTONOMOUS_LIFE_AUTHORITY_BOUNDARIES_v1_2026-10-12.md), [AL-1](AL1_CORE_ACCEPTANCE_2026-11-12.md), [AL-2](../tasks/AL2_PRODUCTION_GOALS_2026-11-15.md) |
| 장기 균형·생태 | [균형 계약](SIMULATION_BALANCE_CONTRACT_V2.md), [장기 감사](../tasks/CURRENT_MAIN_LONGRUN_AUDIT.md), [#1179](https://github.com/sjLim91/lifelens-ue/issues/1179) |
| 연구 | [R1~R6 세부 인수](research/LIFELENS_R1_R6_EXECUTION.md) |
| 그래픽 | [V4 계획](graphics-v4/MASTER_PLAN.md), [QA 매트릭스](graphics-v4/QA_MATRIX.md), [진행표](graphics-v4/PROGRESS.md) |
| CI | [워크플로 파일](../.github/workflows/), [Actions](https://github.com/sjLim91/lifelens-ue/actions), [CI 범위 규칙](CI_SCOPE_AND_DEDUPLICATION_2026-10-13.md) |
| 실제 실행/배포 | [공식 제품](https://sjlim91.github.io/lifelens-ue/), 해당 PR/Actions와 tasks/evidence·docs/evidence 등 원본 증거 |

증거 기록에는 기준 main/head, 테스트 입력, 기대값, 실제값, 재현 명령, 적용 범위 및 미검증 사항을 포함한다. 과거 인수 보고서의 수치는 해당 커밋에 한정한다. 실제 CI 성공, 브라우저 크기 모사와 실제 기기 성능, Core-native와 모델 추론을 구분한다. 문서 간 충돌을 해결하는 절차는 [AGENTS](../AGENTS.md)를 따른다.
