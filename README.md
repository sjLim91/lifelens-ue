# LifeLens

LifeLens는 주민의 삶과 사회, 문명과 세계를 관찰하는 자율 시뮬레이션입니다. 같은 초기 조건과 입력에서는 같은 진행 결과를 재현할 수 있습니다.

- [라이프렌즈 실행](https://sjlim91.github.io/lifelens-ue/?view=2.5d)
- [그래픽 재구축 진행표](docs/graphics-v4/PROGRESS.md) · [전체 계획](docs/graphics-v4/MASTER_PLAN.md)
- [열린 이슈](https://github.com/sjLim91/lifelens-ue/issues) · [열린 변경 검토 요청](https://github.com/sjLim91/lifelens-ue/pulls)

## 현재 실행 구조

```text
LifeLensCore (C++ 시뮬레이션)
        |
        v
Emscripten / WASM 연결 계층
        |
        v
웹 관찰 화면 (React + TypeScript + Three.js)
```

시드와 시간, 주민의 욕구·관계·가족·생애, 문명·자원·시설, 지형·수계·생태·환경과 저장 및 진행 결과는 모두 `LifeLensCore`가 결정합니다. 웹은 그 결과를 보여 주며, 브라우저 안에서 별도 시뮬레이션을 돌리거나 저장될 세계 상태를 만들어 내지 않습니다.

## 저장소 구성

- `Source/LifeLensCore/`: C++ 시뮬레이션과 검사
- `Clients/Web/`: WASM 연결 및 실행 파일 준비
- `web/`: React·TypeScript·Three.js 기반 웹 관찰 화면
- `Tools/build_web_client.py`: Emscripten 빌드 시작 명령의 진입점
- [현재 실행 구조](ARCHITECTURE.md) · [웹과 Core 연결 설계](docs/RUNTIME_ARCHITECTURE_WEB_CORE_v1.md)
- [웹 구현 현황](docs/web/LIFELENS_WEB_WORKING_STATE.md)

## 이전 Unreal 클라이언트

웹 관찰 화면으로 개발과 시각 검증을 옮기면서 2026-09-29에 Unreal 클라이언트를 활성 `main`에서 제외했습니다. 제거 직전 상태는 `archive/unreal-final-20260929`에 보존되어 있습니다. 이전 `.uproject`, C++ 연결 및 클라이언트, Config, Content 자산, 네이티브 빌드 절차와 플랫폼 작업을 포함합니다. 나중에 Unreal을 다시 도입할 때 참고할 수 있습니다.

## 개발 및 검증

개발 문서 진입점: [운영 지침](AGENTS.md) · [제품 설계](docs/MASTER_SPEC.md) · [실행 구조](ARCHITECTURE.md) · [개발 계획](docs/DEVELOPMENT_PLAN.md) · [검증 기준](docs/VALIDATION.md). 세부 설계와 이력은 각 원본 링크에서 확인합니다.

GitHub의 `main`이 소스 기준입니다. Core 변경은 네이티브 검사와 동일 입력에서 결과 재현 여부를 확인하는 검사를 통과해야 합니다. 브라우저에 영향을 주는 변경은 WASM, TypeScript·빌드, 웹 구조 검사를 통과해야 합니다.

검증용 공식 웹 배포는 GitHub Pages입니다. LifeLens 웹에서는 AppDeploy를 사용하지 않으며, 기본 제품에 유료 실행 API나 클라우드 의존성이 필요하지 않습니다. 새 이슈·변경 검토 요청과 사용자용 문서는 제목과 설명을 한국어로 작성하되, 코드 이름·파일 경로·명령어는 원문을 유지합니다.
