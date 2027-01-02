# K02 · 행동 토큰 해제 경로 대조

[2027-01-01 기준 Core](https://github.com/sjLim91/lifelens-ue/tree/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore) · [승인 범위](../rearchitecture/LifeLens_rearchitecture_2026-12-10_final_review.md#L674) · [이전 조사](https://github.com/sjLim91/lifelens-ue/issues/1179#issuecomment-8055215177)

## 재현

저장소 루트에서 Linux, GCC/gcov 14.2, CMake 3.31, Make, Python 3.12로 실행한다. [검사 도구](../../Tools/audit_context_clear.py)는 매번 새 임시 디렉터리에서 공식 CMake 대상 `lifelens_core`를 빌드한다. GCC의 최적화 전 GIMPLE 형식과 위치 표기에 의존한다.

```sh
python3 Tools/audit_context_clear.py
python3 Tools/audit_context_clear.py --exercise > k02.json
python3 -m unittest Tools.tests.test_audit_context_clear
```

이 문서의 2027-01-01 재수집은 Ubuntu 24.04 패키지 `g++-14`/`gcov-14` 14.2.0-4ubuntu2~24.04.2, CMake 3.31.6, GNU Make 4.3, Python 3.12.16에서 실행했다. 소스 기준은 main `2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d`이며 아래 검토한 5개 파일의 blob은 이 브랜치와 같다. 직전 기준 `cace628d` 대비 `src/Simulation.cpp`만 9행 아래로 이동했고(#1825 K07 만료 Work·응급 음수 보정), 호출 위치·개수는 그대로다.

## 판정 범위

정식 네이티브 라이브러리의 10개 번역 단위에서 컴파일된 `lifelens::PendingContextAction::clear` 호출은 51곳이다. 같은 이름의 다른 타입은 제외한다. 아래 위임 10곳(`cancelOwnedContext` 8곳, `rejectCompetingEscort` 2곳)은 두 지역 함수로 들어가는 호출부이며 해제 건수에 더하지 않는다. 활성 여부나 결과와 무관하게 실행될 수 있는 초기화도 포함한다. 위치는 Core 기준 파일·행·열이다.

- [clear 정의](../../Source/LifeLensCore/include/lifelens/ContextAction.h#L57)는 토큰과 그 안의 연결만 초기화한다. 이동 열은 해당 분기의 `clearNavigation`을 직접 대조한 결과다. ‘없음’은 이 지점에서 직접 해제하지 않는다는 뜻이다. 호출자의 후속 동작이나 실제 경로 잔존은 별도 확인한다.
- [외부 완료](../../Source/LifeLensCore/src/ContextActionRuntime.cpp#L147)와 [일반 step](../../Source/LifeLensCore/src/Simulation.cpp#L6079)은 [미결 단계 대조](../../Source/LifeLensCore/src/CognitiveCausalJournal.cpp#L109)를 호출한다. 실행 근거 없이 사라진 미결 토큰은 취소로 닫힐 수 있다. 해제 자체로 학습·성공·실패를 판정하지 않는다.
- 직접 호출 위치·종류와 검토한 원본 해시를 비교한다. 호출을 옮기거나 같은 줄의 조건을 고쳤을 때 재검토한다. 컴파일된 직접 호출 밖의 대입·전체 런타임 교체·간접 호출·다른 빌드 설정은 이 검사의 범위 밖이다. 모든 Core 쓰기 권위에 관한 판정은 [통합 장부](../AUTONOMOUS_ARTIFICIAL_LIFE_PROGRESS.md)에 남긴다.

## 검증 결과

- 계측 빌드(`--exercise`)에서 결정론·인지·생산·완료·돌봄 경합·저장·공사·교육·사냥·동행·사망·재채집·교역·생존 중단·채집 평가의 15개 CTest가 15/15 통과했다. 도구 회귀는 6/6 통과했다(GNU C++ 컴파일 시험 포함). GIMPLE에서 직접 해제 51곳과 지역 함수 호출 10곳(`cancelOwnedContext` 8곳, `rejectCompetingEscort` 2곳)을 세었다.
- 직접 해제의 이동 처리 분류는 같은 분기 해제 22곳, 조건부 6곳, 직접 해제 없음 23곳이다. gcov에서 직접 해제 행 **26/51**, 지역 함수 호출 행 **9/10**에 실행 기록이 있었다. 한 줄에 여러 조건이 있으면 행 실행만으로 호출이나 모든 결과를 입증할 수 없다.
- 실행 기록이 없는 직접 해제 행은 ContextActionRuntime.cpp 260, 334, 340, 379, 459, 494, 530, 787, 821, 847, 930, 956, 977, 1013, 1236, 1243, 1293 · ResidentProductionPlan.cpp 106 · Simulation.cpp 1262, 1281, 1435, 1470, 5990, 6046, 6078이다. 지역 함수 호출 중 미관측은 ContextActionRuntime.cpp 471(Store 물 잉여 주문 취소 위임) 한 곳이고 나머지 9개 위임 행은 관측됐다. 미관측을 통과나 도달 불가로 판정하지 않는다.
- `--exercise` JSON에 빌드 객체, 실행 시험 이름, 위치별 `gcov_line_count`가 들어 있다. 계측 없이 실행하면 횟수는 `null`이다. 이번 계측 JSON SHA-256은 `c68c4153c7629bddfb66a888c106549acebc71642228cba175f3897bf169b1a7`이다.

## 이동 권위와 충돌 대조

- [경합 돌봄과 동행 중 추가 요청](../../Source/LifeLensCore/tests/test_context_action_competing_parenting.cpp)은 취소 토큰·이동 목표·급이 결과를 확인한다. [수업과 동행 경합](../../Source/LifeLensCore/tests/test_knowledge_teaching_budget.cpp)은 같은 좌표의 다른 반경과 잠든 학습자 경계를 구별한다. [만료 공사·인출](../../Source/LifeLensCore/tests/test_civilization_spatial_targets.cpp)은 다른 목표·반경·비상 계획을 보존한다.
- [일반 이동 완료](../../Source/LifeLensCore/src/Simulation.cpp#L4034)는 완료 반환값이 참이면 호출자가 이동을 정리한다. [만료된 자원 이동](../../Source/LifeLensCore/src/Simulation.cpp#L1505)은 `completeContextAction` 뒤 `if(!ordinaryRetrieve && !linkedGather) clearNavigation(runtime);`로 정리하지만 [독립 경로가 있는 만료 공사](../../Source/LifeLensCore/src/Simulation.cpp#L1489)는 정산만 호출한다. 따라서 같은 해제라도 호출별 결과가 다르다.
- [돌봄 효과 전 위생 검사](../../Source/LifeLensCore/src/ContextActionRuntime.cpp#L1082)는 종류·위치·활성을 먼저 확인한다. 1236·1243행은 효과 적용 뒤 방어 분기로, 이 위치의 존재만으로 실제 부분 정산 결함이 발생했다고 판단할 수 없다.
- 2027-01-01 변경으로 새로 생기거나 조건이 바뀐 해제: 만료 Feed는 ContextActionRuntime.cpp 248에서 직접 해제하되 자기 접근일 때만 이동을 정리한다. 만료 Retrieve(230)·연결 Gather(236)·Store 물 잉여 취소(471)·비동행 ToiletAssist 반환 ACK(308)는 `cancelOwnedContext` 위임으로 바뀌었다. Simulation.cpp 1457은 비동행 ToiletAssist 귀환에서 반환 토큰을 직접 해제하되 조건부로만 이동을 정리한다. Simulation.cpp 4427(아동 자가 배설 뒤 미인수 ToiletAssist 취소)은 이동 정리가 조건부가 됐고, 6087은 `if(!linkedGather)` 안에서만 직접 해제한다. ContextActionRuntime.cpp 1064의 보호자 판정은 `existingCaregiverRole()` 추출로 조건문 모양이 바뀌었고, Simulation.cpp 1772 뒤에는 보호자 자격이 `Ineligible`일 때 정산을 넘기는 분기가 추가됐다.

## 검토한 위치

| 위치 | 호출 | 이동 | 조건과 쓰기 주체 | 인지·결과 및 경계 |
| --- | --- | --- | --- | --- |
| src/ContextActionRuntime.cpp:196:35 | clear | 조건부 | [행 96회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/ContextActionRuntime.cpp#L196) · 공용 취소 람다(cancelOwnedContext) 내부 해제. 같은 목표·지정 반경 일치, plan 없음, 동행·채집 탐색·교역 없음일 때만 clearNavigation, 토큰은 항상 해제 | 호출한 8개 분기의 판정을 따름 |
| src/ContextActionRuntime.cpp:225:31 | cancelOwnedContext | 위임 | [행 24회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/ContextActionRuntime.cpp#L225) · 정규 수업(technique!=None) 기한 경과, 본인 반경 1 | Expired 후 196 |
| src/ContextActionRuntime.cpp:230:31 | cancelOwnedContext | 위임 | [행 26회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/ContextActionRuntime.cpp#L230) · 만료된 Civilization/Retrieve(물품 인출), 본인 반경 1. 다른 물리 계획·이동 주체는 보존 | Expired 후 196 |
| src/ContextActionRuntime.cpp:236:31 | cancelOwnedContext | 위임 | [행 4회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/ContextActionRuntime.cpp#L236) · 만료된 Civilization/Gather 중 gatherGoal.active(), 본인 반경 1. 다른 물리 계획은 보존 | Expired 후 196 |
| src/ContextActionRuntime.cpp:248:26 | clear | 조건부 | [행 30회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/ContextActionRuntime.cpp#L248) · 만료된 Parenting/Feed. 이전 목표 좌표 또는 현재 아동 위치와 같은 반경 1 접근이고 plan·동행·채집 탐색·교역이 없을 때만 clearNavigation, 토큰은 직접 해제 | Expired, 추가 이동 차단 |
| src/ContextActionRuntime.cpp:249:28 | clear | 없음 | [행 389회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/ContextActionRuntime.cpp#L249) · 만료의 기본 else 해제. KnowledgeTeaching·Retrieve·연결 Gather·Feed 전용 분기를 제외한 나머지. 이 지점의 clearNavigation 직접 호출 없음(위 만료 Hunt 분기는 별도 조건부 정리) | Expired, 채집은 만료 보고 |
| src/ContextActionRuntime.cpp:260:26 | clear | 해제 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/ContextActionRuntime.cpp#L260) · 사냥 대상 ID 중의성 | Cancelled, ambiguous-hunt-target |
| src/ContextActionRuntime.cpp:297:35 | cancelOwnedContext | 위임 | [행 6회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/ContextActionRuntime.cpp#L297) · 다른 보호자가 같은 아동 동행, 본인 요청 거부 | 196, 직접 정산 없음 |
| src/ContextActionRuntime.cpp:308:31 | cancelOwnedContext | 위임 | [행 6회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/ContextActionRuntime.cpp#L308) · ToiletAssist 반환 ACK(quantity==2)인데 dependentEscort.child가 대상 아동이 아님. 반경 0 위임 후 정산 없이 false | false 반환, 아동 미인수 |
| src/ContextActionRuntime.cpp:319:22 | clear | 해제 | [행 2회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/ContextActionRuntime.cpp#L319) · 위생 지원 귀환 도착, 양쪽 위치와 동행 상태 반영 | 귀환 true, 돌봄 추가 지급 없음 |
| src/ContextActionRuntime.cpp:334:30 | clear | 없음 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/ContextActionRuntime.cpp#L334) · 사교 대상이 없거나 사망 또는 자기 자신 | 거절, 직접 정산 없음 |
| src/ContextActionRuntime.cpp:340:30 | clear | 없음 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/ContextActionRuntime.cpp#L340) · 사교 대상 런타임 없음 | 거절, 직접 정산 없음 |
| src/ContextActionRuntime.cpp:379:30 | clear | 없음 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/ContextActionRuntime.cpp#L379) · 사교 실행 거절 | Failed, 실제 시도 |
| src/ContextActionRuntime.cpp:459:30 | clear | 없음 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/ContextActionRuntime.cpp#L459) · 채집 목표 수량 기충족 | already-satisfied 보고 |
| src/ContextActionRuntime.cpp:471:35 | cancelOwnedContext | 위임 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/ContextActionRuntime.cpp#L471) · 발행된 Store 물 잉여 주문을 실행 직전 Cancelled("closed-without-execution-evidence")로 취소, 반경 1 위임. 명시 저수준 이체·물량 보존 | Cancelled, 물량·명시 이체 보존 |
| src/ContextActionRuntime.cpp:494:30 | clear | 없음 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/ContextActionRuntime.cpp#L494) · 위생 구역 지정 실험의 대상 무효 | 실행 전 거절 |
| src/ContextActionRuntime.cpp:502:34 | clear | 없음 | [행 4회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/ContextActionRuntime.cpp#L502) · 구덩이 굴착·제작 현장 검증 실패 | 실행 전 거절 |
| src/ContextActionRuntime.cpp:519:34 | clear | 해제 | [행 20회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/ContextActionRuntime.cpp#L519) · 이동 중 다른 주민이 이미 개방한 탐색 구역 | Cancelled, 발견·실패 중복 없음 |
| src/ContextActionRuntime.cpp:530:34 | clear | 없음 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/ContextActionRuntime.cpp#L530) · 지정 위생 구역 제작 대상 무효 | 실행 전 거절 |
| src/ContextActionRuntime.cpp:575:30 | clear | 해제 | [행 112회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/ContextActionRuntime.cpp#L575) · 문명 실행 불가, 이후 채집 목표 회복 시도 | Failed 및 실패 보고, 재발행과 분리 |
| src/ContextActionRuntime.cpp:787:34 | clear | 없음 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/ContextActionRuntime.cpp#L787) · 여정 없는 교역 상대 부재·사망·본인 | TradeExchangeRejected |
| src/ContextActionRuntime.cpp:821:34 | clear | 없음 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/ContextActionRuntime.cpp#L821) · 여정 없는 교역의 합의 조건 무효 | TradeExchangeRejected |
| src/ContextActionRuntime.cpp:847:34 | clear | 없음 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/ContextActionRuntime.cpp#L847) · 여정 없는 교역의 교환 실행 실패 | TradeExchangeRejected |
| src/ContextActionRuntime.cpp:930:30 | clear | 없음 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/ContextActionRuntime.cpp#L930) · 학습자 부재·사망·본인 | TeachingRejected |
| src/ContextActionRuntime.cpp:956:30 | clear | 없음 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/ContextActionRuntime.cpp#L956) · 실물 설계 시범 또는 기록 전달 처리 | TeachingAdvanced 또는 TeachingRejected |
| src/ContextActionRuntime.cpp:964:35 | cancelOwnedContext | 위임 | [행 12회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/ContextActionRuntime.cpp#L964) · 수업 발행 뒤 학습자가 아동 동행, 본인 반경 1 | Cancelled 후 225 |
| src/ContextActionRuntime.cpp:977:30 | clear | 없음 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/ContextActionRuntime.cpp#L977) · 기술·교사 자격·학습자 수준·전수할 사실 검증 실패 | TeachingRejected |
| src/ContextActionRuntime.cpp:1013:30 | clear | 없음 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/ContextActionRuntime.cpp#L1013) · 전수 결과 무효·중복·순환·기지식 등 | TeachingRejected |
| src/ContextActionRuntime.cpp:1064:30 | clear | 없음 | [행 12회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/ContextActionRuntime.cpp#L1064) · 아동 부재·사망 또는 existingCaregiverRole() 판정 Ineligible(보호자 자격 상실) | ParentingRejected |
| src/ContextActionRuntime.cpp:1093:34 | clear | 없음 | [행 6회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/ContextActionRuntime.cpp#L1093) · 위생 시설 종류·운영·위치 사전 검사 실패. 도달한 폐쇄 시설이면 ParentingRejected 기록 | 아동 반영 전 거절 |
| src/ContextActionRuntime.cpp:1119:30 | clear | 없음 | [행 56회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/ContextActionRuntime.cpp#L1119) · 직접 수면 지원 자격·기존 휴식·위험 등 불일치 | ParentingRejected |
| src/ContextActionRuntime.cpp:1159:30 | clear | 없음 | [행 6회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/ContextActionRuntime.cpp#L1159) · 돌봄 실행 결과가 Performed가 아님 | ParentingRejected |
| src/ContextActionRuntime.cpp:1177:39 | cancelOwnedContext | 위임 | [행 18회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/ContextActionRuntime.cpp#L1177) · 돌봄 수행 뒤 경쟁 보호자 토큰 취소, 별도 급이 예외 보존 | 196, 상대의 성공 처리 없음 |
| src/ContextActionRuntime.cpp:1236:38 | clear | 없음 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/ContextActionRuntime.cpp#L1236) · 돌봄 반영 후 위생 시설 재확인 실패 | false 반환, 사전 거절과 구분 |
| src/ContextActionRuntime.cpp:1243:38 | clear | 없음 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/ContextActionRuntime.cpp#L1243) · 돌봄 반영 후 위생 시설 사용 기록 실패 | false 반환, 롤백을 추정하지 않음 |
| src/ContextActionRuntime.cpp:1293:26 | clear | 없음 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/ContextActionRuntime.cpp#L1293) · None 또는 switch 기본 분기 | false 반환, None은 입구 active 검사도 있음 |
| src/ContextActionRuntime.cpp:1317:22 | clear | 없음 | [행 3027회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/ContextActionRuntime.cpp#L1317) · 완료 공통부. 위생 귀환 필요 시 이 지점을 건너뜀 | 분기별 결과 유지, 부분 채집 재발행은 이후 |
| src/ResidentProductionPlan.cpp:106:35 | clear | 해제 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/ResidentProductionPlan.cpp#L106) · maintainProductionPlan 마지막 미결 단계와 토큰이 같은 생산 목표 종료 | Cancelled, production-goal-ended |
| src/Simulation.cpp:1271:33 | clear | 해제 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/Simulation.cpp#L1271) · transitionTradeJourneyToReturn 출발지로 전환 | 귀환 의무 유지, 구간 시각 갱신 |
| src/Simulation.cpp:1290:33 | clear | 해제 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/Simulation.cpp#L1290) · cancelTradeJourney 교역 여정 자체 취소 | 여정도 해제, 사유 로그 |
| src/Simulation.cpp:1357:26 | clear | 해제 | [행 1회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/Simulation.cpp#L1357) · advancePendingContext 먹잇감 소실·종·안전·통행 불가 | 사냥 시도 정산 없음 |
| src/Simulation.cpp:1386:22 | clear | 해제 | [행 4회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/Simulation.cpp#L1386) · 위생 지원 출발 기한 경과 | Expired, 실제 동행 중이면 귀환 재개 |
| src/Simulation.cpp:1398:30 | clear | 해제 | [행 7회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/Simulation.cpp#L1398) · rejectCompetingEscort 지역 함수 내부. 다른 보호자가 동행할 때만 현재 토큰·경로 해제 | 직접 정산 없음 |
| src/Simulation.cpp:1409:63 | rejectCompetingEscort | 위임 | [행 47284회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/Simulation.cpp#L1409) · 이미 현장이 지정된 위생 지원, 이동 전 경합 확인 | 경합 시 1389 |
| src/Simulation.cpp:1427:30 | clear | 해제 | [행 1회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/Simulation.cpp#L1427) · 성장으로 위생 지원 불가, 해당 아동 미동행 | 효과 없음, 동행 시 별도 귀환 |
| src/Simulation.cpp:1444:26 | clear | 해제 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/Simulation.cpp#L1444) · 귀환 대상 런타임·아동 부재 또는 사망 | 직접 정산 없음 |
| src/Simulation.cpp:1457:26 | clear | 조건부 | [행 13회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/Simulation.cpp#L1457) · ToiletAssist 귀환(quantity==2)에서 dependentEscort.child가 대상 아동이 아니면 반환 토큰만으로 아동을 인수하지 않음. 반경 0·동일 목적지·plan 없음·동행/채집 탐색/교역 없음일 때만 clearNavigation, 토큰은 직접 해제 | false 반환, 아동 미인수 |
| src/Simulation.cpp:1469:26 | clear | 해제 | [행 33회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/Simulation.cpp#L1469) · 위생 귀환 도착, 아동 위치 반영·동행 종료 | 귀환 로그, 추가 돌봄 없음 |
| src/Simulation.cpp:1479:26 | clear | 해제 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/Simulation.cpp#L1479) · 교역 귀환 기한 경과 | 여정 유지, 구간 시각 갱신 |
| src/Simulation.cpp:1772:37 | rejectCompetingEscort | 위임 | [행 46회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/Simulation.cpp#L1772) · 현장 미지정 상태에서 아동과 접촉한 뒤 인수 전 경합 확인. 직후 existingCaregiverRole()이 Ineligible이면 completeContextAction으로 정산 위임 | 경합 시 1389 |
| src/Simulation.cpp:1971:79 | clear | 해제 | [행 796회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/Simulation.cpp#L1971) · failPlan 물리 계획 실패 | 비Idle이면 실패 기억, 연속 실패 반영 |
| src/Simulation.cpp:2048:27 | clear | 해제 | [행 27회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/Simulation.cpp#L2048) · cancelRuntimeActivityForCriticalReplan 생존 우선 중단, 예약 반환 | Interrupted, 동행은 귀환 전환 |
| src/Simulation.cpp:2373:27 | clear | 해제 | [행 4890회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/Simulation.cpp#L2373) · clearRuntimeActivity 활동 초기화 | 계획·채집 보류·교역 초기화, 직접 정산 없음 |
| src/Simulation.cpp:3376:33 | clear | 해제 | [행 5회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/Simulation.cpp#L3376) · reassessGatherGoal 대체 채집 시도 | 대체 실패 시 기존 토큰 복구, 이동까지 복구된다는 뜻은 아님 |
| src/Simulation.cpp:4427:43 | clear | 조건부 | [행 18회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/Simulation.cpp#L4427) · advanceAction 아동 스스로 배설 후 미인수 ToiletAssist 취소, 보호자 care 별칭. 같은 목표·반경 1·plan 없음·동행/채집 탐색/교역 없음일 때만 clearNavigation, 토큰은 직접 해제 | Cancelled, dependent-already-relieved |
| src/Simulation.cpp:5309:30 | clear | 조건부 | [행 2회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/Simulation.cpp#L5309) · evaluateDailyMortality 아동 사망, 대기 중 돌봄 취소. holder.plan.empty()일 때만 이동 해제 | Cancelled, dependent-died |
| src/Simulation.cpp:5317:30 | clear | 조건부 | [행 1회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/Simulation.cpp#L5317) · 사망한 아동의 동행 현장과 일치하는 위생 지원. holder.plan.empty()일 때만 이동 해제 | 직접 정산 없음 |
| src/Simulation.cpp:5999:51 | clear | 해제 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/Simulation.cpp#L5999) · step 교역 귀환 경로 실패 | 귀환 재시도, 구간 시각 갱신 |
| src/Simulation.cpp:6030:47 | clear | 해제 | [행 3회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/Simulation.cpp#L6030) · 일반 경로 실패 | RouteFailed, 대체 채집 시도 또는 지연 |
| src/Simulation.cpp:6055:47 | clear | 해제 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/Simulation.cpp#L6055) · 교역 귀환 시간 초과 | 귀환 재시도, 구간 시각 갱신 |
| src/Simulation.cpp:6087:51 | clear | 해제 | [행 0회](https://github.com/sjLim91/lifelens-ue/blob/2e89fca4c5331cc198c49f9c5b6c6b8f15b4716d/Source/LifeLensCore/src/Simulation.cpp#L6087) · 일반 만료 중 if(!linkedGather)일 때만 직접 해제. linked Gather(gatherGoal.active)는 completeContextAction에 위임하고 여기서 직접 해제하지 않음. 실행 시 같은 분기에서 clearNavigation 동반 | Expired, 채집은 완료 함수의 만료 처리 후 재초기화 |

## 검토한 원본 SHA-256

```text
b5bc5d8435e24337ea2fc56effec62556736281cc5eb0d9d90f35d3ddcd04161  include/lifelens/ContextAction.h
baf00b073551ae850282d85918550e63cfef9904533fbf8e26e01cf40025b614  src/CognitiveCausalJournal.cpp
26618f2e620c3f623773d05ff88d16e539738ef032ba9a7ebf4dbecd22416c38  src/ContextActionRuntime.cpp
0930c5060237761a8bbd171a7eecdc7c77a1bcd18ed0bd1c2e2be022705c3c31  src/ResidentProductionPlan.cpp
5c46b33473aa7d83a554f1c76f319fe7612e9662e4de40c47d77db27022a9c79  src/Simulation.cpp
```

## 2027-01-01 재수집 이력

- 12/27 `c9dcddb8` 기준 표(직접 해제 50곳·지역 함수 6곳)와 해시·커버리지 기록은 [이전 문서](https://github.com/sjLim91/lifelens-ue/blob/c9dcddb850c105c35cc9ade0c3abfbf88cdc637c/docs/evidence/k02-context-clear.md)에 남아 있다. 이 문서의 표·해시·커버리지는 2027-01-01 GCC 14.2 GIMPLE·gcov 재수집 결과로 교체했다.
- 2027-01-01 main 기준 정적 대조에서 12/27 원본 해시 5개 중 `src/ContextActionRuntime.cpp`·`src/Simulation.cpp` 2개가 바뀌었고 `verify()`는 `source changed, review required: src/ContextActionRuntime.cpp`로 실패했다. 정적 후보 61개는 GIMPLE 재수집 결과(직접 해제 51곳·지역 함수 10곳)와 수가 같았다.
- 새 직접 해제·취소 6곳: ContextActionRuntime.cpp 230(`ed32bbb59` #1777)·236(`668167b82` #1793)·248(`8fc3a9c1c` #1739)·308(`d849337ba` #1745)·471(`2b0ab690a` #1704) · Simulation.cpp 1457(`d849337ba` #1745). 삭제 1곳: 기준 Simulation.cpp 1361 `pending.clear()`가 `completeContextAction` 경유로 바뀜(`8fc3a9c1c` #1739). 조건 변경: ContextActionRuntime.cpp 249(기준 194), Simulation.cpp 4427(기준 4340, `136a77cb3` #1724), Simulation.cpp 6087(기준 5978, `668167b82` #1793).
- 전체 K02/P0 인수 선언이 아니다. 다른 상태 대입·간접 호출과 미관측 행의 독립 검증은 별도다.
