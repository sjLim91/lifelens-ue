#!/usr/bin/env bash
set -euo pipefail
root=$(git rev-parse --show-toplevel)
cd "$root"
tool="$root/Tools/d17-1572-qa"
out="$root/artifacts/d17-1572"
mkdir -p "$out"
stage=official-runner-preflight
trap 'r=$?; if [[ "$r" != 0 ]]; then printf "STOPPED stage=%s exit=%s; do not claim Chrome acceptance\n" "$stage" "$r" >"$out/status.txt"; fi' EXIT
printf 'Running source-only preflight; not Chrome acceptance.\n' >"$out/status.txt"
ref=cc5b3a0d6725eb95e682e8c06fdd16294e380c82
cand=33f0c07d8a96d01b431ca00f63d4bb803d707773
pages=53cc1484aa649c374b4f729d0d416c1bd241bc2e
base="$root/.baseline-cc5b"
other="$root/.candidate-33f0"
public="$root/.public-53cc"
core="$base/Source/LifeLensCore"
[[ "$GITHUB_ACTIONS" == true && "$GITHUB_REPOSITORY" == sjLim91/lifelens-ue
   && "$GITHUB_REF" == refs/heads/validation/d17-1572-cc5b-settled-portable-repair-chrome && "$GITHUB_EVENT_NAME" == push ]]
test "$(id -u)" -ne 0
test "$(git rev-list --parents -n1 HEAD)" = "$GITHUB_SHA $cand"
test "$(git -C "$base" rev-parse HEAD)" = "$ref"
test "$(git -C "$other" rev-parse HEAD)" = "$cand"
test "$(git -C "$public" rev-parse HEAD)" = "$pages"
for w in "$base" "$other"; do
 test "$(git -C "$w" rev-parse HEAD:Source/LifeLensCore)" = 06678d441a61b2e6ba218c637aa9b72f3c7da141
done
diff -u <(printf '%s\n' .github/workflows/field-visual-qa.yml Tools/d17-1572-qa/{generate-browser-inputs.mjs,generate-compound-m480.cpp,normal-d17-1572.py,pin-product-build.py,run.sh}) <(git diff --no-renames --name-only "$cand" HEAD)
unset GITHUB_TOKEN GH_TOKEN ACTIONS_RUNTIME_TOKEN ACTIONS_RUNTIME_URL ACTIONS_RESULTS_URL
{
  printf 'runner=%s image=%s release=%s\n' "${ImageOS:-unknown}" "${ImageVersion:-unknown}" "$(uname -m)"
  /usr/bin/g++-15 --version
  ldd --version
  node --version
} > "$out/runner.txt"
test "${ImageOS:-}" = ubuntu26
test "${ImageVersion:-}" = 20261214.36.1
test "$(/usr/bin/g++-15 -dumpfullversion)" = 15.2.0
test "$(/usr/bin/g++-15 -dumpmachine)" = x86_64-linux-gnu
test "$(git -C "$base" hash-object Source/LifeLensCore/CMakeLists.txt)" = 3ec7f5f155052f64b30750285da116c607741a36
printf 'validation=%s\nbaseline=%s\ncandidate=%s\npages=%s\n' "$GITHUB_SHA" "$ref" "$cand" "$pages" >"$out/provenance.txt"
sha256sum "$tool/"*.py "$tool/"*.mjs "$tool/"*.cpp "$tool/run.sh" >"$out/sources.txt"
stage=gnu-15-exact-m480
tmp=$(mktemp -d "$RUNNER_TEMP/d17-1572.XXXXXX")
units=(Simulation ResidentMind CognitiveCausalJournal ResidentProductionPlan ContextActionRuntime CivilizationKnowledgeTransmission SocietyEconomy SimulationSnapshot SimulationSnapshotCodec WebClientBridge)
export core tmp
printf '%s\n' "${units[@]}" | xargs -P2 -n1 bash -c '/usr/bin/g++-15 -std=c++17 -O1 -g0 -ffp-contract=off -UNDEBUG -I"$core/include" -c "$core/src/$1.cpp" -o "$tmp/$1.o"' _ >"$out/gnu-15-compile.log" 2>&1
objs=(); for unit in "${units[@]}"; do objs+=("$tmp/$unit.o"); done
/usr/bin/g++-15 -std=c++17 -O1 -g0 -ffp-contract=off -UNDEBUG -I"$core/include" "$tool/generate-compound-m480.cpp" "${objs[@]}" -o "$tmp/emit-m480" >>"$out/gnu-15-compile.log" 2>&1
"$tmp/emit-m480" "$tmp/m480.bin" >"$out/gnu-15-fixture.log"
test "$(wc -c < "$tmp/m480.bin")" = 16877
printf '%s  %s\n' 19c77127c9f3d2453c61101768f06cb73a3041a150ab2d4aa863423a0467af03 "$tmp/m480.bin" >"$out/required-m480.txt"
sha256sum "$tmp/m480.bin" >"$out/actual-m480.txt"
sha256sum --strict -c "$out/required-m480.txt"
stage=same-official-e79-inputs
node "$tool/generate-browser-inputs.mjs" "$public/runtime" "$tmp/m480.bin" "$tmp/paired" >"$out/actual-fixtures.json"
printf 'PASS exact GNU15 m480 plus same e79 repair and natural Craft input/result hashes; not Chrome acceptance yet.\n' >"$out/exact-inputs.txt"
stage=normal-browser-prerequisites
browser=$(command -v google-chrome); test -x "$browser"
"$browser" --version >"$out/browser-prerequisites.log"
grep -Eq '^Google Chrome 159[.]0[.]8154[.]58[[:space:]]*$' "$out/browser-prerequisites.log"
# Same browser driver setup as validated #1570; no browser download.
python3 -m venv "$RUNNER_TEMP/d17-probe-venv"
"$RUNNER_TEMP/d17-probe-venv/bin/pip" --disable-pip-version-check --no-input install --only-binary=:all: --no-deps --index-url https://pypi.org/simple playwright==1.62.0 pyee==13.0.1 greenlet==3.5.5 typing_extensions==4.16.0 >"$out/playwright-pinned-setup.log" 2>&1
py="$RUNNER_TEMP/d17-probe-venv/bin/python"
"$py" -c 'import importlib.metadata as m; assert m.version("playwright") == "1.62.0"; import playwright.sync_api'
# Exact previously used, isolated Noto package extraction (no global install).
if ! fc-list :lang=ko family | grep -Fi 'Noto Sans CJK KR' > "$out/font.txt"; then
  folder="$tmp/fonts"
  mkdir -p "$folder"
  (cd "$folder"; apt-get download 'fonts-noto-cjk=1:20240730+repack1-1build1') > "$out/font-install.log" 2>&1
  deb=$(find "$folder" -maxdepth 1 -name 'fonts-noto-cjk_*.deb' -type f)
  printf '%s  %s\n' be378a571b8f49b4b9146f7d13b31990950d35ee3e0bf1999f554c3ed5670dc0 "$deb" | sha256sum --strict --check >> "$out/font-install.log"
  dpkg-deb -x "$deb" "$folder/extracted"
  export XDG_DATA_HOME="$folder/extracted/usr/share"
  fc-cache -f "$XDG_DATA_HOME/fonts"
  fc-list :lang=ko family | grep -Fi 'Noto Sans CJK KR' > "$out/font.txt"
