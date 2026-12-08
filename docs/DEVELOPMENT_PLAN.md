# LifeLens 개발 계획 — 통합 진입점

상태: 정식 실행 진입점. **[통합 개발 장부](AUTONOMOUS_ARTIFICIAL_LIFE_PROGRESS.md)** 한 곳에서 A/B/C/D 분야, 기존 M0~M11, R1~R6, G00~G12 및 하위 인수 상태를 관리한다. 이 진입점에 상태표를 복제하지 않는다.

## 단일 관리 위치

| 관리 항목 | 해당 항목의 정식 원본 |
| --- | --- |
| 전체 작업 목록·상태·의존성·인수 | [통합 개발 장부](AUTONOMOUS_ARTIFICIAL_LIFE_PROGRESS.md) |
| 다음 실제 행동·작업 재개 체크포인트 | [WORK_STATE](../tasks/WORK_STATE.md) — 장부 ID/PR 연결 |
| 사용자 승인 우선순위 및 연구 R1~R6 | [#1179](https://github.com/sjLim91/lifelens-ue/issues/1179) |
| 제품 전체 로드맵·인수 계약 | [DEVELOPMENT_MILESTONES](DEVELOPMENT_MILESTONES.md) |
| G1/AL 및 기존 86개 개발 단위 정의 | [자율 인공생명 마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) |
| 기존 86개 인수 증거·호환 집계 | 통합 개발 장부 내 M 행 (기존 인수 유지; 후속 범위와 중복 집계 금지) |
| 연구 원리→실제 코드→실험 매핑 | [R1~R6 실행 명세](research/LIFELENS_R1_R6_EXECUTION.md) |
| 그래픽 상세 인수 계약·시점별 증거 | [그래픽 V4 계획](graphics-v4/MASTER_PLAN.md), [진행표](graphics-v4/PROGRESS.md) |
| 동시 작업·파일 충돌·인계 | [TEAM_BOARD](../tasks/TEAM_BOARD.md), [HANDOFF_LOG](../tasks/HANDOFF_LOG.md) |
| 실제 변경 및 검사 상태 | [main](https://github.com/sjLim91/lifelens-ue/commits/main/), [PR](https://github.com/sjLim91/lifelens-ue/pulls), [Actions](https://github.com/sjLim91/lifelens-ue/actions) |

## 현재 정책 적용 방식

- 작업 비중·우선순위의 승인 원본은 #1179다. 현재 승인값은 주민 AI·창발적 문명 40%, 자연생태계 30%, Core 성능·안정성 20%, 그래픽·UI 10%이며 완료율이 아닌 실질 노력 목표다. 새 승인으로 바뀌면 #1179와 통합 개발 장부에 반영하고 WORK_STATE의 다음 행동을 연결한다.
- 선행 장애와 공통 계약을 먼저 처리하고 독립 작업은 병렬로 진행한다. 하나의 정식 제품과 기존 Core 권위를 유지한다.
- 기존 86개 단위와 G1/AL의 인수 조건·완료 이력을 유지한다. R1~R6·G00~G12 및 세부 체크포인트를 동일 장부에 두고 부모/연계 ID·선행 조건을 기록한다. 기존 M 완료를 후속 창발성/그래픽 완료로 오인하거나 중복 집계하지 않는다.
- 실제 최신 main과 열린 PR을 확인하고 기존 기능을 중복 구현하지 않는다. 설계 변경이 필요하면 승인 범위를 대조한다. 이미 승인된 범위의 독립 작업은 실제 구현·검증·병합·배포·인계로 이어간다.
- [2026-10-04 실행 순서](CURRENT_EXECUTION_ORDER_2026-10-04.md), 과거 WORK_STATE 항목, PROJECT_STATUS와 날짜별 인수 문서의 현재 표시는 작성 당시의 기록이다. 최신 우선순위를 덮어쓰지 않는다. 과거 인수 계약 자체는 유지한다.

## 개발 단위 분해 원칙

통합 장부의 분야 → 시스템 소유 색인 → 기존/보강 ID → 실제 인수 증거 구조를 사용한다. 시스템 색인은 상태를 복제하지 않는다. 각 작업은 주 소유 ID·교차 의존·기준선·산출물·실패/성공 조건·승인 범위를 명확히 하고 실제 구현 단위가 너무 크면 같은 부모 아래에서 쪼갠다. 하나의 구현/검증을 중복 개발하거나 중복 완료 집계하지 않는다. 신규 장기 기능은 기존 로드맵 및 승인과 선행 물리/생태/인지 계약 확인 후 범위를 정한다. 기존 M 인수와 R/G 상세 계약은 유지한다.

## 갱신 규칙

전체 작업 상태·인수 판정은 통합 개발 장부에서만 갱신한다. WORK_STATE는 실행 체크포인트 및 장부 ID/PR 링크, G/R 상세 파일은 계약·시점별 검증 증거만 관리한다. PR/이슈/검증 자료를 링크한다. 이 진입점에는 숫자 진척도나 매일의 작업 목록을 별도 복제하지 않는다. 과거 기록을 현재 값으로 덮어쓰거나 완료를 임의로 승격하지 않는다. 증거 작성 규칙은 [검증 기준](VALIDATION.md)을 따른다.
