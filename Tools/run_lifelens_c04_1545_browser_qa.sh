#!/usr/bin/env bash
set -euo pipefail

# Source handoff only. Validates exactly one approved candidate; never pushes,
# merges, deploys, reads a real profile, or publishes generated save bytes.
root=$(git rev-parse --show-toplevel)
cd "$root"
out="$root/artifacts/c04-held-exit-1545"
mkdir -p "$out"
printf 'STOPPED: exact Chrome sidecar acceptance not yet complete.\n' > "$out/status.txt"
[[ "$GITHUB_ACTIONS" == true && "$GITHUB_REPOSITORY" == sjLim91/lifelens-ue ]]
[[ ( "$GITHUB_EVENT_NAME" == workflow_dispatch || "$GITHUB_EVENT_NAME" == push ) && "$GITHUB_REF" == refs/heads/validation/c04-held-exit-1545-e58a6799 ]]
[[ "$(id -u)" -ne 0 ]]
(. /etc/os-release; [[ "$ID" == ubuntu && "$VERSION_ID" == 26.04 ]]; printf '%s %s\n' "$ID" "$VERSION_ID") > "$out/runner.txt"
test "$(node --version)" = v24.22.3
node --version >> "$out/runner.txt"
test "$(git rev-parse HEAD)" = "$GITHUB_SHA"
test "$(git rev-list --parents -n 1 HEAD)" = "$GITHUB_SHA $CANDIDATE"
test "$(git rev-parse "$BASELINE^{tree}")" = "$BASELINE_TREE"
test "$(git rev-parse "$CANDIDATE^{tree}")" = "$CANDIDATE_TREE"
git merge-base --is-ancestor "$BASELINE" "$CANDIDATE"
test "$(git rev-parse "$CANDIDATE:web")" = "$(git rev-parse HEAD:web)"
test "$(git rev-parse "$CANDIDATE:Source/LifeLensCore")" = "$(git rev-parse "$BASELINE:Source/LifeLensCore")"
diff -u <(printf '%s\n' 'web/src/observer-engine.ts' 'web/tests/runtime-resilience/paused-world.mjs') \
  <(git diff --no-renames --name-only "$BASELINE" "$CANDIDATE")
diff -u <(printf '%s\n' '.github/workflows/field-visual-qa.yml' \
  'Tools/lifelens-1545-generated-v8-pagehide.py' 'Tools/run_lifelens_c04_1545_browser_qa.sh') \
  <(git diff --no-renames --name-only "$CANDIDATE" HEAD)

pages="$root/.c04-1545-immutable-pages"
test "$(git -C "$pages" rev-parse HEAD)" = "$PAGES_SHA"
for checkout in "$root" "$pages"; do
  if git -C "$checkout" config --local --get-regexp '^http[.].*[.]extraheader$' >/dev/null 2>&1; then
    echo 'STOPPED: checkout retained request credentials' >&2
    exit 1
  fi
done

probe="$root/Tools/lifelens-1545-generated-v8-pagehide.py"
py="$RUNNER_TEMP/c04-1545-probe-venv/bin/python"
printf '%s  %s\n' 6ddde15dc697cf6e7161ef29df4535e91024fa092fd11d3df16dd9e4a4b6a87c "$probe" | sha256sum --strict --check
# Same executable discovery as #1557. The probe requires chromium_sandbox=True and
# verifies real chrome://sandbox namespace and seccomp rows; no fallback is allowed.
browser=$(command -v google-chrome)
test -x "$browser"
"$browser" --version >> "$out/runner.txt"
{
  printf 'validation=%s\nbaseline=%s\nbaseline_tree=%s\nbaseline_web=%s\ncandidate=%s\ncandidate_tree=%s\ncandidate_web=%s\ncore_tree=%s\npages=%s\ncore=%s\nreader_floor=%s\n' \
    "$GITHUB_SHA" "$BASELINE" "$BASELINE_TREE" "$(git rev-parse "$BASELINE:web")" \
    "$CANDIDATE" "$CANDIDATE_TREE" "$(git rev-parse "$CANDIDATE:web")" \
    "$(git rev-parse "$CANDIDATE:Source/LifeLensCore")" "$PAGES_SHA" "$CORE_SHA" "$VITE_LIFELENS_RUNTIME_FLOOR"
  sha256sum "$probe" "$root/Tools/run_lifelens_c04_1545_browser_qa.sh" \
    "$root/.github/workflows/field-visual-qa.yml"
} > "$out/source-provenance.txt"

tmp=$(mktemp -d "$RUNNER_TEMP/lifelens-c04-1545-exact.XXXXXX")
git -c advice.detachedHead=false worktree add --detach "$tmp/baseline" "$BASELINE"
git -c advice.detachedHead=false worktree add --detach "$tmp/candidate" "$CANDIDATE"

