#!/usr/bin/env bash
set -euo pipefail

# Source handoff only. Validates only a pinned baseline and candidate; never pushes,
# merges, deploys, reads a real profile, or publishes generated save bytes.
root=$(git rev-parse --show-toplevel)
cd "$root"
out="$root/artifacts/c03-controlled-1535"
mkdir -p "$out"
printf 'STOPPED: exact controlled Chromium acceptance not yet complete.\n' > "$out/status.txt"
[[ "$GITHUB_ACTIONS" == true && "$GITHUB_REPOSITORY" == sjLim91/lifelens-ue ]]
[[ ( "$GITHUB_EVENT_NAME" == workflow_dispatch || "$GITHUB_EVENT_NAME" == push ) && "$GITHUB_REF" == refs/heads/validation/c03-controlled-1535-3930 ]]
[[ "$(id -u)" -ne 0 ]]
(. /etc/os-release; [[ "$ID" == ubuntu && "$VERSION_ID" == 26.04 ]]; printf '%s %s\n' "$ID" "$VERSION_ID") > "$out/runner.txt"
test "$(node --version)" = v24.22.3
node --version >> "$out/runner.txt"
test "$(git rev-parse HEAD)" = "$GITHUB_SHA"
git merge-base --is-ancestor "$CANDIDATE" HEAD
test "$(git rev-parse "$BASELINE^{tree}")" = "$BASELINE_TREE"
test "$(git rev-parse "$CANDIDATE^{tree}")" = "$CANDIDATE_TREE"
git merge-base --is-ancestor "ed96aba1a4b7c8a0b1146eff96f775d610a3b1ba" "$CANDIDATE"
test "$(git show -s --format=%P "$CANDIDATE")" = "ed96aba1a4b7c8a0b1146eff96f775d610a3b1ba $BASELINE"
git merge-base --is-ancestor "$BASELINE" "$CANDIDATE"
test "$(git rev-parse "$CANDIDATE:web")" = "$(git rev-parse HEAD:web)"
test "$(git rev-parse "$CANDIDATE:Source/LifeLensCore")" = "$(git rev-parse "$BASELINE:Source/LifeLensCore")"
test "$(git rev-parse "$BASELINE:Source/LifeLensCore")" = 06678d441a61b2e6ba218c637aa9b72f3c7da141
# Preserve exact #1570 observation and focused regression; it is not a writer.
for pair in 'web/src/runtime/world-session.ts:1bc216685cad253bca8a6c42add6bf0fce3ad2aa' \
            'web/tests/runtime-resilience/world-session.mjs:fe813f31ff4232c0031a35fa152f6493ea89b040'; do
  file=${pair%:*}; expected=${pair##*:}
  test "$(git rev-parse "$BASELINE:$file")" = "$expected"
  test "$(git rev-parse "$CANDIDATE:$file")" = "$expected"
done
diff -u <(printf '%s\n' 'web/src/runtime/offline-world-store.ts' 'web/tests/runtime-resilience/offline-world.mjs') \
  <(git diff --no-renames --name-only "$BASELINE" "$CANDIDATE")
diff -u <(printf '%s\n' '.github/workflows/field-visual-qa.yml' \
  'Tools/lifelens-1535-controlled-v9-browser.py' 'Tools/lifelens-1535-dating-setup.cpp' \
  'Tools/lifelens-1535-generate-v9.mjs' 'Tools/run_lifelens_c03_1535_browser_qa.sh') \
  <(git diff --no-renames --name-only "$CANDIDATE" HEAD)

pages="$root/.c03-1535-immutable-pages"
test "$(git -C "$pages" rev-parse HEAD)" = "$PAGES_SHA"
for checkout in "$root" "$pages"; do
  if git -C "$checkout" config --local --get-regexp '^http[.].*[.]extraheader$' >/dev/null 2>&1; then
    echo 'STOPPED: checkout retained request credentials' >&2
    exit 1
  fi
done

probe="$root/Tools/lifelens-1535-controlled-v9-browser.py"
py="$RUNNER_TEMP/c03-1535-probe-venv/bin/python"
printf '%s  %s\n' 351ba99f571caf59b082f79aba2326ec050152fc6e6d9f1775753466f5c3a82c "$probe" | sha256sum --strict --check
generator="$root/Tools/lifelens-1535-generate-v9.mjs"
setup="$root/Tools/lifelens-1535-dating-setup.cpp"
printf '%s  %s\n' 280e3c31e35c4009203821ab46af190b003d525813a2b20e49babd1fa1026632 "$generator" 524b98a17d9cceec69c18ac2486e986e5a2e878fbe0c6455c42c87ffe2096f51 "$setup" | sha256sum --strict --check
# Read-only drift signal. A historical pair is not evidence for a newer Web bundle.
live_main=$(timeout 30s git ls-remote --exit-code --refs origin refs/heads/main | awk '$2=="refs/heads/main" {print $1}')
[[ "$live_main" =~ ^[0-9a-f]{40}$ ]]
if [[ "$live_main" != "$BASELINE" ]]; then
  printf 'observed_main=%s\nsource_pair_base=%s\ndrift=main advanced: repin verified Pages first\n' "$live_main" "$BASELINE" > "$out/main-drift.txt"
  printf 'STOPPED: no browser or rebuild on a stale pinned main.\n' > "$out/status.txt"
  exit 1
fi
printf 'observed_main=%s\nsource_pair_base=%s\ndrift=none\n' "$live_main" "$BASELINE" > "$out/main-drift.txt"
live_product_head=$(timeout 30s git ls-remote --exit-code --refs origin refs/heads/dot/c03-checkpoint-exact-string-revalidation | awk '$2=="refs/heads/dot/c03-checkpoint-exact-string-revalidation" {print $1}')
test "$live_product_head" = ed96aba1a4b7c8a0b1146eff96f775d610a3b1ba
printf 'unchanged_product_head=%s\ncomparison_signature=unsigned; QA input only\nproduct_ref_promoted=false\n' "$live_product_head" > "$out/approval-scope.txt"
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
  sha256sum "$probe" "$root/Tools/run_lifelens_c03_1535_browser_qa.sh" \
    "$root/.github/workflows/field-visual-qa.yml" "$generator" "$setup"
} > "$out/source-provenance.txt"

