# K08 — 구형 화장실 귀환 토큰과 실제 신체 동행
후보 d849337ba029882993c76f8b42a9d230e5451164 (PR #1745), 원본 main fdf6018c의 제품 Core, #1740/#1742 사전 등록. 기존 바이너리 저장 포맷, 구형 원본 파일, 정상 같은 셀 구형 소유 승계와 경쟁 우선순위는 고치지 않았다. 실제 소유가 없는 낡은 귀환 토큰으로 자녀를 옮기거나 귀환했다고 정산하지 못하도록 native/외부 정산 2곳에서 확인한다. 수유·시설 비용·정상 돌봄·출생 등 정책 변경 없음.

- source path: Source/LifeLensCore/src/Simulation.cpp::advancePendingContext 및 ContextActionRuntime.cpp::completeContextAction. 등록 검사: test_dependent_escort_continuation. 기존 main/C04 후보 #1717 비교 증거는 #1717 및 #1179, 별도 증거 커밋 0564279561d1a16852c868a153335c8314170cb8.
- C++ GCC 14.2 / C++17 -ffp-contract=off. 원본 공용 라이브러리 -O2; 후보 TU 및 확인별 O1/O2 혼합 링크는 의미 동일성만 대조하며 속도를 주장하지 않는다. 공식 Core 10개 TU 중 변경 없는 8개 object 재사용. 등록 테스트 원본 1→후보 0. 독립 실제 지원 입력 28곳 비교: 26곳 그대로, 같은 분리 통제 저장의 +1/+60분만 의도된 차이. v9·자연 560일/747일 저장·v4 신규 7일까지·대규모 1536/3072 주민 포함. C04 #1717과의 결합 28/28 K08 단독과 동일. 방금 끊은 +1분 체크포인트에서 0·1·2·10·59·1439분 추가 실행 모두 연속 및 재복원 바이트 동등.
- 원본 공식 WASM d030eb8c… / #1745 공식 WASM 5f8fb74f… (Actions 52450077760, artifact 18115811078), API 검증과 실제 Chromium 158.0.8127.0 Linux CSS 390x844. 6입력 × 4시각. 전/후: 분리 사례 m490/m491 원본은 중간 재복원이 귀환소유를 생성, 후보는 변경 0. 24/24 복원 및 +1분 바이트 동일, 손상 입력 24/24 거부·기존 월드 유지, UI에서 자연·통제 두 저장의 Korean Web 2.5D IndexedDB 새로 고침 실제 진입. 전체 뷰포트 스크린샷 경로의 타임아웃은 보존. 실제 앱 렌더 캔버스(390×784, 19,207개 샘플색) 원본 PNG 및 해시를 별도 확보. 실기기·자연 발생 빈도·생존 개선 주장하지 않음.
- 재실행: 둘의 전용 브라우저 probe.html/probe.py 및 귀환 저장 생성·분해 코드를 확인. $ python3 browser/probe.py before; $ python3 browser/probe.py candidate; $ python3 browser/app.py candidate controlled 50505 489; $ ctest --test-dir build -R dependent_escort_continuation --output-on-failure. 일반 웹 앱 스크립트는 동일 고정 Pages 1933bdf261503e818f3728da34453837a4f6dcf2의 앱 정적 파일을 사용하고 실제 공식 WASM만 바꿨다. Core -> UI, 생성된 가상 생활 없음. 해당 순간의 wall clock 때문에 실제 앱 시간 숫자를 상태 성능 A/B로 보지 않는다.
- 이후 격리 진단 m481 outbound(수행 전)와 m489 귀환(완료 후)은 다른 코드. outbound 원격 위치변화 3조건은 별도 가설/재현 원본만 보존. #1745가 이를 고쳤다고 주장하지 않는다.
- 최신 상태를 판단할 때 공식 체크, main 병합, 공개 Pages 실브라우저를 분리하며 스냅숏 공식 체크 날짜는 official.json에 남김.

- #1724 P18 + #1717 C04 + #1745 K08 세 실제 제품/등록 테스트를 6순서로 격리 합성, 모두 동일 소스 및 합성 등록 테스트 0 종료. 공식 이 세 개의 동시 head 테스트나 배포라고 보고하지 않음.

정확한 후보 공식 6/6 통과, 등록 200/200, AL1 및 sleep 365일 두 검사 성공. 산출물 크기 1,387,833 B SHA256 2928e73768e3fa68bcf82462a71fe677e0c4230194f1e83010054cd1e0e56f15. 참고: PR 외부 출발 토큰 별도 후속 결과는 outbound/에 보존.
