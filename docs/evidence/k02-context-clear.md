# K02 · 행동 토큰 해제 경로 대조

[2026-12-27 기준 Core](https://github.com/sjLim91/lifelens-ue/tree/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore) · [승인 범위](../rearchitecture/LifeLens_rearchitecture_2026-12-10_final_review.md#L674) · [이전 조사](https://github.com/sjLim91/lifelens-ue/issues/1179#issuecomment-8055215177)

## 재현

저장소 루트에서 Linux, GCC/gcov 14.2, CMake 3.31, Make, Python 3.12로 실행한다. [검사 도구](../../Tools/audit_context_clear.py)는 매번 새 임시 디렉터리에서 공식 CMake 대상 `lifelens_core`를 빌드한다. GCC의 최적화 전 GIMPLE 형식과 위치 표기에 의존한다.

```sh
python3 Tools/audit_context_clear.py
python3 Tools/audit_context_clear.py --exercise > k02.json
python3 -m unittest Tools.tests.test_audit_context_clear
```

## 판정 범위

정식 네이티브 라이브러리의 10개 번역 단위에서 컴파일된 `lifelens::PendingContextAction::clear` 호출은 50곳이다. 같은 이름의 다른 타입은 제외한다. 아래 위임 6곳은 두 지역 함수로 들어가는 호출부이며 해제 건수에 더하지 않는다. 활성 여부나 결과와 무관하게 실행될 수 있는 초기화도 포함한다. 위치는 Core 기준 파일·행·열이다.

- [clear 정의](../../Source/LifeLensCore/include/lifelens/ContextAction.h#L57)는 토큰과 그 안의 연결만 초기화한다. 이동 열은 해당 분기의 `clearNavigation`을 직접 대조한 결과다. ‘없음’은 이 지점에서 직접 해제하지 않는다는 뜻이다. 호출자의 후속 동작이나 실제 경로 잔존은 별도 확인한다.
- [외부 완료](../../Source/LifeLensCore/src/ContextActionRuntime.cpp#L146)와 [일반 step](../../Source/LifeLensCore/src/Simulation.cpp#L6072)은 [미결 단계 대조](../../Source/LifeLensCore/src/CognitiveCausalJournal.cpp#L109)를 호출한다. 실행 근거 없이 사라진 미결 토큰은 취소로 닫힐 수 있다. 해제 자체로 학습·성공·실패를 판정하지 않는다.
- 직접 호출 위치·종류와 검토한 원본 해시를 비교한다. 호출을 옮기거나 같은 줄의 조건을 고쳤을 때 재검토한다. 컴파일된 직접 호출 밖의 대입·전체 런타임 교체·간접 호출·다른 빌드 설정은 이 검사의 범위 밖이다. 모든 Core 쓰기 권위에 관한 판정은 [통합 장부](../AUTONOMOUS_ARTIFICIAL_LIFE_PROGRESS.md)에 남긴다.

## 검증 결과

- 일반 빌드의 결정론·인지·생산·완료·돌봄·저장·공사·교육·사냥 시험 9/9와 도구 회귀 6/6 통과. 계측 빌드에서는 동행·사망·재채집·교역·생존 중단·채집 평가를 더해 15/15 통과했다. 두 빌드의 해제 50곳과 지역 함수 호출 6곳이 일치했다.
- 직접 해제의 이동 처리 분류는 같은 분기 해제 24곳, 조건부 3곳, 직접 해제 없음 23곳이다. gcov에서 직접 해제 행 **23/50**, 지역 함수 호출 행 **6/6**에 실행 기록이 있었다. 한 줄에 여러 조건이 있으면 행 실행만으로 호출이나 모든 결과를 입증할 수 없다.
- 실행 기록이 없는 직접 해제 행은 ContextActionRuntime.cpp 205, 274, 280, 319, 399, 422, 458, 715, 749, 775, 858, 884, 905, 921, 994, 1148, 1155, 1205 · ResidentProductionPlan.cpp 106 · Simulation.cpp 1263, 1282, 1361, 1434, 1457, 5902, 5958, 5978. 지역 함수 호출 6개 행 모두 관측했다. 미관측을 통과나 도달 불가로 판정하지 않는다.
- `--exercise` JSON에 빌드 객체, 실행 시험 이름, 위치별 `gcov_line_count`가 들어 있다. 계측 없이 실행하면 횟수는 `null`이다. 이번 계측 JSON SHA-256은 `cd03ff1b1b0e4143bf42ea246695d7eae84a264f5a1db3a4f142b068e02bbd7b`이다.

## 이동 권위와 충돌 대조

- [경합 돌봄](../../Source/LifeLensCore/tests/test_context_action_competing_parenting.cpp#L508)과 [동행 중 추가 요청](../../Source/LifeLensCore/tests/test_context_action_competing_parenting.cpp#L623)은 취소 토큰·이동 목표·급이 결과를 확인한다. [수업과 동행 경합](../../Source/LifeLensCore/tests/test_knowledge_teaching_budget.cpp#L248)은 같은 좌표의 다른 반경을 구별한다. [만료 공사](../../Source/LifeLensCore/tests/test_civilization_spatial_targets.cpp#L268)는 다른 목표·반경·비상 계획을 보존한다.
- [일반 이동 완료](../../Source/LifeLensCore/src/Simulation.cpp#L1817)는 완료 반환값이 참이면 호출자가 이동을 정리한다. [만료된 자원 이동](../../Source/LifeLensCore/src/Simulation.cpp#L1479)은 정산 호출 후 이동을 정리하지만 [독립 경로가 있는 만료 공사](../../Source/LifeLensCore/src/Simulation.cpp#L1467)는 정산만 호출한다. 따라서 같은 194행 해제라도 호출별 결과가 다르다.
- [아동의 생애 경계](../../Source/LifeLensCore/tests/test_dependent_escort_continuation.cpp#L330)는 인수 전 취소와 인수 후 귀환을 구분한다. [돌봄 효과 전 위생 검사](../../Source/LifeLensCore/src/ContextActionRuntime.cpp#L1007)는 종류·위치·활성을 먼저 확인한다. 1148·1155행은 효과 적용 뒤 방어 분기로, 이 위치의 존재만으로 실제 부분 정산 결함이 발생했다고 판단할 수 없다.

## 검토한 위치

| 위치 | 호출 | 이동 | 조건과 쓰기 주체 | 인지·결과 및 경계 |
| --- | --- | --- | --- | --- |
| src/ContextActionRuntime.cpp:180:35 | clear | 조건부 | [행 30회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/ContextActionRuntime.cpp#L180) · 공용 취소. 같은 목표와 지정 시 반경까지 일치하고 계획·동행·채집 탐색·교역이 없어야 이동 해제. 토큰은 항상 해제 | 호출한 네 분기의 판정을 따름 |
| src/ContextActionRuntime.cpp:193:31 | cancelOwnedContext | 위임 | [행 12회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/ContextActionRuntime.cpp#L193) · 정규 수업 기한 경과, 본인 반경 1 | Expired 후 180 |
| src/ContextActionRuntime.cpp:194:27 | clear | 없음 | [행 162회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/ContextActionRuntime.cpp#L194) · 일반 기한 경과. 만료 공사의 독립 경로도 여기서 보존 | Expired, 채집은 만료 보고 |
| src/ContextActionRuntime.cpp:205:26 | clear | 해제 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/ContextActionRuntime.cpp#L205) · 사냥 대상 ID 중의성 | Cancelled, ambiguous-hunt-target |
| src/ContextActionRuntime.cpp:242:35 | cancelOwnedContext | 위임 | [행 3회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/ContextActionRuntime.cpp#L242) · 다른 보호자가 같은 아동 동행, 본인 요청 거부 | 180, 직접 정산 없음 |
| src/ContextActionRuntime.cpp:259:22 | clear | 해제 | [행 1회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/ContextActionRuntime.cpp#L259) · 위생 지원 귀환 도착, 양쪽 위치와 동행 상태 반영 | 귀환 true, 돌봄 추가 지급 없음 |
| src/ContextActionRuntime.cpp:274:30 | clear | 없음 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/ContextActionRuntime.cpp#L274) · 사교 대상이 없거나 사망 또는 자기 자신 | 거절, 직접 정산 없음 |
| src/ContextActionRuntime.cpp:280:30 | clear | 없음 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/ContextActionRuntime.cpp#L280) · 사교 대상 런타임 없음 | 거절, 직접 정산 없음 |
| src/ContextActionRuntime.cpp:319:30 | clear | 없음 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/ContextActionRuntime.cpp#L319) · 사교 실행 거절 | Failed, 실제 시도 |
| src/ContextActionRuntime.cpp:399:30 | clear | 없음 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/ContextActionRuntime.cpp#L399) · 채집 목표 수량 기충족 | already-satisfied 보고 |
| src/ContextActionRuntime.cpp:422:30 | clear | 없음 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/ContextActionRuntime.cpp#L422) · 위생 구역 지정 실험의 대상 무효 | 실행 전 거절 |
| src/ContextActionRuntime.cpp:430:34 | clear | 없음 | [행 2회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/ContextActionRuntime.cpp#L430) · 구덩이 굴착·제작 현장 검증 실패 | 실행 전 거절 |
| src/ContextActionRuntime.cpp:447:34 | clear | 해제 | [행 10회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/ContextActionRuntime.cpp#L447) · 이동 중 다른 주민이 이미 개방한 탐색 구역 | Cancelled, 발견·실패 중복 없음 |
| src/ContextActionRuntime.cpp:458:34 | clear | 없음 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/ContextActionRuntime.cpp#L458) · 지정 위생 구역 제작 대상 무효 | 실행 전 거절 |
| src/ContextActionRuntime.cpp:503:30 | clear | 해제 | [행 49회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/ContextActionRuntime.cpp#L503) · 문명 실행 불가, 이후 채집 목표 회복 시도 | Failed 및 실패 보고, 재발행과 분리 |
| src/ContextActionRuntime.cpp:715:34 | clear | 없음 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/ContextActionRuntime.cpp#L715) · 여정 없는 교역 상대 부재·사망·본인 | TradeExchangeRejected |
| src/ContextActionRuntime.cpp:749:34 | clear | 없음 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/ContextActionRuntime.cpp#L749) · 여정 없는 교역의 합의 조건 무효 | TradeExchangeRejected |
| src/ContextActionRuntime.cpp:775:34 | clear | 없음 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/ContextActionRuntime.cpp#L775) · 여정 없는 교역의 교환 실행 실패 | TradeExchangeRejected |
| src/ContextActionRuntime.cpp:858:30 | clear | 없음 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/ContextActionRuntime.cpp#L858) · 학습자 부재·사망·본인 | TeachingRejected |
| src/ContextActionRuntime.cpp:884:30 | clear | 없음 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/ContextActionRuntime.cpp#L884) · 실물 설계 시범 또는 기록 전달 처리 | TeachingAdvanced 또는 TeachingRejected |
| src/ContextActionRuntime.cpp:892:35 | cancelOwnedContext | 위임 | [행 6회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/ContextActionRuntime.cpp#L892) · 수업 발행 뒤 학습자가 아동을 동행, 본인 반경 1 | Cancelled 후 180 |
| src/ContextActionRuntime.cpp:905:30 | clear | 없음 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/ContextActionRuntime.cpp#L905) · 기술·교사 자격·학습자 수준·전수할 사실 검증 실패 | TeachingRejected |
| src/ContextActionRuntime.cpp:921:30 | clear | 없음 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/ContextActionRuntime.cpp#L921) · 전수 결과 무효·중복·순환·기지식 등 | TeachingRejected |
| src/ContextActionRuntime.cpp:994:30 | clear | 없음 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/ContextActionRuntime.cpp#L994) · 아동 부재·사망 또는 보호자 자격 상실 | ParentingRejected |
| src/ContextActionRuntime.cpp:1015:34 | clear | 없음 | [행 1회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/ContextActionRuntime.cpp#L1015) · 위생 시설 종류·운영·위치 사전 검사 실패 | 아동 반영 전 거절 |
| src/ContextActionRuntime.cpp:1031:30 | clear | 없음 | [행 28회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/ContextActionRuntime.cpp#L1031) · 직접 수면 지원 자격·기존 휴식·위험 등 불일치 | ParentingRejected |
| src/ContextActionRuntime.cpp:1071:30 | clear | 없음 | [행 3회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/ContextActionRuntime.cpp#L1071) · 돌봄 실행 결과가 Performed가 아님 | ParentingRejected |
| src/ContextActionRuntime.cpp:1089:39 | cancelOwnedContext | 위임 | [행 9회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/ContextActionRuntime.cpp#L1089) · 돌봄 수행 뒤 경쟁 보호자 토큰 취소, 별도 급이 예외 보존 | 180, 상대의 성공 처리 없음 |
| src/ContextActionRuntime.cpp:1148:38 | clear | 없음 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/ContextActionRuntime.cpp#L1148) · 돌봄 반영 후 위생 시설 재확인 실패 | false 반환, 사전 거절과 구분 |
| src/ContextActionRuntime.cpp:1155:38 | clear | 없음 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/ContextActionRuntime.cpp#L1155) · 돌봄 반영 후 위생 시설 사용 기록 실패 | false 반환, 롤백을 추정하지 않음 |
| src/ContextActionRuntime.cpp:1205:26 | clear | 없음 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/ContextActionRuntime.cpp#L1205) · None 또는 switch 기본 분기 | false 반환, None은 입구 active 검사도 있음 |
| src/ContextActionRuntime.cpp:1229:22 | clear | 없음 | [행 1432회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/ContextActionRuntime.cpp#L1229) · 완료 공통부. 위생 귀환 필요 시 이 지점을 건너뜀 | 분기별 결과 유지, 부분 채집 재발행은 이후 |
| src/ResidentProductionPlan.cpp:106:35 | clear | 해제 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/ResidentProductionPlan.cpp#L106) · maintainProductionPlan 마지막 미결 단계와 토큰이 같은 생산 목표 종료 | Cancelled, production-goal-ended |
| src/Simulation.cpp:1263:33 | clear | 해제 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/Simulation.cpp#L1263) · transitionTradeJourneyToReturn 출발지로 전환 | 귀환 의무 유지, 구간 시각 갱신 |
| src/Simulation.cpp:1282:33 | clear | 해제 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/Simulation.cpp#L1282) · cancelTradeJourney 교역 여정 자체 취소 | 여정도 해제, 사유 로그 |
| src/Simulation.cpp:1345:26 | clear | 해제 | [행 1회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/Simulation.cpp#L1345) · advancePendingContext 먹잇감 소실·종·안전·통행 불가 | 사냥 시도 정산 없음 |
| src/Simulation.cpp:1361:22 | clear | 해제 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/Simulation.cpp#L1361) · 급이 기한 경과 | Expired, 추가 이동 차단 |
| src/Simulation.cpp:1376:22 | clear | 해제 | [행 4회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/Simulation.cpp#L1376) · 위생 지원 출발 기한 경과 | Expired, 실제 동행 중이면 귀환 재개 |
| src/Simulation.cpp:1388:30 | clear | 해제 | [행 3회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/Simulation.cpp#L1388) · 동행 경합 함수. 다른 보호자가 동행할 때만 현재 토큰·경로 해제 | 직접 정산 없음 |
| src/Simulation.cpp:1399:63 | rejectCompetingEscort | 위임 | [행 46052회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/Simulation.cpp#L1399) · 이미 현장이 지정된 위생 지원, 이동 전 경합 확인 | 경합 시 1388 |
| src/Simulation.cpp:1417:30 | clear | 해제 | [행 1회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/Simulation.cpp#L1417) · 성장으로 위생 지원 불가, 해당 아동 미동행 | 효과 없음, 동행 시 별도 귀환 |
| src/Simulation.cpp:1434:26 | clear | 해제 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/Simulation.cpp#L1434) · 귀환 대상 런타임·아동 부재 또는 사망 | 직접 정산 없음 |
| src/Simulation.cpp:1447:26 | clear | 해제 | [행 23회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/Simulation.cpp#L1447) · 위생 귀환 도착, 아동 위치 반영·동행 종료 | 귀환 로그, 추가 돌봄 없음 |
| src/Simulation.cpp:1457:26 | clear | 해제 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/Simulation.cpp#L1457) · 교역 귀환 기한 경과 | 여정 유지, 구간 시각 갱신 |
| src/Simulation.cpp:1723:37 | rejectCompetingEscort | 위임 | [행 22회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/Simulation.cpp#L1723) · 현장 미지정 상태에서 아동과 접촉한 뒤 인수 전 경합 확인 | 경합 시 1388 |
| src/Simulation.cpp:1916:79 | clear | 해제 | [행 795회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/Simulation.cpp#L1916) · failPlan 물리 계획 실패 | 비Idle이면 실패 기억, 연속 실패 반영 |
| src/Simulation.cpp:1993:27 | clear | 해제 | [행 152회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/Simulation.cpp#L1993) · cancelRuntimeActivityForCriticalReplan 생존 우선 중단, 예약 반환 | Interrupted, 동행은 귀환 전환 |
| src/Simulation.cpp:2318:27 | clear | 해제 | [행 3291회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/Simulation.cpp#L2318) · clearRuntimeActivity 활동 초기화 | 계획·채집 보류·교역 초기화, 직접 정산 없음 |
| src/Simulation.cpp:3321:33 | clear | 해제 | [행 5회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/Simulation.cpp#L3321) · reassessGatherGoal 대체 채집 시도 | 대체 실패 시 기존 토큰 복구, 이동까지 복구된다는 뜻은 아님 |
| src/Simulation.cpp:4340:43 | clear | 해제 | [행 2회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/Simulation.cpp#L4340) · advanceAction 아동 스스로 배설 후 미인수 지원 취소, 보호자 care 별칭 | Cancelled, dependent-already-relieved |
| src/Simulation.cpp:5212:30 | clear | 조건부 | [행 2회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/Simulation.cpp#L5212) · evaluateDailyMortality 아동 사망, 대기 중 돌봄 취소. 계획 없을 때만 이동 해제 | Cancelled, dependent-died |
| src/Simulation.cpp:5220:30 | clear | 조건부 | [행 1회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/Simulation.cpp#L5220) · 사망한 아동의 동행 현장과 일치하는 위생 지원. 계획 없을 때만 이동 해제 | 직접 정산 없음 |
| src/Simulation.cpp:5902:51 | clear | 해제 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/Simulation.cpp#L5902) · step 교역 귀환 경로 실패 | 귀환 재시도, 구간 시각 갱신 |
| src/Simulation.cpp:5933:47 | clear | 해제 | [행 3회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/Simulation.cpp#L5933) · 일반 경로 실패 | RouteFailed, 대체 채집 시도 또는 지연 |
| src/Simulation.cpp:5958:47 | clear | 해제 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/Simulation.cpp#L5958) · 교역 귀환 시간 초과 | 귀환 재시도, 구간 시각 갱신 |
| src/Simulation.cpp:5978:47 | clear | 해제 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/Source/LifeLensCore/src/Simulation.cpp#L5978) · 일반 만료. 타 경로 소유 공사·정규 수업은 별도 처리 | Expired, 채집은 완료 함수의 만료 처리 후 재초기화 |

## 검토한 원본 SHA-256

```text
b5bc5d8435e24337ea2fc56effec62556736281cc5eb0d9d90f35d3ddcd04161  include/lifelens/ContextAction.h
baf00b073551ae850282d85918550e63cfef9904533fbf8e26e01cf40025b614  src/CognitiveCausalJournal.cpp
2a17654b340fe2db1ed566c87c4a06300edbb77beec223b75d488c6899268171  src/ContextActionRuntime.cpp
0930c5060237761a8bbd171a7eecdc7c77a1bcd18ed0bd1c2e2be022705c3c31  src/ResidentProductionPlan.cpp
60b05bb825fa8a4aaa9906b01c430e4ca2b431e0d98686f384a6a82d125e1d5f  src/Simulation.cpp
```
