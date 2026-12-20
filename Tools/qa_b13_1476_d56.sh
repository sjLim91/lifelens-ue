#!/usr/bin/env bash
set -euo pipefail
export LC_ALL=C TZ=UTC
unset CC CXX CFLAGS CXXFLAGS CPPFLAGS LDFLAGS CMAKE_GENERATOR CMAKE_TOOLCHAIN_FILE CMAKE_PREFIX_PATH
[[ "$GITHUB_EVENT_NAME" == workflow_dispatch && "$GITHUB_REPOSITORY" == sjLim91/lifelens-ue && "$GITHUB_REF" == refs/heads/validation/b13-1476-d56-exact ]]
[[ "$(git rev-parse HEAD)" == "$GITHUB_SHA" && "$(id -u)" -ne 0 ]]
out="$RUNNER_TEMP/b13-d56-summary.txt"
test ! -e "$out"
stage=preflight
trap 'rc=$?; printf "stage=%s exit=%s\n" "$stage" "$rc" >> "$out"' EXIT
stock="e06f573cb96dead3933f35f837320498b9898cfd"
candidate="942a79b50de80e3be029df5fbbca702fbf3790e6"
seed=874213955
printf 'validation=%s stock=%s candidate=%s seed=%s\n' "$GITHUB_SHA" "$stock" "$candidate" "$seed" > "$out"
(. /etc/os-release; [[ "$ID" == ubuntu && "$VERSION_ID" == 26.04 ]])
test "$(/usr/bin/c++ -dumpfullversion)" = 15.2.0
printf 'compiler=GNU15.2.0 runner=%s official365=not-run\n' "${ImageVersion:-unknown}" >> "$out"
work=$(mktemp -d "$RUNNER_TEMP/b13-d56-private.XXXXXX")
for side in stock candidate; do
  stage="$side-provenance"
  ref="${!side}"
  checkout=".b13-$side"
  test "$(git -C "$checkout" rev-parse HEAD)" = "$ref"
  if [[ "$side" == stock ]]; then expected=670d970f48f42a36c22ae8ef034bb4216b4828d4; else expected=6d13b38e31e4ebeea0a4797d3dfe15d028960146; fi
  test "$(git -C "$checkout" rev-parse HEAD^{tree})" = "$expected"
  test "$(git -C "$checkout" rev-parse HEAD:Source/LifeLensCore/harness/balance_audit.cpp)" = 204db63d9904ff637ef593ab3c13b1b5a88410b5
  test -z "$(git -C "$checkout" status --porcelain -- Source/LifeLensCore)"
  if git -C "$checkout" config --local --get-regexp '^http[.].*[.]extraheader$' >/dev/null; then exit 2; fi
  stage="$side-build"
  mkdir "$work/$side-input" "$work/$side-end"
  timeout 90s cmake -S "$checkout/Source/LifeLensCore" -B "$work/$side-build" -DCMAKE_BUILD_TYPE=Release -DCMAKE_CXX_COMPILER=/usr/bin/c++ > "$work/$side-config.log" 2>&1
  timeout 520s cmake --build "$work/$side-build" --target ll_balance_audit -j2 > "$work/$side-build.log" 2>&1
  stage="$side-d56"
  timeout 720s "$work/$side-build/ll_balance_audit" --seed "$seed" --days 56 --checkpoints 56 --sleep-diagnostics --snapshot-directory "$work/$side-input" > "$work/$side-d56.log" 2>&1
  test "$(grep -c "^CHECKPOINT seed=$seed day=56 minute=81120 " "$work/$side-d56.log")" -eq 1
  test -s "$work/$side-input/day-56.llsave"
  printf '%s d56 bytes=%s sha256=%s\n' "$side" "$(wc -c < "$work/$side-input/day-56.llsave")" "$(sha256sum "$work/$side-input/day-56.llsave" | cut -d ' ' -f 1)" >> "$out"
done
stage=d56-byte-compare
if cmp -s "$work/stock-input/day-56.llsave" "$work/candidate-input/day-56.llsave"; then
  echo 'd56_byte_equal=true' >> "$out"
else
  rc=$?
  test "$rc" = 1
  echo 'd56_byte_equal=false; four_day_trace=not_run; difference_observed_by_m81120_not_attributed' >> "$out"
  exit 0
fi
for side in stock candidate; do
  stage="$side-four-day-trace"
  timeout 180s "$work/$side-build/ll_balance_audit" --seed "$seed" --days 4 --checkpoints 4 --load-snapshot "$work/stock-input/day-56.llsave" --sleep-diagnostics --snapshot-directory "$work/$side-end" --sleep-trace "$work/$side.csv" --sleep-trace-start 81785 --sleep-trace-end 85895 > "$work/$side-trace.log" 2>&1
  test "$(grep -c "^CHECKPOINT seed=$seed day=4 minute=86880 " "$work/$side-trace.log")" -eq 1
  test -s "$work/$side-end/day-4.llsave"
done
stage=trace-summary
python3 - "$work" <<'PY' >> "$out"
import csv, hashlib, json, pathlib, sys
d=pathlib.Path(sys.argv[1])
fields="minute,id,sleep,bladder,hygiene,hunger,thirst,goal,action,penaltyUntilMinute,sleepContext,facilityId,facilityType,distance,exposure,recoveryPerMinute,remainingTicks,lastReplanMinute,lastEndReason,lastEndMinute,lastFailureMinute,lastFailedGoal,routeFailure,x,y,targetX,targetY,hasTarget,arrived,illness".split(",")
def read(side):
    p=d/(side+'.csv')
    with p.open(newline='') as f:
        reader=csv.DictReader(f)
        assert reader.fieldnames==fields
        rows={}
        for x in reader:
            k=int(x['minute']),int(x['id'])
            assert 81785<=k[0]<=85895 and k not in rows and None not in x and None not in x.values()
            rows[k]=x
    assert rows
    return rows,hashlib.sha256(p.read_bytes()).hexdigest()
a,ha=read('stock')
b,hb=read('candidate')
changed=sorted(k for k in a.keys()|b.keys() if a.get(k)!=b.get(k))
first=changed[0] if changed else None
diff=[] if first is None else ([f for f in fields[2:] if a[first][f]!=b[first][f]] if first in a and first in b else ['row-presence'])
print(json.dumps({'observation_window':[81785,85895],'trace_rows':[len(a),len(b)],'trace_sha256':[ha,hb],
'changed_rows':len(changed),'first_observed_difference_minute':first[0] if first else None,
'first_changed_field_names':diff,'d60_same_bytes':(d/'stock-end/day-4.llsave').read_bytes()==(d/'candidate-end/day-4.llsave').read_bytes(),
'cause_proven':False},sort_keys=True))
PY
stage=bounded_trace_completed
