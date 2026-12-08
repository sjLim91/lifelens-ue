# AGENTS.md — LifeLens Agent Entry Point

이 저장소에서 작업하는 모든 AI 에이전트는 **이 파일을 먼저 읽는다.**

## 0. 정식 참조 체계와 우선순위

모든 작업은 다음 다섯 진입점에서 시작한다. 상세 계약은 해당 진입점이 연결한 원본에 있으며, 원본을 읽지 않고 요약만으로 구현하지 않는다.

1. [AGENTS.md](AGENTS.md) — 운영 원칙·충돌 처리
2. [MASTER_SPEC.md](docs/MASTER_SPEC.md) — 제품 설계
3. [ARCHITECTURE.md](ARCHITECTURE.md) — 실행 구조·데이터 권위
4. [DEVELOPMENT_PLAN.md](docs/DEVELOPMENT_PLAN.md) — 현재 실행·작업 관리
5. [VALIDATION.md](docs/VALIDATION.md) — 완료 기준·검증 증거

작업 시작/재개 시 actual main, target PR/Actions, [통합 개발 장부](docs/AUTONOMOUS_ARTIFICIAL_LIFE_PROGRESS.md), WORK_STATE, 최신 승인 지침(#1179)을 확인하고 관련 상세 설계 및 인수 계약을 읽는다. 기존 필수 원본은 위 진입점에 연결되어 있으며 필요한 조항이나 검증을 생략하지 않는다.

**의도와 사실을 분리한다.** 최신 명시적 사용자 승인 및 해당 설계 원본은 요구사항의 기준이다. actual GitHub main/PR/Actions는 구현·검증 사실의 기준이다. 코드가 설계와 다르다고 설계를 자동 폐기하지 않으며, 오래된 문서나 이전 채팅/기억으로 구현 완료를 추정하지 않는다.

동일 항목의 현재 원본은 개발 계획/설계 진입점에 명시한 위치 하나를 사용한다. 역사 기록은 날짜 당시의 사실만 증명한다. 최신 승인·현재 작업 순서와 충돌하는 과거 지침은 적용하지 않되, 기존 설계 불변식·인수 조건은 유지한다. 해결되지 않은 설계 충돌은 구체적으로 기록하고 승인된 범위를 넘기지 않는다.

기존 파일은 삭제·이동하지 않는다. 예외로 [소스 건전성 검증 기준](docs/VALIDATION.md#소스-건전성-검증)을 충족해 불필요함이 입증된 소스·자산만 삭제·통합·이동할 수 있다. 관련 없는 기능 변경과 정리를 한 PR에 섞지 않으며, 설계 원본·연구·개발 이력과 안전 모드·복구·호환·유효한 검증 경로를 보존한다. 문서 변경 자체로 기능 완료 상태를 변경하지 않는다. 새 문서는 독립 상세 계약 또는 검증 기록에 필요한 경우만 생성하며, 같은 우선순위·상태표를 여러 파일에 복사하지 않는다.

## 1. Active architecture

LifeLens의 현재 제품 경로는:

```text
LifeLensCore C++ -> Emscripten/WASM -> Web Observer
                                   -> React/TypeScript/Three.js
```

- `LifeLensCore`가 유일한 simulation authority다.
- Web은 presentation/observer client다.
- Web이 자원, 시설, 행동 결과, 관계, 지형, 미래 상태를 따로 만들어서는 안 된다.
- Core는 React/Three.js/DOM/브라우저 API에 의존하지 않는다.
- Unreal은 active `main`에서 제거되었다.
- 마지막 Unreal 상태는 `archive/unreal-final-20260929`에 보존되어 있다.
- 미래에 Unreal/다른 엔진을 다시 붙일 수 있지만, 그때도 현재 Core 계약에 맞춘 선택적 client로 도입한다.

## 2. Development unit

> **Same purpose + same layer + same validation scope = one milestone-sized PR.**

- 내부 커밋은 작게 나눠도 된다.
- authority가 다른 변경은 억지로 섞지 않는다.
- 기능보다 causality/authority/stability를 우선한다.
- stale branch를 wholesale merge하지 않는다.

## 3. Validation / CI

Core 변경:
- CMake configure/build
- CTest
- deterministic harness

Web/Core 경계 변경:
- Preflight
- Web WASM
- Web Typecheck/build
- Web runtime resilience/contract checks

신규·변경 Core 행동에는 [G06/G07 행동 모션 검증](docs/graphics-v4/QA_MATRIX.md#g06g07-행동-모션-검증)을 함께 적용한다. PR에 지원 모션·실제 단계/대상·회귀 결과 또는 미지원 이유를 적고, 미지원 상태는 [통합 개발 장부](docs/AUTONOMOUS_ARTIFICIAL_LIFE_PROGRESS.md)의 G06/G07 및 D 하위 항목에, 세부 매핑·증거는 [G06/G07 진행표](docs/graphics-v4/PROGRESS.md)에 남긴다. 화면을 위해 Core 결정·결과·저장을 변경하지 않는다.

merge 후:
- Web Runtime Release
- GitHub Pages Preview
- External Preview Probe

Unreal UHT/UBT, Android Unreal APK, UE asset authoring은 현재 제품 gate가 아니다.

## 4. Absolute product rules

- NEW GAME은 성인 4명(남2/여2)에서 시작하고 문명 인프라는 0이다.
- 행동 결과는 실제 이동/자원/시설/경과시간과 인과적으로 연결되어야 한다.
- 이동 없이 원격 채집/보관/건설하지 않는다.
- 음식/물/세척 같은 소비는 실제 보유 자원을 요구한다.
- 수면처럼 시간이 중요한 행동은 경과시간에 따라 상태가 변해야 한다.
- 정착/건물은 경험과 필요에서 발생하며 spawn 좌표를 생활권으로 하드코딩하지 않는다.
- 시대 이름은 관찰용 요약일 뿐 무료 unlock timer가 아니다.
- 지형/수계/생태/날씨는 장식이 아니라 Core 생활 조건이다.
- 일반 사용자 UI는 한국어를 기본으로 한다.
- 유료 API/클라우드/런타임이 없어도 baseline simulation이 작동해야 한다.
- Presentation은 Core에서 발생하지 않은 사건을 꾸며내지 않는다.

## 4.1 Visual references — fixed user decision (2026-11-19)

- 사용자 첨부 모바일 게임 스크린샷은 **자연 지형·식생·절벽·수계·맵 구성·화풍·가독성**을 참고하기 위한 시각 레퍼런스다.
- 이미지에 있는 **몬스터/던전/거미 구역/특수 세계관/퀘스트/RPG 시스템**을 LifeLens에 추가하라는 뜻으로 해석하지 않는다.
- 현장 필드는 **실제 Core의 terrain/elevation/biome/hydrology/ecology/주민·동물·시설 데이터**를 같은 화풍의 관찰 가능한 게임형 필드로 표현한다. 임의의 45도 투영보다 읽기 쉽고 완성된 화면을 우선한다.
- 이 규칙을 다시 임의로 설계 변경하지 않는다. 상세·인수 기준: `docs/FIELD_VISUAL_REFERENCE_CONTRACT_2026-11-19.md`.

## 5. Active ownership

기본 구현 owner는 통합형이다. milestone에 필요하면 다음을 end-to-end로 수정할 수 있다.

- `Source/LifeLensCore/**`
- `Clients/Web/**`
- `web/**`
- Web/WASM adapter
- Web rendering / camera / UI / motion presentation
- Core tests / Web tests / CI
- docs / tasks

시각 QA collaborator가 있더라도 파일 충돌을 피하려고 잘못된 중복 구조를 만들지 않는다.

## 6. 상태 및 기록

[통합 개발 장부](docs/AUTONOMOUS_ARTIFICIAL_LIFE_PROGRESS.md)가 네 분야의 전체 상태·인수 판정의 유일한 장부다. WORK_STATE는 실제 실행 재개 체크포인트와 ID/PR 링크만 관리하며 G/R 상세 문서는 계약과 날짜별 증거를 보존한다. 기존 M 인수와 후속 인수를 중복 집계하지 않는다. 결정은 [DECISION_LOG](docs/DECISION_LOG.md), 증거는 [검증 기준](docs/VALIDATION.md)에 지정된 실제 PR/Actions/원본 기록과 연결한다. 과거 상태·인수 자료는 보존한다.

## 7. Interruption / recovery

중단 뒤에는 성공을 추측하지 않는다. actual GitHub 상태를 다시 조회하고 마지막 검증 checkpoint부터 이어간다.

컴파일/CI를 단순 대기하는 동안 무한 polling하지 않는다. 결과가 필요할 때 해당 run 상태와 실패 step/log를 확인한다.
