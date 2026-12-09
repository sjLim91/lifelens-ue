# LifeLens 제품 설계 기준 — 통합 진입점

상태: 정식 설계 참조 체계. 기존 명세의 조항과 승인 범위를 변경하지 않는다.

## 제품의 목적과 불변 조건

LifeLens는 관찰자가 직접 지시하지 않아도 개인의 생존, 경험, 관계, 기술과 환경의 상호작용으로 사회와 문명이 형성·변화하는 세계를 지향한다. 장기 목표는 개방형 문명 발전이며, 현실 인류 수준 또는 무한 발전이 이미 구현되었거나 보장된다는 뜻은 아니다.

- 신규 세계는 성인 남녀 각 2명, 초기 문명 인프라 0, 사전 지정 커플 없이 시작한다. 기존 시드·GUID·저장 계약을 유지한다.
- 주민은 관찰·경험·기억·전달받은 정보로 판단한다. 시간이나 외부 스크립트로 기술·문명·생존·출산·지식 전승을 강제하지 않는다.
- 물리 결과·자원·시간은 실제 Core 실행에서 발생한다. 자연환경과 생태계는 실제 생활 조건이다. 발전·정체·쇠퇴·멸종·재발견 모두 허용한다.
- 관찰 화면은 실제 Core 사실을 표현한다. 한국어 사용자 UI와 기존 무비용 운영 원칙을 유지한다.

## 설계 분야별 원본 (상세 규칙의 권위)

| 분야 | 상세 기준 |
| --- | --- |
| 전체 제품·생애·관계·사회 | [Master Design Spec v1.1](LIFELENS_SPEC_v1.1.md) — 원본 절 번호 유지 |
| 장기 문명·기술·발명 | [문명 North Star](OPEN_ENDED_CIVILIZATION_NORTH_STAR.md), [발명](OPEN_ENDED_INVENTION_v1.md), [M8 구현과 인수](../tasks/M8_EMERGENT_ARTIFACTS_2026-11-14.md) |
| 주민 인지·판단·학습 | [자율 인공생명 마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md), [인지 계층](COGNITIVE_AGENT_LAYER_v1.md), [M1 인수](../tasks/M1_RESIDENT_MIND_2026-11-16.md), [AL-2](../tasks/AL2_PRODUCTION_GOALS_2026-11-15.md) |
| 세계·지형·이주 | [세계 구조 v2](WORLD_ARCHITECTURE_v2.md), [세계 생성·청크·이주](WORLD_GENESIS_CHUNK_MIGRATION_v1.md), [지구·인간 기반](EARTH_AND_HUMAN_FOUNDATION.md) |
| 시간·기후·자원·생태 | [시간·동적 환경](TIME_AND_DYNAMIC_ENVIRONMENT.md), [생태 과정](PROCEDURAL_ECOLOGY_LIFECYCLE_2026-10-13.md), [환경](PROCEDURAL_ENVIRONMENT_2026-10-13.md), [야생동물과 생존](WILDLIFE_SUBSISTENCE_2026-10-20.md) |
| 그래픽·관찰 | [시각 참고 계약](FIELD_VISUAL_REFERENCE_CONTRACT_2026-11-19.md), [그래픽 V4 계획](graphics-v4/MASTER_PLAN.md), [시각 품질](VISUAL_SOURCE_QUALITY_STANDARD.md) |
| 공통 제약 | [하드코딩 정책](HARDCODING_POLICY.md), [무비용 자산 정책](ZERO_COST_ASSET_POLICY_v1.md), [설계 결정 기록](DECISION_LOG.md) |

Master Design Spec의 Unreal 구현·플랫폼 절은 역사 기록이며, 현재 런타임은 [실행 구조](../ARCHITECTURE.md)를 따른다. 원본이 지정한 도메인별 최신 companion 우선 규칙을 유지한다. 이 진입점의 요약은 원본 상세 조건을 대체하지 않으며 새로운 기술·제품 범위를 승인하지 않는다.

실제 구현 상태와 개발 순서는 [개발 계획](DEVELOPMENT_PLAN.md), 인수 방법은 [검증 기준](VALIDATION.md)을 따른다. 기존 원본은 삭제·이동하지 않는다.

현실성 확장(2026-12-09)의 물량·신체·건축/실내 범위는 [확정 경계](DECISION_LOG.md#현실성물리량실내-생활-범위-승인)와 [기존 공식 장부](AUTONOMOUS_ARTIFICIAL_LIFE_PROGRESS.md#현실성물리량실내-생활-범위-재산정-2026-12-09)를 따른다. 원시 시설/독립 행동을 재사용하고 새 물리/생리/공간 계약은 기존 권위를 분기하지 않는다.
