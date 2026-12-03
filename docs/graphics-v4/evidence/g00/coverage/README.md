# G00 기준 검증 범위와 보류한 결정

이 기록 당시 원격 `main` 기준은 `4b2039780aa39c6bc0580f6519875751bcc74093`였습니다. [감사 목록](../../../AUDIT_INVENTORY.csv)에 기준 파일 식별값 705개와 항목별 처리 판단을 남겼습니다. 렌더러 분류별 실제 사용 경로, 파악한 호출 이름, 위험과 기존 대상 회귀 검사를 기록했습니다. 앱이 들어오는 경로에 없는 렌더러 모듈 두 개는 검사가 아직 쓰므로 보존합니다. 검사·도구의 넓은 목록은 기준 회귀 진입점, 통제 장면, 별도 검토 도구를 구분합니다. 이 판단은 동작을 유지하는 것이며 파일별 확인이 모두 끝났다는 뜻이 아닙니다.

## 출처와 GLB 근거

[자산 판정 목록](asset-origin-decisions.json)은 배포 현장 이미지의 Git 파일 이력과 PR, GLB의 출처와 이용 조건, Natural Earth 육지 마스크 버전을 기록합니다. 복구한 [PR 설명](field-origin-prs.jsonl)에서 SVG 교체 20개, 주요 WebP 20개, 주민 그림 묶음의 도입 이력을 확인했습니다. 현장 이미지의 명시적인 재사용 조건은 없었습니다. 기존 동작은 기준으로 보존하되, 소유자가 제공한 출처나 이용 허락 기록 없이 새 V4에 재사용하지 않습니다. Natural Earth 파일은 버전을 고정한 공개 도메인 원본의 바이트와 정확히 일치했습니다.

[정지 자세의 경계](glb-rest-bounds.json)는 빌드에 준비되었거나 Git에 있는 GLB 24개를 대상으로 기본 장면의 정점, 노드 변환, 기준 자세 행렬, 스킨 가중치를 사용했습니다. 장면 원점은 모델별 가장 낮은 정지 Y보다 자산 단위 0.005912 아래에서 0.056054 위 사이에 있었습니다. 브라우저에서 `character.glb`를 별도로 검사한 결과 오프라인과 좌표별 1.4×10⁻⁸ 이내로 일치했습니다. 모델 전체를 브라우저에서 확인하려던 최초 검사에서는 첫 모델 뒤에 시간 제한을 넘겼습니다. 수치 경계는 실행 중 크기·지면 보정·동작·역기구학과 별개입니다. 움직이는 발·발바닥 접지와 침대 위치는 시각 검토가 더 필요합니다. [브라우저 대조](glb-browser-crosscheck.json)

## 기준 지형

[실제 Core 재생 자료](terrain-12345-488.json)는 시드 12345의 게임 분 488, 5×5 관찰 창에 있는 17×17 높이 격자를 담았습니다. 독립 재생 두 번의 저장 해시와 지형 값이 일치했고 읽기 전후에 저장 파일이 바뀌지 않았습니다. 인접 경계 40쌍의 공유 표본 17개가 모두 일치했습니다. 이 중 4쌍은 호숫가의 물과 땅 사이입니다.

이전 Chromium 원거리 카메라와 렌더러의 물가 높이 보정 0.002를 적용해 계산하면, 표본의 물가 지점은 높이 0.5로 고정한 평면에 비해 화면에서 약 19.47~28.16픽셀 올라갑니다. 같은 Core 지형과 투영을 사용한 계산입니다. 실제 브라우저에서 그때 관찰한 것은 사각 질감과 평평한 물가 배치입니다. 비교 자료는 선행 조건 충족 후 G01 후보에 같은 입력을 적용할 때 쓸 수 있습니다.

## 보존한 관찰 화면 경로

