#!/usr/bin/env bash
set -euo pipefail
root=$(git rev-parse --show-toplevel)
cd "$root"
tool="$root/Tools/a12-1534-chromium"
out="$root/artifacts/a12-1534-chromium"
mkdir -p "$out"
stage=preflight
trap 'r=$?; if [[ $r != 0 ]]; then printf "STOPPED stage=%s exit=%s no actual Chromium acceptance\n" "$stage" "$r" >"$out/status.txt";fi' EXIT
printf 'Preflight only: do not treat as Chrome acceptance.\n' >"$out/status.txt"
base=ff290afde5ff39eb4ec4f0c5541949eaa72dfc6b
candidate=fa68b5cf9cd6f3654dab699a0ccd618ba03d111a
baseline_tree=a69f770dcbb21b3b201cddd8d10b9ef89ac2f965
candidate_tree=3fd1e4905580fd9be8662e1c0741c2addf447be5
b="$root/.a12-baseline"
runtime="$RUNNER_TEMP/a12-base-artifact"
candidate_runtime="$RUNNER_TEMP/a12-fa68-artifact"
[[ "$GITHUB_ACTIONS" == true && "$GITHUB_REPOSITORY" == sjLim91/lifelens-ue && "$GITHUB_REF" == refs/heads/validation/a12-1534-production-membership-browser ]]
[[ "$GITHUB_EVENT_NAME" == push || "$GITHUB_EVENT_NAME" == workflow_dispatch ]]
[[ "$(id -u)" -ne 0 && "${ImageOS:-}" == ubuntu26 && "${ImageVersion:-}" == 20261214.36.1 ]]
test "$(git rev-parse HEAD)" = "$GITHUB_SHA"
git merge-base --is-ancestor "$candidate" HEAD
test "$(git rev-parse "$candidate^{tree}")" = e009c88c1fce4be0c2c43ed1ac71f7dc526369e8
test "$(git rev-parse "$candidate:Source/LifeLensCore")" = "$candidate_tree"
test "$(git -C "$b" rev-parse HEAD)" = "$base"
test "$(git -C "$b" rev-parse HEAD:Source/LifeLensCore)" = "$baseline_tree"
test "$(git -C "$b" hash-object Source/LifeLensCore/CMakeLists.txt)" = d619931998bed303a435e11f7df1bb2b84278194
test "$(git -C "$b" rev-parse HEAD^{tree})" = 44556eacd7e25d7404814fe704a905cb52ef6b10
test "$(git rev-parse "$candidate:web")" = 1a806152ee47f0d42b74b043c058356196016364
test "$(git -C "$b" rev-parse HEAD:web)" = 1a806152ee47f0d42b74b043c058356196016364
for d in "$root" "$b"; do
 if git -C "$d" config --local --get-regexp '^http[.].*[.]extraheader$' >/dev/null 2>&1; then exit 1;fi
done
diff -u <(printf '%s\n' .github/workflows/field-visual-qa.yml Tools/a12-1534-chromium/{browser-verify.mjs,generate-production-719.cpp,observe.html,observe.mjs,official-pins.mjs,run.sh,verify.mjs}) \
        <(git diff --no-renames --name-only "$candidate" HEAD)
unset GITHUB_TOKEN GH_TOKEN ACTIONS_RUNTIME_TOKEN ACTIONS_RUNTIME_URL ACTIONS_RESULTS_URL
chrome=$(command -v google-chrome); test -x "$chrome"
(. /etc/os-release; test "$ID $VERSION_ID" = 'ubuntu 26.04'; printf '%s %s %s\n' "$ID" "$VERSION_ID" "$ImageVersion")
{ "$chrome" --version; node --version; g++ --version; ldd --version; } >"$out/runner.txt"
grep -qx 'Google Chrome 159.0.8154.58 ' "$out/runner.txt" || grep -qx 'Google Chrome 159.0.8154.58' "$out/runner.txt"
(
 cd "$runtime"
 printf '%s  %s\n' d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642 lifelens_core.js \
   d80981fb787ba64ecca841eccbc983459c66e1d9d524c6fbabb52f957eb1e342 lifelens_core.wasm | sha256sum --strict --check
) >"$out/baseline-runtime.log"
for f in "$tool/"*.mjs;do node --check "$f";done
node "$tool/browser-verify.mjs" --self-test >"$out/assertion-preflight.log"
node --input-type=module - "$tool" "$candidate_runtime" >"$out/official-artifact.json" <<'JS'
const [tool,dir]=process.argv.slice(2);
const {actualLatest}=await import('file://'+tool+'/official-pins.mjs');
console.log(JSON.stringify(await actualLatest(dir),null,2));
JS
printf 'validation=%s\nbaseline=%s\nbaseCore=%s\nbaselineActionsArtifact=%s\ncandidate=%s\ncandidateCore=%s\n' \
 "$GITHUB_SHA" "$base" "$baseline_tree" 17442209077 "$candidate" "$candidate_tree" >"$out/provenance.txt"
( cd "$tool"; sha256sum *.mjs *.cpp *.html run.sh ) >"$out/validation-sources.sha256"

stage=source-only-synthetic-m719
tmp=$(mktemp -d "$RUNNER_TEMP/a12-1534-native.XXXXXX")
core="$b/Source/LifeLensCore"
units=(Simulation ResidentMind CognitiveCausalJournal ResidentProductionPlan ContextActionRuntime CivilizationKnowledgeTransmission SocietyEconomy SimulationSnapshot SimulationSnapshotCodec WebClientBridge)
src=();for u in "${units[@]}";do src+=("$core/src/$u.cpp");done
timeout 300s g++ -std=c++17 -O1 -g0 -ffp-contract=off -UNDEBUG -I"$core/include" \
 "$tool/generate-production-719.cpp" "${src[@]}" -o "$tmp/fixture-gen" >"$out/fixture-compiler.log" 2>&1
for count in 1 2; do "$tmp/fixture-gen" "$count" "$tmp/a$count-m719.bin"; done >"$out/fixture-generation.log"
for count in 1 2; do test "$(wc -c <"$tmp/a$count-m719.bin")" = 75025; done
(cd "$tmp"; printf '%s  %s\n' 4a9dbe6821c8624854825e05ae82bbdf1e13f78fde7db1dafc8689d4bb9a2c9c a1-m719.bin \
  41f8624dc29ed61c6a7e8e21728528c0f65198e9186074a52815169e5d043f07 a2-m719.bin | sha256sum --strict --check; sha256sum a1-m719.bin a2-m719.bin) >"$out/fixture.sha256"
stage=normal-chromium-actual-product-wasm
timeout --kill-after=10s 120s node "$tool/browser-verify.mjs" "$chrome" "$runtime" "$candidate_runtime" "$tmp" >"$out/proof.json" 2>"$out/browser.log"
printf 'PASS isolated normal Chrome exact product WASM positive/negative/history; not React UI or deployment.\n' >"$out/status.txt"

