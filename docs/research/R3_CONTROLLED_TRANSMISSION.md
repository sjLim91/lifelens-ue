# R3 통제 시험: 주민 세 명 연속 전수·재제작·실사용

**판정: 전수·재제작·실사용 확인. 누적 개량 미입증.** 동일 설계가 성인 4명 사이에서 1→2→3→4 순서로 전수됐다. 세 학습자가 각자 재료를 소비해 새 물체를 제작하고 실제 자원을 채집했다. 설계, 채집량, 도구 마모가 같아 개량 0회다. 자연 월드의 전승률 또는 세대교체 인수가 아니다.

## 기준과 재현

- [정식 참조 체계 #1191](https://github.com/sjLim91/lifelens-ue/pull/1191), [현재 작업 장부 #1193](https://github.com/sjLim91/lifelens-ue/pull/1193), [R3 조건 #1179](https://github.com/sjLim91/lifelens-ue/issues/1179), [자연 감사 #1184](https://github.com/sjLim91/lifelens-ue/pull/1184).
- Core: [#1181 병합 `888b46b8`](https://github.com/sjLim91/lifelens-ue/commit/888b46b8b7c9cdd2caaeff9a33c039db34d36648)에서 빌드한 네이티브 Release 정적 라이브러리. 검사한 Core 경로 392개는 이 커밋 및 문서 정리 병합 `998e4653`과 일치한다. 시드 874213954, 생성 v4 우선, v2 독립 대조.
- 저장소 루트에서 (시험 파일은 별도 경로인 경우 경로를 바꾼다):

```sh
cmake -S Source/LifeLensCore -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build --target lifelens_core
c++ -std=c++17 -O1 -UNDEBUG -ffp-contract=off -I Source/LifeLensCore/include \
  Tools/audit_controlled_artifact_transmission.cpp build/liblifelens_core.a -o build/r3_control
build/r3_control 4
build/r3_control 2
```

## 확인한 경계

- 시험은 재료·욕구·호기심·신뢰·위치·다른 주민의 작업 점유를 통제한다. 각 시범 전 시계를 다음 6시간 결정 경계 직전으로 옮긴 후 Core를 1분 실행해 기존 스케줄러가 직접 발급한 `PendingContextAction`을 받는다. 시험이 행동 토큰을 넣지 않는다. 외부 물리 완결 경로에서 시범 6분 전과 먼 위치에서는 거절된다. 정상 완료에는 실제 Core 6스텝과 근접 조건이 필요하다. 낮은 신뢰인 동일 상태 대조에서는 세 학습자 모두 `TeachingRejected`이며 제작 제안을 얻지 못했다. 한 번 시범으로는 재제작 불가, 두 번째 완료 후만 가능하다.
- 각 단계의 제작은 기존 Core 시행 함수가 부싯돌 2개/시도와 작업 비용을 적용했다(시도 2/1/2/1회). 사용은 실제 위치·유한 자원 채집 실행기와 제품의 도구 소비·사용 기록 함수를 시험이 명시적으로 조합했다. **자율 제작·채집 일정, 이동 동선이나 전체 시간 진행을 시험한 것이 아니다.**
- v4 초기 주민 4명, 기존 설계 ID `429483748419067744`, 생성된 물체 ID 4개. 성공 시범 절대 분: 726·1086, 1446·1806, 2166·2526. 실제 섬유 채집 7×4, 도구 내구도 0.549→0.506102(네 번 동일). 자원 노드는 105→81이며 중간 갱신 +4가 있었다(28개 소비와 별도). v2는 같은 타이밍·설계와 목재 7×4. v4 종료 2706분, 바이너리 34,545바이트 재인코딩 동일.
- [Mesoudi·Thornton §2](https://www.alexmesoudi.com/publication/mesoudi-what-2018/Mesoudi_Thornton_ProcB_2018.pdf)의 전수 항목만 강화한다. 개량 계보, 발명자 사망 전후, 자연 세대 재사용은 이 시험에서 검증하지 않았다. 자연 후손의 학습 기회를 판단하려면 출생 후 최소 1,825일을 실제로 경과해야 한다.

**다음 시험:** 학습자가 기존 설계를 실제로 수정해 자식 설계를 만들었다는 증거(부모 설계 ID·수정자·변경 부품·실제 시행)를 먼저 기록한다. 동일 자원량/기본 채집량/공정으로 독립 복제한 부모·자식의 물리 산출·비용·마모를 비교하고, 검증된 자식만 다음 학습자에게 전수한다. 이 절차를 두 번 확인하기 전까지 더 강한 별개 설계나 재시도 횟수를 누적 개량으로 분류하지 않는다.

원시 결과: [v4](evidence/r3-controlled-transmission-v4.log), [v2](evidence/r3-controlled-transmission-v2.log).
