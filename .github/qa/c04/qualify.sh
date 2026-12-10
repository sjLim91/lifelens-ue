#!/usr/bin/env bash
set -euo pipefail
q="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$1" && pwd)"
core="$root/Source/LifeLensCore"
work="$(mktemp -d "${RUNNER_TEMP:-/tmp}/c04-qa.XXXXXX")"; trap 'rm -rf -- "$work"' EXIT
readonly sha=7b8b80a8f1d0524a563d3501027a3a91ce178a14
readonly s=Source/LifeLensCore/src/Simulation.cpp
readonly h=Source/LifeLensCore/include/lifelens/ResidentKnownResourceMemory.h
cd "$root"
[[ "$GITHUB_REF" = refs/heads/qa/c04-local-perception-7b8b80a8 ]]
[[ "$(git rev-parse HEAD)" = "$sha" && -z "$(git status --porcelain --untracked-files=no)" ]]
[[ "$(git hash-object "$s")" = 3c53f0ce12b8f86a186b7ece087b047c56d027af ]]
[[ "$(git hash-object "$h")" = 7dda3323c55907d254048b887bf9f9af003ee649 ]]
printf '%s  %s\n' 11a069b627d1e6e1ae4a2f4871fca0d63ed8b68e3c6801cc979904e30f2d5118 "$q/candidate.patch" | sha256sum -c
git apply --check "$q/candidate.patch"
cxx="$(realpath "$(command -v c++)")"
fingerprint(){ uname -srm; sha256sum "$cxx"; "$cxx" -dumpfullversion -dumpversion; cmake --version; nproc; sed -n '/^model name/{p;q;}' /proc/cpuinfo; }
fingerprint > "$work/env.start"; cat "$work/env.start"
focal=(test_resident_local_perception test_resident_local_resource_memory test_resident_known_resource_memory)
cmake -S "$core" -B "$work/build" -DCMAKE_BUILD_TYPE=Release -DCMAKE_CXX_COMPILER="$cxx"
cmake --build "$work/build" --target "${focal[@]}" -j1
for t in "${focal[@]}"; do "$work/build/$t"; echo "baseline $t passed"; done
cp -- "$work/build/liblifelens_core.a" "$work/base.a"
copy_core(){ mkdir -p "$1/src"; cp -a "$core/include" "$1/"; cp -- "$core/src/Simulation.cpp" "$1/src/"; }
copy_core "$work/base-probe"
git apply "$q/candidate.patch"; git diff --check
[[ "$(git diff --name-only)" = "$(printf '%s\n' "$h" "$s")" ]]
[[ "$(git hash-object "$s")" = c69bca5a3bbdfcc73df55068072f04f293481a85 ]]
[[ "$(git hash-object "$h")" = f37628932bad655799f2033134d8fa747ab508c5 ]]
copy_core "$work/candidate-probe"
# At most three more Simulation objects. The same exact unmodified Core
# objects populate all archives, and counters never enter either timing binary.
object(){ mkdir -p "$2"; "$cxx" -O3 -DNDEBUG -std=c++17 -ffp-contract=off -I"$1/include" -c "$1/src/Simulation.cpp" -o "$2/Simulation.cpp.o"; }
archive(){ cp -- "$work/base.a" "$2"; ar r "$2" "$1/Simulation.cpp.o"; }
link(){ "$cxx" -O2 -std=c++17 -ffp-contract=off -I"$core/include" "$1" "$2" -o "$3"; }
object "$work/candidate-probe" "$work/obj-candidate-plain"
archive "$work/obj-candidate-plain" "$work/candidate.a"
for t in "${focal[@]}"; do link "$core/tests/$t.cpp" "$work/candidate.a" "$work/$t"; "$work/$t"; echo "candidate $t passed"; done
for mode in base candidate; do
 mkdir "$work/$mode"
 link "$q/boundary_harness.cpp" "$work/$mode.a" "$work/$mode/replay"
done
for seed in 2 874213954; do
 "$work/base/replay" "$seed" "$work/$seed.bin" "$work/base/$seed" create
 "$work/candidate/replay" "$seed" "$work/$seed.bin" "$work/candidate/$seed"
done
(cd "$work"; for f in base/*.save base/*.rng base/*.events base/*.rows; do cmp "$f" "candidate/${f#base/}"; done; sha256sum base/*.save base/*.rng base/*.events base/*.rows)
echo 'Both seeds: twelve endpoint saves/RNG, ordered events and local observations exactly equal.'
for mode in base candidate; do
 python3 "$q/instrument.py" "$work/$mode-probe" "$mode"
 object "$work/$mode-probe" "$work/obj-$mode-probe"
 archive "$work/obj-$mode-probe" "$work/$mode-probe.a"
 link "$q/probe.cpp" "$work/$mode-probe.a" "$work/$mode/probe"
 expected=1; [[ "$mode" != base ]] || expected=2
 echo "SCHEDULED_SCANS mode=$mode columns=minute,actor,alive,direct_care,count,expected"
 "$work/$mode/probe" "$work/2.bin" "$expected" | tee "$work/$mode.scheduled-scans"
 nm -C "$work/$mode.a" > "$work/$mode.symbols"
 if grep -q c04Probe "$work/$mode.symbols"; then echo "probe linked into timing archive" >&2; exit 4; fi
 link "$q/time.cpp" "$work/$mode.a" "$work/$mode/time"
done
diff -u <(cut -d ' ' -f1-4 "$work/base.scheduled-scans") \
        <(cut -d ' ' -f1-4 "$work/candidate.scheduled-scans")
echo 'Scheduled-step actor eligibility identical across all six observed ticks.'
# Optional host guard: environment identity must not drift during timed trials.
fingerprint > "$work/env.preperf"; cmp "$work/env.start" "$work/env.preperf"
times="$work/timings.log"
echo 'pair arm wall_ms process_cpu_ms minute events' | tee "$times"
for pair in 1 2 3 4 5; do
 if ((pair%2==1)); then order=(base candidate); else order=(candidate base); fi
 for mode in "${order[@]}"; do
   printf '%s %s ' "$pair" "$mode" | tee -a "$times"
   timeout 90 "$work/$mode/time" "$work/2.bin" 30 "$work/$mode/$pair.save" | tee -a "$times"
 done
 for ext in '' .events .rng; do cmp "$work/base/$pair.save$ext" "$work/candidate/$pair.save$ext"; cmp "$work/base/1.save$ext" "$work/base/$pair.save$ext"; done
done
fingerprint > "$work/env.postperf"; cmp "$work/env.preperf" "$work/env.postperf"
sha256sum "$work/base/1.save" "$work/base/1.save.events" "$work/base/1.save.rng"
echo 'All five 30-day terminal saves, RNG and ordered event streams exactly equal.'
python3 "$q/summarize.py" "$times"
