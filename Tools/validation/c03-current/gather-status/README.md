# C03/K08 정산된 채집의 실제 한국어 표시
대조 Web 기준 b8bb6591e4675a25e3e5f83484f572179e808cc7, #1705 후보 d184f5e8ea5747cae62f1f0b6d98d33b4f73cb9e. 양측 670개 Web 원본 blob을 GitHub 기준과 모두 대조한 뒤 후보의 3개 blob만 교체했다. 두 Vite 빌드의 동일한 Core는 공개 Pages 7848b4dc42fc90c4081d5cd69c980c34a458da2e에 저장된 354648975d6e61ef8d3083a5afbd4595704d663b이다. 로컬 Chromium 158.0.8127.0 · 390×844 · DPR1 · touch, headless SwiftShader. 물리 휴대폰/일반 프레임 성능 인수 아님.

## 실제 UI 결과
동일 자연 저장을 격리 프로필 IndexedDB에 넣고 **기존 제품의 정식 재개, 주민 메뉴, 실제 주민 카드, 2.5D 렌더**를 거쳤다. 문구를 주입하지 않았다. 패치가 어느 시드에서 나오는지 강제하지 않았으며, 이미 발견한 시점 창을 브라우저 시계로 재생했다.
- v2 874213954: m43674 서준 '물 있는 곳으로 이동 중'; m43680 원본 '채집' → 후보 '물 채집 완료' (실제 물 2단위는 m43678에 정산); m43686 '대기' 그대로.
- v2 42: m1914 하윤 운반 → m1920 '건설 자재 납품 완료 · 나무 2개' → m1926 수면 이동. 셋 모두 동일. 네 번째 주민은 실제 스크롤 후 캡처.
- 6개 시점 중 지정된 문구 하나만 변경. 브라우저 JS 예외 0. 저장/행동/렌더링 코드는 #1705에서 변경하지 않았다. 최근 식사/채집 기록, 진행 중 토큰, 구 버전 관측, 불충분한 지급 근거는 회귀 보호. 저장 직후의 임시 영수증과 미기록 선택 허기는 만들거나 영속화하지 않음.

## 미인수 비교
#1700의 넓은 Core 후보 2dd3526ecb7d07135a13ffaf903dcd0f6e245d1c(공식 WASM SHA ee50713316fcb47cd0bcfb9c1e7bfe93b9688652792f7b7e024b358b1fe4dd64), 원본 56dabe3da429d6a70105b32f7ca2944393e68c0e와 별도 대조. 실제 지급 표시까지 '대기'로 잃어 미병합 종료했다. 이 대조의 12개 저장 SHA는 모두 동일했고 8개 연속/복원 체크포인트는 각각 byte 일치했지만 그것만으로 합격 처리하지 않았다.

## 재현
1. 각 지정 sha의 web 소스와 npm lockfile을 사용하고 공식 빌드 또는 동일 Vite 구성을 사용한다. JS/WASM 런타임은 위 공식 Pages 고정본의 runtime 디렉터리를 사용한다. 브라우저 계측 명령은 증거 디렉터리 기준이다.
2. `python browser-roster.py --web-root /path/to/dist --runtime-root /path/to/runtime --inputs . --out ./observed --chromium /path/to/chromium --label run`. Python Playwright 및 Chromium 필요. 해당 브라우저는 격리 임시 프로필로 시작한다.
3. `node web/tests/completed-gather-cue/integration.mjs`, `node web/tests/resident-experiences/run.mjs`, web/에서 `npx tsc --noEmit`. 기존 확인값·검사 실패는 각 로그 참조. 전체 공식 워크플로는 PR에 연결.
4. `roster-narrow-{base,candidate}.json`은 시간별 실제 목록 문구, `card-*.png`는 실제 스크롤한 대상의 카드, `visible-*.png`는 390×844 전체 화면이다. 네 개 .bin은 자연 생성 저장의 확인용 복제본이며 사용자 데이터를 수정하지 않는다. `rows-{base,candidate}.json`은 #1700에만 해당하며 좁은 Web 후보를 수정한 새 Core로 해석하지 않는다.

