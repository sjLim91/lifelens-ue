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
git merge-base --is-ancestor "$CANDIDATE" HEAD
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
printf '%s  %s\n' 538422d72157bb8d9fcb76c77cc227f8839a10612781fb80317c84ff150d212f "$probe" | sha256sum --strict --check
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
# isolated local interception only. Both first and reopen are required.
probe_exit=0
timeout --kill-after=10s 120s "$py" "$probe" \
  --base "$tmp/baseline" --candidate "$tmp/candidate" --chrome "$browser" --include-reopen \
  2> "$out/browser-stderr.log" | tee "$out/browser.jsonl" || probe_exit=$?

"$py" - "$out" "$probe_exit" <<'SCOPE'
import json
import pathlib
import re
import sys

root = pathlib.Path(sys.argv[1])
probe_exit = int(sys.argv[2])
rows = [json.loads(line) for line in (root / "browser.jsonl").read_text().splitlines() if line]
cases = ("first", "reopen")
stages = {"baseline": "REPLACED_OLDER", "candidate": "PRESERVED"}
expected = [("SOURCE_CHECK_PASS", None), ("NORMAL_SANDBOX", None)]
expected.extend((stage, case) for case in cases for stage in stages.values())
expected.append(("BROWSER_GATE_PASS", None))
sequence = [(row["stage"], row.get("case")) for row in rows]
sandbox = next((r for r in rows if r["stage"] == "NORMAL_SANDBOX"), {})
terminal = next((r for r in rows if r["stage"] == "BROWSER_GATE_PASS"), {})
accepted = probe_exit == 0 and sequence == expected and bool(sandbox.get("browser")) and terminal.get("publicSite") is False
outcomes = {}
control_kind = "controlled-refresh-before-recovery-ready"
def verified_control(row, predecessor):
    c = row.get("reopenControl")
    if not isinstance(c, dict):
        return None
    envelope = c.get("heldBefore")
    if not (
        c.get("kind") == control_kind and c.get("firstDocumentReady") is False
        and c.get("nativeReadonlyCompleted") is True and c.get("firstTrustedPagehide") is True
        and c.get("reinsertedHold") is False and isinstance(envelope, str)
        and re.fullmatch(r"[0-9a-f]{64}", envelope) and c.get("heldAfterReload") == envelope
        and c.get("durableBefore") == predecessor and c.get("durableAfterReload") == predecessor
    ):
        return None
    return {"kind": control_kind, "initialReady": False, "trustedFirstPagehide": True,
            "oneNativeReadonlyCompletionObserved": True, "holdNotReinserted": True,
            "heldEnvelopeSha256": envelope}

for case in cases:
    arms = {}
    for name, stage in stages.items():
        matches = [r for r in rows if r["stage"] == stage and r.get("case") == case]
        outcome = {"state": "not-reached" if not matches else "invalid"}
        if len(matches) == 1:
            row = matches[0]
            a, b = (row["setup"][label] for label in ("a", "b"))
            slot = row["sidecarAfter"]
            observed = row["observedBeforeExit"]
            events = row["eventsAfterPreExitRead"]
            correct_sidecar = (
                a["minute"] < slot["minute"] < b["minute"]
                and slot["seed"] == b["seed"] and slot["sha"] != b["sha"]
            ) if name == "baseline" else (slot == b)
            pagehide = any(e["kind"] == "browser-pagehide" for e in events)
            control = verified_control(row, a) if case == "reopen" else None
            correct_scope = control is not None if case == "reopen" else row.get("reopenControl") is None
            valid = pagehide and a["minute"] < observed < b["minute"] and correct_sidecar and correct_scope
            outcome = {
                "state": "expected-observed" if valid else "invalid",
                "setup": row["setup"], "observedBeforeExit": observed, "sidecarAfter": slot,
                "durableObservedAfter": row["durableObservedAfter"], "trustedPagehide": pagehide,
                "unforcedWriteEvents": [e for e in events if e["kind"].startswith("unforced-")],
            }
            if case == "reopen":
                outcome["controlledRefresh"] = control
        arms[name] = outcome
    both_valid = all(o["state"] == "expected-observed" for o in arms.values())
    same_setup = both_valid and arms["baseline"]["setup"] == arms["candidate"]["setup"]
    same_envelope = case == "first" or (
        both_valid and arms["baseline"]["controlledRefresh"]["heldEnvelopeSha256"]
        == arms["candidate"]["controlledRefresh"]["heldEnvelopeSha256"]
    )
    outcomes[case] = {"arms": arms, "scenario": "first-native-exit" if case == "first" else control_kind,
                      "matchedSetup": same_setup, "matchedHeldEnvelope": same_envelope if case=="reopen" else None,
                      "passed": both_valid and same_setup and same_envelope}
    accepted = accepted and outcomes[case]["passed"]
print(json.dumps({
    "result": "PASS_CONTROLLED_NATIVE_CHROME_FIRST_AND_PRE_READY_REFRESH" if accepted else "FAIL_CONTROLLED_NATIVE_CHROME_SIDECAR",
    "probeExit": probe_exit, "sandbox": {"verifiedByProbe": bool(sandbox.get("browser")), "chrome": sandbox.get("browser")},
    "route": {"publicSite": False, "sameTab": True, "requiredScenarios": ["first-native-exit", control_kind]},
    "cases": outcomes,
    "stopped": [r.get("reason") for r in rows if r["stage"] == "STOPPED"],
    "setupScope": {"controlledPublicSeedGeneratedAB": True,
                   "productStageTabExitCheckpointUsedByProbe": True,
                   "nativeProductPromotionPutAndTrustedAbortRequiredByProbe": True,
                   "quotaInjectedForExactProofOnly": True},
    "notClaimed": ["naturally occurring storage quota or promotion abort",
                   "a put, abort, or commit after exit when not observed",
                   "reload after an already-ready live document",
                   "real phone, Safari/BFCache, or production Pages interaction"]
}, ensure_ascii=False), flush=True)
raise SystemExit(0 if accepted else 1)
SCOPE
printf 'PASS: first native exit and controlled pre-ready recovery refresh; exact held sidecar preserved after actual trusted pagehide in both.\n' > "$out/status.txt"
