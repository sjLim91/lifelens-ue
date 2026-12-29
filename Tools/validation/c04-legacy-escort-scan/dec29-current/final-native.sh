#!/bin/bash
set -euo pipefail
E=/tmp/e09-dec29-check
src=Source/LifeLensCore
# Reuse 9 complete matching official library translation units; WebClientBridge is not referenced by these native entry points.
test "$(cat "$E/evidence/source-main.txt")" = "$(git -C repo rev-parse HEAD)"
cmp -s "$E/tree/$src/include/lifelens/ClimateCycle.h" "repo/$src/include/lifelens/ClimateCycle.h"
cmp -s "$E/tree/$src/include/lifelens/SimulationClimate.h" "repo/$src/include/lifelens/SimulationClimate.h"
cat "$E/evidence/toolchain.txt"
common=()
for n in Simulation ResidentMind CognitiveCausalJournal ResidentProductionPlan ContextActionRuntime CivilizationKnowledgeTransmission SocietyEconomy SimulationSnapshotCodec; do
 cmp -s "$E/tree/$src/src/$n.cpp" "repo/$src/src/$n.cpp"
 test -s "$E/obj/$n.o"
 common+=("$E/obj/$n.o")
done
cmp -s "$E/tree/$src/src/SimulationSnapshot.cpp" "repo/$src/src/SimulationSnapshot.cpp"
sha256sum "${common[@]}" "$E/obj/SimulationSnapshot.o" obj/optBench.o obj/optCandidate.o obj/optTest.o
g++ obj/optBench.o "${common[@]}" "$E/obj/SimulationSnapshot.o" -o raw/stock
g++ obj/optBench.o "${common[@]}" obj/optCandidate.o -o raw/candidate
g++ obj/optTest.o "${common[@]}" obj/optCandidate.o -o raw/test
raw/test
python3 raw/compare.py >raw/compare.log
(cd raw && node check-canonical.mjs > canonical.log)
date -Iseconds
