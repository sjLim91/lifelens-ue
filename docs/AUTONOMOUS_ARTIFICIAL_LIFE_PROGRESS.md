# LifeLens 통합 개발 장부

상태: **단일 정식 개발 상태 장부**. 2026-12-08 재분류 기준 main `db4aa9d3406d5b894075c8083e72478c730313ae`. 기존 제품·Core 권위·마일스톤/연구 계약·승인 및 역사적 인수 이력은 보존한다. [개발 계획](DEVELOPMENT_PLAN.md) · [검증 기준](VALIDATION.md) · [#1179 승인 지침](https://github.com/sjLim91/lifelens-ue/issues/1179).

## 2026-12-10 13:58 KST — 동결 기준 재설계 독립 실증

**검증만 수행했다.** 기준 main `44003126930ccb3e4e18298d000e5dab18a6183c`, 공개 Core `124e41965c9970c5509721305b2aa16669177098`, Pages `a465943acd7d2b3e37d9b55af73ca4722edf58c5`. 기존 작업 브랜치, 제품 코드, 저장·인수 이력 및 172개 관리 ID 상태를 바꾸지 않았다. 여기는 증거용 분기이며 main 병합·배포용이 아니다.

- **C-01/C-02/C-03/C-04/C-07:** Node 24.22.3·lockfile, Python 3.12.16, Emscripten 3.1.69 upstream 클린 WASM/Web 빌드, TypeScript, Web 회귀 46개, Preflight 32개, 공식 네이티브→WASM 시험 3개 양쪽 통과. 공개·재빌드 Web 자산과 Emscripten JS는 동일, WASM 바이너리 SHA는 다름(공개 `cd95dcd0…`, 재빌드 `1c3a65ce…`). 공개와 재빌드 WASM의 v4 자연 3시드 0/1/7/30일 저장·DTO 12쌍 동일. 동일 Ubuntu 패키지의 바이너리 재현 인증은 아님.
- **A-07/A-08/B 및 자연 관측:** 세 시드 365일 완료. 4242001·20261210은 1000일, 1001일까지 연속/복원 저장 바이트와 사건 순서 일치. 874213954는 458일 관측, 365일 검증 저장. 마지막 생존 수 3/4/2, 신규 출생 0, 실제 사망 1/0/2. 3000일, 세대 전승, 완전한 물량 수지는 미검증. 시간 제한에 의한 시험 종료이지 월드 멸종·오류가 아님. A-08은 승인된 m805680 저장에서 m911815를 재생성했으며, 화장실 동행 완료·수유 완료 없음·아동 결핍 사망 m912240을 공개 WASM과 동결 네이티브 양쪽에서 확인했다. 원래 m911815 바이트는 미확인.
- **C-03/G00/G06/G07/D-08 브라우저:** 공개판/로컬 재빌드판 Chromium 모바일 크기 각각 630초, p50/p95/p99 16.7/16.8/16.8ms. 실기기 아님. 모바일·데스크톱 조작, 실제 Core 채집·수면·돌봄·동물·복식 표본, 실 IndexedDB 경합·복원·안전 모드 검증. 일부 한국어 번역 누락, 시설 목재 운반 짐 표시 미지원, 초기 IDB 읽기 강제 중단 때 예외(보존은 정상)가 남았다.
- 원본 로그·재현 명령·계측·입력/산출물 해시는 대표님 검증 패키지에 보존했다(통합 ZIP SHA-256 `46c3a77939fc360d962eeeba9db22d6cb38c4b244da4a37b69b6bce6856150ca`, 공개판 브라우저 ZIP `c0421487a3c9f3bd12d34d2224268050eab5209a76ad0a656b08a0ee6054dbf3`). [협업 이슈 #1179](https://github.com/sjLim91/lifelens-ue/issues/1179)와 연결한다. 아키텍처·과학 계수·신규 저장 스키마·개별 ID의 최종 인수를 뜻하지 않는다.
- 검증 작업은 종료했다. 기존 개발·자동 재배정·병합·배포·개발 워치독 동결을 유지하며 대표님의 명시적 재개 지시를 기다린다.

## 2026-12-10 10:54 KST — 대표 승인에 따른 개발 보류·재설계 인계

**개발 보류:** 10:54:48 KST 사용자 지시로 신규 개발·자동 재배정·병합·배포를 중지한다. 이미 시작한 공식 CI는 취소하거나 재실행하지 않는다. 신규 지시 전 기존 워치독은 일시 중지하고, 외부 요청만으로 재개하지 않는다. 소스·브랜치·PR·저장·검증 기록을 보존한다. 기존 개발 분류·ID·완료 이력은 그대로이며, 본 인계는 제품 코드나 아키텍처 승인 변경이 아니다. 이 인계본은 main에 합치지 않는다.

### 실제 세션·변경·공개판
- **총괄:** 병합 기준 main `44003126930ccb3e4e18298d000e5dab18a6183c` 고정. 이번 작업의 승인된 제품 변경은 원격에 보존되어 있다. 이전 격리 작업본의 로컬 미커밋 변경은 아래에 별도 기록한다. 이번 별도 원격 변경은 인계 문서뿐이며 이 브랜치는 병합·배포하지 않는다.
- **주민 AI·생존/관찰 담당 (A-06/A-08/D-08):** 실행·재현과 D-08 제품 변경은 인계 완료. A-08 후속 실제 접근성 검증은 중단 처리했으며 관찰·실험 단계가 끝나지 않았다. 제품 변경은 [#1330](https://github.com/sjLim91/lifelens-ue/pull/1330) `dot/d08-observer-health-phase`, `30e44380f9788279c0d5e4c72e06577136a8d12b`에 전부 보존, 후보 공식 3/3 및 실제 Chromium/React 통과. 생존 실험의 격리용 소스·로그·재현 데이터는 제품 커밋과 분리하여 보존하며 저장 원본을 공개하지 않는다.
- **그래픽 담당 (D/G06·G04):** 작업 종료. [#1327](https://github.com/sjLim91/lifelens-ue/pull/1327) `dot/g06-live-gather-arrival` `c2b8aa342d64fab07a0b879e9a7d7ce32e71f56e`, [#1329](https://github.com/sjLim91/lifelens-ue/pull/1329) `dot/g04-visible-resident-name` `fdeccb935bc980de5bfb72d6bb7c2eab5a68be93`. 정확한 공식 후보 각 4/4 및 실제 Chromium 통과. 두 제품 변경 원격 보존, 추가 미푸시 제품 변경 없음으로 인계. 화면 시험 원본은 유지한다.
- **안정성 담당 (C-03):** 작업 종료. [#1328](https://github.com/sjLim91/lifelens-ue/pull/1328) `dot/c03-autosave-backpressure` `2dd7102e65d89839d7194fae6bc4328ce15ac3e9` 후보 및 제품 원격 보존, 공식 후보 3/3·병합본 4/4. 대형 저장 실제 쓰기 9→1, 저장 바이트 일치; 휴대폰 전체 메모리 개선 주장 없음. 추가 미푸시 제품 변경 없음으로 인계.
- **로컬 미커밋·미푸시:** 격리 `dot/a08-dependent-timed-sleep` 기준 `9f363bcecb678029b99e7d9e7af48eacc991a9c9`에서 Core 추적 파일 9개 수정·헤더 2개 미추적, `dot/a08-reachable-care-provision` 기준 `70095ddabda054966b9c71f491f05a4d3bbb6325`에서 Core/집중 테스트 2개 수정. 원본과 별도 해시 검증 사본 유지. 현재 제품과 중복될 수 있어 푸시·되돌리기·병합하지 않았고, 재개 시 원격과 대조한다. 일부 임시 브라우저·진단 원본 파일은 실행기 재연결 뒤 접근을 재확인하지 못했으므로 원격 PR·CI·보존된 정식 검증 자료를 인계 기준으로 삼는다.
- **기타/외부 Codex:** 이 시점 내부 활성 구현으로 집계하지 않으며 외부·다른 컴퓨터의 미커밋/미푸시 상태는 확인 불가. 열린 PR을 실행 중 에이전트로 집계하지 않는다.
- **이미 배포된 상태:** #1330은 지시 전 10:53:27에 병합됐고, Pages archive `a465943acd7d2b3e37d9b55af73ca4722edf58c5`가 10:54:15에 기록됐으며, 공개 HTTP 검증은 지시 직전 10:54:48.072에 통과했다. 이미 시작한 [외부 브라우저 검사](https://github.com/sjLim91/lifelens-ue/actions/runs/48452206906/job/148831012167)는 10:55:13 정상 완료. 기존 Core `124e41965c9970c5509721305b2aa16669177098`와 저장 포맷은 바뀌지 않았다. 지시 후 새 병합·배포는 시작하지 않았다. [병합본 Web CI](https://github.com/sjLim91/lifelens-ue/actions/runs/48452077677)는 이미 실행 중이어서 취소하지 않는다.

### 열린 PR의 보존 상태
아래는 중단 시점 원격 head의 스냅샷이다. 기존 head에서 확인한 검사이며 현행 main의 통합 인수를 뜻하지 않는다.

| PR | 브랜치 | head | 정확한 기존 PR 검사 | 재개 시 확인 |
| --- | --- | --- | --- | --- |
| [#967](https://github.com/sjLim91/lifelens-ue/pull/967) | `core/m2-m8-resident-technology-prerequisite-chain-20261026` | `1bfe1b7cf69a98b4f7a6e97476b296bfe5bc31bb` | [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/40280733352) · [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/40280733206) · [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/40280733263) · [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/40280733170) | 현재 main에 관련 기술·실제 제련 경로가 있음. 이전 초안을 그대로 합치지 말고 범위 재대조. |
| [#1025](https://github.com/sjLim91/lifelens-ue/pull/1025) | `feat/al2-suspended-cognition-goal-20261113` | `b9f53d5d493bbaf6d34597eb1f2d52c6d03319be` | [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/43371999410) · [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/43371999002) · [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/43371999032) · [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/43371999019) · [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/43371999017) · [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/43371999034) · [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/43371999056) · [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/43371998995) · [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/43371999041) | 기존 생산 계획 재개 및 저장 계약 재대조. 보류. |
| [#1064](https://github.com/sjLim91/lifelens-ue/pull/1064) | `fix/shelter-sleep-water` | `494cc756a8098d528e859c4ce7289b94c7fb15ba` | [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/45570891883) · [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/45570891797) · [실패](https://github.com/sjLim91/lifelens-ue/actions/runs/45570891809) · [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/45570891920) · [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/45570891803) | 이전 코어 검사 실패를 재확인하고 수면·수계 변경 범위를 분리. |
| [#1145](https://github.com/sjLim91/lifelens-ue/pull/1145) 초안 | `review/g02-opt-in-terrain-20261203` | `d83359f75721c5a615d2e9fd416f00bcf06ca273` | [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/47104637662) · [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/47104637682) · [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/47104637773) | 검토용 지형 분기; 현행 렌더 경로와 재대조. |
| [#1146](https://github.com/sjLim91/lifelens-ue/pull/1146) | `graphics-v4/g02-vertex-projection-evidence-20261203` | `6cf31d8f27bd503f2b3e4391a5be45a2d382a1c3` | [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/47784750888) · [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/47784750902) | 검증 전용; 현행 지형과 실제 모바일 근거 재대조. |
| [#1147](https://github.com/sjLim91/lifelens-ue/pull/1147) 초안 | `review/g02-motion-decoration-20261204` | `e4ba27abd42924e013fc6fe746c86642672610c4` | 이 head의 PR CI 없음/미확인 | 스택형 검토; 기존 선행 분기 확인 전 병합 금지. |
| [#1148](https://github.com/sjLim91/lifelens-ue/pull/1148) 초안 | `graphics-v4/g04-exact-ground-review-20261204` | `1c4ba379a5d472bb92dec1d1bb46b70ffcd53fcd` | 이 head의 PR CI 없음/미확인 | 스택형 접지 검토; 최신 실제 보행 인수와 재대조. |
| [#1149](https://github.com/sjLim91/lifelens-ue/pull/1149) 초안 | `graphics-v4/g02-adjacent-read-review-20261205` | `afcd2945ac2a8ce8660c7d9901aa5dfd1b1d3fc5` | 이 head의 PR CI 없음/미확인 | 스택형 인접 지형 조회; 최신 뷰와 성능 인수 대조. |
| [#1150](https://github.com/sjLim91/lifelens-ue/pull/1150) 초안 | `review/g02-stable-pending-faces-20261205` | `ac5cb511ea29bd4100f91cc6f5aa959aa6d70b90` | 이 head의 PR CI 없음/미확인 | 스택형 지형 그리기/선택; 스택과 최신 렌더 경로 대조. |
| [#1225](https://github.com/sjLim91/lifelens-ue/pull/1225) 초안 | `codex/register-prospecting-regressions` | `856ef3f6d9a6d5718a42df447ad92b7134ff883a` | [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/48015421105) · [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/48015421094) · [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/48015421005) · [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/48015421106) · [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/48015421070) · [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/48015421333) · [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/48015421101) · [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/48015421117) · [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/48015421199) · [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/48015421138) | 검사 등록 후보; 실제 제품 구현·인수로 집계하지 않음. |
| [#1258](https://github.com/sjLim91/lifelens-ue/pull/1258) 초안 | `codex/a06-unfinished-curiosity` | `798a293d66ed57363b58a45e9a8c572000cb9bdb` | [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/48311245023) · [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/48311244954) · [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/48311244799) · [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/48311244929) · [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/48311245001) | 자연 표본에서 4번째 후보가 될 조건은 있었으나 실제 채집 선택은 양쪽 동일. 자연 월드 인수 미충족. |
| [#1304](https://github.com/sjLim91/lifelens-ue/pull/1304) 초안 | `dot/agent-prehandoff-work-state-20261209` | `5a84f8cab071a4b3c23b17c9ef31d7b9f3979198` | [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/48248577948) · [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/48248578006) | 운영 초안; 재설계 승인으로 착각하거나 자동 재가동하지 않음. |
| [#1316](https://github.com/sjLim91/lifelens-ue/pull/1316) 초안 | `dot/c01-reuse-static-climate-facts` | `bc6fae3e5d50bf5c36621a291235f84518949ace` | [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/48249990311) · [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/48249990251) · [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/48249990315) · [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/48249990255) · [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/48249990228) | 분리 Core 검사는 녹색; 동일 최신 WASM의 장기/브라우저 측정 결과가 일정하지 않아 보류. |
| [#1320](https://github.com/sjLim91/lifelens-ue/pull/1320) 초안 | `dot/c07-release-emscripten-required-deps` | `a4a14440e090c737177380ae933706a1b8f8d1ca` | [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/48356768688) · [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/48356768535) · [통과](https://github.com/sjLim91/lifelens-ue/actions/runs/48356768486) | 설치 권장 패키지 제외. 동일 빌드 산출물 확인, 운영 단독 병합은 Pages 배포를 유발할 수 있어 보류. |

### 미해결 결함과 재개 경계
- **A-08 P0:** 실제 정오 결핍 사망 재현. 경쟁 화장실 동행을 한 번만 보류한 격리 실험에서는 수유 성공과 최대 갈증 기간 326→58분이 확인됐지만 동일 시각 결핍 사망은 남았다. 실제 귀환 경로는 유효했으나 보호자 자기 생존 시퀀스로 귀환이 끊겨 돌봄이 막혔다. 단순 근접 수유로 풀리는 증거가 없고 새 인계 규칙, 우선순위·생리 상수·저장은 변경하지 않았다.
- **B-08/G07:** 육상동물만 분리한 현행 Core·Canvas 관찰 증거 보존. #1156 원 제보의 동일 장면/개체를 특정하지 못함. 이동 시각 계약·어류·저장 변경 금지 유지.
- **재개:** 대표가 재설계를 확정하고 명시적으로 재개하면 이 고정 main과 공개판, 열린 PR 최신 head, 실제 작업 공간, #1179와 단일 장부를 먼저 대조한다. 과거 실험과 끝낸 작업은 가능한 한 재사용하고, 정책/데이터 계약은 승인 경계를 확인한다. 4개 분야/27개 시스템/172개 관리 ID 및 과거 완료 증거는 이 보류로 바꾸지 않는다. 세부 공식 협업은 [#1179](https://github.com/sjLim91/lifelens-ue/issues/1179).

## 사용 규칙 및 집계

- 네 분야 A/B/C/D의 40/30/20/10은 실질 개발 노력 목표다. 각 M 단위는 기존 정의/ID/인수 증거를 그대로 추적하고, R1~R6 연구·G00~G12 재구축은 같은 장부의 해당 분야에서 관리한다. A-01 등은 부모의 세부 인수 체크포인트이며 별도 제품이나 마일스톤이 아니다.
- 기존 M의 완료는 **원래 범위의 인수**이며, R/G·후속 체크포인트까지 완료라는 뜻이 아니다. 기존 86개 집계를 호환성/역사적 인수 지표로 유지한다. R/G/자식과 겹치므로 모두 더하거나 새 전체 완료율을 계산하지 않는다. 현재 상태는 이 장부의 해당 행 하나에서 갱신한다.
- 기존 M 상태는 완료·진행·병합 검토·미완/차단을 보존한다. 미완은 코드 부재를 뜻하지 않는다. 아래 후속 인수 상태는 대기(의존성/미착수), 준비(준비만), 진행(구현/실험 진행), 부분 검증(제한 범위 증거), 미검증(전체 조건 증거 없음), 검토(정확한 후보 검토), 인수 완료(모든 적용 기준 충족), 보류(승인상 제외/연기)로 구분한다. 구현·실행·통제/자연 검증·CI·병합·배포는 증거에서 별도로 표시한다.
- 공통 게이트의 P0 저장 손상·권위·안정성은 우선 처리한다. R1/R3/R5 먼저, R2 병렬, R4 격리, R6은 R5 생애/자원 기준 확보 후. G02/G03/G04 등 원래 선행 인수 유지; G06/G07 감사·자산 준비·격리 작업은 병렬 가능. 의존성은 실제 구현 순서이며 시뮬레이션 내 문명의 해금 순서가 아니다.
- 제품 기본 New Game은 4명/Stranger, 한 Core, 무료 실행, 한국어 UI, 기존 GitHub Pages만 사용한다. 미접속 브라우저 Core 자동 진행 없음. 물리 실기기·발열 검증 제외 승인 및 기존 안전한 개선 배포 승인 유지. 새 제품 범위/시나리오 추가는 승인과 기존 설계 확인이 필요하다.
- 실시간 실행/다음 작업 체크포인트는 [WORK_STATE](../tasks/WORK_STATE.md)에 링크만 두며 중복 진척률/별도 완료 장부로 사용하지 않는다. G/R 상세 문서와 과거 기록은 인수 계약·증거·시점별 기록으로 보존한다. 과거 제목의 CURRENT는 당시 시점이다. 최신 main/PR/Actions를 매번 대조하고 이 장부를 갱신한다.

## 기존 M 인수 집계 (호환 지표)

- 완료: **27/86** (M0-01~05, M1-01~06, M6-01, M8-01~08, M10-01~07). 단순 계획 단위 완료 지표이지 전체 시뮬레이션 구현률이 아니다.
- 검증 완료·병합 검토: **0** (현재 표시 기준).
- 진행: **16** (M1-07, M2-01/03/04/05/06/07/08/09, M3-02/03, M6-04, M9-01/02, M11-03/04).
- 미완 또는 미검증: **43**.

## 개발 단위 정밀화 — 2026-12-08

재검토 기준 main `f345bcdc71784e67851fb8783062d781bd6b61f3`. 86개 M 원본 단위 전체와 19개 R/G, 기존 14개 하위 인수의 목적·중복/공백을 대조했다. 기준은 [Master Spec](LIFELENS_SPEC_v1.1.md), [문명 North Star](OPEN_ENDED_CIVILIZATION_NORTH_STAR.md), [Earth & Human](EARTH_AND_HUMAN_FOUNDATION.md), [기존 로드맵](DEVELOPMENT_MILESTONES.md), R1~R6/G00~G12와 주요 Core 헤더·현재 PR 근거이다. 파일 전체의 실행/인수 재검증은 아니다. 새 상태는 기존 코드가 없다는 단정이 아니라 현재 추가 인수 조건에 대한 미검증/대기/보류다.

- 구조는 **분야 → 시스템(AS/BS/CS/DS) → 실제 개발/인수 ID(M/R/G/A~D) → 해당 행의 인수 증거**다. 시스템 표는 소유 ID의 유일한 분류 색인으로 상태/완료율을 복제하지 않는다. ID당 주 소유 시스템 하나, 교차 분야 참조는 의존성이다.
- 기존 119개 행 및 그 근거/상태를 유지하고, 보강 30개는 기존 부모/연계에 종속된 검증 가능한 범위다. 실제 같은 기능 변경·검증은 하나의 PR에서 관련 ID를 연결한다. 부모와 자식의 구현을 반복하거나 PR 수/행 수를 더해 진척률을 계산하지 않는다.
- 신규 행은 기존 코드/계약 대조 → 격리된 구현 또는 검사 → 해당되는 자연/통합 실험 → 정확한 CI/병합/배포를 적용한다. 작업 착수 시 현행 코드·실제 실행/미지원·기준선·정확한 변경 파일·측정/실패 조건을 PR에 고정한다. 각 행의 구체 테스트는 최소 인수 조건이며 기존 상세 계약을 대체하지 않는다.
- A-15/A-16, B-09/B-10/B-11의 확장 후보 등 장기 범위는 현재 생존/인지/생태/성능의 선행 증거와 기존 승인 확인 후 필요한 작은 카드로 분리한다. 장기 기술/종 추가, 실기기 검증, 별도 실행기 및 다중 초기 집단의 승인 범위를 문서 변경으로 확대하지 않는다.
- 실행 우선순위는 #1179의 R1/R3/R5 우선, R2 병렬, R4 격리, R6 후속 및 Core P0 우선에 따르며 G00~G12 원래 통합 게이트 유지. 신규 행의 선행 ID는 인수 의존성이지 모든 작업의 병렬 준비를 막는 강제 순차 개발이나 게임 속 시대 해금 조건이 아니다. 보류된 항목은 활성 제품 완료의 분모에 넣지 않는다.
- 통합 인과 인수는 A-01/02/03/04·A-10/11/12/13/14(개인→실행→기술/사회), B-12(환경→생물→인간→환경), C-02/03/05/07(동일 결과/장기 실행), D-04/08/09(Core 사실→관찰)에서 명시한다. 발생하지 않은 자연 결과도 정상 관측이다.

## 캐릭터·행동·복식 범위 재산정 (2026-12-08)

근거 기준 main `9d970df5c04d44c359d5df98b1df24aea4bfa1fe`. [보강 계약](graphics-v4/MASTER_PLAN.md#캐릭터행동복식시각화-보강-2026-12-08), [행동별 근거](graphics-v4/PROGRESS.md), [실행·시각 인수](graphics-v4/QA_MATRIX.md). 상태는 아래 각 정식 ID 행의 분류가 우선이다. 아래 숫자는 이 변경 직전·직후 감사 스냅숏이며 자산 수, 테스트, 문서, PM 작업은 세지 않았다.

- **4개 분야→4개**, **22개 시스템→22개**, **149개 관리 ID→153개**. 신규 4(A-17/18/19, D-10), 기존 행 통합·중복 제거 **0**, 기존 인수 기준 강화 **20**(아래 중복 없는 집합). 중복되는 모션·자산·시각 인수는 기존 행에 통합했고 별도 ID를 만들지 않았다.
- A 64→67 · B 30→30 · C 26→26 · D 29→30. 기존 노력 비중 40/30/20/10과 내부 60/25/10/5는 항목 수와 무관하게 유지한다.
- 범위 합계는 정식 색인의 고유 ID(이전 M 86 + 연구/그래픽 19 + 후속 44→48)를 각각 한 번만 센다. M과 연계 R/G·후속 행은 상하·교차 관계가 있어 **서로 독립적인 완료 실적처럼 합산할 수 없다**. 27/86(**31.4%→31.4%**)는 기존 M 원래 인수 지표다. 기재된 완료 행의 전체 관리 ID 비중은 27/149(**18.1%**)→27/153(**17.6%**); 새 대기 행 추가에 따른 분모 효과이며 완료를 취소하거나 제품 진척률이 실제로 떨어진 것이 아니다. 단일 전체 구현률은 산출하지 않는다.

| 상태 (표기 기준) | 기존 | 보강 직후 |
| --- | ---: | ---: |
| 완료 / 인수 완료 | 27 | 27 |
| 진행 | 22 | 22 |
| 부분 검증 | 24 | 24 |
| 미완 (기존 M) | 43 | 43 |
| 미검증 (후속) | 20 | 20 |
| 대기 | 11 | 15 |
| 준비 | 1 | 1 |
| 보류 | 1 | 1 |
| 검토 / 병합 검토 | 0 | 0 |
| **합계** | **149** | **153** |

| 시스템 | 기존 | 보강 직후 |
| --- | ---: | ---: |
| `AS1` | 8 | 8 |
| `AS2` | 18 | 18 |
| `AS3` | 11 | 12 |
| `AS4` | 8 | 8 |
| `AS5` | 16 | 18 |
| `AS6` | 2 | 2 |
| `AS7` | 1 | 1 |
| `BS1` | 9 | 9 |
| `BS2` | 3 | 3 |
| `BS3` | 10 | 10 |
| `BS4` | 4 | 4 |
| `BS5` | 3 | 3 |
| `BS6` | 1 | 1 |
| `CS1` | 10 | 10 |
| `CS2` | 5 | 5 |
| `CS3` | 9 | 9 |
| `CS4` | 2 | 2 |
| `DS1` | 5 | 5 |
| `DS2` | 11 | 12 |
| `DS3` | 2 | 2 |
| `DS4` | 6 | 6 |
| `DS5` | 5 | 5 |

### 기존 범위·인수 강화·보강 이력 (중복 집계 금지)

| 기존 ID | 기존 범위와 강화할 인수 | 새 ID와 경계 |
| --- | --- | --- |
| A-02, A-14 | 실제 필요→전승·원료·도구→제작·사용, 성능/능력 기록. 복식에서도 실제 시간·재고 차감과 산출, 없는 원료·지식 대조, 노드·도구·효과 증거를 붙인다. | A-17만 새 실물 생산 계약 소유. 기존 Fiber→Cordage→PrimitiveWrap 증거는 재사용. |
| A-06, A-08, A-11, A-13 | 개인 선택·생애 단계/핏·가정/소유·실제 교역·전승을 원래 범위에서 보강한다. 실제 착용/선호 변화가 생길 조건만 제공하며 무료 옷·역사 단계 강제 금지. | 영속 착용·수리/소유 전이 A-18, 지역별 채택·감퇴 A-19만 신규. |
| G04, G11, D-09 | 기존 자산 출처·라이선스·LOD·피벗·메모리·린트. 신규 베이스/착용 자산도 실제 모드별 로딩/회수/디코드와 10분 모바일 대조가 필요하다. | 새 재질을 읽게 만드는 실제 합성은 D-10. 출처표·캡처·장식 개수는 신규 건 아님. |
| G06, G07, D-01, D-02, D-03, D-04, D-06 | Core의 전체 행동·도구·대상·접촉과 단계/중단/결과, 종별 동작·개별 행동 시점·화면 가독성을 검증한다. 전용/타당한 공용/혼동 공용/미지원과 상태형·사건형을 구분한다. 원래 완료 항목도 새 범위/모드의 해당 증거는 별도 필요하다. | 행동별 자산·감사표를 각각 새 개발로 만들지 않는다. 도구·장비 자체의 화질, 방향·접점은 기존 ID에서 강화. |
| D-05 | 실제 개별 얼굴·체형·생애/착용 데이터, 기존 자산 비교. 연령별 새 그래픽과 유전 등 공급되지 않는 사실의 차이 명시. | 동일 GUID/생애/기본 체형은 기존 D-05, 현실 재질/레이어와 물품의 착용 사실은 D-10. |
| G08, D-07, D-08 | 실제 생산·상호작용·정착지 또는 개인 사건의 맥락과 실패를 관찰. 시대별 허구 스킨·시설 금지. 정보창은 출처 조회이지 재질/행동 인수의 대체가 아니다. | 실제 지역별 복식 학습 A-19, 개별 착용 가독성 D-10. |

기존 M10-04/05/06 등 완료 이력, 기존 G06/G07 출하·정량 근거는 삭제하거나 미완으로 재집계하지 않는다. 이번 QA 기준에 맞는 현행 행동·거리/렌더 모드/도구만 별도 후속 인수한다. 대표 P1: 기존 자산/실제 상태 모션 개선 및 A-17/18/D-10의 준비; 선행·형식 승인 후 P2 A-19. 현행 Fiber/실물 물품 렌더·행동 개선은 A/B/C와 병렬 가능. 새 물품 스키마와 공통 Core 계약, 최종 통합·배포는 기존 절차대로 조율한다.

### 통합 인과 보강 연결 (2026-12-08 승인)

[통합 인과 인수/대표 시나리오](VALIDATION.md#통합-인과-인수-2026-12-08), [착수·부분 인수·최종 통합 경계](DEVELOPMENT_PLAN.md#통합-창발성-및-단계별-착수-2026-12-08), [#1179 승인 근거](https://github.com/sjLim91/lifelens-ue/issues/1179#issuecomment-7516838863). 아래는 기존 행에 적용할 인수 연결이고 새 제품·상태표가 아니다. 기준 main `c38f92ad4992071307b5cedf572ba568eba17d28`. **4분야/22시스템/153관리 ID, 기존 승인·상태·이력·비중은 그대로**다.

| 기존 연구·인수 ID | 보강 접점 및 재사용 경계 |
| --- | --- |
| A-01/02/05/06/09/10, M2/M3, R1~R4 | 경쟁 목표·근거·작업 발행→실제 결과/실패·기억→재개/재계획을 한 인과로 대조. A-02 #1195·#1208·#1215, AL 및 학습/거절의 실제 결과는 해당 범위에서 재사용. 신규 모델 성공이나 종합 자율 실행을 추정하지 않는다. |
| A-07/08, M4/M5, R6, C-02 | 실제 수유/급수·아동의 순 회복과 호출을 분리, 산후/보호자 인계·독립까지 확인. 기존 장기 시드와 #1248은 각각 장기 결과/좁은 귀환 대조로만 재사용. |
| A-02/03/04/11/13/14~19, D-07/D-10, R2~R4 | 자율 기존 제작, 가설과 실제 개량, 전달 후 재현, 자연 보급을 분리. 기존 A-03의 다단계·두 차례 개량 및 A-04 자연 전승 기준 유지. 소실된 기술과 남은 실물의 착용/폐기/재사용을 별개로 증명. |
| R5/R6, B-01~12 | B-12 기존 폐루프에서 지원되는 물·식생·동물·사체·인간 입력/소비 및 경계 조건을 단위별 증명. 새로운 생태 과정은 이미 있던 것으로 간주하지 않는다. |
| G04~12, D-01~10 | #1265/#1267과 기존 보행·동작 증거 유지. 화풍 기준 이미지와 실제 경로/속도·접촉·자세/착용 가독성의 별도 근거를 기존 QA에 연결. 화면 가독성 보완을 위한 새 Core/저장 변경 승인이 아니다. |
| C-01~07, M9/M11 | 정상/배속/고속·관찰/복구의 동일 시각 상태, 누적 규모/메모리/기억의 보존, 정확한 공개 WASM/번들 비교를 유지. C-07 stale probe 이미 배정, 새 검증기 작업을 중복하지 않는다. |

## 현실성·물리량·실내 생활 범위 재산정 (2026-12-09)

공식 분류의 기준은 이 장부의 소유 색인과 각 ID 행이다. 최신 운영 기준 [ISSUE-SYNC](../AGENTS.md#61-공식-협업-이슈-수신변경-확인-issue-sync)와 [검증 기준](VALIDATION.md#현실성물리량실내-생활-인수)을 적용한다. 대조 기준 제품 main `5947b48ccb01c7b6bc1819607a102f5532833fa1` (#1297은 시각 접촉만 변경). 기존 물·생리·노동·건축 감사 근거는 [결정 기록](DECISION_LOG.md#현실성물리량실내-생활-범위-승인)에 연결한다.

- 고유 ID 색인: **4개 분야·22개 시스템 유지**, A **67→73** / B **30→32** / C **26→26** / D **30→31**, 합계 **153→162**. 추가 9, 기존 ID 통합/삭제 0. **AS3 12→15, AS4 8→9, AS5 18→20, BS1 9→11, DS3 2→3**; 나머지 시스템은 변동 없음. 기존 물리적 의복 A-18과 공통 C 인수는 재사용하므로 신규 단위에서 제외한다.
- 당시 27개 완료와 기존 M **27/86**은 유지한다. 신규 행은 전부 미검증 또는 선행 조건에 따른 대기다. 전체 ID 중 기존 27개 완료 비중 17.6%→16.7%는 분모 차이일 뿐 제품 구현률이 아니다. 40/30/20/10과 60/25/10/5는 투입 목표이며 PR·세션 수로 실적을 계산하지 않는다.
- 물량(A-20)은 수량, 수질(B-13)은 물에 포함된 물질의 이동과 노출이다. 현재 행위 비용(A-21)과 후천 장기 변화(A-22), 생산하는 구조(A-23)·가공(A-24)·실제 사용/거주(A-25)·환경(B-14)·관찰(D-11)은 각자 다르게 실패할 수 있는 독립 인수다. 공통 Core/저장은 중복 구현하지 않고 공유한다. 순서는 개발 의존성이지 문명 해금 규칙이 아니다. 상세 인수 조건과 기존 기능은 각 행이 권위다.

## 장기 창발 문명 설계·소유 재산정 (2026-12-09)

[장기 문명 원본](OPEN_ENDED_CIVILIZATION_NORTH_STAR.md#21-장기-창발-문명의-부문과-통합-조건) · [공통 Core 권위](../ARCHITECTURE.md#8-장기-문명-공통-데이터-권위) · [인수](VALIDATION.md#장기-창발-문명-공통-인수). 기준 main `c7836cb1078e5d183e4b926e43ce5b04c3e1c6c2`로 #1300의 162개가 이미 공식 기준이다. 기존 상태·원래 27 완료/M 27/86 집계를 보존한다.

| 분야 | 최초 | 물리·실내 편입 | 장기 설계 후 | 기존 노력 목표 |
| --- | ---: | ---: | ---: | ---: |
| A | 67 | 73 | **81** | 40% |
| B | 30 | 32 | **34** | 30% |
| C | 26 | 26 | **26** | 20% |
| D | 30 | 31 | **31** | 10% |
| 합계 | 153 | 162 | **172** | 100% |

- 시스템 **22→27**: AS8(구조·주거·도시)은 A-23/A-25를 이관하고 A-26을 추가, AS9(에너지)는 A-27/28, AS10(산업)은 A-29/30, AS11(교통)은 A-31~33, BS7(가축)은 M6-07 이관과 B-15/16을 추가한다. **기존 이관 3·실질 신규 10·삭제/병합 0**. 소유 이관으로 ID/상태/완료 수는 바뀌지 않는다. 나머지 시스템은 아래 정식 색인에서 그대로 찾는다.
- 변동 시스템 수량: AS4 **9→8**, AS5 **20→19**, BS4 **4→3**; 새 AS8 **3**, AS9 **2**, AS10 **2**, AS11 **3**, BS7 **3**. 전체 27개 시스템의 유일한 분류는 아래 정식 색인이다. 신규 행을 모두 대기로 분류하고 현재 구현·제품 인수로 세지 않는다. 노력 실적은 미측정이며 내부 목표 60/25/10/5 유지.
- 과학은 AS5 실제 제작·전승과 AS6 A-15/A-16의 연구·고급 기능에 유지한다. A-11/A-12의 실제 자원·조직, A-13/A-14의 지식·가동, R1~R4 증거를 재사용한다. 동물의 유전적 가축화 평가(B-11/R6), 건강(B-10), 사체(M6-05), 관찰(M6-08), 지역 폐루프(B-12)는 기존 권위를 유지한다. 조리(A-24)·미기후(B-14)·실내 표현(D-11)도 이관하지 않는다. 광역 교통은 기존 이주·교역과 다르지만 기존 재고/거래 권위는 재사용한다. Core/그래픽 신규 ID 없음.
- 결과가 실제로 달라지는 인수 단위만 증가시켰다. 지원 범위 없는 새 물리·영속 모델, 저장/처리/근사·생사·유전·안전 정책, 고도/미래 기술은 별도 승인·실제 선행 근거 없이 실행하지 않는다. 단계는 개발 의존성이고 시대 해금이 아니다.

## 네 분야 통합 목록

아래 기존 M 행은 기존 인수 기준과 증거를, 후속 행은 현재 발전 방향의 독립 인수 또는 하위 체크포인트를 나타낸다. 기존 M6-08은 생태 행동 계약으로 B에 두고 G07이 표현을 담당한다. M11-07은 보류 정책을 유지한다.

### A — 주민 AI 및 창발적 문명 (40%)

#### A 시스템 소유 범위 (상태는 해당 ID 행 참조)

| 시스템 | 책임 | 소유 ID |
|---|---|---|
| AS1 | 정체성·지각·기억·동기 | M1-01, M1-02, M1-03, M1-04, M1-05, M1-06, R1, A-05 |
| AS2 | 자율 목표·계획·실행·학습 | M2-01, M2-02, M2-03, M2-04, M2-05, M2-06, M2-07, M2-08, M2-09, M3-01, M3-02, M3-03, M3-04, M3-05, M3-06, R4, A-01, A-06 |
| AS3 | 신체·생존·가족·생애 | M4-01, M4-02, M4-03, M4-04, M4-05, M4-06, M4-07, M5-02, M5-04, A-07, A-08, A-18, A-20, A-21, A-22 |
| AS4 | 언어·공동체·사회·경제 | M5-01, M5-03, M5-06, M5-07, A-09, A-10, A-11, A-12 |
| AS5 | 발명·기술·문화 전승 | M5-05, M8-01, M8-02, M8-03, M8-04, M8-05, M8-06, M8-07, M8-08, R2, R3, A-02, A-03, A-04, A-13, A-14, A-17, A-19, A-24 |
| AS6 | 장기 과학·복합 및 미래 기술 | A-15, A-16 |
| AS7 | 선택적 로컬 인지 모델 | M1-07 |
| AS8 | 건축·주거·도시 | A-23, A-25, A-26 |
| AS9 | 에너지·동력 | A-27, A-28 |
| AS10 | 산업·생산·공급망 | A-29, A-30 |
| AS11 | 교통·운송·물류 | A-31, A-32, A-33 |

#### M1 — 개인 지각·기억 (기존 인수)

| 완료 | 단위 | 계획에 정의된 작업 | 상태 | 근거 / 후속 |
|---|---|---|---|---|
| [x] | **M1-01** | Core \`PerceptionFact\`: 시야/거리/가림/흔적·청각 채널·시각별 관측 근거 | ✅ 완료 | [#1034](https://github.com/sjLim91/lifelens-ue/pull/1034) main `9202520e` · Core 실제 나무/바위/활성 쉼터 가림·시각/흔적/실제 불 소리, 보이지 않는 음원의 ID/좌표 비공개·미관측 자원 기억 차단 · Core 183/183·10 CI·Release/Pages/Probe PASS. [근거](../tasks/M1_RESIDENT_MIND_2026-11-16.md) |
| [x] | **M1-02** | \`ResidentMind\` 통합 인터페이스: Needs/Emotion/Personality/Belief/Relation/Goal/Plan 하나의 decision slot | ✅ 완료 | [#1034](https://github.com/sjLim91/lifelens-ue/pull/1034) main `9202520e` · 기존 한 주민 판단 슬롯·생존 선점·pending token 유지, Core 실제 학습/모델 부재/저장 재생 검증 · Core 183/183·10 CI·Release/Pages/Probe PASS. [근거](../tasks/M1_RESIDENT_MIND_2026-11-16.md) |
| [x] | **M1-03** | 개인 기억 출처: DirectWitness/ToldByOther/Inferred와 사건·대상·공간·시간 일관화 | ✅ 완료 | [#1034](https://github.com/sjLim91/lifelens-ue/pull/1034) main `9202520e` · 원래 기억의 발신자/출처/목격 여부/시각/공간과 fingerprint 보존, UI도 다른 출처를 합치지 않음 · Core 183/183·10 CI·Release/Pages/Probe PASS. [근거](../tasks/M1_RESIDENT_MIND_2026-11-16.md) |
| [x] | **M1-04** | 에피소드→요약 기억→핵심 신념의 계층적 저장/회상(근거 ID 보존) | ✅ 완료 | [#1034](https://github.com/sjLim91/lifelens-ue/pull/1034) main `9202520e` · 원래 저장 에피소드에서 근거 ID를 보존한 출처/대상별 요약·개인 stance 재구축, 두 시드 1000일 누락/크기/상한/저장 감사 · Core 183/183·10 CI·Release/Pages/Probe PASS. [근거](../tasks/M1_RESIDENT_MIND_2026-11-16.md) |
| [x] | **M1-05** | 장소·위험·자원·사람·도구 개인 경험 맵 | ✅ 완료 | [#1034](https://github.com/sjLim91/lifelens-ue/pull/1034) main `9202520e` · 개인 장소/자원/위험/사람/도구 근거 지도 및 실제 성공 기억 한 건 제거 후 다른 원천의 양쪽 물리 채집 완료·저장 검증 · Core 183/183·10 CI·Release/Pages/Probe PASS. [근거](../tasks/M1_RESIDENT_MIND_2026-11-16.md) |
| [x] | **M1-06** | 호기심·습관·애착·위험감수·상대 신뢰의 동적 갱신 | ✅ 완료 | [#1034](https://github.com/sjLim91/lifelens-ue/pull/1034) main `9202520e` · 실제 개인 성공/실패·반복 관찰에서 성향/애착/신뢰 추정, 같은 판단 슬롯의 bounded 반영·허위/타인 경험 차단·native/WASM 재생 · Core 183/183·10 CI·Release/Pages/Probe PASS. [근거](../tasks/M1_RESIDENT_MIND_2026-11-16.md) |
| [ ] | **M1-07** | 자동 무료 로컬 추론: browser WebGPU/loopback provider·스케줄러·신형 Core context 정합 | 🚧 진행 | [#1036](https://github.com/sjLim91/lifelens-ue/pull/1036) UI main `426d4287` · 단일 Qwen/개인 문맥/만료·취소·모델 부재 계약 유지. 대용량 캐시 수정 및 명시적 software fallback GPU 선행 거부 배포. 보호 전 실제 모델 초기화 성공, 24초/180초 추론 시간 초과. 공개 앱 Core 진행·worker 0개·Pages/Probe PASS. 실제 성공 추론 인수는 진행. [근거](../tasks/M1_QWEN_CACHE_2026-11-16.md) |

#### M2 — 목표·가설·계획 (기존 인수)

| 완료 | 단위 | 계획에 정의된 작업 | 상태 | 근거 / 후속 |
|---|---|---|---|---|
| [ ] | **M2-01** | Core \`NeedGap/Opportunity\` 감지: 생존 위험·자원·관계·호기심·반복 실패 | 🚧 진행 | [#844](https://github.com/sjLim91/lifelens-ue/pull/844) Core/Preflight/WASM/Web 4 CI PASS→main `277b8c6a`: 주민별 근접 관측 기반 호기심/물자 목표 후보, 가짜/고갈된 source 무효화. 실제 GoalSpec 실행/다단계 인과 미완 |
| [ ] | **M2-02** | Core \`GoalSpec\`: 목표 조건·대상·기한·비용·근거·중단 조건 | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 |
| [ ] | **M2-03** | 주민별 경쟁 목표 후보 생성/순위: 개인 동기·불확실성·환경 증거 | 🚧 진행 | [#844](https://github.com/sjLim91/lifelens-ue/pull/844) Core/Preflight/WASM/Web 4 CI PASS→main `277b8c6a`: 주민별 근접 관측 기반 호기심/물자 목표 후보, 가짜/고갈된 source 무효화. 실제 GoalSpec 실행/다단계 인과 미완 |
| [ ] | **M2-04** | \`Hypothesis\` 후보: 원인 추정·대안 방법·확신과 반증 조건 | 🚧 진행 | [#879](https://github.com/sjLim91/lifelens-ue/pull/879) 주민별 실제 채집 실패 원인 가설·반증 관측 생성 CI 중. [#882](https://github.com/sjLim91/lifelens-ue/pull/882) 재관측 실제 Core 재고로 고갈 가설 반증 4 CI PASS→main `cc792035` 병합. [#883](https://github.com/sjLim91/lifelens-ue/pull/883) 실 주민 단일 decision slot 재관측 기반 고갈 가설 수정 Core·365일·WASM/Web·Preflight PASS→main `9efa42cd` 병합. 전체 가설-실행 피드백 미완 |
| [ ] | **M2-05** | 실세계 \`Affordance\` primitive 목록: Observe/Move/Approach/Pick/Carry/Transfer/Combine/Work/Talk 등 구현별 capability | 🚧 진행 | [#846](https://github.com/sjLim91/lifelens-ue/pull/846) 실제 가까이 감지된 물자 목표를 Core Gather read-only 후보로 연결. #844 main 이후 정확히 변경 파일만 재기반, Core Gather 후보 원격 CI PASS 후 main eb3398c5 병합. 경로·소비·실제 실행 전권·다단계 계획 미완 [#852](https://github.com/sjLim91/lifelens-ue/pull/852) exact-head 9 CI(Core 159/159·3 seed 365일 포함) PASS 후 main `18232883` 병합. 완료 조건 중 누락은 [15개 진행단위 감사](AUTONOMOUS_ARTIFICIAL_LIFE_15_UNIT_COMPLETION_AUDIT_2026-10-20.md) 참조 |
| [ ] | **M2-06** | \`PlanCandidate\` 조합 검색: 순서·전제 조건·자원/거리·우회·포기 | 🚧 진행 | [#846](https://github.com/sjLim91/lifelens-ue/pull/846) 실제 가까이 감지된 물자 목표를 Core Gather read-only 후보로 연결. #844 main 이후 정확히 변경 파일만 재기반, Core Gather 후보 원격 CI PASS 후 main eb3398c5 병합. 경로·소비·실제 실행 전권·다단계 계획 미완 [#852](https://github.com/sjLim91/lifelens-ue/pull/852) exact-head 9 CI(Core 159/159·3 seed 365일 포함) PASS 후 main `18232883` 병합. 완료 조건 중 누락은 [15개 진행단위 감사](AUTONOMOUS_ARTIFICIAL_LIFE_15_UNIT_COMPLETION_AUDIT_2026-10-20.md) 참조 [PR #871](https://github.com/sjLim91/lifelens-ue/pull/871) 대안 발급 후 현재 Core·fingerprint·비용·위험 재검증 CI 중, [#894](https://github.com/sjLim91/lifelens-ue/pull/894) 개인별 현재 Core 계획 후보 유지·교체·포기 read-only 재심사 CI PASS→main `5263bd12` 병합. [#897](https://github.com/sjLim91/lifelens-ue/pull/897) 동일 Need 다중 기준 중복 Core 행동 거부 4 CI PASS→main `98d73d34` 병합. 여전히 단계별 실제 실행·재계획 통합은 미완 [PR #909](https://github.com/sjLim91/lifelens-ue/pull/909) 기존 발급 후보에 없던 현재 유효 계획의 재승인 금지 및 회귀 테스트, exact-head Core 365일 검증 진행 중. 다단계 자동 실행 아직 미완. [PR #909](https://github.com/sjLim91/lifelens-ue/pull/909) 발급되지 않은 현재 유효 대안의 승인 방지 Core/365일·WASM/Web·Preflight PASS→main `91d4230a` 병합. [#913](https://github.com/sjLim91/lifelens-ue/pull/913) 다른 world/population/generation 계보 계획 이월 차단 CI 진행 중. 전체 다단계 실행 미완. [PR #913](https://github.com/sjLim91/lifelens-ue/pull/913) WorldSeed·PopulationSeed·GenerationVersion가 다른 issued 계획의 재사용/계속하기 거부, exact-head 4 CI PASS→main `45415bd1` 병합. 다단계 범용 계획 여전히 미완 |
| [ ] | **M2-07** | 경쟁 계획 평가: 예상 효율·위험·소요/이동·과거 개인 성공률 | 🚧 진행 | [#830](https://github.com/sjLim91/lifelens-ue/pull/830) 개인 경험 기반 read-only 대안 순위 main `d8c09fd2`; [#835](https://github.com/sjLim91/lifelens-ue/pull/835) 같은 주민·상대·사회 행동의 개인 Core 경험을 실제 unified agency 선택에 반영 4 CI PASS→main `cc4df1b9`; [#838](https://github.com/sjLim91/lifelens-ue/pull/838) Core/Preflight/WASM/Web 4 CI PASS→main `d40e1521` 지각 컨텍스트/목표 계획 호환. 물리 거리/다단계 자율 실행·인과 검증 미완. [#885](https://github.com/sjLim91/lifelens-ue/pull/885) 개인별 실제 Gather 결과 계획 선호도 Core·365일·WASM/Web·Preflight PASS→main `757ca063` 병합 [#852](https://github.com/sjLim91/lifelens-ue/pull/852) exact-head 9 CI(Core 159/159·3 seed 365일 포함) PASS 후 main `18232883` 병합. 완료 조건 중 누락은 [15개 진행단위 감사](AUTONOMOUS_ARTIFICIAL_LIFE_15_UNIT_COMPLETION_AUDIT_2026-10-20.md) 참조 |
| [ ] | **M2-08** | \`ExperimentBudget\`: 한시적 탐색·안전한 실험·자원 제한/긴급 생존 선점 | 🚧 진행 | [PR #857](https://github.com/sjLim91/lifelens-ue/pull/857) 실제 근접 자원의 거리별 계획 effort/risk 예산 검증을 작성·Core 157/157 및 Preflight/WASM/Web CI 통과 후 main `2ede302f` 병합. [PR #866](https://github.com/sjLim91/lifelens-ue/pull/866) 생리 압력 상향 시 선택 실험 후보 제한·자가회복 후보 유지 Core/365일·WASM/Web/Preflight CI PASS 후 main `d132ef62` 병합. 실행 시 예산 소모·장기 안전 전체 미검증 [PR #923](https://github.com/sjLim91/lifelens-ue/pull/923) hunger/thirst/sleep/bladder/hygiene NaN·Inf·범위 오류 선택 실험 fail-closed. exact-head Preflight/Web WASM/Web Checks PASS, Core CTest/결정론 후 365일 장기 검증 진행 중; main 아직 미병합. 실제 실행 예산 완결 미완 [#923](https://github.com/sjLim91/lifelens-ue/pull/923) 모든 Needs 유효성 검증으로 비정상 몸 상태 시 optional 계획 fail-closed; Core·3 seed 365일/WASM/Web/Preflight exact-head PASS→main `10bb1a44` 병합. 실행 소모량 등 전체 미완 |
| [ ] | **M2-09** | 실패/환경변화 시 부분 재계획·가설 수정·기존 목표 유지/포기 | 🚧 진행 | [PR #864](https://github.com/sjLim91/lifelens-ue/pull/864) 주민별 직접 관측한 실패 위치의 선택적 Goal 재시도 회피와 실제 성공 복구 회귀, Core 159/159·3 seed 365일·WASM/Web·Preflight CI PASS 후 main `d1a79ec4` 병합. [#880](https://github.com/sjLim91/lifelens-ue/pull/880) 실패 장소에서 실제 대체 채집 성공 회귀 CI 중. [#894](https://github.com/sjLim91/lifelens-ue/pull/894) 기존 계획과 현재 Core 대안 비교/기한/생리 차단 독립 회귀 CI 중. 전체 다단계 재계획·가설 수정 미완 [PR #901](https://github.com/sjLim91/lifelens-ue/pull/901) 같은 주민 직접 접근 실패 자원 대신 실제 관측된 대안 자원 선택 Core/365일·WASM/Web·Preflight exact-head PASS→main `5a182cb1` 병합. 범용 다단계 실행/재계획 인수 미완. [PR #925](https://github.com/sjLim91/lifelens-ue/pull/925) 소스별 실제 채집 성공이 과거 실패 가설을 해소, 타 소스 실패 보존·위조 서술 차단, exact-head Core/365일·WASM/Web/Preflight PASS→main `1f871b36` 병합. 다단계 범용 재계획 미완 [#928](https://github.com/sjLim91/lifelens-ue/pull/928) 출처 조작 문구·타인 복제 기억을 실제 채집 실패로 오인하지 않도록 Core 경험 인덱스로 통일하고 Core 테스트 163/163·3시드×365일 감사·WASM/Web/Preflight exact-head 4워크플로 PASS 확인 후 main `217fde93` squash 병합. 다단계 범용 재계획 인수 조건은 여전히 미완. 다단계 계획 인수 미완 [#934](https://github.com/sjLim91/lifelens-ue/pull/934) 주민 반복 Gather 실패·원천 소실 가설에서 가짜 경험 조작 차단, exact-head Core 365일 포함 4 CI PASS→main `c561af56` 병합. [#938](https://github.com/sjLim91/lifelens-ue/pull/938) 자원별 소실 기억 보존 검증 중, 아직 미병합. 전체 다단계 재계획 미완. [#938](https://github.com/sjLim91/lifelens-ue/pull/938) 실제 실패 지점 A와 대체 자원 B의 성공 기록 분리, Core 365일/WASM/Web/Preflight exact-head PASS→main `0bf1284f` 병합. 다단계 자동 재계획 미완. [#945](https://github.com/sjLim91/lifelens-ue/pull/945) 위조 기억으로 목표 소비되는 Core 경로 검증 중, [#946](https://github.com/sjLim91/lifelens-ue/pull/946) 도구 재료 A 실패→B 대체 수급 실제 재계획 검증 중. 둘 다 Core 365일 최종 검증 전 미병합. 범용 GoalSpec 다단계 완료 아님. [#956](https://github.com/sjLim91/lifelens-ue/pull/956) 위조 resource-node ID에 의한 목표 소비 차단, [#957](https://github.com/sjLim91/lifelens-ue/pull/957) 중복 사회 목표 달성 학습 차단 CI 진행 중; 미병합. 전체 목표 다단계 재계획 인수 미완. [#956](https://github.com/sjLim91/lifelens-ue/pull/956) 실제 Core UInt64 채집 근원만 재계획 소비 승인, exact-head Core 365일 등 CI PASS→main `1eaa84c5` 병합. 전체 다단계 GoalSpec 재계획은 미완. |

#### M3 — 실행·결과·학습 (기존 인수)

| 완료 | 단위 | 계획에 정의된 작업 | 상태 | 근거 / 후속 |
|---|---|---|---|---|
| [ ] | **M3-01** | 모든 허용 cognition intent의 지원/차단/기회 분류 표와 Core 검증 | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 |
| [ ] | **M3-02** | \`GoalID → PlanID → StepID → ContextToken → OutcomeID\` 유효 인과체인 | 🚧 진행 | [#895](https://github.com/sjLim91/lifelens-ue/pull/895) Core Goal Truth에서 사망 중단·달성 분리 4 CI PASS→main `3be2fa3e` 병합. GoalID→PlanID→StepID→ContextToken→OutcomeID 전체 영속 인과체인 미완 [PR #910](https://github.com/sjLim91/lifelens-ue/pull/910) goal/action snapshot 연계 레코드 일괄 검증 후 원자적 복구, 두 번째 손상 시 부분 복원 차단 테스트, exact-head Core 365일 검증 진행 중. Goal→Plan→Step 전체 영속 추적 미완. [PR #910](https://github.com/sjLim91/lifelens-ue/pull/910) 목표·행동 링크 snapshot 원자 복원 Core/365일·WASM/Web·Preflight PASS→main `59b5c6ab` 병합. 전체 Goal→Plan→Step 추적 미완. |
| [ ] | **M3-03** | 실제 local+원격 행동의 성공/실패/무효/중단 provenance 공통화 | 🚧 진행 | [#893](https://github.com/sjLim91/lifelens-ue/pull/893) 실제 Core social action 결과가 타인 전언/추론/미래 기억을 덮어쓰지 않도록 출처 격리; Core CTest·365일·WASM/Web·Preflight exact-head PASS→main `09d8f462` 병합. 전 행동 공통 provenance 통합 미완 [PR #917](https://github.com/sjLim91/lifelens-ue/pull/917) 개인 사회행동에서 미래 기록·전언을 직접 경험으로 오염시키지 않는 Core 회귀 CI 진행 중. 전 행동 provenance 공통화 미완. [PR #917](https://github.com/sjLim91/lifelens-ue/pull/917) 타인 전언·미래 시각 동일 태그의 직접 경험 오염 방지 및 Core 회귀, exact-head 4 CI PASS→main `e4066440` 병합. 모든 행동의 provenance 공통화 미완 [#931](https://github.com/sjLim91/lifelens-ue/pull/931) Web 단일 AI 반성 트리거의 Core 정식 성공/실패 텍스트·4개 실패사유 검증, exact-head Cognitive Agent/Web Checks/Preflight PASS→main `6cc236ed` 병합. 모든 실행/관찰 provenance 통합 미완 [#939](https://github.com/sjLim91/lifelens-ue/pull/939) Web 관찰에서 개별 자원 고갈/복구 분리, Cognitive Agent/Web/Preflight PASS→main `9ed73d30` 병합. Core/Web 전체 provenance 통합은 미완. [#942](https://github.com/sjLim91/lifelens-ue/pull/942) 사회/교육/교역 Core 직접 경험의 결과 문구·상대·토큰 검증 작업, Web CI 검증 중/미병합. 전체 provenance 인수 미완. [#953](https://github.com/sjLim91/lifelens-ue/pull/953) 직접 목격 경험의 시간 범위 감사, exact-head CI PASS→main 병합. [#958](https://github.com/sjLim91/lifelens-ue/pull/958) 실행 토큰 중복 학습 검증 중, 미병합. [#957](https://github.com/sjLim91/lifelens-ue/pull/957) 및 [#958](https://github.com/sjLim91/lifelens-ue/pull/958) 본인 사회목표/교육·교역·돌봄 중복 학습 방지 Core 365일 PASS→main 병합. [#963](https://github.com/sjLim91/lifelens-ue/pull/963) Web 실제 Core context 경험 검증 3 CI PASS→main 병합. [#960](https://github.com/sjLim91/lifelens-ue/pull/960) 및 [#961](https://github.com/sjLim91/lifelens-ue/pull/961) 추가 출처 증거 강화 장기 CI 검증 중(미병합). |
| [ ] | **M3-04** | 행동 실패 원인 분류: 접근불가/도구없음/자원고갈/대상부재/거부/질병 등 | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 |
| [ ] | **M3-05** | 주민별 행동·대상·장소·방법 성공 경험 반영 | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 |
| [ ] | **M3-06** | 계획 중 저장/복원·중복 ACK·새 모델 응답·월드 변경 안전 처리 | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 |

#### M4 — 생존·신체·생애 (기존 인수)

| 완료 | 단위 | 계획에 정의된 작업 | 상태 | 근거 / 후속 |
|---|---|---|---|---|
| [ ] | **M4-01** | 식사·취수·수면시간·배설·위생·체온 Need 감소/회복의 시간적 사실 감사 | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 |
| [ ] | **M4-02** | 유한 식량 생산→운반→저장→소비→부패, 물 용기·오염·식수 회복 | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 |
| [ ] | **M4-03** | 시설/사물의 사용 예약·충돌·접근 경로·중복 공사·수리·재활용 | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 |
| [ ] | **M4-04** | 질병·상처·통증·체온·회복·치료·사회적 돌봄 | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 |
| [ ] | **M4-05** | 임신·출산·영유아 의존·성장·노화·사망·상속/보호·세대교체 | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 |
| [ ] | **M4-06** | 주민 도구/직업·성별/나이/특성 표현이 실제 Core 개인 능력과 일치 | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 |
| [ ] | **M4-07** | 100/365/1000일 생존·사회 시간 예산과 역설적 loop 감시 | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 |

#### M5 — 사회·가족·문화 (기존 인수)

| 완료 | 단위 | 계획에 정의된 작업 | 상태 | 근거 / 후속 |
|---|---|---|---|---|
| [ ] | **M5-01** | 타인 지각·언어/제스처·신뢰도별 실제 정보 전달 | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 |
| [ ] | **M5-02** | 친밀·연애·갈등·회피·화해·동반/돌봄 관계의 지속 행동 | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 |
| [ ] | **M5-03** | 두 사람 이상 공동 목표/작업 분담·동의/거절·갈등 조정 | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 |
| [ ] | **M5-04** | 가족·양육·결혼·가구·보호자·부모 사망 후 후견 | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 |
| [ ] | **M5-05** | 개인 지식·도제 교육·관찰 학습·전언 전파·유실/재발견 | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 |
| [ ] | **M5-06** | 노동·저장·소유권·분배·교역·이주 계약 및 갈등 | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 |
| [ ] | **M5-07** | 관습·규범·직업/기관·문화의 **사후 관찰 분류** | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 |

#### M8 — 발명·기술·문명 (기존 인수)

| 완료 | 단위 | 계획에 정의된 작업 | 상태 | 근거 / 후속 |
|---|---|---|---|---|
| [x] | **M8-01** | 물질 속성/부품/형상/결합/내구/열·에너지의 typed artifact 모델 | ✅ 완료 | [PR #1030](https://github.com/sjLim91/lifelens-ue/pull/1030) · main `4640a36c` · [단위별 검증·실배포 근거](../tasks/M8_EMERGENT_ARTIFACTS_2026-11-14.md) |
| [x] | **M8-02** | 현재 registry recipe를 실제 재료·도구·기술 capability 어댑터로 분리 | ✅ 완료 | [PR #1030](https://github.com/sjLim91/lifelens-ue/pull/1030) · main `4640a36c` · [단위별 검증·실배포 근거](../tasks/M8_EMERGENT_ARTIFACTS_2026-11-14.md) |
| [x] | **M8-03** | 주민의 새로운 조합 가설·소규모 물리 실험·실패/파손/부상 | ✅ 완료 | [PR #1030](https://github.com/sjLim91/lifelens-ue/pull/1030) · main `4640a36c` · [단위별 검증·실배포 근거](../tasks/M8_EMERGENT_ARTIFACTS_2026-11-14.md) |
| [x] | **M8-04** | 결과의 기능 측정(베기/파기/운반/가열)→개인 기술 지식화 | ✅ 완료 | [PR #1030](https://github.com/sjLim91/lifelens-ue/pull/1030) · main `4640a36c` · [단위별 검증·실배포 근거](../tasks/M8_EMERGENT_ARTIFACTS_2026-11-14.md) |
| [x] | **M8-05** | 실제 도구/시설 보수·재사용·생산망·기술 숙련/개선 | ✅ 완료 | [PR #1030](https://github.com/sjLim91/lifelens-ue/pull/1030) · main `4640a36c` · [단위별 검증·실배포 근거](../tasks/M8_EMERGENT_ARTIFACTS_2026-11-14.md) |
| [x] | **M8-06** | 기록/모방/교육/도제·독립 발명/기술 도입/거부 | ✅ 완료 | [PR #1030](https://github.com/sjLim91/lifelens-ue/pull/1030) · main `4640a36c` · [단위별 검증·실배포 근거](../tasks/M8_EMERGENT_ARTIFACTS_2026-11-14.md) |
| [x] | **M8-07** | 경제·제도·문화·건축 양식/정착지 형성의 **발생 관찰 모델** | ✅ 완료 | [PR #1030](https://github.com/sjLim91/lifelens-ue/pull/1030) · main `4640a36c` · [단위별 검증·실배포 근거](../tasks/M8_EMERGENT_ARTIFACTS_2026-11-14.md) |
| [x] | **M8-08** | 다양한 실험 가능한 seed에서 발전·정체·퇴보·재발견의 분기 | ✅ 완료 | [PR #1030](https://github.com/sjLim91/lifelens-ue/pull/1030) · main `4640a36c` · [단위별 검증·실배포 근거](../tasks/M8_EMERGENT_ARTIFACTS_2026-11-14.md) |

#### A 분야 연구·재구축·세부 인수

| 단위 | 부모/연계 | 상태 | 산출물 | 근거·남은 인수 | 선행/공통 계약 |
|---|---|---|---|---|---|
| **R1** | M1/M2/M3 | 진행 | 근거 기반 관련 기억·반성·목표 재계획 | 기존 M1 인수 유지. [#1192](https://github.com/sjLim91/lifelens-ue/pull/1192)의 근거 기반 회복 기억은 공식 4개 검사, 기존 저장 2개 바이트 동일 복원/하루 전진 및 [공식 외부 브라우저](https://github.com/sjLim91/lifelens-ue/actions/runs/48004542088) 검증 후 배포. 자연 월드 성공률·비용·반복 실패와 반성/계획의 독립 기여는 인수 전. | M1/M3 권위·저장 계약 |
| **R2** | M2/M3/M4/M8 | 부분 검증 | 자율 발명·조합·재사용·물리 비용 | [#1190](https://github.com/sjLim91/lifelens-ue/pull/1190) 직접 명령 4/4 제작, [#1195](https://github.com/sjLim91/lifelens-ue/pull/1195) 자율 제작 0/8, [#1197](https://github.com/sjLim91/lifelens-ue/pull/1197) 통제 용기 제작·취수 후 자율 음용. 자율 선택·낯선 맥락 재사용·구조 변경 성능·실패 비용은 미인수. | R1, 기존 M8 물성 |
| **R3** | M5/M8 | 부분 검증 | 누적 문화 진화·세대 전승 | [#1196](https://github.com/sjLim91/lifelens-ue/pull/1196) 통제 환경의 세 학습자 실물 전수·제작 확인, 개량 0회. 자연 다세대 전승·사망 후 보존·두 차례 실제 개선·재발견 검증 필요. | R2 물리 성능 증거 |
| **R4** | M2/M3/M8/M11 | 진행 | 개방형 문제 탐색·전이 | 격리 연구 harness 준비 [#1186](https://github.com/sjLim91/lifelens-ue/pull/1186). 미사용 시드의 유효 해법·전이·비용/실패 비교. 제품 월드에 인공 도전 또는 퀘스트를 주입하지 않는다. | R2, R5 환경 기준 |
| **A-01** | R1 | 부분 검증 | AL-1~4/G1 자연 인과 폐루프 | [#1008](https://github.com/sjLim91/lifelens-ue/pull/1008) 한 주민 Core-native 인수 및 [#1032](https://github.com/sjLim91/lifelens-ue/pull/1032) 제작 목표 체크포인트 보존. 생존 선점·다단계 복구·두 주민 차이·저장 중복 없는 장기 통합은 원래 AL/G1 게이트로 검사. | M2/M3, R1, C 공통 게이트 |
| **A-02** | R2 | 부분 검증 | 필요 인식 → 실제 자율 제작·운반·사용 | [#1195](https://github.com/sjLim91/lifelens-ue/pull/1195) 자율 선택 0/8. 설계 보유/미보유·물성·거리·실제 부족·대안 경로의 대조를 통해 비용과 실제 완료를 측정; 강제 선택 금지. [#1208](https://github.com/sjLim91/lifelens-ue/pull/1208): 6시드·12실행에서 실제 수원까지 3칸 이동해 직접 음용, 운반·제작 미관측과 동일 저장 재생. 기존 물 운반 수요를 추가 대조 중. [#1215](https://github.com/sjLim91/lifelens-ue/pull/1215) 실제 돌봄 목표에서 실물 그릇으로 물을 가져와 +17분에 사용, 설계만 있으면 미관측. 실제 필요와 기존 제작 선택 사이의 공백을 분리. [#1286](https://github.com/sjLim91/lifelens-ue/pull/1286) 마지막 용기를 채운 직후 같은 수원으로 불가능한 후속 채집 발급 차단(병합). [#1291](https://github.com/sjLim91/lifelens-ue/pull/1291) 파손·부재 도구의 예약 파종·돌봄 재검증은 후보이며 제품 인수 전. A-20 용량과 A-21 부담을 기존 도구·운반에 연결하고 A-23/A-24의 권위와 중복 계산하지 않는다. | R1, M4-02, R2 |
| **A-03** | R3 | 부분 검증 | 실물 기술의 반복 개량·계보 | [#1196](https://github.com/sjLim91/lifelens-ue/pull/1196) 동일 설계 전달만 확인. 세 학습자, 두 차례 이상의 전수·물성/비용 개선과 개량 계보를 통제 실험에서 검증. A-21 실제 도구 부담·A-23/A-24의 실제 시설·가공 개량과 비용을 R2/R3 기준으로 대조한다. | R2 성능 계측 |
| **A-04** | R3 | 미검증 | 자연 세대 간 지식의 축적·소실 | [#1184](https://github.com/sjLim91/lifelens-ue/pull/1184) 자연 초기 주민 시범 2건, 학습자 제작 미관측. 학습 가능 연령 출생 후 1825일, 3000일 이상 관측 및 사망 전후 전수·소실·재발견을 구분. 자연 발생 보장 없음. | A-03, M4-05, B 생태·생존, C 장기 실행 |
| **A-05** | M1-02/M1-06/M4-01 | 미검증 | 개인 정체성·감정·기질의 실제 선택 | P0. [Master Spec](LIFELENS_SPEC_v1.1.md) §§8/13/14/23~28, [Personality](../Source/LifeLensCore/include/lifelens/Personality.h)·[EmotionRuntime](../Source/LifeLensCore/include/lifelens/EmotionRuntime.h)·[ResidentMind](../Source/LifeLensCore/include/lifelens/ResidentMind.h) 대조. 동일 상태에서 실제 성격·감정 입력 하나만 변경해 목표/행동/결과 차이를 반복 확인한다. GUID 불변·생존 선점·감정 회복/개인 차이를 검사하며 정해진 성격 행동을 강제하지 않는다. [#1209](https://github.com/sjLim91/lifelens-ue/pull/1209): 3시드·12쌍, 조건 통제 내 기질/감정 차이로 실제 식사와 수면이 갈라지고 긴급 허기 대조는 식사 우선. 저장 재생 동일. 자연 발생률이나 생애 전체 인수는 아님. | M1-02, M1-06, M4-01 |
| **A-06** | M2-01/M2-08/M5-02 | 미검증 | 여가·호기심·자발적 생활 목표 | P1. [Earth & Human](EARTH_AND_HUMAN_FOUNDATION.md) §§12/17, [AutonomousGoalComposer](../Source/LifeLensCore/include/lifelens/AutonomousGoalComposer.h)·[SocialUtility](../Source/LifeLensCore/include/lifelens/SocialUtility.h) 대조. 생존 여유/위기 동일 저장 대조에서 자발적 탐구·방문·휴식·놀이의 후보/실제 시간 비용/중단·재개를 기록한다. 구현되지 않은 여가 행동은 지원표에 미지원으로 표시하고 승인 범위에서 확장한다. | M2-01, M2-08, M4-07 |
| **A-07** | M4-01/M4-02/M4-04 | 미검증 | 생리·영양·질병·치료 인과 | P0/P1. [Earth & Human](EARTH_AND_HUMAN_FOUNDATION.md) §§9~11, [Health](../Source/LifeLensCore/include/lifelens/Health.h)·[EnvironmentalExposure](../Source/LifeLensCore/include/lifelens/EnvironmentalExposure.h)·[PhysiologyBalance](../Source/LifeLensCore/include/lifelens/PhysiologyBalance.h) 대조. 수분/열/영양/감염·상처의 실제 노출→기능 저하→회복/사망을 분리 검증한다. 치료에는 시간/자원/실제 접근이 필요하며 기존 일일 건강 회귀·저장 결과를 유지한다. 세부 의학 확장은 필요와 승인 확인 후 진행한다. [협업 기록](https://github.com/sjLim91/lifelens-ue/issues/1179#issuecomment-7539870415)의 24시간·7일·30일 실제 비용/회복/고갈 수지 대조를 기존 인수에 적용한다. 실제 관측이 없는 보호·절감·생존 효과는 미검증. A-20/B-13 물량·수질, A-21/A-22 하중·적응, A-24/B-14 섭취·환경을 기존 생리 수지로 수용한다. | M4-01, M4-02, M4-04 |
| **A-08** | M4-05/M5-04 | 부분 검증 | 생애·가족·인구의 지속 가능성 | P0. [Master Spec](LIFELENS_SPEC_v1.1.md) §§31~44, [FamilyProgression](../Source/LifeLensCore/include/lifelens/FamilyProgression.h)·[Pregnancy](../Source/LifeLensCore/include/lifelens/Pregnancy.h)·[Parenting](../Source/LifeLensCore/include/lifelens/Parenting.h)·[Genealogy](../Source/LifeLensCore/include/lifelens/Genealogy.h) 대조. 연애/동의·결혼/출산·실제 보호자와 돌봄 비용·성장·사망·후견/상속을 개체 ID로 추적한다. [§36.1 승인 변경](LIFELENS_SPEC_v1.1.md#361-a-08-보강-번식과-가족-제도의-분리-2026-12-08-승인): 혼인과 생물학적 번식을 분리하고 성인 상호 동의·생리·계보 제한은 유지한다. M4-05·M4-07·M5-02·A-07·R6의 기존 구현/인수와 연결해 동일 시드 전후 및 복수 자연 시드 100/365/1,000/3,000일→실제 다세대 구간을 단계 검증한다. [인수 기준](VALIDATION.md#a-08-생애가족인구-인수) 참조. 강제 커플/출산/생존 금지. [#1228](https://github.com/sjLim91/lifelens-ue/pull/1228) 성인 성장 능력 0 고착 수정, [#1236](https://github.com/sjLim91/lifelens-ue/pull/1236) 실물 공급 가능한 긴급 돌봄 공개. [3,000일 돌봄 수정 전 기준선](https://github.com/sjLim91/lifelens-ue/actions/runs/48020128324)에서는 출생 13명 모두 돌봄을 받았으나 기아·탈수 10, 질병 3으로 사망. [#1233](https://github.com/sjLim91/lifelens-ue/pull/1233) 양방향 가족 계획·산후 최소 제약·인근 긴급 돌봄 우선 및 기존 저장 회귀 후 [실제 공개](https://github.com/sjLim91/lifelens-ue/actions/runs/48031595895/job/147358635547). [수정 전후 3,000일 대조](https://github.com/sjLim91/lifelens-ue/actions/runs/48026290166): 한 시드에서 출생 3→8·돌봄 342→3,177이나 태어난 개체 전원이 기아·탈수로 사망, 다른 시드는 출생 없음. 장기 생존·세대교체·상황에 따른 생식의사·산후 생리 모델은 미완. [#1248의 제한된 자연 출생 저장 대조](https://github.com/sjLim91/lifelens-ue/pull/1248)에서 호송 중 심한 갈증과 겹친 5분 표본 417→33(각 541개), 해당 구간 첫 실측 갈증 완화가 1,990분 앞섰다. [공개 Core 확인](https://github.com/sjLim91/lifelens-ue/actions/runs/48045247418/job/147407612801)은 장기 생존이나 다세대 개선의 증거가 아니다. [#1288](https://github.com/sjLim91/lifelens-ue/pull/1288) 실제 동행 보호자 중복 차단, [#1293](https://github.com/sjLim91/lifelens-ue/pull/1293) 실제 공급·접촉 가능한 위급 섭취의 잘못된 우선순위 수정은 병합하고 [공개판](https://github.com/sjLim91/lifelens-ue/actions/runs/48224169896/job/148031587666)을 확인했다. 365일 자연 관측에서 첫 아이 생존·둘째 사망을 모두 확인했으나 사망 원인·인구 인수는 확정하지 않는다. 보호자 접촉 후 시간 경과 수면은 [#1298](https://github.com/sjLim91/lifelens-ue/pull/1298) 후보로, [좁은 승인·인수](VALIDATION.md#a-08-생애가족인구-인수)와 구분한다. A-20 돌봄 자원과 A-22 성장·임신/산후, A-25 실제 거주·부담을 기존 장기 인수와 연결한다. | M4-05, M5-04, C-02 |
| **A-09** | M5-01/M1-03 | 부분 검증 | 의사소통·증언·정보의 신뢰와 오류 | P1. [Earth & Human](EARTH_AND_HUMAN_FOUNDATION.md) §14 및 [Master Spec](LIFELENS_SPEC_v1.1.md) §§51/52, [SocialCognition](../Source/LifeLensCore/include/lifelens/SocialCognition.h)·[WitnessRumor](../Source/LifeLensCore/include/lifelens/WitnessRumor.h)·[SocialCommunicationReadModel](../Source/LifeLensCore/include/lifelens/SocialCommunicationReadModel.h) 대조. 실제 발신/수신·거리·시간·출처·전언/거부/오해·수정 근거로 신념과 후속 행동 차이를 검증한다. 처음부터 완전한 언어나 전지적 공유를 가정하지 않으며 문자/통신은 실제 능력 선행. [#1216](https://github.com/sjLim91/lifelens-ue/pull/1216) 실제 시범의 직접 경험·전언·비참여 대조. 수신자는 즉시 제작 불가, 거리/낮은 신뢰 거절, 저장 동일. 연쇄 전언·정정/행동 변화는 별도. [#1227](https://github.com/sjLim91/lifelens-ue/pull/1227) 고갈 이후 오래된 전언으로 잘못 보강하지 않는 좁은 인과 수정 공개. 전체 의사소통 인수 아님. | M1-03, M5-01 |
| **A-10** | M5-03/M5-06/M7-08 | 미검증 | 공동 목표·노동 분담·정착지 연결 | P1. [SettlementProduction](../Source/LifeLensCore/include/lifelens/SettlementProduction.h)·[SettlementNetwork](../Source/LifeLensCore/include/lifelens/SettlementNetwork.h)·[SettlementMigration](../Source/LifeLensCore/include/lifelens/SettlementMigration.h) 대조. 최소 두 개인의 동의·각자 작업/이동·자원 지불/성과 및 거절·이탈 시 후속 재배치를 실측한다. 실제 이주·교역 경로와 원격 순간 실행 차단을 확인한다. 집단이 개인의 Core 판단을 덮지 않는다. A-23/A-25 시설·거주 권위와 실제 노동 분담을 연결한다. | M5-03, M5-06, M7-08 |
| **A-11** | M5-06/M8-05 | 미검증 | 생산·재고·분업·교역·소유의 경제 폐루프 | P1. [문명 North Star](OPEN_ENDED_CIVILIZATION_NORTH_STAR.md) §§9/10, [SocietyEconomy](../Source/LifeLensCore/include/lifelens/SocietyEconomy.h)·[SettlementDemand](../Source/LifeLensCore/include/lifelens/SettlementDemand.h)·[SettlementTrade](../Source/LifeLensCore/include/lifelens/SettlementTrade.h) 대조. 실제 재료→노동→생산→저장/소비/교환→부족/역할 선택으로 연결하고 양측 재고/시간·소유권/실패/공급 단절을 대조한다. 통화·시장·신용은 후속 능력 및 승인에 따르며 임의 가격/무료 생산 금지. A-23/A-25 건물·공간 소유와 기존 생산·저장·재고를 연결한다. 실제 공정 A-29/30과 운송 A-33은 재고·교역·비용의 이 행을 사용하고 경제 권위를 복제하지 않는다. | M4-02, M5-06, M8-05 |
| **A-12** | M5-03/M5-07/M8-07 | 미검증 | 규범·조직·제도·갈등 조정 | P1. [문명 North Star](OPEN_ENDED_CIVILIZATION_NORTH_STAR.md) §10 및 [Earth & Human](EARTH_AND_HUMAN_FOUNDATION.md) §§15/16, [SocietyEconomy](../Source/LifeLensCore/include/lifelens/SocietyEconomy.h)·[SettlementRelations](../Source/LifeLensCore/include/lifelens/SettlementRelations.h) 대조. 실제 집단 구성/신뢰·공유 자원·협의/거부·분배/분쟁 결과와 관습의 지속/변화를 구분하고 규칙 유무 대조에서 개인 행동 및 집단 자원 차이를 검증한다. 관찰 라벨만으로 제도 실행을 주장하거나 특정 정치 체제를 강제하지 않는다. 연구/정착·공공 규칙과 자원 승인/거절의 사회적 근거를 실제 관계·조직에 둔다. | A-09, A-10, A-11 |
| **A-13** | M5-05/M5-07/R3 | 미검증 | 문화·기록·교육의 세대별 변화 | P1. [Earth & Human](EARTH_AND_HUMAN_FOUNDATION.md) §§14/15, [CivilizationKnowledgeTransmission](../Source/LifeLensCore/include/lifelens/CivilizationKnowledgeTransmission.h)·[SettlementKnowledge](../Source/LifeLensCore/include/lifelens/SettlementKnowledge.h) 대조. 실제 실물 기록/관찰/교육을 통한 관습 또는 기술의 채택·거부·수정·소실을 개인/세대별 근거로 추적한다. 문화의 관찰 분류와 실제 행동 효과를 구별한다. 문자·축제 등은 실제 지원 및 필요에 따라 승인 범위에서 확장한다. | A-09, A-03, A-04 |
| **A-14** | M2-04/M8-01/M8-02/R2 | 미검증 | 지식·능력·기술·사회 변화의 구조적 계약 | P1. [문명 North Star](OPEN_ENDED_CIVILIZATION_NORTH_STAR.md) §§4/7/8/15 및 [발명 계약](OPEN_ENDED_INVENTION_v1.md), [ArtifactModel](../Source/LifeLensCore/include/lifelens/ArtifactModel.h)·[MaterialModel](../Source/LifeLensCore/include/lifelens/MaterialModel.h)·[ArtifactInvention](../Source/LifeLensCore/include/lifelens/ArtifactInvention.h) 대조. 기존 구조·물성·레시피/저장 ID 유지. 지식 보유와 실행 가능 능력, 실제 기술 운영/보급을 구분하고 동일 가설의 재료/열원/공정/숙련/유지 조건 제거 대조 및 손실·복구를 검증한다. 원래 네 기능의 결과를 넘어서는 새 물리 효과는 범위 확인 후 정의한다. A-23/A-24 건축·취사 기술의 실제 발견·재료·노동·전승에 기존 학습을 사용한다. | R2, A-02, A-03, A-11 |
| **A-15** | A-14/M8-08 | 대기 | 과학적 탐구·복합 공정·기계/에너지 능력 확장 | P2/장기 조건부. [문명 North Star](OPEN_ENDED_CIVILIZATION_NORTH_STAR.md) §§5~7/13 및 [기존 C/F 로드맵](DEVELOPMENT_MILESTONES.md) F1~F3. 관측→가설→유한 실험→재현/반증→기존 능력 조합의 기록을 먼저 확정한다. 이후 금속/정밀가공·열/기계 동력·전기/화학은 각 효과·입출력·비용·안전 한계의 별도 승인된 구현 카드로 나눈다. 실제 사용/생산 변화 및 공급 끊김 대조, 이름/시대만으로 해금 금지. 고급 공정은 이 행으로 구현 승인하지 않는다. 측정 조건·오차/모름·반증/실패·독립 재현, 실제 연구 시간·비용을 A-11/12/13에서 연결한다. | A-14, A-03, A-11, C-01 |
| **A-16** | A-15/M8-08 | 보류 | 정보·자동화·미래 문명 확장 계약 | P2/장기 조건부. [문명 North Star](OPEN_ENDED_CIVILIZATION_NORTH_STAR.md) §§13/14 및 [기존 C/F 로드맵](DEVELOPMENT_MILESTONES.md) F4~F8. 계산/통신·자동화·AI·첨단 재료/에너지·생명/우주 분야는 검증된 선행 물리/정보/사회 능력과 별도 범위 승인 후 하나씩 설계한다. 각 기술이 실제 측정 가능한 효과·입출력·고장/쇠퇴를 갖고 복수 경로/미발생을 허용하는지 검사한다. 현행 제품의 필수 병합 게이트가 아니며 무한 발전 보장 금지. 미래 정보/자동화/첨단 영역은 실제 선행 법칙/설비/공급과 별도 승인 범위에서만 구체화한다. | A-15, A-14, A-12, C-01 |

| **A-17** | A-02/A-14/B-02 | 대기 | 실제 복식·장신구 원료 가공과 제작 | P1 · AS5. 기존 MaterialModel/ArtifactModel/실제 재고·제작·지식 입출력을 재사용한다. 기존 Fiber→Cordage→PrimitiveWrap 경로와 별개로 필요한 실제 재료 출처, 가공 중간재, 도구·시설·작업 시간, 숙련 및 생산물 1건의 소유를 추적한다. 합성 이름 바꾸기·무료 지급 금지. 면/마/모피/금속 등은 실제 원료와 지원 공정 확인 후 단계별 후보이며 현재 지원 아님. 같은 입력에서 소재·도구·지식 하나씩 제거 시 생산 0, 정상 소비·출력·시간·실패와 복구를 기록한다. 현행 경로 통제 검증은 병렬 가능, 신규 영속 타입/열거·저장은 별도 영향 검토·승인 전 적용 금지. 현재 식물성 섬유 가공은 B-02를 기다리지 않는다. 뼈·가죽 등 사체 출처가 실제로 필요한 하위 범위에만 B-02의 적합한 권위 있는 획득 근거를 선행으로 적용한다. 실제 Fiber 2 + Fiber Cordage 1→PrimitiveWrap 1의 기존 제작·원료 대조를 재사용하고, 별도로 소재 물성·구조·제작 비용을 검증한다. | A-02, A-14 |
| **A-18** | A-08/A-11/A-17 | 대기 | 소유와 착용·마모·수리·회수의 상태 계약 | P1 · AS3. Civilization 관찰/인벤토리/착용 선택, 착용 위치와 실제 개체 ID, 크기·생애 단계, 마모·수리·세척·교체·폐기/재활용 및 소유 양도를 하나의 권위 경로로 묶는다. 기존 기본 복장의 출처·실제 효과와 보임만 있는 경우를 분리한다. 보온·방풍·습윤·보호는 이미 존재하는 물리와 건강의 입력/효과를 검증하고 생존 목표 보정 금지. 실제 항목의 상태·물질이력·복원, 소유/착용 분리, 불가능한 착용·고아 참조·복제 0. 관찰 어댑터 검증은 병렬 가능, 영속 슬롯/물품 상태 승인 후 구현. 착수에는 실제 신체·크기/생애 값과 소유·재고의 필요한 부분 계약만 요구한다. A-08 다세대 전체와 A-11 교역·경제 전체 인수는 독립된 별도 목표다. 실제 양도나 생리 효과를 주장할 부분에만 그 권위 계약을 검증한다. 현 `wornGarment`의 재고 선택/표시 및 양의 보유량에서 나온 `WearProtection`은 실제 보온·방풍·방수·통기·습윤·보호의 근거가 아니다. 기존 항목에서 해당 효과와 무게·착용감·내구/세척/수리를 검증한다. 새 ID나 영속 착용 승인으로 간주하지 않는다. | A-17, M4-07, M5-06 |
| **A-19** | A-06/A-11/A-13/A-18 | 대기 | 지역·개인 복식 선호의 발생·전승·소실 | P2 · AS5. 실제 원료·숙련·교역·분업·역할·조건·선호와 기술/관습의 실제 학습을 연결해 동일 세계 시간에도 개인·정착지 사이 선택이 다르거나 발생하지 않을 수 있게 한다. 생산 중단/자원 고갈/지식 소실 후 교체 감소·단순화를 관측한다. 전역 시대 언락·자동 지급·집단 단일복·현실 역사 순서 강제 금지. 통제된 공급/전승 제거 대조와 복수 자연 시드에서 안 생긴 경우·기존품 계속 착용·역행을 분리한다. 설계·관찰은 병렬 가능, 실제 착용·교역·전승 선행에서 통합한다. 실제 환경·생활 경험과 지역별 복식 선택·전승을 기존 범위에서 대조한다. | A-06, A-11, A-13, A-18 |
| **A-20** | A-02/A-07/A-08/B-06/B-12/B-13 | 미검증 | 물량·용량·소비·운반 | **AS3.** P0 연계. `Civilization.h`의 Water 단위와 재사용 용기, `Simulation.cpp`·`ContextActionRuntime.cpp`·`Parenting.h`의 실제 음수·세척·목욕·돌봄 차감은 재사용한다. `portableWaterCount`와 용기 빈자리·원천 재고는 정수 제약이다. 성인 음수·세척·아동 목욕의 1단위, 운반 급수와 수유의 보호자 비용을 구분한다. `CultivationProgression`의 실제 관개는 활동 중인 미포화 작물에서 정수 1개를 차감하고 재배 수분을 바꾼다. 정수 1개를 실제 부피로 해석하지 않는다. 수원→취수·운반 하중/용량·잔량→저장/이전→용도별 부분 소비·누수·증발·폐수, 부족 시 자율 선택을 단일 장부로 검증한다. 동일 초기 물의 음수/부분 세척/목욕/조리/관개 차이, 중복/무자원 회복 0, 기존 용기 보존 및 기존 저장·자연 생존 대조. 새 물리 단위·변환·영속 경계는 승인을 받는다. | A-07, B-06 |
| **A-21** | A-02/A-07/A-08/A-14/B-05/C-01 | 미검증 | 하중·이동·노동·신체 부담 | **AS3.** P1. `CoreNavigation` 경사·지형 경로 비용, `advanceNavigation`의 날씨·지면·현재 기능 등은 부분 기반이다. `measureArtifact.mass`는 설계 지표이며 kg 또는 현재 재고 하중이 아니다. 실제 체중/능력·물품 질량→하중·거리·경사·지면·속도·도구/협동→작업 시간·강도→피로·에너지·수분·과부하/부상/회복의 공통 계약을 검증한다. 동일 주민/조건의 무하중/하중, 평지/경사, 맨손/도구, 정상/과부하와 실제 완료를 비교한다. 애니메이션/횟수를 노동량으로 쓰지 않는다. | A-07, A-02, B-05, C-01 |
| **A-22** | A-07/A-08/A-21/D-05 | 대기 | 후천적 근력·지구력·체성분·적응 | **AS3.** P1. `GeneticsProfile`, `advanceAging`, 현재 `LifeCondition`과 기존 숙련을 재사용하되 후천 신체 상태·급성 피로·숙련과 구별한다. 실제 식량 섭취와 고정 허기 회복을 영양/열량 인수로 보지 않는다. 실제 장기 노동/휴식/수면·섭취(에너지·의미 있는 영양)와 비활동·과로·부상·노화/임신·산후가 근육/지방/기능에 주는 영향, 실제 운반·이동·작업·선택을 대조한다. 동일 유전/나이의 활동/비활동, 회복/결핍/과부하, 중단/노화와 저장 복원·재생을 검증한다. 새 영속 신체·생리 모델은 승인 전 적용하지 않는다. | A-21, A-07 |
| **A-23** | A-02/A-10/A-11/A-14/M8/G08 | 대기 | 건축 구조·재료·공간 | **AS8.** P1. `ConstructedFacility`의 실제 자재/작업·내구/보수·별도 시설 ID와 시설별 점유를 재사용한다. #480의 원시 화덕/쉼터 정책은 현행 안전 회귀로만 적용한다. 기초·벽·지붕·바닥·문/창·방/공간 및 시설 배치의 단일 권위, 재료와 접근·하중·손상·보수·증축/철거·재료 회수는 별도다. 실제 자재/노동, 미완공/완공/손상/보수, 출입·배치·참조를 비교한다. 기존 원시 쉼터/화덕 안전 회귀를 유지하고 실내 화덕은 재료·환기·배연·열/화재 조건을 설계한다. 무료/시대 해금 생성 금지. 주 소유를 AS8로 이관한다. 다른 기능·상태·검증은 그대로다. | A-14, M8-01, A-10, A-11 |
| **A-24** | A-02/A-07/A-14/A-20/B-13 | 대기 | 취사·조리·식품 가공 | **AS5.** P1. 음식 저장/섭취, Hearth 연료·열, `heatWaterWithArtifact`는 재사용하지만 `Household`의 cooking 책임 값이 실제 조리라는 뜻은 아니다. 먼저 독립 야외 통제, 물이 드는 조리는 A-20/B-13, 실내는 A-23/B-14를 적용한다. 실제 재료 상태/부패·물·연료·지식·열원→준비/손질/가열/정리의 시간→산출·부산물·섭취/영양·안전, 실패·고갈·오염/화상, 야외/조건부 실내를 비교한다. 같은 재료 생식/조리, 재고 차감과 열·시간, 부족·실패, 자연 주민 선택을 검증한다. | A-07, A-14 |
| **A-25** | A-08/A-10/A-11/A-23/A-24/B-14 | 대기 | 실내 생활·거주·공간 이용 | **AS8.** P1. `Household.home`과 현행 쉼터 실제 경로/자리·수면은 기반이다. `applyCohabitationProposal`의 기본 home=0 사례처럼 가족 구성은 실제 입주가 아니다. 주소·거주권·방문/이사/퇴거와 입구·실내 길·예약/점유·사생활, 가족의 실제 수면·돌봄/조리/노동/관계·건강을 연결한다. 입구 차단·만실·권리/시설 부재·미완공과 실제 공동생활/주거 선택 대조. 벽 통과·순간 이동·원격/중복 점유 금지. 주 소유를 AS8로 이관한다. 가족·경제 정책은 AS4를 사용한다. | A-23, A-08 |
| **A-26** | A-23/A-25/A-10/A-11/B-05 | 대기 | 구획·공공 공간·기반시설 접속 | **AS8, P1 후속.** 정착지 중심/군집 관찰은 `SettlementNetwork`의 근접 묶음이고 영속 구획·권리·실제 통행/공급을 보장하지 않는다. 공간 Core가 구획/용도·경계/접속 위치를 소유하고 부문별 공급망·도로·경제 권위를 재사용한다. 실제 건설·사용권·경로·서비스 제거, 미완성·막힘·만실·침수·쇠퇴·재이용과 주소/재생을 대조한다. | A-23, A-25, B-05 |
| **A-27** | A-14/A-21/B-05/B-14/M8 | 대기 | 지역 에너지 입력·변환·저장 수지 | **AS9, P1 후속.** 기존 실제 목재 소모·숯, 가열·제련을 재사용한다. 공급원·운반체·실제 입력/산출·연소/변환·손실/폐열, 가용 예비량/용량과 부하를 하나의 권위로 연결한다. 생물 노동·자연 동력에 같은 회계 의미를 적용하되 실제 효과는 승인된 근사만. 동일 입력에서 과부하·열원 소실·연료 부족·빈 저장/손실, 중단 복원과 이중 차감 0을 대조한다. | A-14, B-05, C-02 |
| **A-28** | A-27/A-23/A-26/B-14/C-04 | 대기 | 연결망 동력·전달·배분 | **AS9, P1 후속.** 선로/축 같은 실제 동력 연결의 권위는 현재 검증되지 않았다. 실제 통로와 호환 노드, 전달 한도/손실·요구/계약·제어 및 공급 차단·유지보수로 생산/생활이 변해야 한다. 기계·전력 공급은 지원 변환에서 단계 확장한다. 끊김/역류 불가/경합/과부하·고장·정전과 아무 공급 없는 고립 시설, 같은 저장 재생을 대조한다. | A-27, B-05, C-04 |
| **A-29** | A-02/A-14/A-24/A-27/M8 | 대기 | 실물 다단계 공정·품질·부산물 | **AS10, P1 후속.** 실제로 재료를 쓰는 제작/제련·도구 마모를 재사용하고 다공정 입출력/WIP/계량·품질·불량·부산물·회수 및 중단/실패 수지를 연결한다. 동일 투입에서 재료/도구/열/시간 차이, 원료/부품/전력 제거, 부실·중도 복원 후 공짜/이중 산출 0, 가공/소비 효과를 대조한다. 신규 소재의 현실 공정 구현은 별도 승인 범위다. | A-14, A-27, M8-03 |
| **A-30** | A-10/A-11/A-28/A-29/A-33/C-05 | 대기 | 생산라인 운영·병목·공급 중단 | **AS10, P1 후속.** 현재 `SettlementProduction` 전문화 통계는 공장 배치·운영이 아니다. 실제 설비/작업 및 주문·대기·가동중단, 부품/정비·품질·재활용과 노동/에너지/설비 비용 및 재고/수요를 연결한다. 대기·고장/물류 중단 후 실제 처리량 변화, 수동 대비 자동화 순노동·에너지/유지비, 실제 경제와 오염 영향 및 재개를 검증한다. | A-29, A-11, C-05 |
| **A-31** | A-14/A-21/B-05/B-06/B-15 | 대기 | 승객·적재 운송수단과 실제 이동 | **AS11, P1 후속.** 도보 경로와 실제 교역·이주 기반을 재사용한다. 지원되는 수레/선박/동물 등부터 실제 운송체 ID, 호환 지형/경로, 승하차/환승·좌석·적재·조종·유지 비용·연료·이동시간을 검증한다. 동일 출발/도착의 도보 대비, 과적·승차 실패/좌석 부족·수단/지식·연료 부재·환승 중단·복원, 허위 도착 0. 지원 이전의 고급 이동수단은 대기. | A-21, A-14, B-05 |
| **A-32** | A-23/A-26/A-31/B-05/B-12 | 대기 | 교통 거점·통로·접근 가능 상태 | **AS11, P1 후속.** 도로/다리/부두 등 구조 건축은 A-23 데이터를 사용하고 이 항목은 실제 경로 연결·모드 호환·통행권/용량·예약·혼잡·노후·폐쇄·우회를 소유한다. 실제 시공과 접근 변경, 미완공·폐쇄/부두 부재·관리 실패/대기열, 재개·생태 단절을 검증한다. 거래 이력 연결선을 도로로 취급하지 않는다. | A-23, A-31, B-05 |
| **A-33** | A-11/A-30/A-31/A-32 | 대기 | 화물 보관·운송·인도·서비스 | **AS11, P1 후속.** 기존 교역의 실제 왕복/합의·재고는 A-11 권위다. 운송은 실제 집하→인수/적재·점유→이동→하역·인도, 상태/예약·용량·운송비·반송/분실/부패와 실제 수요 기반 운행을 별도로 증명한다. 허위 장부 인도·원격 순간 이동·취소/복원 후 이중 물품·동시 청구를 금지한다. | A-31, A-32, A-11 |

### B — 자연생태계 (30%)

#### B 시스템 소유 범위 (상태는 해당 ID 행 참조)

| 시스템 | 책임 | 소유 ID |
|---|---|---|
| BS1 | 지구·지형·기후·수계 | M7-01, M7-02, M7-03, M7-04, M7-05, M7-06, M7-07, B-05, B-06, B-13, B-14 |
| BS2 | 식물·재생·물질순환 | B-01, B-02, B-07 |
| BS3 | 동물·서식지·먹이망 | M6-01, M6-02, M6-03, M6-04, M6-05, M6-06, B-03, B-04, B-08, B-09 |
| BS4 | 유전·적응·가축화·건강 | R6, B-10, B-11 |
| BS5 | 생태계·인간 통합 및 지역 이동 | M7-08, R5, B-12 |
| BS6 | 생태 행동 관찰 계약 | M6-08 |
| BS7 | 가축화·사육·축산 | M6-07, B-15, B-16 |

#### M6 — 동물·먹이망·사냥 (기존 인수)

| 완료 | 단위 | 계획에 정의된 작업 | 상태 | 근거 / 후속 |
|---|---|---|---|---|
| [x] | **M6-01** | #814 사냥/초식 실제 식생 소비의 Core 합치기 및 자원 ledger | ✅ 완료 | [PR #814](https://github.com/sjLim91/lifelens-ue/pull/814) · Core 유한 먹이·사냥/현장 식사 성공·실패/실행 토큰/저장 회귀 · main 22ccf7a1 |
| [ ] | **M6-02** | 종별 지각·허기·영역·경계/도주/추적·독립 생물 agent | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 |
| [ ] | **M6-03** | 포식자/피식자 추격·실제 접촉·부상·사망·먹이 섭취 | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 |
| [ ] | **M6-04** | 주민 위협 지각→회피/보호/치료, 포식자도 위험·스트레스·기아 | 🚧 진행 | [#881](https://github.com/sjLim91/lifelens-ue/pull/881) 실제 야생 포식자 감지 시 주민 개인 호기심 선점 차단 Core/365일 PASS→main `c3dd4c4b` 병합. [#886](https://github.com/sjLim91/lifelens-ue/pull/886) Core GridPos 안전성 Core·365일·WASM/Web·Preflight PASS→main `29915ef7` 병합. 치료·야생 스트레스/기아 전체 완료는 아님 |
| [ ] | **M6-05** | 사냥→시체/육류/가죽/뼈→운반·보관·부패·조리·식사 | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 |
| [ ] | **M6-06** | 서식지별 수용력·계절·식생·물·번식·이동·멸종/복원 | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 |
| [ ] | **M6-07** | 반복 먹이 제공·동물 경계/신뢰·울타리·사육·유전적 세대 변화 | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 |
| [ ] | **M6-08** | 야생 행동·사냥·가축·위협의 Web 관찰/애니메이션 | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 |

#### M7 — 지구·환경·지역 (기존 인수)

| 완료 | 단위 | 계획에 정의된 작업 | 상태 | 근거 / 후속 |
|---|---|---|---|---|
| [ ] | **M7-01** | 공개 라이선스 자연지리 EarthDataPack/version/해상도·출처 | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 |
| [ ] | **M7-02** | Planet/Region/Chunk/Local 지구 구면↔지면 연결, seam·극지 | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 |
| [ ] | **M7-03** | 지구본 확대→지역→정착지→개인, 한 Core 월드의 연속 렌더 | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 |
| [ ] | **M7-04** | 실제 위치에 4+4 시작 집단·독립 지역주소·시드/기원 보존 | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 · 4+4는 기존 다중 기원 확장 후보. 정식 New Game의 4명(남2/여2) 기본값을 변경하지 않으며 별도 시나리오 승인/범위 확인 후 착수 |
| [ ] | **M7-05** | 위도·고도·계절·태양시·지형에 연결된 지역 기온/강수/바람 | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 |
| [ ] | **M7-06** | 유역·담수 공급/갈수·토양·침식/습윤·자원 재생 지형 결속 | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 |
| [ ] | **M7-07** | 접평면 바람·해류·해수면·기상 관찰 지도(지원 field만) | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 |
| [ ] | **M7-08** | 실제 경로 지역 경계 통과·탐사·교역·이주·정보 전파 | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 |

#### B 분야 연구·재구축·세부 인수

| 단위 | 부모/연계 | 상태 | 산출물 | 근거·남은 인수 | 선행/공통 계약 |
|---|---|---|---|---|---|
| **R5** | M6/M7 | 부분 검증 | 기후·식생·동물·인간의 공통 생태 과정 | [#1181](https://github.com/sjLim91/lifelens-ue/pull/1181) 실제 식생 소비 경계 수정 배포; [#1194](https://github.com/sjLim91/lifelens-ue/pull/1194) 고정 노출 365/1000일 격리 장부. 동적 주민/전체 월드·생물량/물질 보존·서식지 이동은 미인수. | 기존 M6-01, C 저장·계측 |
| **R6** | M4/M6 | 대기 | 유전·변이·자연선택 | 기존 제한된 유전 및 검증 도구 [#1189](https://github.com/sjLim91/lifelens-ue/pull/1189). 부모-자손·변이 유무·중립/선택 환경 반복 대조, 생존·번식·표류 구분. 강제 적합도/종분화 보장 금지. | R5 생애·자원 장부 |
| **B-01** | R5 | 부분 검증 | 식물 생애 및 자원 회복 | 기후·계절·토양/수분·식생 생산→섭식/채집→재생/번식/고사의 실제 유한 장부를 분리. 기존 생태 lifecycle과 중복 구현 금지. | M7-05/06, R5 |
| **B-02** | R5 | 미검증 | 사체·분해·영양분/물질순환 | M6-05 사냥 후 재고·부패와 R5 출처/소비처를 이어 실제 사체·재료/영양분 보존, 음수/중복/무근거 생성 0 검증. 없는 물리 과정은 단계적 확장. | B-01, M6-03/05 |
| **B-03** | R5 | 부분 검증 | 수생 생태 및 먹이망 | [#1164](https://github.com/sjLim91/lifelens-ue/pull/1164) 실제 담수 이동 배포. 식성/섭식·번식·사망·수역 연결의 유한 자원 대조; 수생식물·신규 종은 기존 설계/승인 범위 확인. | M7-06, R5 |
| **B-04** | R5 | 부분 검증 | 개체 이동·서식지 연결·인간 상호작용 | [#1160](https://github.com/sjLim91/lifelens-ue/pull/1160) 육상 통행 및 [#1164](https://github.com/sjLim91/lifelens-ue/pull/1164) 담수 이동 유지. 개체 ID·출발/도착·이주/포식/자원 장부, 이동하는 주민 유무의 100/365/1000일 전체 월드 대조. #1156 원본 저장 미확인. [#1212](https://github.com/sjLim91/lifelens-ue/pull/1212): 움직이는 주민의 실제 관측과 동일 경계 대조로 7/100/365일 검증. 누적 대안 세계, 서식지 연결, 1,000일은 별도. | M6-02/03/06, R5, C 장기 실행 |
| **B-05** | M7-05/M7-06/R5 | 미검증 | 지질·토양·광물·수분의 물리 환경 | P1. [Earth & Human](EARTH_AND_HUMAN_FOUNDATION.md) §7 및 [ContinuousTerrain](../Source/LifeLensCore/include/lifelens/ContinuousTerrain.h)·[ContinuousEcology](../Source/LifeLensCore/include/lifelens/ContinuousEcology.h)·[NaturalWorldChunk](../Source/LifeLensCore/include/lifelens/NaturalWorldChunk.h) 대조. 고도/토양·광물·습윤 차이가 실제 자원 위치/회복/통행/식생에 미치는 영향을 고정 시드·경계 대조로 확인한다. 현재 절차적 자료를 실측 지질로 표시하지 않는다. [#1217](https://github.com/sjLim91/lifelens-ue/pull/1217) 두 생성 시드에서 실제 접근점의 구리 21/27개가 재고로 이동하고 노드가 3일 뒤에도 고갈 상태 유지, 원격 접근은 거절. 통제 직접 채굴 검증이며 주민의 자율 채굴 또는 지질·토양 전체 인수가 아님. B-14의 외부 입력을 실제 기후/지형에 연결한다. | M7-05, M7-06 |
| **B-06** | M7-05/M7-06/R5 | 미검증 | 유역·담수·염수·물순환 및 기후 압력 | P1. [Earth & Human](EARTH_AND_HUMAN_FOUNDATION.md) §7 및 [Hydrology](../Source/LifeLensCore/include/lifelens/Hydrology.h)·[SimulationClimate](../Source/LifeLensCore/include/lifelens/SimulationClimate.h)·[EnvironmentalConsequences](../Source/LifeLensCore/include/lifelens/EnvironmentalConsequences.h) 대조. 강수/기온→실제 담수 접근/오염·이용·회복, 유역 경계 및 건기/우기 대조를 검증한다. 지하수/침투/증발·해양 등의 상세 모델은 승인된 범위에서 단계화하고 없는 수량/유체 해석을 주장하지 않는다. [#1214](https://github.com/sjLim91/lifelens-ue/pull/1214) 같은 실제 수원의 자정 날씨 대조: 두 시드의 고갈 상태 회복 18→43·41, 상한 직전 양쪽 1; 계산된 접근 15분 동일. 유량·오염 희석·지하수는 미검증. A-20/B-13 물의 수량·수질과 B-14 습윤·강우를 기존 자연 물 상태에 연결한다. | B-05, M7-06 |
| **B-07** | B-01/R5 | 부분 검증 | 식물 종/군집·경쟁·천이·재생 | P1. [Earth & Human](EARTH_AND_HUMAN_FOUNDATION.md) §8 및 [NaturalEcologyLifecycle](../Source/LifeLensCore/include/lifelens/NaturalEcologyLifecycle.h)·[ContinuousEcology](../Source/LifeLensCore/include/lifelens/ContinuousEcology.h) 대조. 기존 나무 하위 잔량·꽃/열매·실제 식량/섬유 노드를 재사용해 서로 다른 서식 조건과 초식/벌목 압력의 생산·소모·재생 차이를 검증한다. 종/개체 수준 미지원과 군집 근사 구분; 신규 경쟁 모델은 기존 유한 장부를 보존한다. [#1207](https://github.com/sjLim91/lifelens-ue/pull/1207): 자연 청크 식량·섬유·목재 재고의 실제 소모/회복 장부, 두 실행 값 동일. 통제 직접 회복 API의 소재별 비율만 검증하며 전체 기후 틱의 회복률이 고정이라는 뜻이 아님. [#1232](https://github.com/sjLim91/lifelens-ue/pull/1232) 물 건너 원격 채식 제거와 기존 v8 재생 검증 후 공개. [#1237](https://github.com/sjLim91/lifelens-ue/pull/1237) 자정 회복한 실제 재고와 꽃·열매 상태의 지연을 제거, 이전 저장 재생 및 [공개 브라우저](https://github.com/sjLim91/lifelens-ue/actions/runs/48032607032/job/147363605453) 확인. 천이·종별 경쟁 전체 인수 아님. [#1285](https://github.com/sjLim91/lifelens-ue/pull/1285) 좌표가 생략된 지원 v1 문명 확장은 복원 후 실제 생성 위치에서 꽃·열매를 갱신하며, [#1287](https://github.com/sjLim91/lifelens-ue/pull/1287) 관찰 위치·범위도 복구했다(병합). 원점의 실제 자원 및 생태 전체 인수와 구분한다. | B-01, B-05, B-06 |
| **B-08** | M6-02/M6-03/R5 | 미검증 | 육상동물 지각·에너지·행동 및 포식 관계 | P1. [WildlifeEcology](../Source/LifeLensCore/include/lifelens/WildlifeEcology.h)·[WildlifeSubsistence](../Source/LifeLensCore/include/lifelens/WildlifeSubsistence.h)·[ResidentPredatorResponse](../Source/LifeLensCore/include/lifelens/ResidentPredatorResponse.h) 대조. 종별 허기/먹이/위험·실제 이동/접촉→섭식/도주/부상/사망과 번식 비용을 각각 검사한다. 원격 공격·중복 포식·물/육지 통행 위반 0, 종별 행동/생애 ID 추적. [#1289](https://github.com/sjLim91/lifelens-ue/pull/1289) 늑대·호랑이의 물길 너머 원격 포식·허기 회복 차단을 `a8a9809f`에 병합하고 [정확한 공개 Core](https://github.com/sjLim91/lifelens-ue/actions/runs/48232954814/job/148061034440)를 확인했다. 더 가까운 먹잇감 경로가 막혔을 때 접근 가능한 대안을 고르는 [#1296](https://github.com/sjLim91/lifelens-ue/pull/1296)은 선행 수정에 의존한 별도 후보로, 전체 포식 인수와 구분한다. | M6-02, M6-03, B-04 |
| **B-09** | B-03/R5 | 대기 | 조류·곤충 및 생태 기능 확장 | P2/조건부. [Earth & Human](EARTH_AND_HUMAN_FOUNDATION.md) §8에 있는 장기 종 확장. 기존 육상·수생 먹이망/장부가 안정된 뒤 실제 이동/섭식·번식 및 수분/분해 등 명시된 생태 역할을 가진 종별 카드를 작성한다. 종 추가 승인과 비용/개체수 상한 검증 후 진행하며 장식 개체를 Core 생물로 세지 않는다. | B-03, B-07, B-08, C-01 |
| **B-10** | R5/M4-04 | 대기 | 질병·기생·환경 교란의 생태 연계 | P1/P2. [Earth & Human](EARTH_AND_HUMAN_FOUNDATION.md) §§7~9, [Health](../Source/LifeLensCore/include/lifelens/Health.h)·[EnvironmentalExposure](../Source/LifeLensCore/include/lifelens/EnvironmentalExposure.h) 대조. 현재 확인 가능한 오염/노출·기후 스트레스의 생물/주민 피해·회복을 먼저 검사한다. 야생 감염/기생 및 교란(가뭄·홍수·산불 등)은 실제 원인/전파/피해·회복을 설계하고 범위 확인 후 확장한다. UI 사건만으로 재난·전염을 생성하지 않는다. | A-07, B-06, B-08 |
| **B-11** | R6/M6-07 | 대기 | 번식·유전·변이·적응 및 길들이기 | P2. [Genetics](../Source/LifeLensCore/include/lifelens/Genetics.h)·[Birth](../Source/LifeLensCore/include/lifelens/Birth.h)·[WildlifeEcology](../Source/LifeLensCore/include/lifelens/WildlifeEcology.h) 및 R6 대조. 종별 유전 지원 여부를 먼저 확정하고 부모/자손 ID·유전/환경 분리·실제 번식 비용, 동일 조건 변이/중립/선택 반복 실험을 수행한다. 가축화는 실제 반복 접촉·신뢰·세대 변화에 한정. 종분화는 입증된 격리/유전/생식 경계와 별도 승인 전까지 보류한다. BS7 실제 접촉/사육과 연결하되 개인 학습과 세대/유전 인수는 이 항목에서 분리한다. | R6, B-08, B-04 |
| **B-12** | R5/B-02 | 미검증 | 통합 먹이망·물질순환·인간 영향 인수 | P1. 식생 생산/소비→초식/포식→실제 사체/분해(지원 시)→회복과 사람의 채집/사냥/농경을 동일 단위의 출처·소비처로 묶는다. 무인/이동 주민/사냥압/기후 조건의 복수 시드 100/365/1000일 출생·사망·이주·자원 보존 대조. 부족한 과정은 B-02 등의 실제 구현에 연결하고 생물량/영양분 장부 없이 순환 완료 주장 금지. 단위별 출처·소비처·청크 경계 유출입을 대사하고, 미지원이나 서로 다른 단위를 합산하지 않는다. #1194 고정 노출, #1212 실제 이동 주민의 경계 대조, 자연 전체 세계 누적 대조를 분리하고 관찰 유무에도 동일하게 갱신하는지 확인한다. A-20/B-13의 물질 수지에서 자연·인간 이동과 보존을 이 기존 폐루프에서 확인한다. | B-01, B-02, B-03, B-04, B-07, B-08, C-02 |
| **B-13** | B-06/B-12/A-07/A-20/A-24 | 미검증 | 수질·오염·정화·이동 | **BS1.** P0 연계. 수원·잔류와 `Health.h` 직접 노출은 재사용한다. 동일 수량의 휴대 물은 현재 품질 .5로 저장돼 수원 차이를 보존하지 않는다. `heatWaterWithArtifact`는 실제 물량을 보존하고 연료·도구를 써 일반 품질을 올리지만, 제거한 오염량이나 이후 건강 노출 차이를 입증하지 않는다. 휴대 물의 출처·오염 보존, 수원/용기·혼합/저장·폐수 및 실제 끓이기/침전/여과의 서로 다른 효과는 별도다. 같은 물량의 깨끗함/오염, 직접/운반, 혼합·정화 전후와 실제 건강/환경 장부, 저장 복원 및 주민의 경험 기반 선택을 비교한다. A-20 하나의 물량 권위를 사용한다. 새로운 영속 수질/단위 승인 전 적용 금지. | B-06, A-20, A-07 |
| **B-14** | B-05/B-06/A-07/A-18/A-23/A-24 | 대기 | 실내외 환경·미기후 | **BS1.** P1. `EnvironmentalConsequences`/`Health`에 쓰이는 날씨 노출, `SettlementProgression`의 실제 자리와 쉼터 수면, `Facility` 열원 연료를 재사용한다. 실내 공기·환기 효과는 확인되지 않았다. 실제 외피/구조·단열·바람/습도/빗물·개구부 채광, 환기/연기/화재·열원과 연료/손상, 주민 온도/피로/건강/수면·활동의 차이를 단순 보존 근사로 연결한다. 같은 기후의 야외/쉼터/실내, 단열/환기/열원 유무 및 손상과 실제 노출을 비교한다. 실내=안전 가정·전 셀 유체 계산 금지. | A-23, B-05, A-07 |
| **B-15** | M6-07/B-10/B-11/B-12/A-20/B-13 | 대기 | 사육 운영과 개체·환경 수지 | **BS7, P1 후속.** 기존 동물 허기·나이/성별/이동·자연 번식 및 M6-07의 접촉/개체 길들이기 범위를 보존한다. 실제 사료/물·공간/방목·분뇨·가구 노동/관리→개체 성장·건강·번식/탈출·회복과 식생/수질을 연결한다. 동일 무인/급이만/관리, 시설·자원 제거·질병/탈출/폐사를 비교한다. 개체 신뢰를 자손에게 무료 전승하지 않는다. B-11/R6 세대·유전 검증과 중복하지 않는다. | M6-07, B-12, A-20 |
| **B-16** | B-15/M6-05/A-21/A-22/A-24/A-31 | 대기 | 살아 있는 동물의 생산·노동 | **BS7, P1 후속.** 도축·사체·뼈·가죽의 M6-05를 유지한다. 종에서 지원되는 젖/달걀/섬유 및 견인·운반·승용은 건강/시기·먹이·회복/도구와 실제 작업 시간·과로/회복의 제약 속에서 원재료/물리 이동 결과로 남긴다. 같은 사료·노동의 산출·신체 비용/부산물 및 과부하·폐사·순효용, 저장/이탈 후 이중 생산 방지. 가축이나 장비 존재만으로 무료 생산하지 않는다. | B-15, A-21, A-14 |

### C — Core 성능 및 안정성 (20%)

#### C 시스템 소유 범위 (상태는 해당 ID 행 참조)

| 시스템 | 책임 | 소유 ID |
|---|---|---|
| CS1 | 권위·저장·복구 | M0-01, M0-02, M0-03, M0-04, M0-05, M9-01, M9-02, M9-05, M11-02, C-03 |
| CS2 | 고속 실행·메모리·확장성 | M9-03, M11-06, C-01, C-04, C-05 |
| CS3 | 장기 인과·모델 성능·회귀·배포 | M11-01, M11-03, M11-04, M11-05, M11-07, M11-08, C-02, C-06, C-07 |
| CS4 | 선택적 별도 실행·동기화 | M9-04, M9-06 |

#### M0 — 기반 코드·권위 (기존 인수)

| 완료 | 단위 | 계획에 정의된 작업 | 상태 | 근거 / 후속 |
|---|---|---|---|---|
| [x] | **M0-01** | #816 교역 양측 기억 exact-head·병합·메인 재검증 | ✅ 완료 | [PR #816](https://github.com/sjLim91/lifelens-ue/pull/816) · main e6061967 · Core/WASM/Web/인지 5 CI PASS |
| [x] | **M0-02** | #814 사냥/식생 소모 코어 PR 충돌·검증 분리 | ✅ 완료 | [PR #814](https://github.com/sjLim91/lifelens-ue/pull/814) · 9 CI PASS · main 22ccf7a1 · Draft 해제 후 병합 |
| [x] | **M0-03** | #790 14개 의도 전수 지표: offered→accepted→pending→completed/failed/unsupported | ✅ 완료 | [#820](https://github.com/sjLim91/lifelens-ue/pull/820) 실제 Core 토큰 감사·[#824](https://github.com/sjLim91/lifelens-ue/pull/824) 14종 입력/거절·[#836](https://github.com/sjLim91/lifelens-ue/pull/836) validator/commit 거절·[#919](https://github.com/sjLim91/lifelens-ue/pull/919) 표준 intent 카탈로그·[#940](https://github.com/sjLim91/lifelens-ue/pull/940) Core pending 생애주기·[#943](https://github.com/sjLim91/lifelens-ue/pull/943) 미선택 구분 통합. **[#970](https://github.com/sjLim91/lifelens-ue/pull/970)** 주민별 14종 승인/거절 사유와 3 Core 결과 출처 및 11종 intent별 종료 영수증 미계측을 혼동 없이 보고. 2시드×100/365/1000일 [전용 CI](https://github.com/sjLim91/lifelens-ue/actions/runs/40287506442)·[Core CTest/365일](https://github.com/sjLim91/lifelens-ue/actions/runs/40287506474)·WASM/Web/Preflight exact-head 전부 PASS→main `e2fd93e9`. 실제 14종 종단행동 구현은 #790 및 M2/M3 OPEN |
| [x] | **M0-04** | #669 메모리 source/tag/byte·중복·부정합 장기 감사 | ✅ 완료 | [#819](https://github.com/sjLim91/lifelens-ue/pull/819) source/actor/action 기억 감사 main `ac1f3b1a`; [#839](https://github.com/sjLim91/lifelens-ue/pull/839) checkpoint delta main `1f3d560d`; [#850](https://github.com/sjLim91/lifelens-ue/pull/850) 다중 seed별 실측 포함/누락 비교 Preflight 유닛 PASS→main `6495ad56`. [#853](https://github.com/sjLim91/lifelens-ue/pull/853) Core 주민·기억 합계 누락 탐지 Preflight PASS→main `d66da8f5`. 실제 여러 seed 100/365/1000일 결과·해석 미완 [PR #874](https://github.com/sjLim91/lifelens-ue/pull/874) 사실 고유 ID 메모리 출처 분류 Core/WASM/Web/Preflight exact-head CI PASS→main `2d74ac54` 병합; [PR #875](https://github.com/sjLim91/lifelens-ue/pull/875) 실제 checkpoint 주민 기억 유형/전언/중복 통계 Preflight·Web CI PASS 후 main `534909b4` 병합. 실측 1000일 결과 최종 판정 미완 [#903](https://github.com/sjLim91/lifelens-ue/pull/903) 개인 기억 3출처·성공/실패·직접/간접 분류 합계 오류 fail-closed 7종 회귀 Preflight PASS→main `2364fa4e` 병합. 복수 시드 100/365/1000일 최종 원인 분석은 미완 [#969](https://github.com/sjLim91/lifelens-ue/pull/969) 두 시드 100/365/1000일 source/tag/UTF-8/snapshot 실측+원본 합계·중복·미래시각·구간별 증가 인수; [전용 CI](https://github.com/sjLim91/lifelens-ue/actions/runs/40287498305) 및 Preflight/Web exact-head PASS→main `59e6bf8a`. 사회/환경 메모리 보존 정책은 M1/M11 후속 |
| [x] | **M0-05** | baseline CI·저장 포맷·Ruleset·핵심 회귀 테스트 계약 동결 | ✅ 완료 | [#826](https://github.com/sjLim91/lifelens-ue/pull/826) Preflight/Web Checks PASS→main `8e2aac8b`, pinned 자산 timeout 재시도/원본 hash 검증 보존. 최종 baseline 검증은 #902 실증 후 완료 처리. [#902](https://github.com/sjLim91/lifelens-ue/pull/902) 3시드 독립 binary truth·저장/복원 후 240분 결정론·snapshot/ruleset 버전 정적 계약, exact HEAD 9 CI(Core CTest/365일·WASM/Web/Preflight 포함) PASS→main `06121361` 병합. 기준선 확인만 완료; 장기 문명 인과 검증 별도 |

#### M9 — 저장·시간 연속성 (기존 인수)

| 완료 | 단위 | 계획에 정의된 작업 | 상태 | 근거 / 후속 |
|---|---|---|---|---|
| [ ] | **M9-01** | authoritative save+journal+wall timestamp 및 중복 실행 방지 lease | 🚧 진행 | [PR #859](https://github.com/sjLim91/lifelens-ue/pull/859) IndexedDB 원자적 체크포인트 시각·Core 분 역행 방지, Preflight/Web PASS 후 main `8da0cbfa` 병합. [PR #863](https://github.com/sjLim91/lifelens-ue/pull/863) Web Locks 단일 Core writer·중복 탭 차단/안전 종료 구현, Web Checks·Preflight exact-head PASS 후 main `26fcdfb5` 병합. 다중 기기 동기화·journal·모바일 실제 기기 검증 미완 [PR #872](https://github.com/sjLim91/lifelens-ue/pull/872) 동일 시간 서로 다른 스냅샷 충돌 거부 Preflight/Web PASS 후 main `78baa435` 병합. [#890](https://github.com/sjLim91/lifelens-ue/pull/890) 비정규 uint64 Core Seed 저장 거부 Web·Preflight PASS→main `ab9f4351` 병합. 모든 기기/프로세스 authoritative journal은 미완 [PR #906](https://github.com/sjLim91/lifelens-ue/pull/906) 지구 위경도 범위·동일 seed 지구 시작 위치 변경 거부 Web Checks/Preflight exact-head PASS→main `3a71189e` 병합. 복수 기기 journal/동기화 미완. [PR #915](https://github.com/sjLim91/lifelens-ue/pull/915) 손상된 Core snapshot base64 체크포인트 read/write 거부 Web Checks·Preflight PASS→main `0b11a045` 병합. 상주 실행기·다중 기기 journal은 미완. |
| [ ] | **M9-02** | 저장 Core 스냅샷 정확한 복원(비접속 자동 진행 폐기) | 🚧 진행 | [#884](https://github.com/sjLim91/lifelens-ue/pull/884) 비접속 시간 NaN·무한대·시각 역행/정수 오버플로 범위검증 Preflight/Web CI PASS→main `26ba686c` 병합. 장기 비접속 인과/중간 checkpoint 전체 완료는 아님 [PR #924](https://github.com/sjLim91/lifelens-ue/pull/924) 브라우저 체크포인트 Core signed-int minute 최대 2147483647 범위/첫 저장도 원본 무결 검증. exact-head Web Checks·Preflight PASS→main `35d5055a` 병합·Preview/외부 probe PASS. 장기 catch-up/중간 저장 완결 미완 [#930](https://github.com/sjLim91/lifelens-ue/pull/930) Core runMinutes 호출 직전 + 날짜 건너뛰기 전에 native signed int 시간 오버플로 거부, exact-head Preflight/Web Checks PASS→main `db7e1245` 병합. 비접속 전체 재현성 인수 미완 · 2026-10-27 정책 및 [#1159](https://github.com/sjLim91/lifelens-ue/pull/1159) 복원 개선 반영. 앞선 catch-up 근거는 역사 기록; 현행 전체 인수 재대조 필요 |
| [ ] | **M9-03** | 장시간 빨리 따라잡기용 안전한 coarse simulation/LOD | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 |
| [ ] | **M9-04** | 상주 무료 로컬 실행기(PC/홈 서버 등) + browser read-only 연결 | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 · 별도 실행/동기화 확장 후보; 현재 브라우저 제품의 필수 게이트 아님. 도입 승인과 단일 권위 계약 확인 |
| [ ] | **M9-05** | Android 제약을 반영한 포그라운드/제한적 백그라운드/복귀 정책 | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 |
| [ ] | **M9-06** | PC↔Android 단일 권위 월드 동기화/백업·충돌/단절 복구 | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 · 별도 실행/동기화 확장 후보; 현재 브라우저 제품의 필수 게이트 아님. 도입 승인과 단일 권위 계약 확인 |

#### M11 — 장기 검증·성능 (기존 인수)

| 완료 | 단위 | 계획에 정의된 작업 | 상태 | 근거 / 후속 |
|---|---|---|---|---|
| [ ] | **M11-01** | exact-head Core CTest·WASM·Web Build/Typecheck/Preflight | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 |
| [ ] | **M11-02** | WorldSeed/PopulationSeed/generation/ruleset 및 snapshot/backward codec 검사 | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 |
| [ ] | **M11-03** | 100/365/1000일 다중 seed 및 일부 3000일 장기 실행 | 🚧 진행 | [#852](https://github.com/sjLim91/lifelens-ue/pull/852) 365일 seed 874213955 수면 포화 42633분 > 14905분 기준 실패·Draft 유지; [#854](https://github.com/sjLim91/lifelens-ue/pull/854) 주민별 기여 원인 분석 Core/Preflight PASS, main 2c5dceff 병합. #852는 최신 main 충돌 해소 후 장기 회귀 재검증 진행 중. 장기 다중 seed/3000일 안정성 미완 [#852](https://github.com/sjLim91/lifelens-ue/pull/852) exact-head 9 CI(Core 159/159·3 seed 365일 포함) PASS 후 main `18232883` 병합. 완료 조건 중 누락은 [15개 진행단위 감사](AUTONOMOUS_ARTIFICIAL_LIFE_15_UNIT_COMPLETION_AUDIT_2026-10-20.md) 참조 |
| [ ] | **M11-04** | 수치 계측: 개인별 목표 생성/시도/완료/실패원인/학습 후 선택 변경 | 🚧 진행 | [PR #860](https://github.com/sjLim91/lifelens-ue/pull/860) 주민 AI 승인·Core 성공 분리 보고 및 가짜 인과 방지 테스트 exact-head CI 진행 중. [PR #868](https://github.com/sjLim91/lifelens-ue/pull/868) 주민별 실제 성공/실패와 집계 정합성·lossless ID 검증 Preflight/Web PASS 후 main `e3c3fb09` 병합. 주민별 목표 인과·학습 이후 장기 선택 변화 전체 미완 [#852](https://github.com/sjLim91/lifelens-ue/pull/852) exact-head 9 CI(Core 159/159·3 seed 365일 포함) PASS 후 main `18232883` 병합. 완료 조건 중 누락은 [15개 진행단위 감사](AUTONOMOUS_ARTIFICIAL_LIFE_15_UNIT_COMPLETION_AUDIT_2026-10-20.md) 참조 [PR #873](https://github.com/sjLim91/lifelens-ue/pull/873) 동일 시드 개인별 1·7·100·365일 Core 관측 비교 CI PASS 후 main `eadb592a` 병합. [PR #876](https://github.com/sjLim91/lifelens-ue/pull/876) 실제 Core 1/7일 시드 고정 비교 감사 CI PASS→main `6abb861f` 병합, 목표·실패·학습의 전 인과 증명 미완 [PR #905](https://github.com/sjLim91/lifelens-ue/pull/905) 신규 Core 결과 종류 무누락·이전 기준선 없을 때 비교불가·개인 교역 귀환 증감 검증 Preflight/실 Core longitudinal CI PASS→main `675b40d3` 병합. 학습 전후 행동 인과 완결 미완. [PR #914](https://github.com/sjLim91/lifelens-ue/pull/914) 개인 기술 지식 수 증감/생사 전후 구분·동일 GUID 부활 오류 차단 Preflight·실 Core longitudinal CI PASS→main `2ce80f8e` 병합. AI 학습 인과 실측 전체 미완. [PR #920](https://github.com/sjLim91/lifelens-ue/pull/920) 동일 주민의 실제 Core outcome 구간별 paired 비교·신규 출생/미관측 항목 제외·기준선 0 위조 금지, exact-head [Preflight](https://github.com/sjLim91/lifelens-ue/actions/runs/39905571185) + [real Core longitudinal](https://github.com/sjLim91/lifelens-ue/actions/runs/39905571140) PASS→main `44bfa1fc` 병합. 실제 개인 AI 학습 인과 증명 미완 |
| [ ] | **M11-05** | no-LM, browser LM, PC loopback LM A/B 실행 프로파일 | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 |
| [ ] | **M11-06** | 비용/성능: 4→8→32→100→300→1000 주민, 동물·메모리·LLM 토큰/시간/지연 | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 |
| [ ] | **M11-07** | 실제 Android 입력/메모리/GPU 렌더링·발열·장시간 observer QA | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 · 현 승인에서 물리 실기기·발열 검증 보류(현행 필수 게이트 아님); 브라우저 QA는 G11 및 VALIDATION 계약에 따라 계속 |
| [ ] | **M11-08** | 회귀 dashboard 및 사용자용 진척률: 실구현/실행경로/검증/배포 분리 | ⬜ 미완 | 기반 구현은 [마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 참조. 완료 판정 미검증 |

#### C 분야 연구·재구축·세부 인수

| 단위 | 부모/연계 | 상태 | 산출물 | 근거·남은 인수 | 선행/공통 계약 |
|---|---|---|---|---|---|
| **C-01** | M9-03/M11-06 | 부분 검증 | 고속 계산·확장성·동일 결과 | [#1178](https://github.com/sjLim91/lifelens-ue/pull/1178) 동일 숲 월드 모바일 크기 브라우저 30일 36.6→6.7초, 저장 동일 및 365일 검증. 연산/렌더 분리, 1000일 이상·개체수 증가·메모리 상한·시간 오버플로 검사. 인과 생략 금지. 신규 모델의 고정 입력 처리 비용·모바일 p95를 기존 성능 조건으로 비교한다. | M0-05, M9-01/02, M11-02 |
| **C-02** | M11-03/04 | 진행 | 장기 인과·재현 증거 통합 | R3 자연 세대·R5 동적 주민/생태·R6 선택 실험을 분리하고 공통 시드/저장/룰셋/정확한 head로 반복. CI·자연/통제·배포·실제 브라우저를 구분. 전체 인수 전 부분 결과 유지. [#1292](https://github.com/sjLim91/lifelens-ue/pull/1292)의 동일 입력 다음 1,000 난수 및 브라우저 복원 대조는 난수열의 런타임 간 호환 증거이며 전체 시뮬레이션의 네이티브↔WASM 동등성이 아니다. [당시 공개판](https://github.com/sjLim91/lifelens-ue/actions/runs/48222180171/job/148024850160)과 [병합본 Core](https://github.com/sjLim91/lifelens-ue/actions/runs/48221787125/job/148023526521)는 별도 확인했다. [협업 기록](https://github.com/sjLim91/lifelens-ue/issues/1179#issuecomment-7539950412)의 실제 생활/이동/대기/실패 시간과 기술 비용을 기존 재현 기록에 연결한다. 새 모델의 동일 입력 결정론/24h·7d·30d, 장기 자연 회귀를 기존 실험에 연결한다. | C-01, A/B 실제 인과 경로 |
| **C-03** | M9-01/M9-02/M11-02 | 미검증 | 저장·복원·단일 쓰기 및 장애 복구 | P0. [SimulationSnapshotCodec](../Source/LifeLensCore/include/lifelens/SimulationSnapshotCodec.h)·[SimulationRulesetSnapshotCodec](../Source/LifeLensCore/include/lifelens/SimulationRulesetSnapshotCodec.h)·[웹 상태 계약](STATE_MANAGEMENT.md) 대조. 실제 브라우저 새로고침/닫기/복귀/탭 충돌, 쓰기 중 실패/구버전/손상 입력을 시험한다. 마지막 성공 체크포인트·시드/GUID/시간/난수/자원·개인 기록 유지, 비접속 자동 진행 0, 실패 입력 무권위 변경 0. [#1292](https://github.com/sjLim91/lifelens-ue/pull/1292) `02f284bd` 병합: 현행 v8 libstdc++↔libc++ 난수 복원을 보완하고 잘린/지원하지 않는 입력의 활성 상태 불변을 검증했다. 저장 쓰기/포맷 버전은 그대로이며 과거에 이미 달라져 저장된 난수는 소급 복구하지 못한다. 새 상태가 승인된 뒤 기존 읽기·변환·복원 실패 무부작용을 기존 권위에서 검증한다. | M9-01, M9-02, M11-02 |
| **C-04** | C-01/M11-06 | 부분 검증 | 공간 인덱스·캐시·메모리 상한 | P0/P1. [CoreNavigation](../Source/LifeLensCore/include/lifelens/CoreNavigation.h)·[ResidentLocalPerception](../Source/LifeLensCore/include/lifelens/ResidentLocalPerception.h)·[NaturalWorldChunk](../Source/LifeLensCore/include/lifelens/NaturalWorldChunk.h) 대조. 프로파일로 병목을 선택하고 거리/청크/시드/월드 교체·오래된 캐시 무효화를 검증한다. 고정 입력의 Core 결과·저장·난수 동등성과 peak/steady 메모리 및 처리 시간 전후 비교. [#1211](https://github.com/sjLim91/lifelens-ue/pull/1211): 고정 느린 시드의 네이티브 Core 1667→297ms, 두 번째 169→164ms. 두 시드 저장·RNG·관찰 동일. 정식 PR WASM 동일 저장 교차 기준/후보 느린 시드 1746→437ms, 다른 시드 221→225ms. Node WASM 시간이며 브라우저·실기기 성능은 미측정. [자료](https://github.com/sjLim91/lifelens-ue/pull/1211#issuecomment-7509462101). 배포: 병합 e173403c, [공식 Core](https://github.com/sjLim91/lifelens-ue/actions/runs/48009316678), [Pages](https://github.com/sjLim91/lifelens-ue/actions/runs/48012518733) 및 [외부 브라우저](https://github.com/sjLim91/lifelens-ue/actions/runs/48012639083)에서 2,023,915바이트 WASM 확인; 보관본/실서비스 SHA-256 일치. 캐시 12 KiB/스레드. C-04 전체·기기 메모리 인수는 별도. [#1234](https://github.com/sjLim91/lifelens-ue/pull/1234) 중복 경로 저장/할당 제거 공개. 네이티브 A* CPU 15~19% 감소; WASM 전체 CPU +0.85%/−2.47%로 전체 개선 미확정, 결과·저장·난수 동일. [#1295](https://github.com/sjLim91/lifelens-ue/pull/1295) `9f363bce` 병합: 정오 첫 가족 순회의 임시 계보 조회(캐릭터·노드 각 32 이상)만 개선했다. 보존된 4명+128 이력 네이티브 통제는 약 5.6–6.3→2.2ms, 결과 저장 동일. Chromium은 보통 규모의 호환·계속 실행을 검사했으며 임계치 이상 경로·실기기 성능은 별도다. [공개판](https://github.com/sjLim91/lifelens-ue/actions/runs/48229108353/job/148048117541)과 [병합본 Core](https://github.com/sjLim91/lifelens-ue/actions/runs/48228709039/job/148046804692)는 성공했다. 새 물량/공간/환경의 피크·상시 메모리·경로 비용을 기존 기준으로 비교한다. | C-01, C-03 |
| **C-05** | C-01/M9-03/M11-06 | 대기 | 대규모 개체·원거리 시뮬레이션·병렬 계산 | P1/조건부. [Simulation](../Source/LifeLensCore/include/lifelens/Simulation.h)·[WorldHierarchy](../Source/LifeLensCore/include/lifelens/WorldHierarchy.h) 및 [Master Spec](LIFELENS_SPEC_v1.1.md) §§66/67 대조. 4→8→32→100→300→1000 주민과 동물/청크 증가 부하를 별도 통제 fixture로 측정한다. 최적화 후보는 권위/갱신 순서·RNG·저장·이벤트/자원 보존 비교 후에만 도입하고 병렬화는 실제 병목·동등성 확인 후 선택한다. 관찰하지 않는 세계도 진행하며 카메라로 결과를 바꾸지 않는다. 공간/상태 증가 시 장기·확장성 및 메모리 상한을 기존 기준에 연결한다. 활성/집계 경계의 이동 중 재현, 지역 전이 시 보존량과 역사/현재 비용을 분리한다. | C-01, C-03, C-04 |
| **C-06** | M1-07/M11-05 | 미검증 | 무료 모델 추론과 Core-native 대조 | P1. [인지 계층](COGNITIVE_AGENT_LAYER_v1.md) 및 [CognitiveAgent](../Source/LifeLensCore/include/lifelens/CognitiveAgent.h) 대조. Qwen 단일 정책, 모델 미사용/지원 WebGPU/승인된 로컬 경로에서 실제 추론 성공·거부·시간/메모리·행동 효과/동일 저장 재생을 구분한다. 지원 GPU가 없으면 미검증, stub·CPU 시간 초과를 제품 성공으로 계산하지 않는다. 기본 무료 Core는 항상 작동해야 한다. | M1-07, M11-05, C-03 |
| **C-07** | M11-01/M11-08/C-02 | 미검증 | CI·배포·보안 경계·장기 관측 지표 | P0/P1. [검증 기준](VALIDATION.md)과 [실행 구조](../ARCHITECTURE.md) 대조. 정확한 head와 필수 CI, Pages 산출물 출처, 실제 기존 주소·저장 복원·오류·회귀 결과를 연결한다. 목표/행동/생태·성능의 분모와 실패 기록을 유지하고 비밀값/권한/입력 경계 검토를 기존 계약 범위에서 수행한다. 공개 설정·난독화·유료 서비스 변경 승인 아님. [#1282](https://github.com/sjLim91/lifelens-ue/pull/1282) Web CI·Pages 의존성 잠금 및 `npm ci` 통일, [#1283](https://github.com/sjLim91/lifelens-ue/pull/1283) 같은 배포본이 게시될 때까지 제한 재시도는 병합했다. [의존성 통합 검증](https://github.com/sjLim91/lifelens-ue/issues/1179#issuecomment-7522245521), [재시도 근거](https://github.com/sjLim91/lifelens-ue/issues/1179#issuecomment-7526823177)와 [이후 실제 Pages 확인](https://github.com/sjLim91/lifelens-ue/issues/1179#issuecomment-7527778308)은 서로 다른 증거다. 외부 Chromium의 읽은 리비전/아티팩트를 확인하며 예전 공개본이나 단순 대기는 새 승인 증거가 아니다. 신규 모델에도 정확한 후보 CI·실제 Pages·외부 브라우저와 인수 단계를 분리한다. | M11-01, M11-08, C-03 |

### D — 그래픽 및 UI (10%)

#### D 시스템 소유 범위 (상태는 해당 ID 행 참조)

| 시스템 | 책임 | 소유 ID |
|---|---|---|
| DS1 | 지형·수계·식생·자연 조명 | M10-07, G02, G03, G05, G09 |
| DS2 | 주민·동물 외형·모션·접촉 | M10-04, M10-05, M10-06, G06, G07, D-01, D-02, D-03, D-04, D-05, D-06, D-10 |
| DS3 | 시설·정착·문명 표현 | G08, D-07, D-11 |
| DS4 | 카메라·조작·관찰 정보 | M10-01, M10-02, M10-03, G01, G10, D-08 |
| DS5 | 아트·성능·통합 인수 | G00, G04, G11, G12, D-09 |

#### M10 — 관찰·기본 모션 (기존 인수)

| 완료 | 단위 | 계획에 정의된 작업 | 상태 | 근거 / 후속 |
|---|---|---|---|---|
| [x] | **M10-01** | 지구본↔정착지 관찰 중심 가로 UI, Seed·시간·속도/이동/줌 | ✅ 완료 | [PR #1028](https://github.com/sjLim91/lifelens-ue/pull/1028) → main `b4a426bb` · 필수 CI 5개/Release/Preview/Probe PASS. 320/393/915px 지구 UI, 1440px 전환과 실제 지역 생성→생활 진입→같은 시드/지역 확대 복귀. 회전·핀치·다중 터치 전환/취소·blur 회귀. 자동 회전 제거 및 입력 없을 때 지구·숨은 생활 화면 RAF 0. [전체 인수·증거](../tasks/M10_FULL_ACCEPTANCE_2026-11-13.md). |
| [x] | **M10-02** | 주민별 팝업: 욕구·성격·성별/연령·기억·가설·계획·상대·가족 | ✅ 완료 | [PR #1028](https://github.com/sjLim91/lifelens-ue/pull/1028) → main `b4a426bb` · 필수 CI 5개/Release/Preview/Probe PASS. Core 성격 14필드·욕구·생애·기억/가설·가족/상대와 실행 계획·다음 목표 후보를 분리 표시. 실제 ObservedLocalResource exporter 누락 수정, 읽기 전/후 snapshot 동일 회귀. Core MaterialKind 17개 한국어 계약 검증. [전체 인수·증거](../tasks/M10_FULL_ACCEPTANCE_2026-11-13.md). |
| [x] | **M10-03** | 인과 타임라인: 생각(제안)→승인/차단→실제 시도→결과→학습 | ✅ 완료 | [PR #1023](https://github.com/sjLim91/lifelens-ue/pull/1023) → main `6dcfa886`. [Core CI](https://github.com/sjLim91/lifelens-ue/actions/runs/43372249905)·[WASM CI](https://github.com/sjLim91/lifelens-ue/actions/runs/43372249928)·[Web CI](https://github.com/sjLim91/lifelens-ue/actions/runs/43372249873) 및 전체 10개 workflow 성공. [Runtime Release](https://github.com/sjLim91/lifelens-ue/actions/runs/43374145617)·[Pages Preview](https://github.com/sjLim91/lifelens-ue/actions/runs/43374359292)·[External Probe](https://github.com/sjLim91/lifelens-ue/actions/runs/43374463850) 성공. Core 소유 bounded journal과 원본 승인/토큰/교환 사실/실행 함수의 실제 belief 증거로 연결. 실패 복구·저장 재개·배포 앱 관찰 검증. [검증 범위](../tasks/M10_COGNITIVE_CAUSAL_CHAIN_2026-11-13.md). 발열 제외, 다른 6개는 #1028의 종합 인수에 따라 완료. |
| [x] | **M10-04** | 체형/성장/성별 외형 차별화·해부학적 절차 메시·일관 rig | ✅ 완료 | [PR #1028](https://github.com/sjLim91/lifelens-ue/pull/1028) → main `b4a426bb` · 필수 CI 5개/Release/Preview/Probe PASS. 실제 생산 피부/rig의 유아·걸음마·아동·청소년·성인·노년 × 남녀 12개 표시 fixture, 6개 LOD/기본복/피부 가중치 및 성장·임신·노화 회귀. 새 게임은 성인 4명 유지. [전체 인수·증거](../tasks/M10_FULL_ACCEPTANCE_2026-11-13.md). |
| [x] | **M10-05** | 걷기/후진/시선/거리/작업/수면/부상/배설/돌봄 행동 모션 | ✅ 완료 | [PR #1028](https://github.com/sjLim91/lifelens-ue/pull/1028) → main `b4a426bb` · 필수 CI 5개/Release/Preview/Probe PASS. 실제 생산 14개 모션·21개 resident motion·13개 procedural motion 회귀, 방향·접지·수면·작업·부상·용변·돌봄·0/1/4배속. 실제 현장 없는 손 제작을 유효 Core token으로 표시하고 숨김 복귀 시 최신 관찰 위치 사용. [전체 인수·증거](../tasks/M10_FULL_ACCEPTANCE_2026-11-13.md). |
| [x] | **M10-06** | 호랑이/늑대/사슴/토끼 실제 종별 anatomy rig/behavior motion | ✅ 완료 | [PR #1028](https://github.com/sjLim91/lifelens-ue/pull/1028) → main `b4a426bb` · 필수 CI 5개/Release/Preview/Probe PASS. 원본 rig 호랑이/늑대/사슴/토끼 × 휴식/섭식/급수/이동/도주/추격 24개 native 표시 fixture와 물고기 포함 5종/15 LOD 회귀. 실제 Core 행동·이동만 표현하고 숨김 복귀·정지·4배속을 검증. [전체 인수·증거](../tasks/M10_FULL_ACCEPTANCE_2026-11-13.md). |
| [x] | **M10-07** | 강·숲·색상·날씨·흔적·시설/파손/수리의 Core truth 기반 렌더 LOD | ✅ 완료 | [PR #1028](https://github.com/sjLim91/lifelens-ue/pull/1028) → main `b4a426bb` · 필수 CI 5개/Release/Preview/Probe PASS. 강·숲·날씨·실제 자원 고갈/재생·시설/발자국의 Core 상태와 환경·접지 회귀. 실제 모바일 프로필 프레임/CPU/draw/삼각형/버퍼 JSON 저장, 지구/탭 숨김 GPU 중단, 3회 실제 WebGL cache≤32 inactive 및 해제 검증. 물리 Android GPU 수치는 미측정이며 발열은 제외. [전체 인수·증거](../tasks/M10_FULL_ACCEPTANCE_2026-11-13.md). |

#### D 분야 연구·재구축·세부 인수

| 단위 | 부모/연계 | 상태 | 산출물 | 근거·남은 인수 | 선행/공통 계약 |
|---|---|---|---|---|---|
| **G00** | M10/M11 | 부분 검증 | 기준선·전수 감사 | 기존 G00 기술 검증 및 남은 원본/라이선스·자연 장면 인수; [G00 근거](graphics-v4/G00_ACCEPTANCE_GAPS.md). | 기존 제품 기준 |
| **G01** | M10/M7-03 | 부분 검증 | 렌더러·좌표·카메라 계약 | Canvas 기술 경로 선정, ADR/극단 선택·접지·기본 모드 전환 인수는 별도. | G00 |
| **G02** | M10-07 | 진행 | 지형 재구축 | 능선·비탈·골짜기 판독성, 실제 높이·seam·선택/줌; 후보 실험 미적용 사례 보존. [#1172](https://github.com/sjLim91/lifelens-ue/pull/1172)/[#1173](https://github.com/sjLim91/lifelens-ue/pull/1173) 카메라 조회 최적화는 전체 인수 아님. | G01 |
| **G03** | M10-07 | 부분 검증 | 수계·물가·하천 | 기존 물가/하천 개선 및 [#1164](https://github.com/sjLim91/lifelens-ue/pull/1164) 실제 수계 이동 유지. 정확한 수면 연결·합류·이음새·시각 인수. | G02 |
| **G04** | M10-04/05/06 | 준비 | 통일 아트·자산 | 무료 원본/라이선스·rig/atlas·피벗·접지·화풍 통일. 기존 자산 준비만 병렬; 최종 인수는 선행 게이트 이후. | G01; 제품 통합은 원래 게이트 |
| **G05** | M10-07 | 대기 | 식생·바위·자원 | 실제 coverage·자원/수계·시설의 구분, seeded 군집·접지·가림·화면 이동 안정. [#1287](https://github.com/sjLim91/lifelens-ue/pull/1287) 지원 구형 확장에서 생략된 생성 자원의 표시 위치 복구(병합); 식생/자산 전체 인수는 별도. | G02/G03/G04 |
| **G06** | M10-04/05 | 진행 | 주민 외형·모션 | [#1201](https://github.com/sjLim91/lifelens-ue/pull/1201) 정적 전수 목록. 주문·대상에 근거한 일부 자세만 실제 제품에 반영했으며 전체 모션/시각 인수는 미완. 아래 D-01/02/04 및 [행동 감사 원본](graphics-v4/PROGRESS.md). [#1290](https://github.com/sjLim91/lifelens-ue/pull/1290) 실제 씻기 전환 병합. 마지막 실제 걸음과 일회 접촉 우선순위는 [#1297](https://github.com/sjLim91/lifelens-ue/pull/1297) 후보; 새 전용 씻기 모션의 완료가 아니다. | G02/G03/G04; 감사/격리 병렬 허용 |
| **G07** | M6-08/M10-06 | 부분 검증 | 야생동물 외형·모션 | [#1199](https://github.com/sjLim91/lifelens-ue/pull/1199) 관측 단절 가짜 추격 제거 [공식 배포 검증](https://github.com/sjLim91/lifelens-ue/actions/runs/48003769289), Core 동등. 포획·공격·섭식·번식·사망은 실제 단계/이벤트 증거 대조 후 표현. | G02/G03/G04; 감사/격리 병렬 허용 |
| **G08** | M10-07 | 대기 | 시설·문명 생활 흔적 | 실제 시설/진행률·작업·저장/생산·흔적과 정합. 무근거 완성 시설 금지. [#1294](https://github.com/sjLim91/lifelens-ue/pull/1294) 실제 파종 전 빈 고랑 표시(병합); 생산·생활 단계 전체의 인수 아님. | G02/G03/G04 |
| **G09** | M10-07 | 대기 | 광원·날씨·계절 | 통일 광원·접지·야간 판독성·실제 날씨/계절 상태; 가짜 기후 금지. | 장면 계약 고정 |
| **G10** | M10-01/02/03 | 부분 검증 | 카메라·관찰 UI·지도 | 기존 카메라·한국어·선택 개선의 부분 배포 유지, 통합 인수는 별도. [#1235](https://github.com/sjLim91/lifelens-ue/pull/1235) 모바일 주민 생애 기록 공개; 전체 관찰·지도 통합 인수는 별도. | 장면 계약 고정 |
| **G11** | M11-06/07 | 부분 검증 | 모바일 렌더링 성능·수명주기 | 각 단계 브라우저 측정 및 기존 50ms 목표. 프레임 간격과 실제 그리기 횟수·Core 비용 분리. 실제 휴대폰 검증 제외 승인 유지. | 각 G 단계; 통합 후 최종 확인 |
| **G12** | M10/M11 | 대기 | 최종 통합·배포 | 원래 시각·기술·회귀 인수, 안전/지역/지구 모드 및 기존 저장·Pages 출처 검증. | G00~G11 원래 게이트 |
| **D-01** | G06 | 진행 | 행동 모션 누락 우선 해소 | [#1200](https://github.com/sjLim91/lifelens-ue/pull/1200) 정확한 근거리 사냥 대상만 주시하는 자세 [공식 배포 검증](https://github.com/sjLim91/lifelens-ue/actions/runs/48004976859). [#1204](https://github.com/sjLim91/lifelens-ue/pull/1204) 실제 위생 접점에서만 표현하는 중립 자세 [공식 배포 검증](https://github.com/sjLim91/lifelens-ue/actions/runs/48005738932). [#1202](https://github.com/sjLim91/lifelens-ue/pull/1202)는 발명 종류 관찰 신호, 공식 외부 실행 확인. 실제 채집·발명·건축 계획/탐색의 단계·대상·도구 및 장시간 화면 인수는 남음. #1202 실험 종류 읽기 전용 신호는 [공식 배포 확인](https://github.com/sjLim91/lifelens-ue/actions/runs/48008809630). [#1210](https://github.com/sjLim91/lifelens-ue/pull/1210) 실제 소유 물건의 수리 자세는 공식 Web 검사 중, 자세 배포와 구분. | G06, D-04 |
| **D-02** | G06 | 부분 검증 | 육아·사회·제작·농경/제련·운반 동작 구별 | 공통 동작 재사용의 적정성, 대상/도구/접지/방향/전환·8방향/생애 단계, 실제 브라우저 시각 인수. [#1198](https://github.com/sjLim91/lifelens-ue/pull/1198) 감사 근거. [#1231](https://github.com/sjLim91/lifelens-ue/pull/1231) 실제 목재·경로·입고 토큰에 맞춘 운반 표현 공개. 전 행동·8방향 인수 미완. [#1290](https://github.com/sjLim91/lifelens-ue/pull/1290) 실제 진행 틱의 씻기와 유효 대상 접촉에서 기존 보행 자세를 해제(병합). 같은 관측 내 한 칸 도착·일회 접촉의 자세 충돌은 [#1297](https://github.com/sjLim91/lifelens-ue/pull/1297) 별도 후보이며 실제 발 접지·이동은 유지한다. | G06, G04 |
| **D-03** | G07 | 부분 검증 | 종별 포식·이동·생애 사건 표시 | [#1199](https://github.com/sjLim91/lifelens-ue/pull/1199) 관측 단절 수정. 이동 중/정지·추격/실제 포획·섭식·출생/사망을 Core 상태와 맞추고 근거 없으면 미지원 명시. | G07, B의 실제 상태/이벤트 계약 |
| **D-04** | G06/G07 | 부분 검증 | 행동별 모션 감사·신규 행동 회귀 게이트 | [#1198](https://github.com/sjLim91/lifelens-ue/pull/1198) 신규 행동 QA/PR 확인란과 [#1201](https://github.com/sjLim91/lifelens-ue/pull/1201) 현행 Core 행동·활성 2.5D/3D 대응 대조. 전용/타당한 공통/미연결/이벤트/정보 부족/미구현 구분, 대상 부재·중단·저장/고속 진행·실제 브라우저 및 장시간 검증을 지속. | G06/G07, VALIDATION |
| **D-05** | G06/M10-04 | 미검증 | 주민 외형·생애·감정의 사실 기반 표현 | P1. [그래픽 V4](graphics-v4/MASTER_PLAN.md) G06 및 [Master Spec](LIFELENS_SPEC_v1.1.md) §§20/21/25/39/42 대조. 고정 GUID·성별/생애 단계·실제 유전/복장/임신/건강 등 공급된 사실의 외형과 저장/재접속 안정성을 확인한다. 감정 표현은 실제 DTO에 근거하며 8방향/접지/충돌·자산 가독성 검사. 없는 특성/감정 생성 금지. A-22 실제 근육량·지방량·체형과 생애 상태가 지원될 때만 표현한다. | G06, G04, A-05, A-08 |
| **D-06** | D-02/G06/G08 | 미검증 | 도구·시설·생산 단계의 대상 접촉 | P1. [그래픽 V4](graphics-v4/MASTER_PLAN.md) G06/G08. 실제 도구 ID/구조·시설 상태·작업 대상·접근 위치로 사용/수리/건설·농경/제련·운반 자세와 표시를 구별한다. 실제 없는 장비/완성 건물·원격 접촉 0, 대상 부재/중단/고속·저장 복원 시 화면 검사. D-02 동작 자산과 동일 PR을 재사용한다. [#1294](https://github.com/sjLim91/lifelens-ue/pull/1294) `0f65d2f9` 병합: 실제 미파종만 빈 고랑, 파종·돌봄 이미지는 유지(Chromium 대조). [공개판](https://github.com/sjLim91/lifelens-ue/actions/runs/48225875638/job/148037314111)도 확인했다. 손·도구 접촉과 시설 행동 전체의 인수는 아니다. | D-02, G08, G04 |
| **D-07** | G08/M10-07 | 대기 | 기술·정착지·사회 변화의 관찰 표현 | P2. [문명 North Star](OPEN_ENDED_CIVILIZATION_NORTH_STAR.md) §17 및 [그래픽 V4](graphics-v4/MASTER_PLAN.md) G08. 실제 시설·재고·재료·기술 운용/쇠퇴·정착 경계만 시각화하고 실제 없어진 시설/도구/기술의 표현도 제거한다. 문명 외형은 실재 사실의 결과이며 시대별 가짜 배경/무료 인프라 금지. 교통·산업·동력·도시의 관측은 실제 Core 링크/작동/좌표/정지만 지원 범위에서 재사용한다. | G08, A-11, A-14 |
| **D-08** | G10/M10-02/M10-03 | 부분 검증 | 생태·문명·주민 인과 관찰 및 정보 탐색 | P1. [Master Spec](LIFELENS_SPEC_v1.1.md) §§53~65/81 및 [그래픽 V4](graphics-v4/MASTER_PLAN.md) G10. 개인 판단→실제 행동→결과/학습과 생태 자원/출생/사망/이주 및 지식/시설 변화의 출처 ID를 UI에서 추적한다. 통제·자연·추론/실제 구분, 한국어·모바일 정보 펼침·선택 없음의 깨끗한 화면·카메라 전환 검사. UI의 사건 선택은 Core 결과를 바꾸지 않는다. [#1235](https://github.com/sjLim91/lifelens-ue/pull/1235) 한글 모바일 생애 기록·선택 전환·중복 방지·기존 v8 복원 및 [공개 번들 확인](https://github.com/sjLim91/lifelens-ue/actions/runs/48027404495/job/147344082466). 절대 50ms 및 전체 인과 관찰은 미완. 실제 이동·인계·생산 실패/재개를 원인/시간으로 관찰하고 허위 경로를 만들지 않는다. | G10, M10-03, C-02 |
| **D-09** | G04/G11/D-04 | 미검증 | 자산 생애주기·종/행동 지원 및 렌더링 인수 | P1. [그래픽 V4](graphics-v4/MASTER_PLAN.md) G04/G11. 실제 활성 2.5D/3D의 자산 출처/라이선스·방향/피벗/접지·행동/종 매핑, 로딩 실패·fallback·메모리 상한/해제, 10분 브라우저 p95 50ms 목표와 실제 그리기 횟수 검증. 미지원은 명시하고 새 행동 추가 시 매핑 회귀; 모션 자체 구현은 G06/G07과 D-01~04 소유. | G04, G11, D-04 |

| **D-10** | G04/G06/D-05/D-06/D-07 | 대기 | 실제 착용품과 재질·구조를 읽는 합성 렌더링 | P1 · DS2. Core 착용 사실만 받아 몸/의복/장신구/손 도구를 분리해 방향·접점·가림·탈착/마모를 표현한다. 이미 지원되는 Fiber PrimitiveWrap부터 무착용/동일 인물 착용·분실 대조를 준비할 수 있다. 뼈와 목재 등은 존재가 입증된 뒤 형태·표면·두께·연결 구조로 구별하며 이름/색만으로 인정하지 않는다. 모바일 실제 활성 2.5D, 지원 3D/안전 모드, 동일 GUID/저장/고속 계산, UI 숨긴 근거리 판별 및 원거리 실루엣/접지, p95 50ms 목표와 기존 메모리 상한. 현재 관찰 DTO에서 가능한 작업은 병렬, 신규 품목은 A-17/18 승인·이행 이후. 현행 Fiber/PrimitiveWrap로 실루엣·동작·착용 가독성을 먼저 비교할 수 있다. A-18은 신규 착용 귀속/변형의 최종 통합 선행이며, 현행 실물 표현의 착수·부분 검증을 막지 않는다. 실제 A-18 재질·두께·착용·젖음·마모·기능 상태를 렌더링하며 효과를 만들지 않는다. | G04, D-05, D-06, A-18 |
| **D-11** | A-23/A-25/B-14/G04/G06/G08/D-02~D-10 | 대기 | 실제 건축 내부 관찰·표현 | **DS3.** P1 후속. 현행 2.5D 좌표·시설/G08·모션/G06·카메라·자산·접촉/가림 계약을 재사용한다. Core가 확정한 방/벽·지붕 단면, 문/창·가구, 실제 출입/실내 생활·연기/손상과 상태만 그린다. 동일 Core ID/좌표/시간·접점·가림·줌, 입구 차단/미완공/꺼진 열원/미확인 공간, 저장/1×·4×, 10분 모바일 p95 50ms와 메모리를 대조한다. Web 가상 실내나 허구 행동 금지; 새 그래픽 범위 확대 없이 선행 근거 이후 착수. | A-23, A-25, B-14 |

## 기존 개발 이력 (보존)

아래는 날짜별 원본 기록이다. 현재 실행 순서와 상태는 위 통합 장부와 최신 main을 사용한다. 이 영역의 과거 완료 수/실행 정책을 최신 상태로 해석하지 않는다.

## 2026-11-16 M1-07 모델 캐시·GPU 호환성 수정 배포 완료 (M1 6/7 유지)

- [PR #1036](https://github.com/sjLim91/lifelens-ue/pull/1036) → UI main `426d428774414bccc038ade61ddb1c3fc39acefe`. 검증 head `664cb8a4`와 병합 tree 동일, Web/WASM 인지/Preflight **3개 workflow 성공**. Core 소스·기존 검증 런타임 `9202520`은 변경하지 않았다.
- 공식 Qwen FP32의 155,582,464-byte 조각이 Chromium IndexedDB 단일 값 제한을 넘는 문제를 실제 파일로 재현하고 Cache API로 수정했다. 보호 장치 전 모델 30조각 전체 초기화 78.895초·캐시 재사용 7.435초 성공. 실제 소프트웨어 추론 24초/별도 180초 모두 시간 초과이므로 성공 판단으로 계산하지 않는다.
- 실제 fallback GPU의 긴 연산에 따른 화면 지연을 막기 위해 해당 adapter는 모델 import·worker 전에 거부한다. metadata 누락/FP32 하드웨어 GPU는 허용하며 모델·저장 게임·기존 캐시는 삭제/교체하지 않는다. 최종 공개 앱은 실제 SwiftShader에서 모델 worker 0개·오류 0개·Core **480→552분(6초)** 진행했다.
- Pages Preview/배포/External Probe 성공. 공개 JS가 배포 blob과 일치하고 Cache API 및 fallback 보호 코드가 포함됨을 확인했다. [배포 증거](../tasks/evidence/m1-qwen-cache-2026-11-16/release-proof.json) · [구현·검증 경계](../tasks/M1_QWEN_CACHE_2026-11-16.md). **M1 6/7**, 전체 **27/86 완료·16 진행·43 미완** 유지. 지원 GPU의 실제 Qwen 성공 추론 인수는 미입증이며 물리 기기·발열을 새 gate로 추가하지 않는다.

## 2026-11-16 M1-01~06 통합·배포 완료 / M1-07 실제 추론 검증 대기

- [PR #1034](https://github.com/sjLim91/lifelens-ue/pull/1034) → main `9202520ef972618bacb237815e12cbc9e76335b8`. 최종 head `4721e006271845e645cc74965816b7d3d30ee516`의 Core **183/183**, 결정론·365일 및 Web/WASM/인지/Preflight/자율성/지구/야생 **10개 workflow 성공**. [Core CI](https://github.com/sjLim91/lifelens-ue/actions/runs/43804846622). Runtime Release·Pages·External Probe 성공 및 실제 공개 런타임 출처를 확인했다. [배포 출처](../tasks/evidence/m1-2026-11-16/release-proof.json).
- 실제 가림·시각/흔적/불 소리, 발신자·출처별 기억과 개인 장소/자원/위험/사람/도구 요약, 근거 ID와 저장 재생, 한 판단 슬롯의 개인 경험 성향을 통합했다. 직접 경험·전언·추정·다른 발신자의 같은 문장을 UI에서도 합치지 않는다. 기존 v8 저장·기본 성격·생존 선점·단일 Qwen을 보존한다.
- 변경하지 않은 새 게임 두 시드 × **1000일**, 1/100/365/1000일 32개 주민 체크포인트: 모든 표시 근거 역추적·48개 감각 기억 상한·binary 왕복 성공. 1000일 생존자는 각각 1/4·2/4이며 장기 생존/G1 완료를 뜻하지 않는다. 실제 native→검증 WASM의 개인 기억/발신자/요약·중간 재생 동일. 실제 Core React UI 320/393/915/1440px와 재접속의 오류/overflow 0(2D fallback).
- **M1은 6/7**이다. M1-07의 스케줄·취소·만료·모델 부재 처리와 제한된 개인 문맥은 구현했지만, 실제 Qwen 소프트웨어 WebGPU 로딩은 480,361ms에서 제한 시간 종료(`modelLoaded=false`)했다. 실제 신경망 추론 성공/품질/지연을 입증하지 못했으므로 M1-07은 진행으로 유지한다. 기존 지시대로 물리 기기·발열은 제외한다.
- 단위별 경로·원시 증거: [M1 인수 기록](../tasks/M1_RESIDENT_MIND_2026-11-16.md). 전체 **27/86 완료·16 진행·43 미완/미검증**. M2/M3/G1 및 다른 단위는 승격하지 않는다.

## 2026-11-15 AL-2 Core 제작 목표·실패 회복 병합·배포 완료

- [PR #1032](https://github.com/sjLim91/lifelens-ue/pull/1032) → main `c5fba0266c0542874719c01a824d985c40257da7`. 검증 head `40bf67d80911b38a18886de770e75fdca46965c2`와 병합 tree 동일, 필수 CI **9/9** 성공: [Core 182/182·인과·장기 생존](https://github.com/sjLim91/lifelens-ue/actions/runs/43686469830), Web WASM·Web Checks·Preflight·Autonomy·Earth·Wildlife. [Runtime Release](https://github.com/sjLim91/lifelens-ue/actions/runs/43689628377) · [Pages Preview](https://github.com/sjLim91/lifelens-ue/actions/runs/43689785812) · [Pages 배포](https://github.com/sjLim91/lifelens-ue/actions/runs/43689851814) · [External Probe](https://github.com/sjLim91/lifelens-ue/actions/runs/43689857777) 성공.
- 같은 주민의 구체 제작 목표를 실제 재료/하위 제작법/실험·제작으로 잇고, 실제 실패 후 대안 원천과 실제 생존 행동 후 재개를 같은 원래 120분/최대 6명령 안에서 처리한다. 소진된 이전 생각은 실제 명령 이력으로 종료하고 일반 생활 판단은 계속한다. v8/M8 저장 호환·손상/위조 거부·중간 저장 재생과 한국어 읽기 전용 관찰을 검증했다.
- 변경하지 않은 새 게임 **3시드 × 365일**: 129개 목표 중 103개 완료/26개 중단, 실제 실패 후 다단계 완료 11건. 1/7/30/100/365일 native binary 왕복, 공개 WASM 물리/계획 byte와 기존 난수 텍스트만 정규화한 전체 저장·중간 재생, 실제 공개 앱 320/393/915/1440px·자동 저장·재접속·오류·가로 넘침 0건 검증.
- [범위·실제 원인과 검증](../tasks/AL2_PRODUCTION_GOALS_2026-11-15.md), [원시 증거·배포 출처](../tasks/evidence/al2-2026-11-15/release-proof.json). 자연 관측과 통제된 경쟁 고갈/먹기·생존 선점을 구분하며 실제 Qwen 추론 또는 물리 Android GPU를 검증했다고 주장하지 않는다. 기존 사용자 지시로 실기기·발열 제외.
- **AL-2 Core 제작 목표 납품 체크포인트 완료**이며 M2/M3/G1 전체 인수가 아니다. 기존 장부 **21/86 완료·20 진행·45 미완/미검증**과 M8/M10 완료를 유지한다.

## 2026-11-14 M8 전체 8/8 구현·통합 검증·배포 완료

- [PR #1030](https://github.com/sjLim91/lifelens-ue/pull/1030) → main `4640a36cacffb93a71c39de4f0ba17a6434f62d0`. 최종 코드 head `8dcdcbdb1ff0a99085913c804855fd7f4509eba1`의 필수 CI **9/9**: [Core 181/181·AL-1 인과·365일](https://github.com/sjLim91/lifelens-ue/actions/runs/43566413973), Web WASM·Web Checks·Preflight·Autonomy·Earth·Wildlife 성공. [Runtime Release](https://github.com/sjLim91/lifelens-ue/actions/runs/43568657563) · [Pages Preview](https://github.com/sjLim91/lifelens-ue/actions/runs/43568840164) · [External Probe](https://github.com/sjLim91/lifelens-ue/actions/runs/43568903456) 성공.
- M8-01~08: 구조·물성 기반 발명품, 실제 원료/시간 실험·실패·부상, 성능 기반 사용·마모·보수·연료 가열, 개인 지식·기록 전달·근접 시범·도제·도입 거부, 문화/건축의 발생 관찰과 분기 검증을 완료했다. [단위별 실제 경로와 인수 근거](../tasks/M8_EMERGENT_ARTIFACTS_2026-11-14.md), [원시 증거·배포 출처](../tasks/evidence/m8-2026-11-14/release-proof.json).
- 변경하지 않은 새 게임 **3시드 × 100/365/1000일**과 checkpoint native binary 왕복, 실제 production 14분/3원료·두 번의 6분 시범, 실제 배포 WASM의 물리/지식·저장 재생을 검증했다. 자연 결과의 발전·정체·지식 소실과 별도 통제 시드의 실패·재발견을 구분한다. 기존 난수 텍스트의 표준 라이브러리 표현 차이는 저장 대조에서 명시한다.
- 공개 앱의 런타임 출처 `4640a36cacffb93a71c39de4f0ba17a6434f62d0`와 gh-pages blob/manifest, 실제 브라우저 새 게임·개인 발명 관찰·모바일/가로 화면을 확인했다. React 실제 Core fixture는 320/393/915/1440px 오류/overflow 0. **기존 사용자 지시로 실기기·발열은 제외**하며 소프트웨어/2D 검증을 물리 Android GPU 검사로 계산하지 않는다.
- 완료 **21/86**, 진행 **20/86**, 미완·미검증 **45/86**. M8은 **8/8**이며 다른 milestone의 상태와 86개 분모는 유지한다.

## 2026-11-13 M10 전체 7/7 구현·통합 검증·배포 완료

- [PR #1028](https://github.com/sjLim91/lifelens-ue/pull/1028) → main `b4a426bb`. 최종 PR head `9cf25392`의 필수 CI 5개 성공: [Core Tests](https://github.com/sjLim91/lifelens-ue/actions/runs/43384850614) · [Preflight](https://github.com/sjLim91/lifelens-ue/actions/runs/43384850557) · [Cognitive Agent](https://github.com/sjLim91/lifelens-ue/actions/runs/43384850514) · [Web WASM](https://github.com/sjLim91/lifelens-ue/actions/runs/43384850549) · [Web Checks](https://github.com/sjLim91/lifelens-ue/actions/runs/43384850527). [Runtime Release](https://github.com/sjLim91/lifelens-ue/actions/runs/43386525057) · [Pages Preview](https://github.com/sjLim91/lifelens-ue/actions/runs/43386737776) · [External Probe](https://github.com/sjLim91/lifelens-ue/actions/runs/43386868352) 성공. 공개 배포 JS blob·WASM 출처와 별도 브라우저 저장소의 실제 Core 인과 기록·재접속 및 모바일 지구→실제 지역→생활 왕복을 검증했다.
- M10-01/02/04/05/06/07을 종합 검증하고 기존 #1023의 M10-03을 보존했다. Core 179/179, native/WASM 동일 재생, 모바일 320/393/915px, 데스크톱 1440px, 실제 생산 rig의 12개 생애·성별/14개 사람 모션/24개 동물 행동과 실제 WebGL 리소스 수명 검사를 통과했다. [단위별 근거와 재현 명령](../tasks/M10_FULL_ACCEPTANCE_2026-11-13.md) 및 [배포 증거](../tasks/evidence/m10-2026-11-13/release-proof.json).
- 완료 **13/86**, 진행 **20/86**, 미완·미검증 **53/86**. M10은 **7/7**이며 다른 milestone은 승격하지 않는다. **발열 검증은 사용자 지시로 제외했다.** 기록된 모바일 프레임 비용은 모바일 화면 프로필의 소프트웨어 WebGL 측정이며, 물리 Android GPU/FPS 또는 Qwen 추론 성능을 검증했다고 주장하지 않는다.

## 2026-11-13 M10-03 전체 인과 타임라인 완료

- [PR #1023](https://github.com/sjLim91/lifelens-ue/pull/1023) → main `6dcfa886`. [Core CI](https://github.com/sjLim91/lifelens-ue/actions/runs/43372249905)·[WASM CI](https://github.com/sjLim91/lifelens-ue/actions/runs/43372249928)·[Web CI](https://github.com/sjLim91/lifelens-ue/actions/runs/43372249873) 및 전체 10개 workflow 성공. [Runtime Release](https://github.com/sjLim91/lifelens-ue/actions/runs/43374145617)·[Pages Preview](https://github.com/sjLim91/lifelens-ue/actions/runs/43374359292)·[External Probe](https://github.com/sjLim91/lifelens-ue/actions/runs/43374463850) 성공.
- 실제 통제 Core fixture의 승인→Gather/Craft→결과→학습과 실패→대체 원천 복구, 실패 직전/중간 binary 저장 재개, native/WASM 동일 결과, 320/393/915px 관찰 UI를 검증했다. 공개 배포 앱의 별도 브라우저 저장소에 실제 Core checkpoint를 복원해 인과 표시·새로고침 보존과 오류 0건을 확인했다. 실제 Qwen 추론 품질·무개입 AL-2 또는 전체 M10 완료로 계산하지 않는다. 발열 검증은 사용자 지시로 제외했다.
- 완료 **7/86**, 진행 **26/86**, 미완·미검증 **53/86**. M10은 1/7 완료이며 나머지 6개 상태를 유지한다.

## 2026-11-13 M10 관찰·모션 구현 체크포인트

- 모바일 입력/UI 기존 배포를 보존하고, 실제 행동 근거 타임라인·리그를 따르는 기본복·동물 시간 동기·화면 성능 기록을 추가했다. [구현·검증과 인수 한계](../tasks/M10_OBSERVER_PRESENTATION_2026-11-13.md).
- 후속 M10-03의 전체 인과 연결은 상단 근거에 따라 **완료**했다. 나머지 M10 6개는 진행 중이며 모든 행동/종별 종합 시각 인수와 물리 Android 비용은 미검증이다. 발열은 이번 검증에서 제외했으며 현재 완료 수는 **7/86**이다.

## 2026-11-10 AL-1 로컬 구현·검증 체크포인트 — 인수 미완료

## 2026-11-12 AL-1 Core-native 인수 PASS (실기기 제외)

- 무개입 New Game 두 시드의 실제 Core 개인 목표/물리 채집/성공 기억/후속 선택과 **직접 성공 기억 1개 제거**에 따른 두 물리 행동 결과를 구분해 검증했다. 원래 상태·원천·토큰·지형·RNG를 바꾸는 인공 성공 주입은 하지 않는다.
- 기존 native Core 전체 검증은 [CI #43025722164](https://github.com/sjLim91/lifelens-ue/actions/runs/43025722164) PASS. [#1008](https://github.com/sjLim91/lifelens-ue/pull/1008)에서 실제 학습 실행 직전 바이너리 저장→복원한 World의 발행 토큰과 물리·기억 결과 일치 검증을 새로 추가했다. [Core CI #43164964474](https://github.com/sjLim91/lifelens-ue/actions/runs/43164964474) **175/175 PASS** 및 WASM/Preflight PASS → main `6afbb592` 병합 완료. 새 자연 학습 저장·복원 인과 두 시드 모두 PASS.
- 실기기·웹 자동 모델 성능/추론은 이번 AL-1에서 사용자 지시로 제외하지만 성공으로 둔갑시키지 않는다. AL-2/3/4·G1 전체는 미완. 전체 마스터플랜 **6/86 완료** 유지.
- [인수 조건과 제한](AL1_CORE_ACCEPTANCE_2026-11-12.md). 아래 2026-11-10 기록은 해당 시점의 역사이며 최신 AL-1 Core 범위 인수 판단은 이 기록을 우선한다.


- 기준은 병합된 #996 `baa8497fd75f959966a5123e2c535c24eb1c700d`다. 작업 브랜치에서 개인이 실제 관찰한 자원 위치·수량·신뢰도 기억, 구조화된 실패 원인, 경로·이동 비용·남은 기한·생존 위험을 기존 Core Gather의 회복/예측 재계획에 연결했다. 같은 목표 ID, 120분 기한, 최대 3회 복구와 기존 감지 범위를 유지한다.
- 저장된 세 시드 × 365일 무개입 실행에서 `4242001`은 자연 실패 후 대안 토큰 4건/실제 채집 완료 4건/목표 달성 3건, `874213955`는 6건/6건/1건이다. `874213954`의 자연 실패 후 회복 완료는 0건이다. 부분 채집과 예측 전환은 자연 실패 후 목표 달성으로 합산하지 않는다.
- 2026-11-10 로컬 Core **175/175 통과**. 성공 기억 한 건 제거 대조는 두 시드 모두 다른 원천에서 양쪽 실제 채집이 완료된다. 이전 174/175 실패는 동일 목표의 실제 후속 토큰을 추적하지 못한 관측기 오류였으며 원래 기한/수량/물리 결과 조건을 보존해 수정했다. 실제 생성 WASM은 추가 fetch 없이 전달된 바이너리로 주민 4명 생성과 1분 진행을 통과했고, Web 타입·빌드·회귀도 통과했다.
- **실제 Qwen CPU 추론 → Core 수락 → 물리 행동 차이 확인.** 주민 2의 실제 AcquireMaterials 제안을 그대로 제출하면 540분 토큰 11이 섬유 채집을 수행하고, 554분 재고 0→3·원천 98→95·직접 성공 기억이 발생했다. 같은 스냅샷의 대조군은 실험을 선택했다. 생성 스키마의 행동/대상 불일치를 수정했고 검증 기준은 유지했다. CPU 직접 호출은 66.15초로 제품 시간 예산을 초과하므로 **브라우저 자동 Qwen 추론 성공으로 계산하지 않는다**.
- 정확한 #996 비교에서는 시드 874213954의 4명 생존에 비해 후보는 질병 사망 1건이다. 사망 전 병원체/질병 악화가 관측됐으며 행동→노출의 인과 차이는 미확정이다. 실패 기억 실험의 tick 내부 복원 경계, 생존 중단 후 자동 재개, 부분 목표 완료 한계를 유지한다.
- **AL-1 `NOT_PROVEN`, 전체 완료 6/86 유지.** M0와 원래 86개 개발단위/인수 조건을 변경하지 않았다. 코드 커밋 `4de5ebf5`(원격 동일 트리 `cfafa886`) 기준 Core 175/175·Web·WASM·Preflight가 통과했고 [PR #997](https://github.com/sjLim91/lifelens-ue/pull/997)을 등록했다. 최종 세 시드 장기 실행·원격 CI·병합·배포 결과는 실제 완료 후 별도로 기록한다. 상세 로그·주민/목표/토큰·검증 한계는 [회복 인수 체크포인트](AL1_RECOVERY_ACCEPTANCE_2026-11-02.md)를 따른다. 아래 항목은 해당 날짜의 역사 기록이다.

## 2026-10-30 AL-1 통합 구현·인수 체크포인트

- 조사 기준 main `6d7fdbdac77663a1463305c888a44249d88be214` (#995). 기존 성공한 native Gather 경로를 유지하여 선택된 개인 목표/실제 부족량→Core 토큰→World 결과→목표 달성 평가를 연결했다. 실제 자원 소진 실패는 같은 목표의 안전한 대안 발행 또는 이유 있는 중단으로 처리한다. 회복은 최대 3회이며 원래 목표의 120분 기한을 새 토큰으로 연장하지 않는다.
- 무개입 `setupNewGame()` 두 시드에서 주민 2 (`874213954`) / 주민 4 (`4242001`)의 목표·첫 채집·직접 기억·학습 후 두 번째 실제 채집을 연결했다. 같은 실행 상태에서 해당 직접 성공 기억 **정확히 한 건만 제거**하면 두 시드 모두 실제 Core 채집 원천이 달라지고 양쪽 행동이 실제 완료된다.
- **AL-1 최종 인수: 미완료, 전체 완료 6/86 유지.** 통제된 실제 원천 소진→대안 채집 회귀는 성공하지만 무개입 자연 실패→동일 목표의 대안 토큰→실제 회복 완료는 아직 관측되지 않았다. 자연 실패를 만들기 위한 자원·기억·위치 주입이나 월드 생성 변경은 하지 않는다.
- 인수 근거, 주민/토큰/원천/실제 수량, 기억 대조, 장기 실패 관측 및 검증 경계는 [AL-1 인수 기록](AL1_CAUSAL_ACCEPTANCE_2026-10-29.md)에 모았다. [통합 PR #996](https://github.com/sjLim91/lifelens-ue/pull/996)에 장기 검증에서 발견한 위급한 Drink 판단 덮어쓰기 수정도 포함하며, 최종 커밋의 전체 CI와 병합 후 Release/Preview/External Probe를 확인한다. native 실행은 Qwen 추론 미연결이며 실제 Qwen 성공으로 계산하지 않는다. M0와 브라우저 종료 시간 재생은 재개하지 않는다.

## 2026-10-27 — 웹 재접속 시 실제 경과시간 자동 재생 폐기

- 사용자 정책 변경: 브라우저 숨김·종료 시 Core 세계를 일시정지하고 체크포인트를 저장한다. 복귀 시 기존 `World::minute`·개인 기억·재고·관계·지형을 정확히 복원하며 `savedAtWallMs`와 현재 시각의 차이로 `runMinutes`를 자동 실행하지 않는다.
- `savedAtWallMs`/기존 IndexedDB 스키마는 보존해 오래된 저장본을 삭제하거나 마이그레이션하지 않으며, 타임스탬프는 최신 체크포인트의 기록 순서를 보호하는 용도로만 사용한다. 사용자가 조작한 1배속/4배속 진행 및 명시적 일수 건너뛰기는 그대로 유지한다.
- `SimulationClock`은 숨김·복귀에 따른 누적 시간을 폐기한다. 웹 회귀는 실제 생명주기 핸들러 및 30~45일의 벽시계 점프에서 Core 자동 진행이 0임을 검사한다. M9-02의 옛 catch-up 인수 문구를 갱신했으나 다른 개발단위 완료 판정과 전체 6/86은 유지한다.

## 2026-10-27 AL-1 운영 가중치 일치 진단 보강 (PR #983 후속 변경)

- 처음 14일 무개입 테스트의 memory_ranking_flip_windows는 정착지 인구 가중치가 없는 후보 점수 반전이다. 운영 결정이 같은 자원을 선택했다는 뜻이 아니므로 개인 학습 행동 인수 결과로 오인하지 않는다.
- Simulation::observeResidentCoreGatherLearningWindow를 읽기 전용으로 추가해 실제 Core settlementPopulation()과 동일한 native unified 선택, 동일 주민·반경·재료 후보의 기억 적용 전/후 순위를 계측한다. 탐색/돌봄/기존 계획/모델 전략 권한을 변경하지 않으며 명령 토큰·월드·RNG를 쓰지 않는다.
- 분리 계측 weighted_ranking_flip_windows / weighted_native_gather_eligible_windows. 기존 unweighted 지표를 유지하고 15분마다 실제 Core pending을 별도로 검사한다. Core CI가 성공하더라도 무개입 실제 학습 Gather 토큰과 결과가 나타나기 전에는 AL-1 미완료, 전체 6/86 유지.

## 2026-10-27 AL-1 자연 인과의 병목 — 실제 시드 기반 후속 진단

- #982 `main` 병합: Core **169/169**, CI **11/11**. 무개입 14일 관측(시드 874213954 / 4242001): 성공 기억 활성 창 **5,362 / 5,072**, 비긴급 선택 가능 창 **1,466 / 893**, 동일 재료 로컬 복수 후보 창 **4 / 4**, 기억에 따른 Core 후보 순위 역전 창 **1 / 1**, 실제 학습 발행 토큰 **0 / 0**. 기억/선호가 실제 선택으로 전파되지 않는 원인을 아직 확정하지 못함.
- **후속 진단**: 그 두 실제 역전 순간에 Core 기준 선택 kind/intent/source, 실행 중 plan, penalty, pending, resident needs, 이어진 1분 뒤 실제 pending token/source를 출력한다. 실제 시뮬레이션 세계·RNG·상태를 변형하지 않는 관측이다. 초기 진단 후보 평가는 운영에서 사용하는 population scoring context가 빠진 부분을 명시하며, 결과만으로 G1 완료 또는 본질적인 원인 단정을 하지 않는다.
- 실제로 직접 기억 때문에 발행된 Core Gather 토큰과 그 명령으로 채집한 실측이 확인되기 전까지 **AL-1 미완료, 완료 6/86 유지**.

## 2026-10-27 AL-1 무개입 세계 학습 기회 빈도 감사

- `test_al1_natural_learning_opportunity_audit`는 **두 시드에 각각 14일간 무개입 Core New Game**을 실행하며 실제 성공 기억이 존재하는 15분 판단 창 수, 긴급 생존/기존 명령에 막히지 않은 창, 현재 실제 지각 반경 내 같은 재료 후보가 둘 이상 있는 창, 같은 Core 채집 후보 점수가 *직접 기억 유무에 따라 실제로 역전된 창*, 후속 진짜 Core 발행 명령을 분리 계측한다.
- 선택/반응을 강제로 만들어 내지 않고 **기회 자체가 얼마나 있는지** 측정한다. 자원 공급이나 이동/기억/채집 결과를 조작하지 않는다. 후보 점수 역전은 **진단값**이며 Core가 실제 발행한 명령과 혼용하지 않는다. `AL1_CORE_SUCCESS_MEMORY_CHOICE`로 발행된 토큰은 별도 세어 출력한다.
- 이 테스트의 출력은 `acceptance=DIAGNOSTIC_ONLY`로 고정되어 **AL-1/G1 완료 근거로 단독 사용하지 않는다**. 자연 실행 후속 선택 변화가 나오지 않은 원인을 탐색하는 관측 자료이며 전체 완료 **6/86 유지**.

## 2026-10-27 AL-1 직접 성공 기억 → 실제 토큰 발행 출처 검증

- **새 제품 로그** `AL1_CORE_SUCCESS_MEMORY_CHOICE`: 같은 주민이 비긴급 기존 `Gather` 목적을 유지한 채, **직접 성공 기억** 때문에 같은 재료의 다른 현재 관측·Core 접근 가능한 원천을 선택하고, `tryCivilizationDecision`으로 진짜 `pendingContext.token`을 발행한 **이후에만** 주민/이전 원천/학습 원천/직접 기억 분/선택 분/새 토큰을 남긴다. 언어모델 제안·선호 점수 변화·단순 기획은 성공으로 기록하지 않음.
- 읽기 전용 `observeResidentLiveSuccessLearningEvidence`는 **동일 Core 후보를 기억 미적용/직접 기억 적용으로 재평가**해 순위가 실제 뒤집힌 경우만 인정한다. 진짜 직접 성공 기억의 출처·시각과 자원/재료/동일 주민/현지 관측/물리 경로를 검증하며 전언·다른 주민·단순한 Core 기본 순위를 배제한다.
- `test_al1_natural_success_memory_ablation`은 원래 180분 대신 **직접 기억 유효기간 1440분까지** 동일 World/RNG 쌍을 실행해 실제 발행된 개인 학습 토큰 수와 동일 토큰의 진짜 Core 채집 결과 수를 따로 보고한다. 원래의 `different_issued_choice` 지표도 유지하며, 여전히 0이면 `acceptance=NOT_PROVEN`으로 분명히 남긴다.
- 모든 새 test/CI를 통과하고 실제 무개입 새 게임에서 차이가 관측되기 전에는 **AL-1/G1 미완료, 마스터플랜 6/86 유지**.

## 2026-10-27 AL-1 실제 성공 경험 → 동일 주민의 자원 선택 연결

- [#979](https://github.com/sjLim91/lifelens-ue/pull/979) 모든 exact-head 11개 워크플로 통과 뒤 `main` **`8852d3def3d4a87fbd2a49df137daee75a424cfb`** 병합. Core 실제 길찾기 실패 시 즉시 같은 재료의 다른 접근 가능한 자원으로 명령 토큰을 다시 발행하는 제품 동작 반영.
- [#980](https://github.com/sjLim91/lifelens-ue/pull/980) 첫 native 168/168 Core 회귀 통과. 변경하지 않은 두 새 게임의 진짜 성공 기억을 각각 한 건 제거한 180분 Core 대조에서 `874213954`, `4242001` 모두 **선호도 +0.0299788 vs 0**이지만 **실제 후속 발행 명령 변화 0건**(`NOT_PROVEN`). 기억 저장/점수 변화만으로 AL-1 완료 금지.
- 실측에서 드러난 단절을 수정: **기존 단일 주민 자율 목표 슬롯**에서 이미 선택된 비긴급 `Gather` 재료·의도는 유지하고, *동일 재료의 현재 감지된 복수 Core 접근 가능 자원* 사이에서만 직접 경험의 성공 선호를 적용. 동일 후보의 **기억 없는 Core 순위**가 기존 자원을 선택하고, **동일 주민의 직접 성공 기억을 사용한 순위**가 다른 자원을 선택하는 경우에만 대체 위치를 채택한다. 급한 생존 필요·다른 전략·현재 감지 범위 밖·경로 불가능·전언·허위 모델 텍스트는 새 권한을 얻지 못한다. 독립 AI 추가나 임의 재고 지급 없음.
- 통제된 두 자원 동거리 회귀에서는 **진짜 Core 자원 채집 실행으로 얻은 직접 기억을 유지한 주민만** 경험한 자원을 선택하고, 기억이 없는 완전 동일 World/재고/RNG 대조 및 옆 주민은 기존 자원을 고르도록 검증. 이 회귀는 조작 없는 New Game의 자연 인과 증명이 아니라 별도 단계다.
- 이 추가 구현을 합친 exact-head CI와 새 게임 장기 실측 출력이 성공하기 전까지 **AL-1/G1 진행 중**, 6/86 완료 그대로 유지.

## 2026-10-27 AL-1 실제 새 게임 성공 기억 인과 대조 (다음 통합 검증)

- `test_al1_natural_success_memory_ablation`: 조작 없는 2개 고정 New Game의 **실제 Core Gather 성공** 및 직접 성공 기억을 포착하고 완전 동일한 Core 스냅샷·RNG·위치·자원 잔량·다른 주민 상태로 분기한다. 대조군에는 **해당 행위자가 실제 경험한 특정 성공 기억 한 건만 제거**한다. 복원한 동일 Core를 180분 더 실행해 실제 발행된 pending context의 대상/의도 차이를 비교.
- **학습 선호 변화를 검증하는 것과 실제 행동 선택 변화를 구분**: `learned_preference`와 `without_memory_preference`를 따로 출력하며, 실제 명령이 달라지지 않았다면 `different_issued_choice=0 acceptance=NOT_PROVEN`으로 명시한다. 효과가 확인되기 전에는 AL-1 인수 완료 불가.
- 이 관측은 실제 성공 경험에 대한 기억 제거 대조이며, 처음부터 자원이나 목표를 인위적으로 지급/선정하는 상황이 아니다. 대조군과 동일 시작 조건에서 실제 후속 행동이 달라지는지 확인해야 한다. 자연 발생 이동 실패 회복과는 독립적인 인수 증거다.
- 앞선 #979 필수 CI 병합 조건을 유지하기 위해 이 추가 검증은 후속 작업 브랜치에 보관하고, 기존 head CI를 무효화하지 않음.

## 2026-10-27 AL-1 실제 실패 시 즉각 Core 재계획

- [#979](https://github.com/sjLim91/lifelens-ue/pull/979) 이전 Core exact-head(9dcb9b5f) [166/166](https://github.com/sjLim91/lifelens-ue/actions/runs/40348120395) 및 M0-03/04 성공. 자연 실행 3일 기준 두 시드 모두 `issued=0 physically_completed=0`: **자연 발생 후속 실패 회복은 미증명**, 표본 안에서 실패 자체가 안 발생한 것으로만 해석. CI 성공을 G1 성공으로 혼동하지 않음.
- 이번 구현: 실제 `Simulation::step`에서 이동 경로 실패가 발생해 동일 주민이 Core 실패 기억을 작성한 직후, 별도 AI나 허위 Gather 없이 **기존 채집 의도·재료 그대로** 현재 반경 8칸의 실제 관측 자원 후보 중 Core 경로로 접근 가능한 곳을 재선택하여 동일 `tryCivilizationDecision` 발행기로 이어감. 대안 없거나 긴급한 타 생존 필요가 우선이면 기존 5분 재계획 대기 유지. 원본 실패 토큰→복구 토큰→물리적 채집 결과는 실제로 발생했을 때만 로그로 검증.
- WASM의 `apt-get install emscripten`이 기존 20분 작업 제한에 걸려 취소되는 문제가 관측되어 timeout 45분·권장 패키지 생략으로 수정. 실제 통합 CI에서 확인 전까지 머지하지 않음.
- AL-1 및 G1은 **진행 중**, 전체 마스터플랜 **6/86 완료 유지**. 강한 인수 조건은 조작 없는 New Game에서 자연 발생 실패→실제 채집 회복→원본/새 토큰 일치가 관측되는 것이다.

# LifeLens 마스터플랜 86개 개발단위 추적표

## 2026-10-27 AL-1 자연 발생 재계획 관측 검사

- `test_al1_unmodified_replan_observability`를 실제 `setupNewGame()`과 `Simulation::step()`에 연결하여 기준 시드 `874213954`, `4242001`을 각각 3일 관측. 시험에 모델 결정·캐릭터 필요·자원 노드·위치·펜딩 토큰을 주입하지 않음.
- **실제로 발행된** `AL1_CORE_RESOURCE_REPLAN` 로그에 대해서만 원본 실패 토큰·현재 발행한 복구 토큰·같은 주민의 직접 기억, 실제 Core 물리 채집의 `AL1_CORE_GATHER_RESULT` 토큰·재고 획득량·직접 성공 기억을 교차 검증. 전혀 발생하지 않을 수 있고 그 경우 `issued=0 physically_completed=0 acceptance=NOT_PROVEN`으로 출력해야 하며, 검사 통과만으로 자연 인과 증명이 되지 않음.
- 동일 주민의 실제 실패 → 대안 시도 → 성공 → 후속 목표 변화가 두 고정 시드에서 연결되는지 관측 결과를 확인한 뒤에만 G1/AL-1 완료 상태를 변경할 것. 최종 인수 **계속 진행**, 전체 완료 **6/86 유지**.

## 2026-10-27 AL-1 실제 발행/결과 토큰 연결 추가

- [#978](https://github.com/sjLim91/lifelens-ue/pull/978) 정확한 head `eaa7e255be72e33dae77d0db1382a50a358be695`의 Core 165/165, M0-03/04·Preflight·Web·WASM 성공 후 `main` `1764d328b50b3e98f12a487ae7c33eb5758b68c9` 병합. 수정 없는 New Game seed `874213954`, `4242001`의 주민 ID `4`가 각각 492분·504분에 실제 발행한 Core Gather 명령 토큰과 실제 자원 결과/직접 기억·다음 결정이 일치함을 관측. 실제 실패로 인해 선택이 바뀌었다는 실세계 인과 증거는 별개로 미완.
- #977의 원본 실패 토큰 기억·발행 연결 개발을 **새 main에 이식**하는 후속 PR로 진행하며, CI 성공 전 병합·완료 판정 금지.

## 2026-10-26 AL-1 실측 인과 검증 / 실제 Core 결정 발행 연결

- [#976](https://github.com/sjLim91/lifelens-ue/pull/976) 정확한 head `ef76c5fd8925ab1a838f0de46de7e4bcee3e4071`: [Core 165/165, 실제 365일, 두 시드 대조 실험](https://github.com/sjLim91/lifelens-ue/actions/runs/40313455906) · [M0-03 100/365/1000일 두 시드](https://github.com/sjLim91/lifelens-ue/actions/runs/40313455881) · [M0-04 장기 기억](https://github.com/sjLim91/lifelens-ue/actions/runs/40313455831) · Web/WASM/Preflight 모두 통과 후 `main` `fe5e28acf8aca0e031c528697e7e2da74873e4fd` 병합 완료.
- 대조 시드 `77`, `73144`: 동일한 원래 Core 상태에서 실제 Core 접근 거부 결과의 직접 경험을 받은 주민은 자원 `101→103`으로 바꾸고 실제 채집 `3`개, 동일 자원 `101`을 추후 실제 성공하면 판단을 되돌림. 경험 기록이 없는 쪽은 `101`을 유지. 이는 **통제된 Core 인과 대비**이지 자연 발생 New Game 전과정의 인과 검증이나 실제 Qwen 추론 증명은 아니다.
- 이 단계에서는 `Simulation::beginPlan()`에서 Core pending context 토큰 발행이 성공한 경우에만 `AL1_CORE_RESOURCE_REPLAN` 실측 로그를 기록하도록 연결하는 중이다. 주민 ID·실패 자원·변경 자원·직접 경험 시각·결정 시각·발행 토큰 및 실제 이동 실패 여부를 구분한다. 가상의 모델 제안, 실제 발행되지 않은 의도, 테스트 대조 실험 결과를 자연 실행 이벤트로 꾸미지 않는다. 로그가 없는 세계에서는 실측 발생이 입증되지 않은 것으로 간주한다.
- **AL-1 인수 상태 그대로 🚧 진행**: 로그를 실제 무개입 New Game에서 관찰하여 동일 주민 개인 경험→다음 실제 Core pending 선택→결과까지 토큰 일치 증거로 묶고 장기 재현해야 한다. 전체 완료 `6/86`은 이 근거만으로 변경하지 않는다.

## 2026-10-26 AL-1 단일 주민 폐루프 실행 (구현/검증 계속)

- **AL-1 인수 상태: 🚧 진행**. 원래 완료 **6/86·진행 20/86·미완 60/86 유지**. 이미 완료된 M0 5개를 재개발하지 않음.
- [#973](https://github.com/sjLim91/lifelens-ue/pull/973): Core 경로탐색이 실제 Gather 이동 실패를 통보할 때만 배우는 개인별 `navigation_experience` 기록과 소스별 다음 선택 입력 연결. 정확한 head `2f200da3f4e26c51e190319c0796bfd29332ec63`의 [Core 164/164 + 365일 검증](https://github.com/sjLim91/lifelens-ue/actions/runs/40296468663), [WASM](https://github.com/sjLim91/lifelens-ue/actions/runs/40296468671), [Web](https://github.com/sjLim91/lifelens-ue/actions/runs/40296468624), [Preflight](https://github.com/sjLim91/lifelens-ue/actions/runs/40296468591), [M0-03](https://github.com/sjLim91/lifelens-ue/actions/runs/40296468759), [M0-04](https://github.com/sjLim91/lifelens-ue/actions/runs/40296468688) 성공 후 main `4308e11c7ec4d3a2b2cff60a9fe95405d7501c3d` 병합 완료.
- 위 CI의 **주입 없는 새 게임 실제 Core tick**: seed `874213954`, 주민 `4`, Gather 결과 `minute=492`, 이후 다른 문명행동 선택 관찰. seed `4242001`, 주민 `4`, Gather 결과 `minute=504`, 이후 다른 문명행동 선택 관찰. [원본 로그](https://github.com/sjLim91/lifelens-ue/actions/runs/40296468663) `AL1_PRODUCTION_WITNESS`. 이 값은 실제 채집 및 직접 기억/후속 결정의 **연속성**이며 그 다음 선택의 원인이 개인 기억인지 입증하지 않음.
- [#974](https://github.com/sjLim91/lifelens-ue/pull/974): 위 실제 길찾기 실패 기억을 비긴급 Gather 결정의 물리적 대체 소스로 **선택까지 연결**. source-specific 기억/대체 접근 경로·물리 채집·타 주민 기억 격리 회귀를 추가함. 정확한 head `8f667dacb2742cee6974c5a14fa75a5a6c869e03`의 Core·Web·WASM·Preflight·M0 CI 통과 후 main `0308c8b83c9d3c797b61c1aa084230d8efdda830` 병합 완료.
- **후속 AL-1 미완 조건**: Qwen 등 하나의 주민 전략 목표에서도 동일한 직접 실패 경험을 이어받는 실행 복구, 실제 새 게임에서 *경험 전/후 차이*의 비교, 단일 Goal→Core 결과→경험→인과적 후속 결정 증거. 고정 2개 시드의 연속성과 완전한 개인 학습을 혼용 금지.


## 2026-10-26 CURRENT — 최우선순위 재집중 및 상태 정정

- 현재 실행 정책은 [자율 인공생명 마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) 상단의 **2026-10-26 우선순위 개정**이다. G1 자율인공생명체의 실제 문제 발견→계획→행동→재계획→학습을 단일 최우선 목표로 삼는다. 기존 병렬 트랙 기록은 역사이며 신규 side lane 착수 근거로 사용하지 않는다.
- 최신 확인된 main **`e2fd93e904a1220594b93ade8b66ac31480ad715`**에서 M0 실감사 #969/#970의 병합을 확인했다. 이전 #960/#961도 main에 포함되어 있다. 전체 문명/자율 인공생명 개발 완성과 구분한다.
- **#969 [M0-04](https://github.com/sjLim91/lifelens-ue/pull/969)**·**#970 [M0-03](https://github.com/sjLim91/lifelens-ue/pull/970)**은 정확한 head의 실제 두 시드×100/365/1000일 Core 계측·통합 보고서 및 필수 CI PASS 후 main 병합 완료다. #967/#968은 여전히 열린 PR이며 M0 완료 수에 포함하지 않는다.
- **완료 6/86·진행 20/86·미완/미검증 60/86**(현재 장부 기준). **M0 5/5 완료**는 실증·감사 기준의 종료이며, 14종 Core 실제 실행을 모두 구현했다는 뜻이 아니다. AL-1~4 납품 계획의 분모·인수 조건을 축소하지 않는다.
- 다음 보고부터 새로 가능해진 실제 행동, source SHA/seed/주민별 실행 근거, 남은 단절, 다음 한 작업을 먼저 적는다. PR 수·승인 수·기억 수와 제품 자율성 완성을 구분한다.


> 기준: 2026-10-26 KST. 원본 [자율 인공생명 마스터플랜](AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md) · 실제 메인/PR/Actions 우선.
>
> 이 표는 **완료 시 반드시 수정하는 단위별 진행 장부**다. 저장만 했거나 PR/테스트가 실행 중인 단위를 완료로 올리지 않는다.
>
> **2026-10-20 검증:** [15개 진행단위별 완료 판정 감사](AUTONOMOUS_ARTIFICIAL_LIFE_15_UNIT_COMPLETION_AUDIT_2026-10-20.md). PR #852의 Core 159/159·365일 CI 통과 및 main 반영 후에도 각 단위 전체 인수 조건은 별도로 판정한다.

## 완료/갱신 계약

1. **✅ 완료**는 해당 개발단위의 **전체 완료 판정이 충족**되고 필요한 구현이 **main에 병합**, 해당 정확한 PR head의 모든 필수 CI가 성공한 때만 선언한다. 해당 열을 `[x]`로 변경하고 PR/merge SHA/CI 링크를 적는다.
2. **🔎 병합 검토**는 exact-head 검증은 모두 통과했으나 PR이 열려 있거나 통합 재검증이 필요한 상태다. 완료가 아니다.
3. **🚧 진행**은 구현·감사·시스템 검증의 일부가 시작됐으나 완료 판정이 아직 성립하지 않은 상태다. **⬜ 미완**은 별도 완료 증거가 없는 상태다. `⚠️ 차단`은 실제 장애 원인과 다음 조치를 기재한다.
4. 새 PR을 만들면 해당 단위를 **🚧 진행**, CI를 통과하고 병합 대기면 **🔎 병합 검토**, main+검증 완료면 **✅ 완료**로 변경한다. 이 규칙을 모든 작업 브랜치에서 적용하고, tracker 단독 PR에는 전혀 무관한 제품 코드/설계 규칙을 섞지 않는다.
5. 완료 수는 **이 마스터플랜의 전체 판정 기준**이다. 기존 부분 기능 존재·문서 작성·단순 CI 성공을 전체 제품 진척률로 과장하지 않는다. 
6. 서로 다른 PR에 의해 tracker 변경 충돌이 나면 코드 본체의 완료 근거를 먼저 확인하고 **최신 main 장부에만 순차적으로 합친다**. 브랜치마다 자기 기록을 무조건 덮어쓰지 않는다.

## 2026-10-23 병렬 통합 체크포인트

- 실 main 기준 #916, #913, #917, #919, #920 **5개 PR 병합**. 제품 Core 3건·읽기 전용 감사 2건이며, 각 PR의 exact-head 성공과 해당 부분 기능의 개선을 구분한다.
- 검증 대상 main: `44bfa1fc0b2f0fff61b9560f4c45cb370b100cf3`; 병합 후 전체 Core/WASM/Web/배포 게이트는 별도 workflow에서 실행된다. 이 기록은 병합 후 모든 게이트가 PASS였다는 뜻이 아니다.
- 전체 완료 **4/86 그대로 유지**. 나머지 다섯 개발단위는 통합 acceptance criteria가 충족되지 않아 계속 🚧 진행이다.
- #804/#805는 기존 main과 충돌/구식 draft 이력이 있으므로 이 다섯 개 병합 결과와 혼합하여 완료하지 않는다.

## 2026-10-23 추가 병렬 개발 체크포인트 — 자율 AI·지각·오프라인

- 실제 main 기준 #924 (M9-02), #926 (M1-07), #922 (M1-01), #925 (M2-09) **네 PR 병합**. 최신 확인 제품 main: `1f871b36d8a143afffe1df760a40deb2530c8c68`.
- #923 (M2-08)은 본 기록 시점 Preflight/WASM/Web PASS, Core CTest·결정론 이후 3×365일 장기 감사 중이므로 **병합 및 완료 아님**. 뒤에 상태가 달라지면 실제 GitHub Actions와 병합 SHA를 기준으로 추가 갱신한다.
- **전체 완료 수는 4/86 유지.** 새 구현은 5개 단위의 부분 개선이고 M1-01/M1-07/M2-08/M2-09/M9-02의 전체 계약을 모두 충족한 것이 아니다.
- #804/#805 기존 오래된 충돌 PR은 이 병합 기록에 섞지 않는다. main 변경 후 통합 CI/제품 게시 상태는 개별 필수 게이트의 실제 결과를 확인해야 한다.

## 2026-10-23 병렬 개발 추가 체크포인트 — 실제 검증 상태

- #923 [Core M2-08](https://github.com/sjLim91/lifelens-ue/pull/923) 최종 365일 Core CI PASS→main `10bb1a44` 병합.
- #929 [무료 로컬 AI 큐 최신화](https://github.com/sjLim91/lifelens-ue/pull/929) Cognitive Agent/Web/Preflight PASS→main `df4a1c87` 병합.
- #930 [오프라인/날짜 건너뛰기 Core 시간 오버플로 방지](https://github.com/sjLim91/lifelens-ue/pull/930) Preflight/Web PASS→main `db7e1245` 병합.
- #931 [Web 개인 실패 기억 검증](https://github.com/sjLim91/lifelens-ue/pull/931) exact-head CI PASS→main `6cc236ed` 병합. #928 채집 실패 출처 Core 감사만 장기 CI 진행 중·미병합이다. 이들은 각 전체 단위 완료로 계산하지 않는다.
- **완료 4/86 불변. 진행 22/86, 미완 60/86.** M1-07은 실구현/테스트 중이므로 ⬜ → 🚧로 바로잡되, 전체 인수 조건은 아직 충족되지 않았다.
- 이번 회차의 기능들은 하나의 주민 AI·단일 Core 행동 진실·무료/로컬 우선 계약을 유지한다. WebGPU 모델이 실제 오프라인 백그라운드에서 연산한다는 주장은 하지 않는다.

## 2026-10-26 통합 체크포인트 — M2-09 검증 병합

- [PR #928](https://github.com/sjLim91/lifelens-ue/pull/928): 인증되지 않은 채집 실패 기억·타 주민 복제 기록으로 재계획이 오염되지 않게 Core 실제 결과 인덱스 검증 통합, 회귀 테스트 추가.
- 정확한 head `500b28e2f7be0ac55e267fc11754421a309bb9fc`에서 [Core 163/163·3시드 365일 감사](https://github.com/sjLim91/lifelens-ue/actions/runs/39924470743), [WASM](https://github.com/sjLim91/lifelens-ue/actions/runs/39924471026), [Preflight](https://github.com/sjLim91/lifelens-ue/actions/runs/39924470645), [Web Checks](https://github.com/sjLim91/lifelens-ue/actions/runs/39924470954) 모두 성공 후 `main`에 squash 병합 `217fde939424d996b215be9277b5f71b239e01ed`.
- **마스터플랜 완료 4/86·진행 22/86·미완 60/86 유지.** M2-09 전체 다단계 재계획 및 오프라인 실행은 미완. 병합 후 새 main의 종합 배포/기기 검증은 따로 확인해야 한다.
- #804/#805는 기존 충돌 PR이므로 검증 통합과 분리하여 보류한다.

## 2026-10-26 병렬 개발 후속 — 실제 병합 및 검증 상태

- **M1-07 [#935](https://github.com/sjLim91/lifelens-ue/pull/935)**: 과거 Core minute 요청이 이미 실행 중인 최신 주민 추론을 무효화하지 못하도록 인지 스케줄러 수정. 비정상/소수/overflow 시각 거부 및 테스트 추가. exact-head [Web Cognitive Agent](https://github.com/sjLim91/lifelens-ue/actions/runs/40254190455), [Web Checks](https://github.com/sjLim91/lifelens-ue/actions/runs/40254190372), [Preflight](https://github.com/sjLim91/lifelens-ue/actions/runs/40254190385) PASS → main `acc92afb516f6e38a0c40aa1542f2dedaead4e4d` 병합.
- **M0-03 [#936](https://github.com/sjLim91/lifelens-ue/pull/936)**: 실제 Core 교역 귀환 계수 검증/보고. accepted proposal이나 pending action과 별도로 표시하며 과거 데이터의 근거 부재를 명시. [Preflight PASS](https://github.com/sjLim91/lifelens-ue/actions/runs/40254628955) → main `09387b6b54d9f108536fecb623f559361a316ae5` 병합. 인과관계/14개 intent terminal 완결을 증명하지 않음.
- **M2-09 [#934](https://github.com/sjLim91/lifelens-ue/pull/934)**: 반복 Gather 실패 판단의 Core 기록 문장·행동자·시간 검증 및 조작 성공/실패 테스트를 별도 브랜치에서 작성. Preflight/WASM/Web Checks PASS, [Core 365일 장기 검증](https://github.com/sjLim91/lifelens-ue/actions/runs/40254187189) 진행 중. **Core 완료 전 병합하지 않음**.
- 여전히 **완료 4/86·진행 22/86·미완/미검증 60/86**. 각 부분 개선은 전체 M0-03, M1-07, M2-09 인수 조건을 충족하지 않는다.

## 2026-10-26 병렬 개발 체크포인트 — 자원별 인지 및 Core 실행 토큰

- **M2-09 [#934](https://github.com/sjLim91/lifelens-ue/pull/934)**: 직접 경험의 진위/기록 문구/행동자 검증 강화. [Core](https://github.com/sjLim91/lifelens-ue/actions/runs/40254187189) 365일·WASM/Web/Preflight exact-head 통과→main `c561af561a65f8138043a37a9a0adf94c17d20a1` 병합.
- **M0-03 [#940](https://github.com/sjLim91/lifelens-ue/pull/940)**: Core pending 실행 토큰의 실제 생성·의도시간일치·교체·미분류 종료를 accepted intent와 분리한 감사 통계. [Preflight](https://github.com/sjLim91/lifelens-ue/actions/runs/40258699570) PASS→main `8747b81b6334bdb8e4ee42ce5fab4526b6339fd1` 병합. 성공률 또는 인과 확정 아님.
- **M3-03 [#939](https://github.com/sjLim91/lifelens-ue/pull/939)**: Web 주민의 고갈·제거 기억을 채집 자원 노드별로 유지. A 고갈→B 성공이 A 복구로 잘못 해석되지 않도록 수정. [Web Cognitive Agent](https://github.com/sjLim91/lifelens-ue/actions/runs/40258499998)·[Web Checks](https://github.com/sjLim91/lifelens-ue/actions/runs/40258499997)·[Preflight](https://github.com/sjLim91/lifelens-ue/actions/runs/40258499996) PASS→main `9ed73d3092230065e9e445c4b0d3fcce153c8569` 병합.
- **M2-09 [#938](https://github.com/sjLim91/lifelens-ue/pull/938)**: 실제 Core 채집 고갈·복구 가설을 자원별로 관리하도록 코드·단위 테스트 추가. [Core 365일](https://github.com/sjLim91/lifelens-ue/actions/runs/40258496536) CI 진행 중; WASM/Web/Preflight 통과. 본 체크포인트 기준 미병합. CI 결과 확인 전 완료로 계산하지 않음.
- **마스터플랜 단위 집계 유지: 완료 4/86, 진행 22/86, 미완·미검증 60/86.** 현재 병합은 부분 기능 개선이며 단일 주민 AI의 모든 목표·계획·실행 연결이 완결되었다는 뜻이 아님.

## 2026-10-26 병렬 개발 후속 — 채집 위치 독립성과 Core 사실 판정

- **M2-09 [#938](https://github.com/sjLim91/lifelens-ue/pull/938)**: 주민이 동일 재료의 다른 지점에서 채집 성공했더라도 실제 고갈된 원래 자원 지점은 별도로 실패로 기억하도록 Core 인덱스 검사 통합. 검증 head `c52db684cfa6d15c7d8a09cf1d3ddd3de0f7ad03`에서 [Core 365일 감사](https://github.com/sjLim91/lifelens-ue/actions/runs/40258496536), [WASM](https://github.com/sjLim91/lifelens-ue/actions/runs/40258496529), [Web Checks](https://github.com/sjLim91/lifelens-ue/actions/runs/40258496534), [Preflight](https://github.com/sjLim91/lifelens-ue/actions/runs/40258496525) 모두 PASS. main `0bf1284f649a0ef2551c2b7ba2cb03eee8d8f190` 병합. 여전히 M2-09 전체 다단계 재계획은 미완.
- **M0-03 [#943](https://github.com/sjLim91/lifelens-ue/pull/943)**: 14개 정식 AI 의도의 목록 존재와 실제 1개 이상 주민 선택을 구분, 0회 선택 의도 명시. exact-head [Preflight](https://github.com/sjLim91/lifelens-ue/actions/runs/40259515668) PASS 후 main `cd4a6eff2e37ad5449649e8e309621f962ccf9cf` 병합. **선택은 실행 완료가 아니다**.
- **M3-03 [#942](https://github.com/sjLim91/lifelens-ue/pull/942)**: Web에서 Core 교육·돌봄·교역 경험을 행동·상대·결과 코드·토큰·등록 교역 사실 문구까지 검증하도록 구현/회귀 테스트 추가. 이 기록 시점 검증 중이며 **아직 main 병합/완료로 주장하지 않음**.
- 86개 계획 단위 전체 인수 조건 중 새로 충족된 단위 없음: **완료 4/86·진행 22/86·미완 60/86 그대로 유지**.

## 2026-10-26 병렬 개발 체크포인트 — 주민 실제 재계획과 로컬 추론 순서

- **M1-07 [#947](https://github.com/sjLim91/lifelens-ue/pull/947)**: 최신 주민 Core minute의 추론이 옛 요청보다 먼저 종료되더라도, 옛 요청이 남은 동안 관측 시각 워터마크가 지워져 구 버전 추론이 다시 승인되지 않게 개선. [Web Cognitive Agent](https://github.com/sjLim91/lifelens-ue/actions/runs/40267605059), [Web Checks](https://github.com/sjLim91/lifelens-ue/actions/runs/40267605148), [Preflight](https://github.com/sjLim91/lifelens-ue/actions/runs/40267605113) exact-head 성공 후 main `8d44cb1764691f9cde3575f36881ac541ad6e967` 병합.
- **M2-09 [#945](https://github.com/sjLim91/lifelens-ue/pull/945)**: 타인 기억·위조된 실패/성공으로 기존 개인 목표가 소비되는 행동 경로를 Core 직접 사실 확인으로 차단하고 native 회귀 추가. Preflight/WASM/Web Checks PASS, [Core 장기 검증](https://github.com/sjLim91/lifelens-ue/actions/runs/40266819262) 중. **아직 미병합**.
- **M2-09 [#946](https://github.com/sjLim91/lifelens-ue/pull/946)**: 도구 제작 및 새 기술 실험에 필요한 자원 A 채집이 실패했을 때 동일 재료의 살아 있는 B 자원 지점을 물리 Core 결정으로 다시 탐색하도록 수정. Preflight/WASM/Web Checks PASS, [Core 장기 검증](https://github.com/sjLim91/lifelens-ue/actions/runs/40266822770) 중. **아직 미병합**.
- **M3-03 [#942](https://github.com/sjLim91/lifelens-ue/pull/942)**: Web의 교육/돌봄/교역 Core 실제 결과 검증 PR은 exact-head 3 CI 통과했지만 병합 도구 안전 검사 차단으로 열린 상태. **미병합**.
- 이 병렬 후속들은 단위의 *부분 구현/검증*이며 전체 마스터플랜 완료 4/86·진행 22/86·미완 60/86 집계를 조기 변경하지 않는다.

## 2026-10-26 10개 병렬 실개발 체크포인트

- 10개 독립 기능/검증 트랙 PR **#949~#958** 실행. 각 브랜치에 실제 코드 및 회귀 테스트를 추가하고 별도 GitHub Actions exact-head 검증을 시작했다.
- **#950** Native Core minute / local resource id range, **#951** 로컬 무료 모델 이름 유효성, **#952** 폐기된 WebGPU 늦은 결과 차단, **#953** 1일/미래 시각 직접 경험 감사, **#954** 오프라인 Core snapshot Base64 정규화, **#955** 14개 전략 의도 외 위조 이름 감사 차단은 exact-head 필수 CI PASS 후 **main 병합 완료**.
- **#949** 인지 스케줄러 인원·시간량 safe integer 제한: Preflight/Web Checks PASS; [Web Cognitive Agent](https://github.com/sjLim91/lifelens-ue/actions/runs/40270538143) 진행 중.
- **#956** 주민의 원천 ID를 정규화된 UInt64만으로 판단하는 Core 계획 재실행 차단, **#957** Core 사회 목표 토큰 중복 학습 방지, **#958** Core 교역/교육/육아 완료 토큰 및 현장 교역 사실 중복 방지: Preflight/WASM/Web Checks PASS; [Core #956](https://github.com/sjLim91/lifelens-ue/actions/runs/40270565045), [Core #957](https://github.com/sjLim91/lifelens-ue/actions/runs/40270569606), [Core #958](https://github.com/sjLim91/lifelens-ue/actions/runs/40270573538) 장기 감사 진행 중. **미병합**.
- **#942**는 이전에 CI를 모두 통과했으나 안전 검사를 통한 병합 차단 이후 열려 있는 별도 PR로 유지. 자동으로 병합되었다고 주장하지 않는다.
- 위 PR들은 마스터플랜 단위별 **부분 개선**이며, 전체 인수 완료 수 **4/86 완료 · 22/86 진행 · 60/86 미완/미검증** 유지. 병합 완료는 *해당 PR 변경*에만 적용하며 주민의 GPT 수준 자율 지능이나 전체 GoalSpec 종단 실행이 완성된 것은 아니다.

## 2026-10-26 10트랙 후속 병렬 개발 — 실제 Core 경험과 자율 재계획 검증

- 이전 10트랙에서 장기 검증 중이던 **[#956](https://github.com/sjLim91/lifelens-ue/pull/956)** 정규 UInt64 자원 원천 검증, **[#957](https://github.com/sjLim91/lifelens-ue/pull/957)** 개인 사회목표 학습 토큰 중복 차단, **[#958](https://github.com/sjLim91/lifelens-ue/pull/958)** 교역·교육·돌봄 실제 결과 토큰/현장 거래 사실 중복 차단: exact-head Core 365일·WASM·Web·Preflight 검증 완료 후 모두 main에 병합.
- **[#963](https://github.com/sjLim91/lifelens-ue/pull/963)** 주민 사회·교역 행동의 Core 결과 코드·상대·정규 토큰 검증: 이전 오래된 **#942**의 변경을 최신 main 위로 안전하게 이식했고 Web Cognitive Agent·Web Checks·Preflight exact-head PASS→main `9594be31` 병합. 중복 #942는 종료.
- **[#964](https://github.com/sjLim91/lifelens-ue/pull/964)** 주민 관찰 일부 누락 시 짝지은 결과 비교 가능 여부를 실패로 표시: exact-head Web Cognitive Agent·Web Checks·Preflight PASS→main `33e862cd` 병합.
- **[#965](https://github.com/sjLim91/lifelens-ue/pull/965)** Core가 발행하지 않은 가짜 완료 이벤트 종류를 paired audit에서 차단: exact-head Preflight PASS→main `3f3b8f46` 병합.
- **[#960](https://github.com/sjLim91/lifelens-ue/pull/960)** 다른 주민과의 성공·실패 개인 선호를 Core 서술·정규 token까지 검증, **[#961](https://github.com/sjLim91/lifelens-ue/pull/961)** 타인 전언을 Core 직접 문명행동 기억으로 오염시키지 않도록 writer 강화: Native/Core 장기 검증 **진행 중·아직 미병합**. 최초 C++ 빌드 오류는 수정하여 새 head CI가 진행 중.
- **[#962](https://github.com/sjLim91/lifelens-ue/pull/962)** 구 요청이 이미 Core의 현재 시간에 비해 만료됐거나 미래인 경우 무료 GPU 추론 호출 전에 거부. 이전 **#949**의 인퍼런스 예산 안전 검증을 같은 최신 트랙에 포함했으며 #949의 개별 Cognitive CI는 취소됐으므로 그 변경은 #962 새 CI의 결과로만 병합 판단한다. Web Cognitive Agent·Web Checks·Preflight exact-head PASS→main `4eb1f142` 병합. 구 #949는 취소된 CI를 성공으로 간주하지 않고 통합 #962의 새 검증을 통과하여 중복 PR 종료.
- 이 시점의 마스터플랜 **완료 4/86·진행 22/86·미완/미검증 60/86**. 각 PR의 부분 버그 수정/안정성 개선은 GPT급 완전 자율 지능, 14종 Core 행동의 실제 전부 실행·학습, 생애주기 전체 완성 판정이 아니다.

## 2026-10-26 M0 메모리 감사 단위 완료

- **M0-04 [#969](https://github.com/sjLim91/lifelens-ue/pull/969)**: 두 시드의 100/365/1000일 실 Core 체크포인트와 6개 주민-출처·tag·UTF-8·중복·미래시각/스냅샷 교차검증 성공. [정확한 head 전용 CI](https://github.com/sjLim91/lifelens-ue/actions/runs/40287498305)·Preflight·Web PASS→main `59e6bf8a` 병합. [실측 근거 문서](audits/M0_CLOSEOUT_2026-10-26.md). 성장률의 원인과 개인 기록 계층화는 M1/M11 과제로 분리.
- **M0-03 [#970](https://github.com/sjLim91/lifelens-ue/pull/970)**: 14종 주민별 입력·거절 사유와 실제 Core outcome의 사실·미입증을 분리한 독립 두 시드×100/365/1000일 [6개 Core/통합 보고서 CI](https://github.com/sjLim91/lifelens-ue/actions/runs/40287506442), [Core 365일](https://github.com/sjLim91/lifelens-ue/actions/runs/40287506474)·WASM·Web·Preflight 전부 PASS→main `e2fd93e9` 병합. 감사 계약은 완료지만 실제 14종 물리 행동은 여전히 M2/M3 구현 항목이다.
- **M0 최종 5/5 완료**: 완료 **6/86**, 진행 **20/86**, 미완·미검증 **60/86**. [완료 근거와 단계별 Core 비교](audits/M0_CLOSEOUT_2026-10-26.md).


### 당시 병렬 작업 기록

- **병렬 트랙:** AI 실행·인지 감사(M0-03, M1-01, M2-01), 메모리/장기 감사(M0-04, M11-04), 야생/생태(M0-02, M6-01), 시간 지속성(M9-01/02)은 파일 소유 영역을 분리한다. 실제 기능 구현/테스트 착수 전에는 신규 병렬 트랙을 완료·진행으로 미리 올리지 않는다.

## 출하 변경 기록

| 날짜 | 단위 | 이전→현재 | 검증/조치 |
|---|---|---|---|
| 2026-10-20 | M0-04 | 🚧 진행 유지 | #853 실제 checkpoint 주민·기억 총합과 resident 개별 기록 불일치 실패 검증, Preflight PASS→main d66da8f5 |
| 2026-10-20 | M11-03 | ⬜ 미완→🚧 진행 | #852 실제 365일 시드 수면 포화 회귀로 main 차단. #854 주민별 기여 원인 분석 신규 PR CI 중, 허용 임계치 불변 |
| 2026-10-20 | M1-01 | 🚧 진행 유지 | #828 정확한 HEAD Core/Preflight/WASM/Web 및 야생/지구 감사 PASS, main 82c43e0f. #832 Core-bound perceived-resource DTO·fingerprint CI 진행 중; M1 전체 미완 |
| 2026-10-20 | M1-01 | 🚧 진행 유지 | #822 exact-head 4 CI PASS, main 0f30df41. 시간 인과 유입 차단 병합; 공간/시야 지각 전체 미완 |
| 2026-10-20 | M0-05 | 미완→🚧 진행 | #826 캐릭터 리소스 다운로드 일시 timeout/503만 제한 재시도, 404/hash/size는 fail-closed. 검증 진행 중 |
| 2026-10-20 | M0-03 | 🚧 진행 유지 | #836 validator·commit 거절 단계별 14 intent 입력 구분 exact-head 4 CI PASS→main b30d40d6; 전체 완료 아님 |
| 2026-10-20 | M1-03/M1-05 | 🚧 진행 유지 | #841 fixed HEAD 4ca19aad의 9개 CI PASS 후 main ca0b5a6a. 개인 근접 추론 기억·12개 제한·동일 스캔 중 중복 재발견 회귀 해결 |
| 2026-10-20 | M2-01/M2-03 | 🚧 진행 유지 | #844 fixed HEAD 33d6d51f 4 CI PASS, main 277b8c6a. 실제 Core 주변 신호 기반 개인 자원 호기심/물자 목표 후보. 실전 실행 여전히 별도 |
| 2026-10-20 | M0-04 | 🚧 진행 유지 | #850 독립 seed별 100/365/1000일 메모리·snapshot 실측 누락/범위 비교·오프라인 테스트 Preflight PASS 후 main 6495ad56. 실제 seed 장기 측정 원인 해석 미완 |
| 2026-10-20 | M1-01 | 🚧 진행 유지 | #849 동일 Core node ID로 관측 거리/관측자 위치 위조 시 goal evidence 거절, 4 CI PASS→main 01c1e12b. LOS·청각 종단 구현 미완 |
| 2026-10-20 | M2-05/M2-06 | ⬜ 미완→🚧 진행 | #846 (선행 #844) 실제 감지 자원 목표를 현재 Core 재료 노드 Gather 후보로 형상화·차단 회귀 CI 준비; 이동/집행 성공이나 전체 primitive 조합 완료 아님 |
| 2026-10-20 | M2-07 | 🚧 진행 유지 | #838 exact-head CI 4개 PASS 후 main d40e1521에 Core 감지 컨텍스트/목표 계획 검증 호환 패치 병합. GoalSpec 실행 루프 미완 |
| 2026-10-20 | M1-03 | 🚧 진행 유지 | #841 Core 157개 중 메모리 크기 순환 테스트 1개 실패 원인 진단, 스캔 안 재발견 중복 제거 커밋 4ca19aad 재검증 진행 |
| 2026-10-20 | M2-01/M2-03 | ⬜ 미완→🚧 진행 | #844 자기 Core 근접 센서로만 물자/호기심 목표 후보 발생, Core 자원 ledger 실존/고갈 검증과 단위테스트 CI 진행. 전체 실제 행동 루프 미완 |
| 2026-10-20 | M2-07 | 🚧 진행 유지 | #835 주민 firsthand 자기 감정 경험을 실제 단일 Core 사회 행동 선택에 적용 exact-head 4 CI PASS→main cc4df1b9; 전체 완료 아님 |
| 2026-10-20 | M1-03 | ⬜ 미완→🚧 진행 | #841 감지 근접 자원을 '직접 목격'으로 오판하지 않게 Inferred provenance·시각·좌표를 저장; CI 중 |
| 2026-10-20 | M1-05 | ⬜ 미완→🚧 진행 | #828/#832 Core 위치 검증 센서 main, #841 개인 자원 경험 장소 메모리 CI 중. 위험·사람·도구 맵 미완 |
| 2026-10-20 | M0-04 | 🚧 진행 유지 | #839 실제 오프라인 메모리 100/365/1000일 집계 분석 기능 단위테스트/Preflight/Web PASS→main 1f3d560d. 다중 seed 실측 미완 |
| 2026-10-20 | M1-01 | 🚧 진행 유지 | #832 exact-head CI 전부 PASS→main 9a9883e3. LOS·청각·온전한 개인 지각 계약 미완 |
| 2026-10-20 | M0-04 | 🚧 진행 유지 | #839 오프라인 실제 100/365/1000일 개인 기억·스냅샷 증가율 대조 툴/회귀 검증 중; 없는 날짜를 완료 표시하지 않음 |
| 2026-10-20 | M2-07 | 🚧 진행 유지 | #838 주민 지각 센서를 가진 인지 요청의 합법적 read-only Core 목표 후보 거절 회귀 수정 CI 진행; 실제 집행 권한은 Core 별도 |
| 2026-10-20 | M2-07 | 🚧 진행 유지 | #835 실전 Core unified social action choice까지 firsthand actor/partner-specific outcome feedback 반영, exact-head CI 진행 |
| 2026-10-20 | M0-03 | 🚧 진행 유지 | #836 Core validator 거절과 validator 통과 후 commit 거절 분리, 14개 intent 카탈로그 전수 검사 CI 진행 |
| 2026-10-20 | M2-07 | 🚧 진행 유지 | #830 exact-head Core 장기 검증 포함 4 CI PASS→main d8c09fd2. Core personal mood outcome 기반 read-only 계획 순위 조정 검증; 전체 목표 실행/계획 동작 미완 |
| 2026-10-20 | M2-07 | ⬜ 미완→🚧 진행 | [#830](https://github.com/sjLim91/lifelens-ue/pull/830) 직접 경험에 따른 사회적 계획 경쟁 순위 수정·CI 검증 중. 범용 효율/시간/이동·실제 실행은 미완 |
| 2026-10-20 | M0-03 | 🚧 진행 유지 | #824 14개 의도 입력 범위 감사 exact-head 4 CI PASS (Web 네트워크 timeout job 재실행 성공), main eac1f47a. 전체 100/365/1000일 근거는 별도 |
| 2026-10-20 | M0-05 | 🚧 진행 유지 | #826 pinned 리소스 다운로드 일시적 네트워크 실패 retry, hash/size fail closed: Web/Preflight CI PASS, main 8e2aac8b |
| 2026-10-20 | M1-01 | 🚧 진행 유지 | #828 bounded Core 직접 위치 기반 근접 자원 감지, 개발/CI 검증 중. 뷰/모델 합류·line-of-sight 미완 |
| 2026-10-20 | M0-03 | 🚧 진행 유지 | #820 exact-head 4 CI PASS→main 04a9a477. 후속 #824 전체 14개 전략 순회 감사 CI 검증 중; 단위 전체 완료 아님 |
| 2026-10-20 | M0-04 | 🚧 진행 유지 | #819 exact-head 4 CI PASS→main ac1f3b1a. 장기 100/365/1000일 시드별 분석 전까지 미완 |
| 2026-10-20 | M1-01 | 미완→🚧 진행 | [#822](https://github.com/sjLim91/lifelens-ue/pull/822) 시각 인과 경계 회귀 구현/CI 검증 중. 공간/지각 모델 미완 |
| 2026-10-20 | M0-02 | 🔎 병합 검토→✅ 완료 | #814 HEAD 81fa7aca CI 9개 PASS, Draft 해제·main 22ccf7a1 |
| 2026-10-20 | M6-01 | 미완→✅ 완료 | 같은 #814: 초식 실제 먹이 소모/사냥/현장 식사; 가죽·뼈·육류 보관은 M6-05 후속 |
| 2026-10-20 | M0-03 | 🚧 진행 유지 | AI 승인→실제 Core 결과 read-only evidence [#820](https://github.com/sjLim91/lifelens-ue/pull/820) 검증 중 |
| 2026-10-20 | M0-04 | 🚧 진행 유지 | 행동 기억 출처/byte별 성장 [#819](https://github.com/sjLim91/lifelens-ue/pull/819) 검증 중 |
| 2026-10-20 | M0-01 | 검증 중→✅ 완료 | #816 Core+WASM+Web+인지+Preflight 전체 통과, main e6061967 |
| 2026-10-20 | M0-02 | 진행→🔎 병합 검토 | #814 기존 정확한 head의 9개 CI 통과, Draft/후속 main 통합 검토 필요 |
| 2026-10-20 | M0-03 | 미완→🚧 진행 | #790 기존 통합 AI 실행 공백 감사 이슈, 14개 intent 측정으로 확장 예정 |
| 2026-10-20 | M0-04 | 미완→🚧 진행 | #669 Memory/Snapshot 증식 원인 추적 이슈 |

**설계 권한 유지:** 기존 물리·사회·생애 설계 규칙 변경은 자동 완료 또는 묵시 승인 대상으로 보지 않는다. 저장 규칙/호환, 무료 사용 및 무가공 Core truth를 유지한다.