fi
stage=exact-app-web-builds
test "$(cat "$public/runtime/RUNTIME_COMMIT.txt")" = e79ea98dc8fe2aeced74cd89995a214d728b18d9
for pair in "baseline:$base" "candidate:$other"; do
 name=${pair%%:*}; tree=${pair#*:}; web="$tree/web"
 dir="$tree"; mode="$name"
 test "$(git -C "$dir" hash-object web/package-lock.json)" = d8558ced896547ca6e77ce67ba192af647483289
 test "$(git -C "$dir" hash-object web/scripts/install-ci-dependencies.sh)" = c99efb0d278948e9850c50c2747dd8f68e86761d
 test "$(git -C "$dir" hash-object Tools/prepare_web_character_assets.py)" = 15500b71d28f64060ec40309fa1af17963830f31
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
 cp -a "$public/runtime" "$public/runtime-compat" "$web/public/"
 mkdir -p "$web/public/vendor/characters"
 for pin in b3fd79533fdb9fcedd077744f7e120920eb6cc97:character.glb \
   4fccf561b9b2ef73f611efe21981ef8739080065:ual1.glb \
   dc684c2a664927964307e8eb7b27b0000ebf6a18:ual2.glb; do
  file=${pin#*:}
  test "$(git -C "$public" rev-parse "HEAD:vendor/characters/$file")" = "${pin%%:*}"
  cp -- "$public/vendor/characters/$file" "$web/public/vendor/characters/$file"
  test "$(git -C "$dir" hash-object "web/public/vendor/characters/$file")" = "${pin%%:*}"
 done
 (cd "$dir"; env -u APPDEPLOY_VITE_OUT_DIR -u APPDEPLOY_VITE_SOURCEMAP VITE_LIFELENS_RUNTIME_FLOOR=4543e71b3aad26444b0b3567ebfe2b60e49ee177 npm --prefix web run build) >"$out/$name-build.log" 2>&1
done
python3 "$tool/pin-product-build.py" "$base" "$other" >"$out/actual-app-pins.json"
stage=protected-normal-chromium
python3 -m http.server 4194 --bind 127.0.0.1 --directory "$base/web/dist" >"$out/baseline-server.log" 2>&1 &
pid0=$!
python3 -m http.server 4195 --bind 127.0.0.1 --directory "$other/web/dist" >"$out/candidate-server.log" 2>&1 &
pid1=$!
trap 'kill "$pid0" "$pid1" 2>/dev/null || true' TERM INT
for port in 4194 4195; do
  for attempt in 1 2 3 4 5; do
    if curl -fsS --max-time 2 "http://127.0.0.1:$port/" >/dev/null; then break; fi
    sleep 1
  done
  curl -fsS --max-time 2 "http://127.0.0.1:$port/" >/dev/null
done
PYTHONDONTWRITEBYTECODE=1 "$py" "$tool/normal-d17-1572.py" "$browser" \
  http://127.0.0.1:4194 http://127.0.0.1:4195 "$tmp/paired/compound-m487.wasm.bin" \
  "$tmp/paired/plan-before.llsave" "$out/actual-app-pins.json" "$out/browser" >"$out/browser.log" 2>&1
kill "$pid0" "$pid1" 2>/dev/null || true
printf 'PASS exact two Web revisions, identical official e79 Core, actual protected 2.5D app.\n' >"$out/status.txt"
