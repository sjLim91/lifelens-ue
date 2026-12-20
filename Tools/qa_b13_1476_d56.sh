#!/usr/bin/env bash
set -euo pipefail
export LC_ALL=C TZ=UTC
unset CC CXX CFLAGS CXXFLAGS CPPFLAGS LDFLAGS CMAKE_GENERATOR CMAKE_TOOLCHAIN_FILE CMAKE_PREFIX_PATH
[[ ( "$GITHUB_EVENT_NAME" == workflow_dispatch || "$GITHUB_EVENT_NAME" == push ) && "$GITHUB_REPOSITORY" == sjLim91/lifelens-ue && "$GITHUB_REF" == refs/heads/validation/b13-1476-d58-boundary ]]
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
stage=known_d56_boundary
input="$work/stock-input/day-56.llsave"
test "$(sha256sum "$input" | cut -d ' ' -f 1)" = 02a0cd14749b4ac0cbb32c5f72f6ef9bcc9bde54fc40f8e82aa3798ab423984a
for side in stock candidate; do
  stage="$side-d58"
  timeout 150s "$work/$side-build/ll_balance_audit" --seed "$seed" --days 2 --checkpoints 2 --load-snapshot "$input" --sleep-diagnostics --snapshot-directory "$work/$side-end" > "$work/$side-d58.log" 2>&1
  test "$(grep -c "^CHECKPOINT seed=$seed day=2 minute=84000 " "$work/$side-d58.log")" -eq 1
  printf '%s d58 bytes=%s sha256=%s\n' "$side" "$(wc -c < "$work/$side-end/day-2.llsave")" "$(sha256sum "$work/$side-end/day-2.llsave" | cut -d ' ' -f 1)" >> "$out"
done
stage=d58_byte_compare
if ! cmp -s "$work/stock-end/day-2.llsave" "$work/candidate-end/day-2.llsave"; then
  echo 'd58_byte_equal=false; focused_trace=not_run; difference_by_m84000_not_attributed' >> "$out"
  exit 0
fi
echo 'd58_byte_equal=true' >> "$out"
for side in stock candidate; do
  stage="$side-conditional-followup"
  mkdir "$work/$side-short"
  timeout 180s "$work/$side-build/ll_balance_audit" --seed "$seed" --days 3 --checkpoints 2,3 --load-snapshot "$input" --sleep-diagnostics --snapshot-directory "$work/$side-short" --sleep-trace "$work/$side-short/sleep.csv" --sleep-trace-start 84017 --sleep-trace-end 84077 > "$work/$side-short.log" 2>&1
  test "$(grep -c "^CHECKPOINT seed=$seed day=2 minute=84000 " "$work/$side-short.log")" -eq 1
  test "$(grep -c "^CHECKPOINT seed=$seed day=3 minute=85440 " "$work/$side-short.log")" -eq 1
  cmp -s "$work/$side-short/day-2.llsave" "$work/$side-end/day-2.llsave"
done
stage=focused_summary
python3 - "$work" <<'PY' >> "$out"
import csv,json,pathlib,sys
root=pathlib.Path(sys.argv[1])
def values(side):
    with (root/(side+"-short")/"sleep.csv").open(newline="") as f:
        d={}
        for row in csv.DictReader(f):
            k=(int(row["minute"]),int(row["id"]))
            assert 84017<=k[0]<=84077 and k not in d and None not in row and None not in row.values()
            d[k]=row
    assert {m for m,_ in d}==set(range(84017,84078))
    return d
a,b=values("stock"),values("candidate")
changed=sorted(k for k in a.keys()|b.keys() if a.get(k)!=b.get(k))
first=changed[0][0] if changed else None
fields=sorted({f for k in changed if k[0]==first for f in (['row_presence'] if k not in a or k not in b else [f for f in a[k] if a[k][f]!=b[k][f]])})
print(json.dumps({'window':[84017,84077],'rows':[len(a),len(b)],'first_observed_difference':first,
 'first_resident_ids':sorted({k[1] for k in changed if k[0]==first}),'first_changed_field_names':fields,
 'd59_byte_equal':(root/'stock-short/day-3.llsave').read_bytes()==(root/'candidate-short/day-3.llsave').read_bytes(),
 'installation_guard_observed':False,'cause_proven':False},sort_keys=True))
PY
stage=focused_summary_completed
