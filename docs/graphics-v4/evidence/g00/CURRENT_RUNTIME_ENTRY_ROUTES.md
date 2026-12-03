# G00 웹 화면·입력·실행 경로의 파일별 연결 조사

[파일별 실제 가져오기 경로와 줄 번호](runtime-routes.json) · [읽기 전용 조사 코드](audit-runtime-routes.mjs) · [인수 근거 및 남은 확인](../../G00_ACCEPTANCE_GAPS.md)

소스 `d73eb481447644ea527d855d2e7ce8e937668b27`의 `web/index.html` 모듈 입구 `web/src/main.tsx`를 기준으로 타입스크립트 문법 트리와 상대 CSS 가져오기를 조사했습니다. 소스 184개를 읽고 **웹 화면·입력·실행 환경·최상위 진입 파일 50개**의 경로를 자세히 기록했습니다. 47개에는 값이 있는 상대 경로 연결이 있었고, 세 개에는 없었습니다. **연결된 파일이 모든 모드에서 실행되거나 검증됐다는 뜻은 아닙니다.** 스냅샷을 저장하거나 제품을 바꾸지 않았습니다.

| 주 경로 | 역할과 Core 경계 | 연결된 기존 검사와 남은 확인 |
|---|---|---|
| `main.tsx` → `App.tsx` → `observer-engine.ts` | 화면을 열고 선택한 관찰 렌더러를 연결합니다. 상태와 지형 값은 Core에서 받습니다. | 현장 기본 검사, [반복 전환](CURRENT_REPEAT_MODE_RESIZE.md), [직접 브라우저 이동](CURRENT_DIRECT_BROWSER_CHECKPOINT.md)으로 일부 확인. 모든 경로에서 동일한 보존을 인증한 것이 아닙니다. |
| `App.tsx` → `ui/observer-controls.tsx`, `ui/observer-readout.tsx` | 화면 모드·속도 조작 및 관찰 정보를 표시합니다. 화면에서 임의로 Core 사건을 만들지 않습니다. | `presentation/field-clarity-f1b-checks.mjs`와 정착지 교역 통제 장면에서 해당 경로의 문자열 참조가 확인됩니다. 모든 화면 크기의 조작표와 예외 표시를 보증하지 않습니다. |
| `observer-engine.ts` → `input/camera-input.ts` | 실제 지면 좌표와 기존 카메라 입력 경계. | `web/tests/input/run.mjs` 참조 및 실제 2.5D 확대·크기 변화 계측이 있습니다. 물리 터치 기기의 감각은 미검증입니다. |
| `ui/earth-globe-preview.tsx` → `input/globe-input.ts` | 지구본에서 관찰할 위치를 고르는 입력입니다. 별도 세계를 만들지 않습니다. | 테스트 소스에 이 파일의 직접 경로 문자열이 없지만 [지구본 덧그리기](coverage/observer-overlays.json)는 별도 실행 근거입니다. 세부 연속 입력 범위는 따로 확인합니다. |
| `observer-engine.ts` → `runtime/core-bridge.ts`, `world-session.ts`, `offline-world-store.ts` | 실제 WASM 연결·세션·저장. 렌더러가 변경해선 안 되는 영역입니다. | `runtime-resilience/run.mjs`의 연결 참조 및 실제 저장·장애·복원 기록을 보존했습니다. 실제 연결에는 아래의 동적 가져오기 예외가 있습니다. |
| `main.tsx` → `styles.css`, `ui/observer-shell.css` | 화면 글자 배치, 화면 크기 및 조작 컨테이너. | 통제 화면의 가져오기와 실제 2.5D 브라우저 화면을 확인했습니다. 가로·세로의 모든 패널 조합이 인수된 것은 아닙니다. |

## 숫자와 예외의 해석

- 대상 50개 중 19개는 `web/tests/`에서 정확한 상대 경로 문자열이 검색됐습니다. 이는 기준을 찾기 위한 목록이지 19개만 테스트됐다는 뜻이 아닙니다. 다른 경로를 통해 시험되는 파일과 코드 생성 테스트는 직접 문자열로 나타나지 않을 수 있습니다.
- `runtime/core-types.ts`는 타입 설명입니다. `core-worker-protocol.ts`와 `snapshot-sequencer.ts`는 현재 조사한 진입점과 소스·테스트 검색에서 실행 연결을 확인하지 못했습니다. 기능이 없어진 것으로 단정하거나 파일을 지우지 않습니다.
- 상대 경로 가져오기 누락은 조사 범위에서 0건입니다. `core-bridge.ts`의 같은 출처 모듈 URL 및 Blob 대체 경로는 코드가 실행 때 결정하는 동적 가져오기입니다. 두 경로를 원자료에서 따로 기록했습니다. 현재 활성 WebP·GLB의 실제 다운로드나 CSS 그림 URL 전체는 이 그래프가 다루지 않습니다.

재현: 웹 의존성을 설치한 뒤 저장소 루트에서 `node docs/graphics-v4/evidence/g00/audit-runtime-routes.mjs . /tmp/runtime-routes.json`. TypeScript가 별도 위치에 있다면 `LIFELENS_TYPESCRIPT_PATH`에 해당 설치 경로를 지정합니다.
