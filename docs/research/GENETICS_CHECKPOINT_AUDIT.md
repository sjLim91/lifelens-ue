# 주민 형질의 저장·복원 재생 검사

R6의 선행 검사입니다. 현재 생성 버전의 자연 월드 세 곳(77, 874213954, 874213955)에서 기존 저장 형식으로 왕복한 상태와 저장하지 않은 상태를 비교합니다. 시드별로 같은 초기 주민 두 명을 입력으로 Core의 기존 상속 함수를 32회 호출합니다. 매 표본의 아홉 형질, 마지막 난수 상태, 부모 ID 및 형질이 일치해야 합니다. 표본에 실제 변이가 있고 모든 형질이 유한한 범위 안에 있는지도 확인합니다.

```sh
cmake -S Source/LifeLensCore -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build --target lifelens_core
c++ -O3 -std=c++17 -ffp-contract=off -I Source/LifeLensCore/include \
  Tools/audit_genetics_checkpoint.cpp build/liblifelens_core.a -o build/audit_genetics_checkpoint
./build/audit_genetics_checkpoint
```

세 시드 모두 32개 후보 값이 저장 전후 일치했습니다. 실제 출생을 일으키는 검사가 아니며 생존·번식·세대별 선택, 다른 도구 체인 간 비트 단위 호환을 증명하지 않습니다. 그런 비교는 R5 생태계 장부 확보 뒤 별도로 합니다. 제품 규칙·저장 형식은 바꾸지 않습니다.