SwiftShader 기반 Chromium에서 지역·지구본 덧그리기 화면을 열고 현장으로 돌아왔습니다. 지구본은 WebGL 그리기 요청을 보냈습니다. [호출 기록](observer-overlays.json) · [지역](region-overlay.png) · [지구본](globe-overlay.png) · [현장 복귀](field-return.png)

별도 실행에서 통합 3D를 시작해 WebGL 그리기를 기록했습니다. 실제 `WEBGL_lose_context` 확장으로 그래픽 상태가 사라지도록 하니 긴급 2D 렌더러로 전환되며 기존 Three.js 정리 함수가 실행됐습니다. Three의 도형 개수는 41→0, 텍스처는 전후 모두 0이었습니다. 전환 직후 표본에서 실제 Core 시드와 인구가 일치했습니다. 후속 캡처에서 월드 요약을 가져오지 못했거나 값이 유효하지 않다는 자동 저장 오류가 보였습니다. 기준 결함이며 저장 연속성이 검증됐다는 뜻은 아닙니다. 대체 화면 없이 찍으려던 초기 3D 캡처는 소프트웨어 렌더링에서 시간 제한을 넘겼습니다. [장애 전환 기록](webgl-failover.json) · [후속 긴급 화면](webgl-context-loss-fallback.png)

## 장시간 캐시 계측

재시작한 Chromium으로 시드 12345를 600.6초 동안 보면서 412×915와 915×412를 번갈아 쓰고 각 표본에 휠 확대를 입력했습니다. Core는 게임 분 549→7758까지 진행했습니다. 지형 Canvas 개수는 109로 유지됐고, 수관 배치는 384, 지면 장식 배치는 0이었습니다. 질감 경로는 지면 장식 캐시를 쓰지 않았습니다. Chromium JavaScript 힙 추정값은 35.1~75.4MB입니다. 페이지 예외나 읽기 계측의 예외는 기록되지 않았습니다. 개발 서버의 캐시 개수 표본입니다. GPU 메모리, 문서 전환 시 캐시 해제, 더 긴 세션의 잔류량은 미확인입니다. 프레임 성능 기준은 별도의 배포용 미리보기를 사용합니다.

브라우저에서 자연환경 모듈 끝에 읽기 전용 캐시 크기 접근 함수를 붙이고 현장 그리기를 감싸서 측정했습니다. 처음에는 표본 2개 뒤에 문서가 새로고침됐습니다. 완료 실험은 모듈 자동 갱신과 파일 감시를 끈 별도 Vite 서버를 썼습니다. [원자료](long-cache.json)

## 저장소 루트에서 재현

- 체크섬을 검증한 배포 실행 파일 쌍을 `web/dist/runtime/`에 두고 `node docs/graphics-v4/evidence/g00/coverage/terrain-replay.mjs`를 실행합니다.
- NumPy와 일반 빌드로 준비한 GLB가 있는 곳에서 `python3 docs/graphics-v4/evidence/g00/coverage/glb-rest-bounds.py`를 실행합니다.
- 기준 Vite 개발 서버에서 `node docs/graphics-v4/evidence/g00/observer-routes-browser.mjs 'http://127.0.0.1:4173/?view=3d' /usr/bin/chromium /tmp/lifelens-three/routes.json`를 실행합니다. 덧그리기 화면은 `view=2.5d`와 별도 출력 폴더로 다시 실행합니다.
- 브라우저 정지 경계 비교: `node docs/graphics-v4/evidence/g00/glb-origin-browser.mjs http://127.0.0.1:4173/launch.html /usr/bin/chromium /tmp/glb-origins.json character.glb`.

장시간 실행은 임시 Vite 설정에 저장소의 `web/vite.config.ts`를 절대 경로로 가져와 `server.hmr=false` 및 `server.watch=null`만 덮어씁니다. `web/public/runtime/`에 검증 실행 환경을 둔 채 4174에서 실행합니다. 명령: `node docs/graphics-v4/evidence/g00/long-cache-browser.mjs 'http://127.0.0.1:4174/?view=2.5d' /usr/bin/chromium /tmp/long-cache.json`.
