# 자연 월드의 주민 접근 대조
이 검사는 주민이 없는 별도 세계를 만들지 않습니다. 생성 버전 4의 변경하지 않은 자연 월드를 진행하고, 최초 조사 청크의 매 시간 시작 상태를 두 개로 복사합니다. 동일한 식량·개체·시각에 그 시각의 실제 주민 위치를 전달하는 경우와 빈 위치 목록을 전달하는 경우를 기존 Core 갱신 함수로 한 번씩 계산합니다. 다음 비교는 실제 월드에서 다시 시작합니다. 두 대조가 이후 본 월드에 영향을 주지 않습니다.

~~~sh
cmake -S Source/LifeLensCore -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build --target lifelens_core
c++ -O3 -std=c++17 -ffp-contract=off -I Source/LifeLensCore/include \
  Tools/audit_wildlife_proximity.cpp build/liblifelens_core.a -o build/audit_wildlife_proximity
./build/audit_wildlife_proximity 77 7
./build/audit_wildlife_proximity 874213955 7
~~~

현재 출발점에서 7일씩 확인한 결과:

| 자연 시드 | 초기 청크 | 대조 시간 | 위치·상태·집계가 다른 시간 | 섭식 건수 (실제 접근 / 접근 제외) |
| --- | ---: | ---: | ---: | ---: |
| 77 | 2 | 168 | 108 | 70 / 71 |
| 874213955 | 2 | 168 | 74 | 98 / 98 |

이 두 관측은 접근이 실제 행동을 바꿀 수 있음을 확인한 것이며, 모든 종의 장기 개체수나 원래 #1156 제보를 설명하지 않습니다. 출생·자연사·포식사는 이 짧은 두 대조에서 동일했습니다. 자연사는 굶주림과 노화를 구분하지 않습니다. 섭식은 식물만의 집계가 아니며, 주민 사냥·채집의 장기 누적 효과나 새로 생성된 서식지는 이 대조에 포함하지 않습니다. 장기 폐루프는 그 경계를 별도로 계측합니다.