tmp=$(mktemp -d "$RUNNER_TEMP/lifelens-c03-1535-exact.XXXXXX")
cleanup() {
  git worktree remove --force "$tmp/baseline" 2>/dev/null || true
  git worktree remove --force "$tmp/candidate" 2>/dev/null || true
  rm -rf -- "$tmp"
}
trap cleanup EXIT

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
for mode in baseline candidate; do
  (cd "$tmp/$mode" && node web/tests/runtime-resilience/offline-world.mjs) > "$out/$mode-offline-world.log" 2>&1
  (cd "$tmp/$mode" && node web/tests/runtime-resilience/world-session.mjs) > "$out/$mode-world-session.log" 2>&1
done

fixture="$tmp/generated-only"
mkdir -m 700 -- "$fixture"
core="$tmp/baseline/Source/LifeLensCore"
test "$(git hash-object "$core/tests/test_family_planning_choice.cpp")" = bbd16f1683efa4cc3dc7d14a51e51eb9fb29941c
test "$(git hash-object "$core/CMakeLists.txt")" = 3ec7f5f155052f64b30750285da116c607741a36
# Prefer the same GCC major as the original sample when the official image has it.
# No installation/binary fallback; all three original SHA pins are required below.
if command -v g++-14 >/dev/null; then compiler=$(command -v g++-14); else compiler=$(command -v g++); fi
"$compiler" --version | sed -n '1p' >> "$out/runner.txt"
sources=(Simulation ResidentMind CognitiveCausalJournal ResidentProductionPlan
  ContextActionRuntime CivilizationKnowledgeTransmission SocietyEconomy SimulationSnapshot SimulationSnapshotCodec WebClientBridge)