# #1557 locked runtime, compatibility reader, vendor assets, and exact npm staging.
check_git_blob() {
  local dir="$1" file="$2" expected="$3"
  test -f "$dir/$file" && test ! -L "$dir/$file"
  test "$(git -C "$dir" hash-object "$file")" = "$expected"
}
check_disk_blob() {
  test "$(git hash-object "$1")" = "$2"
}

compat="runtime-compat/$VITE_LIFELENS_RUNTIME_FLOOR"
test "$(git -C "$pages" rev-parse HEAD:runtime/SHA256SUMS.txt)" = d07faa0ca523f461415170e8f57f5ee833cf2ada
test "$(git -C "$pages" rev-parse "HEAD:$compat/SHA256SUMS.txt")" = 34a63ae237310e280cbcba50dcc9753e1b2d513f
check_git_blob "$pages" runtime/RUNTIME_COMMIT.txt 0b74cc1ca0d091fddc1fa1dc3a154478d7b6f5bb
test "$(cat "$pages/runtime/RUNTIME_COMMIT.txt")" = "$CORE_SHA"
test "$(cat "$pages/$compat/RUNTIME_COMMIT.txt")" = "$VITE_LIFELENS_RUNTIME_FLOOR"
cat > "$out/runtime-expected.sha256" <<'HASHES'
d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642  lifelens_core.js
5a21656c426345d0fb33a432672470a3a385989d6c6ef88f309446bf4418f2a7  lifelens_core.wasm
HASHES
(cd "$pages/runtime" && sha256sum --strict --check "$out/runtime-expected.sha256")
(cd "$pages/$compat" && sha256sum --strict --check SHA256SUMS.txt)
for content in runtime "$compat"; do
  for file in RUNTIME_COMMIT.txt SHA256SUMS.txt lifelens_core.js lifelens_core.wasm; do
    test -s "$pages/$content/$file" && test ! -L "$pages/$content/$file"
  done
done

