#!/usr/bin/env bash
set -euo pipefail
root=$(git rev-parse --show-toplevel)
cd "$root"
out="$root/artifacts/c04-ext9-fallback"
mkdir -p "$out"
printf 'STOPPED: scoped real Chrome evidence not yet complete.\n' > "$out/status.txt"
[[ "$GITHUB_ACTIONS" == true && "$GITHUB_REPOSITORY" == sjLim91/lifelens-ue &&
   "$GITHUB_EVENT_NAME" == push && "$GITHUB_REF" == refs/heads/validation/c04-ext9-floor-cc5b3a0d ]]
[[ "$(id -u)" -ne 0 && "$(git rev-parse HEAD)" == "$GITHUB_SHA" ]]
(. /etc/os-release; [[ "$ID" == ubuntu && "$VERSION_ID" == 26.04 ]]
 printf '%s %s\n' "$ID" "$VERSION_ID") > "$out/runner.txt"
test "$(node --version)" = v24.22.3
node --version >> "$out/runner.txt"
base=cc5b3a0d6725eb95e682e8c06fdd16294e380c82
pages_ref=53cc1484aa649c374b4f729d0d416c1bd241bc2e
pages="$root/.ext9-public-pages"
floor=4543e71b3aad26444b0b3567ebfe2b60e49ee177
test "$(git rev-parse "$base^{tree}")" = 526b73239f370b1ddfe9ad12c1f9349e64797022
git merge-base --is-ancestor "$base" HEAD
diff -u <(printf '%s\n' '.github/workflows/c04-ext9-fallback-qa.yml' 'Tools/c04-ext9-fallback-browser.py' \
          'Tools/c04-ext9-fallback-input.mjs' 'Tools/run_c04_ext9_fallback_browser.sh') \
          <(git diff --no-renames --name-only "$base" HEAD)
test "$(git rev-parse "$base:web")" = "$(git rev-parse HEAD:web)"
test "$(git rev-parse "$base:Source/LifeLensCore")" = "$(git rev-parse HEAD:Source/LifeLensCore)"
test "$(git -C "$pages" rev-parse HEAD)" = "$pages_ref"
test "$(git -C "$pages" rev-parse 'HEAD^{tree}')" = d77e09552e202afd0d6984690a745a3e9cfc54b0
for d in "$root" "$pages"; do
  if git -C "$d" config --local --get-regexp '^http[.].*[.]extraheader$' >/dev/null 2>&1; then
    echo 'STOPPED: checkout retained credentials' >&2; exit 1
  fi
done
live=$(timeout 25s git ls-remote --exit-code --refs origin refs/heads/main | awk '$2=="refs/heads/main" {print $1}')
printf 'base=%s\nobserved_main=%s\npages=%s\nvalidated=%s\n' "$base" "$live" "$pages_ref" "$GITHUB_SHA" > "$out/provenance.txt"
if [[ "$live" != "$base" ]]; then
  printf 'STOPPED: current main differs from fixed test pair. No browser ran.\n' > "$out/status.txt"
  exit 1
fi
p="$root/Tools/c04-ext9-fallback-browser.py"
g="$root/Tools/c04-ext9-fallback-input.mjs"
store="$root/web/src/runtime/offline-world-store.ts"
test "$(git hash-object "$store")" = 871e48abd8cdf9b13b7934037f9f1620c23f8072
printf '%s  %s\n' a38ffee4db70e15410ade4ada1c3a7e651f74d9f3b4438703013f614c5555371 "$p" 87170399f7124b9805bbf22deb781ba75847ec5f051fa5bf71b047f64dbdc261 "$g" | sha256sum --strict --check
sha256sum "$p" "$g" "$store" "$root/Tools/run_c04_ext9_fallback_browser.sh" >> "$out/provenance.txt"
tmp=$(mktemp -d "$RUNNER_TEMP/c04-ext9-fixture.XXXXXX")
trap 'rm -rf -- "$tmp"' EXIT
node "$g" "$pages/runtime/lifelens_core.js" "$pages/runtime-compat/$floor/lifelens_core.wasm" \
  "$pages/runtime/lifelens_core.wasm" "$store" "$tmp" > "$out/input-provenance.jsonl" 2> "$out/native-stderr.log"
test -s "$tmp/A.sim" && test -s "$tmp/B.sim" && test -s "$tmp/ordinary-exit-stage.js"
stage_sha=$(sha256sum "$tmp/ordinary-exit-stage.js" | awk '{print $1}')
printf '%s\n' "$stage_sha" > "$out/stage-module-sha256.txt"
browser=$(command -v google-chrome)
test -x "$browser"
"$browser" --version >> "$out/runner.txt"
py="$RUNNER_TEMP/c04-ext9-venv/bin/python"
timeout --kill-after=10s 100s "$py" "$p" --pages "$pages" --fixture "$tmp" --chrome "$browser" --stage-sha256 "$stage_sha" \
  2> "$out/browser-stderr.log" | tee "$out/browser.jsonl"
"$py" - "$out/browser.jsonl" <<'SCOPE' > "$out/scope-summary.json"
import json,sys
from pathlib import Path
rows=[json.loads(x) for x in Path(sys.argv[1]).read_text().splitlines() if x]
want={"healthy-promotion":"B_DURABLE_AFTER_ONE_NATIVE_COMMIT",
      "fallback":"EXACT_A_UNCHANGED_B_PENDING_REMOVED_ZERO_NEW_WRITES",
      "healthy-durable-B-reopen":"EXACT_EXISTING_DURABLE_B_READ_WITH_ZERO_WRITES"}
assert [r["stage"] for r in rows]==["NORMAL_SANDBOX"]+["OBSERVED"]*3+["SCOPED_RESULT"]
assert {r["case"]:r["observedOutcome"] for r in rows[1:4]}==want
assert rows[-1]["separateReopenIsNotRecoveryOfDroppedB"] is True
assert rows[-1]["irreversibleLossProven"] is False and rows[-1]["publicPageInteracted"] is False
print(json.dumps({"results":want,"scope":"native Chrome exact static Pages on isolated origin only",
                  "primaryUnavailable":"controlled only in local app route","irreversibleLossProven":False,
                  "publicDataTouched":False,"productPromoted":False},ensure_ascii=False))
SCOPE
printf 'PASS: controlled compatible floor removed exact pending B while leaving native durable A untouched; separate healthy B read confirmed. No actual user data.\n' > "$out/status.txt"