core_files=()
for source in "${sources[@]}"; do core_files+=("$core/src/$source.cpp"); done
printf 'native compiler flags: -std=c++17 -O0 -UNDEBUG -ffp-contract=off\n' > "$out/generator-provenance.txt"
printf 'setup source blob: bbd16f1683efa4cc3dc7d14a51e51eb9fb29941c\n' >> "$out/generator-provenance.txt"
"$compiler" -std=c++17 -O0 -UNDEBUG -ffp-contract=off -I"$core/include" -I"$core/tests" \
  "$setup" "${core_files[@]}" -o "$fixture/existing-dating-setup-only" > "$out/native-build.log" 2>&1
LIFELENS_FAMILY_GUARDED_FIXTURE_PREFIX="$fixture/" "$fixture/existing-dating-setup-only" > "$out/native-generator.log" 2>&1
node "$generator" "$pages/runtime" "$fixture" > "$out/generated-receipt.json" 2> "$out/generator-stderr.log"

# Only generated inputs, two exact builds and normal sandbox Chrome. Artifact
# output contains logs, hashes and counters only; temporary inputs are removed.
probe_exit=0
timeout --kill-after=10s 165s "$py" "$probe" \
  --base-tree "$tmp/baseline" --candidate-tree "$tmp/candidate" --chrome "$browser" \
  --v9 "$fixture/generated-synthetic-v9.bin" --v8 "$fixture/generated-normalized-v8.bin" \
  2> "$out/browser-stderr.log" | tee "$out/browser.jsonl" || probe_exit=$?
"$py" - "$out" "$probe_exit" <<'SCOPE' > "$out/scope-summary.json"
import json
import pathlib
import sys

out=pathlib.Path(sys.argv[1])
exit_code=int(sys.argv[2])
rows=[json.loads(line) for line in out.joinpath("browser.jsonl").read_text().splitlines() if line]
expected=[("LOCALLY_GENERATED_INPUT_PINS_PASS",None,None),("SANDBOX_PASS",None,None)]
expected.extend((stage,arm,version) for arm in ("baseline","candidate") for stage,version
                in (("FUNCTIONAL_PASS",9),("FUNCTIONAL_PASS",8),("CORRUPT_CONTROL_PASS",None)))
expected.append(("BROWSER_GATE_PASS",None,None))
seen=[(r.get("stage"),r.get("arm"),r.get("recordVersion")) for r in rows]
active=exit_code==0 and expected==seen
if active:
    for r in rows:
        if r["stage"]=="FUNCTIONAL_PASS":
            count=3 if r["arm"]=="baseline" else 2
            active=active and r["trustedCommit"]==1 and r["nativeNewDocument"] is True and r["appReadMatches"] is True \
                and r["newDocumentWritesBeforeVerification"]==0 and r["canonicalScanScope"]=="pinned-synthetic-one-pad-only" and r["canonicalScanStarts"]=={"initial":1,"transaction":count-1,"total":count}
        if r["stage"]=="CORRUPT_CONTROL_PASS":
            active=active and r["trustedCommit"]==0 and r["corruptWebGrammarRejected"] is True and r["preservedExactCorruptRow"] is True
    live=rows[-1]
    active=active and live["controlledSyntheticOnly"] is True and all(live[k] is False for k in
        ("priorApprovedV9Verified","publicPagesInteraction","memoryOrLatencyMeasured","realPhone"))
print(json.dumps({"result":"PASS_CONTROLLED_SYNTHETIC_CHROME_PAIR" if active else "FAIL_OR_STOPPED",
                  "probeExit":exit_code,"scope":"locally generated v9 and normalized v8 only",
                  "sequence":seen,"previousOriginalVerified":False,"latestMainAccepted":False,
                  "publicSite":False,"performanceMeasured":False,"receiptDisplayIndependentlyAcceptedByThisRun":False,"compiledBrowserResult":rows},ensure_ascii=False))
raise SystemExit(0 if active else 1)
SCOPE
printf 'PASS: controlled synthetic v9 and normalized v8 native Chrome map switch/one commit/exact fresh read; corrupt control preserved. Not older- or latest-main product acceptance.\n' > "$out/status.txt"