stage_and_build() {
  local dir="$1" mode="$2" expected_ref="$3" content file
  test "$(git -C "$dir" rev-parse HEAD)" = "$expected_ref"
  test -z "$(git -C "$dir" status --porcelain --untracked-files=no)"
  check_git_blob "$dir" web/package-lock.json d8558ced896547ca6e77ce67ba192af647483289
  check_git_blob "$dir" web/scripts/install-ci-dependencies.sh c99efb0d278948e9850c50c2747dd8f68e86761d
  check_git_blob "$dir" Tools/prepare_web_character_assets.py 15500b71d28f64060ec40309fa1af17963830f31
  (
    cd "$dir/web"
    # Existing exact lockfile is complete (194 public packages); fail if another
    # registry, a credentials URL, or an unpinned package enters the graph.
    node --input-type=module <<'LOCKFILE'
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const resolved=Object.values(JSON.parse(readFileSync('package-lock.json','utf8')).packages).filter(p=>p.resolved);
assert.equal(resolved.length,194);
for(const p of resolved){
 const u=new URL(p.resolved);
 assert.equal(u.origin,'https://registry.npmjs.org');
 assert(!u.username&&!u.password&&/^sha512-/.test(p.integrity??''));
}
LOCKFILE
    # npm must not load one config path twice, even when both are blank.
    : > "$tmp/npm-user.rc"
    : > "$tmp/npm-global.rc"
    npm_config_registry=https://registry.npmjs.org npm_config_userconfig="$tmp/npm-user.rc" npm_config_globalconfig="$tmp/npm-global.rc" \
      bash scripts/install-ci-dependencies.sh
  ) > "$out/$mode-install.log" 2>&1
  for content in runtime "$compat"; do
    test ! -e "$dir/web/public/$content"
    mkdir -p "$dir/web/public/$content"
    for file in RUNTIME_COMMIT.txt SHA256SUMS.txt lifelens_core.js lifelens_core.wasm; do
      cp -- "$pages/$content/$file" "$dir/web/public/$content/$file"
    done
  done
  local vendor=web/public/vendor/characters pin
  mkdir -p "$dir/$vendor"
  for pin in b3fd79533fdb9fcedd077744f7e120920eb6cc97:character.glb \
    4fccf561b9b2ef73f611efe21981ef8739080065:ual1.glb \
    dc684c2a664927964307e8eb7b27b0000ebf6a18:ual2.glb; do
    file=${pin#*:}
    check_git_blob "$pages" "vendor/characters/$file" "${pin%%:*}"
    cp -- "$pages/vendor/characters/$file" "$dir/$vendor/$file"
    check_disk_blob "$dir/$vendor/$file" "${pin%%:*}"
  done
  # The existing asset preparation script checks these exact already-staged
  # blobs and therefore never calls its downloadable fallback.
  (cd "$dir"; env -u APPDEPLOY_VITE_OUT_DIR -u APPDEPLOY_VITE_SOURCEMAP npm --prefix web run build) \
    > "$out/$mode-build.log" 2>&1
  local dist="$dir/web/dist"
  test "$(cat "$dist/runtime/RUNTIME_COMMIT.txt")" = "$CORE_SHA"
  test "$(cat "$dist/$compat/RUNTIME_COMMIT.txt")" = "$VITE_LIFELENS_RUNTIME_FLOOR"
  check_git_blob "$dist" runtime/SHA256SUMS.txt d07faa0ca523f461415170e8f57f5ee833cf2ada
  check_git_blob "$dist" "$compat/SHA256SUMS.txt" 34a63ae237310e280cbcba50dcc9753e1b2d513f
  (cd "$dist/runtime" && sha256sum --strict --check "$out/runtime-expected.sha256")
  (cd "$dist/$compat" && sha256sum --strict --check SHA256SUMS.txt)
  for pin in b3fd79533fdb9fcedd077744f7e120920eb6cc97:character.glb \
    4fccf561b9b2ef73f611efe21981ef8739080065:ual1.glb \
    dc684c2a664927964307e8eb7b27b0000ebf6a18:ual2.glb; do
    check_disk_blob "$dist/vendor/characters/${pin#*:}" "${pin%%:*}"
  done
}

stage_and_build "$tmp/baseline" baseline "$BASELINE"
stage_and_build "$tmp/candidate" candidate "$CANDIDATE"

# No public page, live Vite server, browser download, private profile, seed ZIP,
# or preflight fixture rerun. Chrome serves the twins through the probe's
# isolated local interception only. First case is the intentionally narrow gate.
timeout --kill-after=10s 120s "$py" "$probe" \
  --base "$tmp/baseline" --candidate "$tmp/candidate" --chrome "$browser" \
  2> "$out/browser-stderr.log" | tee "$out/browser.jsonl"

"$py" - "$out" <<'SCOPE'
import json
import pathlib
import sys

root = pathlib.Path(sys.argv[1])
rows = [json.loads(line) for line in (root / "browser.jsonl").read_text().splitlines() if line]
expected = ["SOURCE_CHECK_PASS", "NORMAL_SANDBOX", "REPLACED_OLDER", "PRESERVED", "BROWSER_GATE_PASS"]
assert [r["stage"] for r in rows] == expected
source, sandbox, baseline, candidate, end = rows
assert sandbox.get("browser") and end["publicSite"] is False
assert baseline["case"] == candidate["case"] == "first" and baseline["setup"] == candidate["setup"]
a, b = (baseline["setup"][label] for label in ("a", "b"))
for arm in (baseline, candidate):
    assert a["minute"] < arm["observedBeforeExit"] < b["minute"]
    assert any(e["kind"] == "browser-pagehide" for e in arm["eventsAfterPreExitRead"])
assert a["minute"] < baseline["sidecarAfter"]["minute"] < b["minute"]
assert baseline["sidecarAfter"]["sha"] != b["sha"]
assert candidate["sidecarAfter"] == b
print(json.dumps({
    "result": "PASS_CONTROLLED_NATIVE_CHROME_SIDECAR_FIRST",
    "sandbox": {"verifiedByProbe": True, "chrome": sandbox["browser"]},
    "route": {"publicSite": False, "sameTab": True, "firstCaseOnly": True,
              "baselineEarlierMinute": baseline["observedBeforeExit"],
              "candidateEarlierMinute": candidate["observedBeforeExit"]},
    "setup": {"controlledPublicSeedGeneratedAB": baseline["setup"],
              "productStageTabExitCheckpointUsedByProbe": True,
              "nativeProductPromotionPutAndTrustedAbortRequiredByProbe": True,
              "quotaInjectedForExactProofOnly": True},
    "witness": {"baselineLostBHandoff": True, "candidatePreservedExactBytes": True,
                "unforcedWriteEvents": {name:[e for e in row["eventsAfterPreExitRead"]
                    if e["kind"].startswith("unforced-")] for name,row in (("baseline",baseline),("candidate",candidate))}},
    "notClaimed": ["naturally occurring storage quota or promotion abort",
                   "a put, abort, or commit after exit when not observed",
                   "reopen, real phone, Safari/BFCache, production Pages interaction"]
}, ensure_ascii=False))
SCOPE
printf 'PASS: first controlled native Chromium case only; exact held sidecar preserved after actual trusted pagehide.\n' > "$out/status.txt"
