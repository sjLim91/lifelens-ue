# A-09 · 전언의 출처·신뢰와 비참여자 비공개 대조

**부분 증거.** 실제 시범에서 직접 경험·받은 전언·알지 못함을 구분했다. 신뢰 부족은 수신과 신념 생성을 막았고, 수신에 성공해도 만들 수 있는 기술이 자동으로 해금되지는 않았다. 자연 월드에서 대화의 발생 빈도, 연쇄 전언, 의도적 오류·정정이나 장기 행동 차이는 이 시험에서 입증하지 않았다.

- 현재 main [`a3d61caa`](https://github.com/sjLim91/lifelens-ue/commit/a3d61caa668e3f43e28abe8f2b155f9ae1891daa), 네이티브 라이브러리 기준 [`0d2c9a76`](https://github.com/sjLim91/lifelens-ue/commit/0d2c9a76228b97fde84a0196cda51f9c3c361e62). 두 커밋의 전체 Core 트리 `382e1adc11c4eb4b6ebd582522811af5e128db0b`가 동일하다.
- 근거: 통합 장부 A-09, Earth & Human §14, 원 설계 §§51–52. 기존 `CivilizationKnowledgeTransmission`, `ContextActionRuntime`, `WitnessRumor`, `Simulation::observeCognitiveRequest` 사용. 발화 모델이나 공용 지식 주입 없음. 수업 결과는 기존 typed Core 기록이며, 일반 대화 관찰 피드를 허위 생성하지 않는다.
- v4 시드 90901. 준비 단계에서만 합법적인 부싯돌 실험 행동을 직접 발급했다. 기존 Core가 480분에 부싯돌 2개를 실제 소비해 제작법과 원본 근거 `5594792456843473736`을 작성했다. 학습자와 비참여 주민은 당시 멀리 있어 원본 근거가 없었다.
- 수업 준비는 가까운 두 주민과 다음 6시간 결정 경계 직전 시점으로 통제했다. 720분 수업 토큰은 기존 스케줄러가 발급했다. 같은 발급 저장에서 학습자→발신자 신뢰 관계 입력만 달리했다. 거리 조건을 위반한 완료 시도는 둘 다 거절됐다.
- 가까운 수업 완료에서 신뢰 1은 `teaching-advanced`, 수신 근거 신뢰도 **0.853080**, 신념 신뢰도 **0.442747**, 지식 단계 `Hypothesized`였다. 발신자는 `DirectWitness`, 수신자는 `ToldByOther`(즉시 출처·원인 주민 1, 경로 1→2, 직접 목격 없음), 비참여 주민 3은 양쪽 모두 근거·신념·개인 인지 입력 없음. 신뢰 0은 `clarity-or-trust-failed`였고 수신 근거·신념·지식 생성이 없었다.
- 별도 동일 재료 실행 대조: 직접 배운 발신자는 부싯돌 2개로 날 1개를 만들었다. 수신자 및 신뢰 거부 분기에서는 실행기가 제작을 거부했고 재료를 소비하지 않았다. 양쪽은 바이너리 복원·재실행 결과가 동일했다(수신 22,000바이트 / 거부 21,630바이트).

```sh
cmake -S Source/LifeLensCore -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build --target lifelens_core
c++ -std=c++17 -O1 -UNDEBUG -ffp-contract=off -I Source/LifeLensCore/include \
  Tools/audit_communication_provenance.cpp build/liblifelens_core.a -o build/a09_audit
build/a09_audit
```

이어갈 기준: 수신 여부와 별도로 이해 실패/정정의 인과를 대조하고, 실제 다른 상황에서 발언에 따라 주민이 다음 행동을 바꾸는지 추적한다. 말을 들은 사실이나 제안만으로 제작·전승·거짓말이 실현됐다고 세지 않는다.
