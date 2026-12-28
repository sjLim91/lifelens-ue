# B-12/A-20/S03: 오래된 물 입고가 개인 비축을 깎는지 대조

기준 Core 354648975d6e61ef8d3083a5afbd4595704d663b, 제품 후보 9bf6e6e936a6912b2f2dd9c596a149c0715055ad (#1704). 절대량 g·mL가 아니라 기존 Water/보통용기 단위. 다른 용기를 분해하거나 물의 품질·정화를 대체하지 않는다.

- 형상 검증: 수정 전 C++ 등록 검사 exit 1, 후보 exit 0. 원본: 물 4/용기4 → 실물 입고 2개 발행, 1개 소비 후에도 개인1/창고2. 후보 같은 조건은 옛 주문 0, 개인3/창고0. 기존 선택기가 1개 재발행하면 개인2/창고1. 이동 전 소비하지 않은 완전 이행은 같음.
- 통제 3저장: 정상 제품이 지원하는 v4 seed42 m480 #1. 기존 선택기의 물2 입고(토큰1)를 담고, 집중 조건으로 이미 0/1/2개 실제 물량 차감 함수를 호출해 스냅샷 생성. 이를 자연적 음수 사건으로 해석하지 않음. 최신 공개 WASM에서 전체 저장 읽기와 실제 Store 도착 정산을 검증.
- 자연 7일: v4 seed42,77,874213954, 표준 남2/여2, 자원/목표/창고/소비 무주입. 시간마다 실제 활동과 입고를 추적. 물 입고 3/3/1건 최종 분의 원본 저장을 추출하여 같은 입력으로 재생. 7건에서 정상 입고 후 보유 물은 모두 2개로 유지됐다. 따라서 자연 비축 붕괴의 보편적 재현이나 생존 향상을 주장하지 않는다.
- 실제 Chromium 158, 모바일 *크기* 390×844, 실기기 아님. stock.log/candidate.log는 등록 소스 검사, chrome-*.json은 실제 제품 WASM, 각 저장 4시점 연속과 복원 후 +1 비교. Korean UI는 실제 2.5D, IndexedDB에 지원 저장을 넣고 새 페이지를 열어 연결·canvas·인구4 확인.
- 성능·대형 저장·수질 일반화·자연 생존율은 인수 대상이 아니다.

## 재현 (무료, 기존 도구)
각 detached worktree에서 Source/LifeLensCore의 공식 CMake Release 설정으로 lifelens_core와 test_water_transport_bootstrap을 빌드하고, 후보 tests/test_water_transport_bootstrap.cpp를 양쪽 include와 각각 컴파일한다. C++17 및 -ffp-contract=off, 회귀 assert 활성. 통제 입력은 fixture.cpp를 lifelens_core에 링크해 출력할 수 있다.

    mkdir -p fixtures
    g++ -std=c++17 -O1 -ffp-contract=off -I<checkout>/Source/LifeLensCore/include fixture.cpp <build>/liblifelens_core.a -o fixture
    ./fixture fixtures
    node seal-natural.mjs <기준공식WASM디렉터리> fixtures > natural-settlements.jsonl
    python3 chrome.py base <기준공식WASM디렉터리> <공식Pages정적디렉터리> <Chromium실행파일>
    python3 chrome.py candidate <후보공식WASM디렉터리> <동일Pages디렉터리> <동일Chromium실행파일>
    node long-watch.mjs <기준공식WASM디렉터리> fixtures 77 100 > long77.jsonl

- 공식 기준 WASM: https://github.com/sjLim91/lifelens-ue/actions/runs/52222111918
- 공식 후보 WASM: https://github.com/sjLim91/lifelens-ue/actions/runs/52222683383
- 공식 후보 Core +365: https://github.com/sjLim91/lifelens-ue/actions/runs/52222683306
- 제품 PR: https://github.com/sjLim91/lifelens-ue/pull/1704

## 실제 결과 (후보 공식 WASM 18021745719 · 전체 CI/배포와 구분)
- 브라우저 기준·후보 40/40 각각 restore/+1 성공. 기준 원본과 후보 전체 저장 34/40 동일, 다른 6개는 실제 물 1/2개를 이미 소비한 통제 입력에서 예상대로 거절한 +1/+2/+3분. 자연발생 입고 7건×4시점은 전체 저장·주민 DTO·저장소 DTO 28/28 동일. 한국어 2.5D 앱 IndexedDB 재진입 양측 canvas 3개, page 오류 0.
- 3시드를 1/7일, 2시드를 30일, 시드 77을 100일까지 확장해 9시점 모두 기준/후보 저장 바이트 길이·전체 SHA-256 일치 및 각자 복원. 77의 100일 물 입고 총 107발행/107종료, 874213954의 30일 25발행/25종료에서 현재 보유 물보다 비축을 침범하는 입고 0. 보호가 발동된 자연 사건으로 주장하지 않는다. 장기 로그에서 중간 residentMinutes는 초깃값 포함 표본수와 구분하며 마지막 100일 분모 576000, 30일 분모 172800을 사용.
- 기준 WASM 47839da5c842884b4f2c4235d89e3cf2f8d0d365be46306e9826e76c89c07434, 후보 WASM 440b6155472471ef598ce6eedab939cc6cdc3cd81ec3e67caae838647adb585e. 공식 통합체크아웃 91d6214b789043d376b54b781565120821cad6dc는 후보 대비 문서 2개만 다르고 Core 제품 tree는 동일.
