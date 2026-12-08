# LifeLens 실행 구조

상태: **정식 기준**
적용일: **2026-09-29**

## 1. 시뮬레이션의 기준

`LifeLensCore`가 시뮬레이션 결과를 결정하는 유일한 곳입니다. 화면을 그리는 기술은 교체할 수 있지만 시뮬레이션의 사실은 바뀌면 안 됩니다. Core가 담당하는 범위는 다음과 같습니다.

- 결정론적 시드와 시뮬레이션 시간
- 주민의 정체성과 상태
- 욕구·감정·성격·기억·믿음
- 관계·가족·임신·생애·세대
- 목표·판단·이동 의도와 행동의 원인 및 결과
- 문명·지식·자원·재고·시설
- 지형·수계·생태·날씨와 환경의 영향
- 저장과 동일 결과 재생 규칙

## 2. 현재 제품 실행 경로

```text
LifeLensCore C++17
      |
      | Emscripten / 명시적으로 정의된 연결 규칙
      v
WASM 실행 환경
      |
      v
React + TypeScript + Three.js 웹 관찰 화면
```

브라우저는 표시, 입력, 카메라, 조작 화면, 보간, 상세도 조절(LOD), 시각 효과를 담당합니다. 시뮬레이션 결과를 Core와 별개로 판단하지 않습니다.

## 3. 의존성 경계

의존 방향은 아래 한 방향뿐입니다.

```text
웹 -> WASM 연결 계층 -> LifeLensCore
```

LifeLensCore는 React, Three.js, DOM API, 브라우저 저장 API 또는 특정 렌더러에 의존하지 않습니다. 그래야 시뮬레이션을 다시 쓰지 않고도 네이티브 클라이언트나 다른 엔진을 붙일 수 있습니다.

## 4. 검증

Core 변경:
- CMake 설정 및 빌드
- CTest 검사
- 동일 입력에서 결과 재현 여부를 확인하는 기본 검사

웹 실행 환경 변경:
- Emscripten/WASM 빌드
- 실행 환경의 연결 규칙 검사
- TypeScript 타입 검사
- Vite 배포 빌드
- 웹 구조 회귀 검사
- GitHub Pages 미리보기 및 접속 검사

## 5. 보관된 Unreal 클라이언트

Unreal은 활성 `main`의 실행 환경이나 자동 검사 대상이 아닙니다. 제거 직전 상태는 커밋 `0ee1e161be22ede0a9f7ef854a1ca34597b3c6a6`의 `archive/unreal-final-20260929`에 보존되어 있습니다.

나중에 Unreal을 재도입한다면 그 시점의 LifeLensCore 규칙을 따르는 선택적 표시 클라이언트로 취급합니다. 보관본에서 필요한 네이티브 화면 코드와 자산을 복원하고 연결 계층을 현재의 Core API에 맞춥니다. 예전의 엔진 의존성을 Core로 다시 가져오지 않습니다.

## 6. 제품 불변 원칙

렌더러가 없어져도 LifeLens는 사라지지 않습니다. 시뮬레이션 모델과 세계의 역사, 주민의 삶, 저장의 의미는 LifeLensCore에 남습니다.

## 7. 분야별 상세 기술 계약

이 파일은 실행 구조의 정식 진입점이다. 기존 상세 계약 및 구현 경계는 아래 원본을 따른다.

| 계약 | 상세 원본 |
| --- | --- |
| Core/WASM/Web 실행 | [런타임](docs/RUNTIME_ARCHITECTURE_WEB_CORE_v1.md), [웹 클라이언트](docs/WEB_CLIENT_ARCHITECTURE_v1.md) |
| AI와 물리 실행의 권위 | [자율 인공생명 권위 경계](docs/architecture/AUTONOMOUS_LIFE_AUTHORITY_BOUNDARIES_v1_2026-10-12.md), [인지 계층](docs/COGNITIVE_AGENT_LAYER_v1.md) |
| 월드·환경 데이터 | [세계 구조](docs/WORLD_ARCHITECTURE_v2.md), [시간·동적 환경](docs/TIME_AND_DYNAMIC_ENVIRONMENT.md) |
| 저장/복원 | [상태 관리](docs/STATE_MANAGEMENT.md), 관련 Core 저장 계약 및 실제 테스트 |
| 그래픽 | [V4 계획](docs/graphics-v4/MASTER_PLAN.md), [시각 참고 계약](docs/FIELD_VISUAL_REFERENCE_CONTRACT_2026-11-19.md) |

실제 데이터·행동·저장 결과의 단일 권위는 Core이며 모델과 웹은 승인된 경로만 이용한다. 로컬 모델 사용 및 Core-native 판단은 구별한다. 이전 계약의 데이터 형식·난수·이벤트·자원 비용을 문서 통합 때문에 변경하지 않는다. 제품 설계는 [MASTER_SPEC](docs/MASTER_SPEC.md), 실행 순서는 [DEVELOPMENT_PLAN](docs/DEVELOPMENT_PLAN.md), 검증은 [VALIDATION](docs/VALIDATION.md)을 참조한다.
