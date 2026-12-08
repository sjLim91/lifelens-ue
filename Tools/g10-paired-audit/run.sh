set -euo pipefail
base=$1; head=$2; chrome=$3; fixture=$4; out=$5
export CHROMIUM_EXECUTABLE="$chrome" CHROMIUM_BIN="$chrome" PLAYWRIGHT_ROOT="$RUNNER_TEMP/g10-perf"
export BASE_SHA="$BASE_COMMIT" HEAD_SHA="$CANDIDATE_COMMIT" REPS=4 SAMPLE_MS=6500
helper=Tools/g10-paired-audit
status=0
"$RUNNER_TEMP/g10-py/bin/python" "$helper/smoke.py" "$base/" "$head/" "$fixture" "$out/visual" || status=1
node "$helper/prepare.mjs" "$head" "$fixture" "$RUNNER_TEMP/g10-save.json" "$RUNNER_TEMP/g10-truth.json"
for mode in field safe; do
  RENDER_MODE="$mode" node "$helper/perf.mjs" "$base/" "$head/" "$RUNNER_TEMP/g10-save.json" "$RUNNER_TEMP/g10-truth.json" "$out/perf-$mode.jsonl" || status=1
done
exit "$status"
