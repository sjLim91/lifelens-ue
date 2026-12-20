#!/usr/bin/env bash
set -euo pipefail

# Validation-only. All browser I/O is to the normal-sandbox fresh-profile probe
# and the exact built isolated local Vite preview; no user saves are staged.
root=$(git rev-parse --show-toplevel)
cd "$root"
out="$root/artifacts/d17-primitive-storage-paid"
mkdir -p "$out"
printf 'STOPPED: exact browser acceptance not yet complete.\n' > "$out/status.txt"
[[ "$GITHUB_ACTIONS" == true && "$GITHUB_REPOSITORY" == sjLim91/lifelens-ue ]]
[[ ( "$GITHUB_EVENT_NAME" == workflow_dispatch || "$GITHUB_EVENT_NAME" == push ) && "$GITHUB_REF" == refs/heads/validation/d17-primitive-storage-paid-localization-1570 ]]
[[ "$(id -u)" -ne 0 ]]
(. /etc/os-release; [[ "$ID" == ubuntu && "$VERSION_ID" == 26.04 ]]; printf '%s %s\n' "$ID" "$VERSION_ID") > "$out/runner.txt"
test "$(git rev-parse HEAD)" = "$GITHUB_SHA"
previous_validation=50e3b46281f6591e4b2f1fda24fd0852fbbb7820
test "$(git rev-list --parents -n 1 HEAD)" = "$GITHUB_SHA $previous_validation"
test "$(git rev-list --parents -n 1 "$previous_validation")" = "$previous_validation $CANDIDATE"
diff -u <(printf '%s\n' Tools/probe_lifelens_d17_1570.py Tools/run_lifelens_d17_1570.sh) \
  <(git diff --no-renames --name-only "$previous_validation" HEAD)
test "$(git rev-parse "$BASELINE^{tree}")" = "$BASELINE_TREE"
test "$(git rev-parse "$CANDIDATE^{tree}")" = "$CANDIDATE_TREE"
git merge-base --is-ancestor "$BASELINE" "$CANDIDATE"
test "$(git rev-parse "$CANDIDATE:web")" = "$(git rev-parse HEAD:web)"
test "$(git rev-parse "$CANDIDATE:Source/LifeLensCore")" = "$(git rev-parse "$BASELINE:Source/LifeLensCore")"
diff -u <(printf '%s\n' web/src/localization/korean.ts web/src/render/resident-action-context.ts \
  web/src/runtime/primitive-storage-delivery-evidence.ts web/src/runtime/world-session.ts \
  web/src/ui/resident-memory.ts web/tests/action-context/run.mjs web/tests/localization/run.mjs \
  web/tests/runtime-resilience/world-session.mjs) \
  <(git diff --no-renames --name-only "$BASELINE" "$CANDIDATE")
diff -u <(printf '%s\n' '.github/workflows/field-visual-qa.yml' \
  'Tools/d17_1557_historic_translation_errors.json' 'Tools/generate_lifelens_d17_1570.mjs' \
  'Tools/probe_lifelens_d17_1570.py' 'Tools/run_lifelens_d17_1570.sh') \
  <(git diff --no-renames --name-only "$CANDIDATE" HEAD)
hist="$root/Tools/d17_1557_historic_translation_errors.json"
test -f "$hist" && test ! -L "$hist"
printf '%s  %s\n' 53699641007fd34d5a950630007e3185a60d92e600bfb2242762e001761b304c "$hist" | sha256sum --strict --check
cp "$hist" "$out/historic-original-translation-errors.json"

pages="$root/.d17-immutable-pages"
test "$(git -C "$pages" rev-parse HEAD)" = "$PAGES_SHA"
test "$(git -C "$pages" rev-parse HEAD:assets/index-BD20RF9j.js)" = e37963bdc82e1209a87fc3ddc39dbbc5d9098a2f
test -s "$pages/assets/index-BD20RF9j.js" && test ! -L "$pages/assets/index-BD20RF9j.js"
test "$(git hash-object "$pages/assets/index-BD20RF9j.js")" = e37963bdc82e1209a87fc3ddc39dbbc5d9098a2f
printf '%s  %s\n' "$BASELINE_PAGES_ENTRY_SHA256" "$pages/assets/index-BD20RF9j.js" | sha256sum --strict --check
for checkout in "$root" "$pages"; do
  if git -C "$checkout" config --local --get-regexp '^http[.].*[.]extraheader$' >/dev/null 2>&1; then
    echo 'STOPPED: checkout retained request credentials' >&2
    exit 1
  fi
done

