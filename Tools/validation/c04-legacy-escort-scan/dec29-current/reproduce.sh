#!/bin/bash
# 실행 위치: 검증 패키지의 상위 작업 디렉터리. 기존 사용자의 repo/ 또는 저장 파일을 덮어쓰지 않는다.
# 2e046080... 소스를 repo/에 격리 체크아웃하고 candidate/에 영구 제품 커밋 대신 candidate.diff만 적용한다.
set -euo pipefail
root=$(pwd); src=repo/Source/LifeLensCore; flags=(-std=c++17 -O2 -g0 -ffp-contract=off -I"$root/$src/include" -I"$root/$src/tests")
test "$(git -C repo rev-parse HEAD)" = 2e0460804e1e5440b1131fe89dd74824c60ead99
mkdir -p candidate/Source/LifeLensCore/{src,tests} verifyobj
cp "$src/src/SimulationSnapshot.cpp" candidate/Source/LifeLensCore/src/
cp "$src/tests/test_dependent_escort_continuation.cpp" candidate/Source/LifeLensCore/tests/
(cd candidate && patch --fuzz=0 -p1 <../raw/candidate.diff)
test "$(git hash-object candidate/Source/LifeLensCore/src/SimulationSnapshot.cpp)" = dbc833162775e73816f8a63617ae4d93f29073b7
test "$(git hash-object candidate/Source/LifeLensCore/tests/test_dependent_escort_continuation.cpp)" = d759940ef5dc94a64a973a1a34a8817083f3fc38
objs=()
for name in Simulation ResidentMind CognitiveCausalJournal ResidentProductionPlan ContextActionRuntime CivilizationKnowledgeTransmission SocietyEconomy SimulationSnapshot SimulationSnapshotCodec WebClientBridge; do
 g++ "${flags[@]}" -c "$src/src/$name.cpp" -o "verifyobj/$name.o"
 objs+=("verifyobj/$name.o")
done
ar rcs verifyobj/stock.a "${objs[@]}"
g++ "${flags[@]}" -c candidate/Source/LifeLensCore/src/SimulationSnapshot.cpp -o verifyobj/Candidate.o
g++ "${flags[@]}" raw/bench-metadata.cpp verifyobj/stock.a -o raw/stock
g++ "${flags[@]}" raw/bench-metadata.cpp verifyobj/Candidate.o verifyobj/stock.a -o raw/candidate
g++ "${flags[@]}" candidate/Source/LifeLensCore/tests/test_dependent_escort_continuation.cpp verifyobj/Candidate.o verifyobj/stock.a -o raw/test
raw/test
python3 raw/compare.py
