# B06·A20·C04 실제 물가 정산 조회 (PR #1709)

기준 e84b0c7e8f600970e34b27cdcb7eea6d5f9a1d8f → 후보 ca821c61d91baaf8c98abe90bfeab447124f6967. 공식 WASM actions 52224456160/52224633422; 후보 합성 체크아웃과 PR은 트리 객체가 동일하다. 두 런타임 SHA와 원본 수치는 summary.json. 실행 환경: 동일 Linux x86-64, GCC14.2 -O2 -ffp-contract=off, Chromium 158.0.8127.0 390×844 (실제 전화기 아님). 시각 전후 순수 성능이나 메모리 수치를 측정한 것이 아니다.

보존 조건: 유효한 실제 물가, 남은 수량, 같은 물가에서 최소 ID 한 번 정산. 다른 청크의 hydrology는 물가 유효성에 영향을 주지 않는다. 생성 자원의 권위 좌표가 저장된 노드 좌표와 다르면 기존 패치로 복원. 비수원·수량0·막힌 물가에 원격 지불 없음. v1 위치 규칙, 수질과 건강 노출, 일반 사용 및 아동 2차 정산 등 비용을 수정하지 않는다. 정식 제품 코드·저장 포맷 변경 범위와 커밋은 PR 참조.

실제 v4 기본 세계 seed42,77,874213954 각 7일 120,960 생존 주민·분. 한 행동만 후보이고 실제 그 좌표에 도착해 물량이 줄며 상호작용 또는 실제 욕구 회복까지 확인된 82/93/85회(전체 물 사용의 추정치가 아님). 그중 주민/행동 별 18개 이전 분 원본 저장(음수·세척 모두). 두 공식 WASM 정상 Chromium 실제 한국어 2.5D 및 IndexedDB 재진입: 18저장×5분×2엔진=180, A/B 90쌍 저장/DTO/실제 수원 ID·소비량 같음, 180/180 재복원+1분 같음. 독립 통제 external ACK 정상 18/18 실제1 차감, 원격18/18·고갈18/18 모두 거절/무차감; 두 네이티브 외부 API 54/54 사후 저장 바이트 동일. E84 최신 Core 원본 대조, 네이티브 후보는 변경 네 파일이 같은 8fc94111에서 빌드. 정확 후보 제품 WASM도 3 v4 시드 1·7일 및 2×30일·1×100일 전체 9/9 원본 저장과 바이트 동일. 365일 공식 인수는 해당 exact head Actions 결론과 분리한다.

CPU는 수원 찾기 1회에 한정된 µs. 7 독립 프로세스/조건, 순서 교대, std::clock CPU 시간. 실제 지형을 지원하는 동일 Core로 materialize. 2청크 성공 조회는 초기 7쌍 편차 및 3시드 각 12회 120,000연속 반복의 분포가 겹치므로 개선이라 하지 않음. 81/289청크 성공 조회만 각각 56.358→3.058/831.992→6.419, 7쌍 전부 같은 수원 ID. 실제 생활 전체 프레임/시간 배수로 환산 금지.

재현: 각 SHA의 공식 web-wasm.yml에서 JS/WASM 취득. 공식 등록 CTest test_civilization_spatial_targets, test_early_survival, test_durable_water_storage. experiments 컴파일 예시: g++ -std=c++17 -O2 -ffp-contract=off -I<checkout>/Source/LifeLensCore/include lookup-core.cpp -o lookup; ./lookup 9 0 874213954. 2=실제 초기 두 청크, 3/5/9/17=격자 너비. 각 시드 및 순서는 원본 CSV. natural.cpp를 기존 공식 lifelens_core.a에 링크 후 ./natural fixtures; external.cpp를 양쪽 빌드에 링크해 ./external natural-paid.csv fixtures out. python3 chrome.py base <원본 런타임> <실제 Pages 프론트> <Chromium>; candidate로 동일 반복. node replay-days.mjs <runtime>. 실험용 RUNTIME_COMMIT.txt는 다운로드 검증 후 기록한 정확 head. 비공개 연결정보 없음. 원본 test/log·수치·입력·해시만 포함, 기존 제품서비스/유료 비용 없음.