probe="$root/Tools/probe_lifelens_d17_1570.py"
gen="$root/Tools/generate_lifelens_d17_1570.mjs"
py="$RUNNER_TEMP/d17-probe-venv/bin/python"
node --version >> "$out/runner.txt"
node --check "$gen"
"$py" -c 'import ast,sys; ast.parse(open(sys.argv[1]).read())' "$probe"
browser=$(command -v google-chrome)
test -x "$browser"
"$browser" --version >> "$out/runner.txt"
{
  printf 'validation=%s\nbaseline=%s\nbaseline_tree=%s\nbaseline_web=%s\ncandidate=%s\ncandidate_tree=%s\ncandidate_web=%s\ncore_tree=%s\npages=%s\ncore=%s\nreader_floor=%s\n' \
    "$GITHUB_SHA" "$BASELINE" "$(git rev-parse "$BASELINE^{tree}")" "$(git rev-parse "$BASELINE:web")" \
    "$CANDIDATE" "$CANDIDATE_TREE" "$(git rev-parse "$CANDIDATE:web")" \
    "$(git rev-parse "$CANDIDATE:Source/LifeLensCore")" "$PAGES_SHA" "$CORE_SHA" "$VITE_LIFELENS_RUNTIME_FLOOR"
  sha256sum "$probe" "$gen" "$root/Tools/run_lifelens_d17_1570.sh" \
    "$root/.github/workflows/field-visual-qa.yml" "$hist"
} > "$out/source-provenance.txt"

tmp=$(mktemp -d "$RUNNER_TEMP/lifelens-d17-exact.XXXXXX")
pids=()
cleanup_preview() { for pid in "${pids[@]}"; do kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true; done; }
# Worktrees belong to the ephemeral runner only; no rm/reset on a real checkout.
trap cleanup_preview EXIT
git -c advice.detachedHead=false worktree add --detach "$tmp/baseline" "$BASELINE"
git -c advice.detachedHead=false worktree add --detach "$tmp/candidate" "$CANDIDATE"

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
# Same official Core snapshot bytes for both arms. Generated saves stay in RUNNER_TEMP.
cp "$pages/runtime/lifelens_core.js" "$tmp/lifelens_core.mjs"
node "$gen" "$tmp/lifelens_core.mjs" "$pages/runtime/lifelens_core.wasm" "$tmp/worlds" > "$out/fixture-summary.txt"
"$py" "$probe" --manifest "$tmp/worlds/manifest.json" --previous-localization "$hist" --lint-fixtures > "$out/fixture-proof.json"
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
web_entry() {
 python3 - "$1" <<'PY'
from pathlib import Path
from hashlib import sha256
import re, sys
p = Path(sys.argv[1]); html=(p/'index.html').read_text()
m = re.findall(r'<script[^>]*\ssrc="(?:/|\./)?(assets/index-[A-Za-z0-9_-]+\.js)"',html)
assert len(m)==1, m
file = p / m[0]
print(sha256(file.read_bytes()).hexdigest())
PY
}
ref_entry=$(web_entry "$tmp/baseline/web/dist")
cand_entry=$(web_entry "$tmp/candidate/web/dist")
[[ "$ref_entry" == "$BASELINE_PAGES_ENTRY_SHA256" && "$cand_entry" =~ ^[0-9a-f]{64}$ && "$ref_entry" != "$cand_entry" ]]
printf 'baseline_entry=%s\ncandidate_entry=%s\n' "$ref_entry" "$cand_entry" >> "$out/source-provenance.txt"
for arm in baseline candidate; do
 port=4173; [[ $arm == baseline ]] || port=4174
 (cd "$tmp/$arm/web"; exec node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port "$port" --strictPort) > "$out/$arm-preview.log" 2>&1 &
 pids+=("$!")
 url="http://127.0.0.1:$port/"
 for i in $(seq 1 30); do curl --noproxy 127.0.0.1 --silent --fail --max-time 1 "$url" > /dev/null && break; sleep 1; done
 curl --noproxy 127.0.0.1 --silent --fail --max-time 2 "$url" > /dev/null
 done
"$py" "$probe" --manifest "$tmp/worlds/manifest.json" --previous-localization "$hist" \
  --browser "$browser" --out "$out/chromium" \
  --reference-url http://127.0.0.1:4173/ --candidate-url http://127.0.0.1:4174/ \
  --reference-entry-sha256 "$ref_entry" --candidate-entry-sha256 "$cand_entry" > "$out/probe-summary.txt"
printf 'PASS: exact-root Chromium plan and paid delivery in both builds, intact durable save, exact baseline Korean RED, zero candidate warnings or errors. No Store or death.\n' > "$out/status.txt"
