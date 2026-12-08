#!/usr/bin/env bash
set -euo pipefail
seed=${1:-16616437913577436908}
minutes=${2:-1440}
prefix="matched-${seed}-${minutes}"
./baseline fixture "$seed" 0 "$prefix.initial.bin"
: > "$prefix.runs.txt"
sha256sum "$prefix.initial.bin"
for repetition in 1 2 3; do
 if (( repetition%2 )); then targets=(baseline candidate); else targets=(candidate baseline); fi
 for target in "${targets[@]}"; do
  printf 'target=%s repetition=%s ' "$target" "$repetition" | tee -a "$prefix.runs.txt"
  "./$target" run "$seed" "$minutes" "$prefix.initial.bin" "$prefix.$target.$repetition.bin" | tee -a "$prefix.runs.txt"
  cmp "$prefix.baseline.1.bin" "$prefix.$target.$repetition.bin"
 done
done
sha256sum "$prefix".*.bin
python3 - "$prefix.runs.txt" <<'PY'
from statistics import median
from pathlib import Path
from sys import argv
runs=[dict(pair.split('=',1) for pair in line.split()) for line in Path(argv[1]).read_text().splitlines()]
for k in ['rng_fingerprint','presentation_fingerprint','before','after']:
    assert len({r[k] for r in runs})==1, (k, runs)
for label in ['baseline','candidate']:
    selected=[r for r in runs if r['target']==label]
    print(label, *(f'{k}_median={median(float(r[k]) for r in selected):.3f}' for k in ['wall_ms','cpu_ms','worst_chunk_ms','peak_after_kib','steady_after_kib']), 'peak_rss_max_kib='+str(max(int(r['peak_after_kib']) for r in selected)))
PY
