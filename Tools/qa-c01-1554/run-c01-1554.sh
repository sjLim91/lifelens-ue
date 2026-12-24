#!/usr/bin/env bash
set -euo pipefail
# C-01 / #1554. Invoke only inside an authorized GitHub QA-only workflow.
[[ "${GITHUB_ACTIONS:-}" == true && "${GITHUB_REPOSITORY:-}" == sjLim91/lifelens-ue ]]
[[ "${GITHUB_REF:-}" == refs/heads/validation/c01-rock-pixels-1554 ]]
[[ "${GITHUB_EVENT_NAME:-}" == push || "${GITHUB_EVENT_NAME:-}" == workflow_dispatch ]]
[[ "$(id -u)" -ne 0 ]]
: "${RUNNER_TEMP:?}" "${GITHUB_SHA:?}" "${C01_PY:?}"
repo=$(git rev-parse --show-toplevel)
cd "$repo"
out="$repo/artifacts/c01-rock-pixels-1554"
mkdir -p "$repo/artifacts"
mkdir "$out"
printf 'STOPPED: no exact paired browser acceptance yet.\n' > "$out/status.txt"
(. /etc/os-release; [[ "$ID" == ubuntu && "$VERSION_ID" == 26.04 ]]; printf '%s %s\n' "$ID" "$VERSION_ID") > "$out/runner.txt"
[[ "$(node -p 'process.version')" == v24.22.3 ]]
test "$(git rev-parse HEAD)" = "$GITHUB_SHA"
test -z "$(git status --porcelain --untracked-files=no)"
probe=$(realpath "${1:?usage: bash run-c01-1554.sh PATH_TO_AUTHORIZED_PROBE_MJS}")
pages="$repo/.c01-immutable-pages"
base=16cee69fa15d1eeeeb73e67c001a90659d934374
base_tree=eee4dcaf4ce294ae3d430375fc4e125fd5ad8194
cand=c31c6ef430694bdedd1c5eb95f6074c9afa4ed86
cand_tree=39c2c70089de1b6e2b344ae3a4b9b6ddda7628a6
pr_original=d5c6682ca1fc0473a65409a2105219df48759cb2
rock_path=web/src/render/field-observer-renderer.ts
rock_blob=f8a890b61cff92deeb77c9c3f7995e5fae136868
pages_pin=9f78709ca80e902f909edcf2c4418c4d260938b7
core=16cee69fa15d1eeeeb73e67c001a90659d934374
export VITE_LIFELENS_RUNTIME_FLOOR=4543e71b3aad26444b0b3567ebfe2b60e49ee177
compat="runtime-compat/$VITE_LIFELENS_RUNTIME_FLOOR"
field_tree=ea57d8dffd2a8610170be714aa145992371441de
# Only these three QA files may differ from the last historical validation branch.
qa_previous=4a82e06f149911048d46c5aa933af5840e17b066
test "$(git rev-list --parents -n 1 HEAD)" = "$GITHUB_SHA $qa_previous"
test "$(git rev-parse "$qa_previous^{tree}")" = bcf51cd17fe354ee43c082da90d62bb65fa86639
diff -u <(printf '%s\n' .github/workflows/field-visual-qa.yml Tools/qa-c01-1554/probe.mjs Tools/qa-c01-1554/run-c01-1554.sh) <(git diff --name-only --no-renames "$qa_previous" HEAD)
git diff --check "$qa_previous" HEAD
for checkout in "$repo" "$pages"; do
  if git -C "$checkout" config --local --get-regexp '^http[.].*[.]extraheader$' >/dev/null 2>&1; then
    echo 'STOPPED: checkout retained request credentials' >&2; exit 1
  fi
done
# The previous QA branch is intentionally rooted at the historical product.
# Fetch the exact public merge specimen, never a moving branch or unpinned SHA.
# Its two immediate parents are the exact current base and the unchanged PR head.
if ! git cat-file -e "$cand^{commit}" || ! git cat-file -e "$base^{commit}"; then
  GIT_TERMINAL_PROMPT=0 git -c credential.helper= -c http.extraHeader= fetch --no-tags --depth=2 https://github.com/sjLim91/lifelens-ue.git "$cand"
  test "$(git rev-parse FETCH_HEAD)" = "$cand"
fi
test "$core" = "$base"
test "$(git rev-parse "$base^{tree}")" = "$base_tree"
test "$(git rev-parse "$cand^{tree}")" = "$cand_tree"
test "$(git rev-list --parents -n 1 "$cand")" = "$cand $base $pr_original"
git merge-base --is-ancestor "$base" "$cand"
test "$(git rev-parse "$cand:web")" = b628da24fbe82b0184c7e2ce4080b2f1045c32aa
test "$(git rev-parse "$base:$rock_path")" = 1cd6376637045d65b784fec4fff4c629c57b9c52
test "$(git rev-parse "$cand:$rock_path")" = "$rock_blob"
# No path filter: any additional Web or other product change is a hard failure.
test "$(git diff --no-renames --name-only "$base" "$cand")" = "$rock_path"
test "$(git diff --no-renames --numstat "$base" "$cand")" = "$(printf '2\t3\t%s' "$rock_path")"
git diff --check "$base" "$cand"
git diff --no-renames --name-status "$base" "$cand" > "$out/pr-scope.txt";
git diff --no-renames --full-index "$base" "$cand" > "$out/pr-exact.patch"
# Reject accidental product content in a validation-only branch; a dedicated
# QA branch rooted at current main has no reason to alter either product tree.
test "$(git rev-parse HEAD:web)" = 8ab40f02432bce32476ae661e4162e82bba4226d
test "$(git rev-parse HEAD:Source)" = 26f86d650f7ad3d6c27ecec7ceefb24c02958104
test "$(git rev-parse "$base:web")" = 1a806152ee47f0d42b74b043c058356196016364
test "$(git rev-parse "$base:Source")" = 34df7b6d84cb41a0ba8dd36aa3c00621288d4e5f
test "$(git rev-parse "$cand:Source")" = "$(git rev-parse "$base:Source")"

for ref in "$base" "$cand"; do
  test "$(git rev-parse "$ref:web/public/field")" = "$field_tree"
done
test "$(git -C "$pages" rev-parse HEAD)" = "$pages_pin"
check_blob(){ local p="$1" pin="$2"; test -s "$p" && test ! -L "$p"; test "$(git hash-object "$p")" = "$pin"; }
runtime_check(){
  local public="$1"
  test "$(cat "$public/runtime/RUNTIME_COMMIT.txt")" = "$core"
  test "$(cat "$public/$compat/RUNTIME_COMMIT.txt")" = "$VITE_LIFELENS_RUNTIME_FLOOR"
  check_blob "$public/runtime/RUNTIME_COMMIT.txt" f1b0d5ec38cbe349e9d81c7680a9dc564c56d9ec
  check_blob "$public/runtime/SHA256SUMS.txt" 7183ff8fbecf4948cf9a6058162f8eef4a725a4c
  check_blob "$public/$compat/SHA256SUMS.txt" 34a63ae237310e280cbcba50dcc9753e1b2d513f
  (cd "$public/runtime"; sha256sum --strict --check "$out/runtime-expected.sha256")
  (cd "$public/$compat"; sha256sum --strict --check SHA256SUMS.txt)
}
cat > "$out/runtime-expected.sha256" <<'HASHES'
d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642  lifelens_core.js
65a4a8682cfbbf99c6c144f81df1d8973e1920ef2e6aaff3d8989505112c9121  lifelens_core.wasm
HASHES
runtime_check "$pages" > "$out/pages-runtime.log"
{
  printf 'qa_commit=%s\nbaseline=%s\nbaseline_tree=%s\ncandidate=%s\ncandidate_tree=%s\npr_original_parent=%s\nintegration_parent=%s\nproduct_blob=%s\npages=%s\ncore=%s\nfield_tree=%s\n' \
    "$GITHUB_SHA" "$base" "$base_tree" "$cand" "$cand_tree" "$pr_original" "$base" "$rock_blob" "$pages_pin" "$core" "$field_tree"
  sha256sum "$probe" "$0"
} > "$out/source-provenance.txt"
chrome=$(command -v google-chrome)
test -x "$chrome"
"$chrome" --version >> "$out/runner.txt"
node --version >> "$out/runner.txt"
npm --version >> "$out/runner.txt"
fc-match :lang=ko >> "$out/runner.txt"
# The already pinned #1557 Python Playwright wheel also includes the exact
# Node playwright-core driver. Use that one, not npx or a browser download.
test -x "$C01_PY"
C01_PLAYWRIGHT_PACKAGE=$("$C01_PY" -c 'import importlib.metadata, pathlib, playwright; assert importlib.metadata.version("playwright") == "1.62.0"; print(pathlib.Path(playwright.__file__).parent / "driver/package")')
export C01_PLAYWRIGHT_PACKAGE
node --input-type=commonjs -e 'const p=process.env.C01_PLAYWRIGHT_PACKAGE;if(require(p+"/package.json").version!=="1.62.0" || typeof require(p).chromium.launch!=="function")process.exit(1)' >> "$out/runner.txt"
node --check "$probe"
node "$probe" --self-test > "$out/probe-self-test.log"
tmp=$(mktemp -d "$RUNNER_TEMP/lifelens-c01-1554.XXXXXX")
pids=()
cleanup(){
  local p
  for p in "${pids[@]}"; do kill "$p" 2>/dev/null || true; wait "$p" 2>/dev/null || true; done
}
trap cleanup EXIT
git -c advice.detachedHead=false worktree add --detach "$tmp/baseline" "$base"
git -c advice.detachedHead=false worktree add --detach "$tmp/candidate" "$cand"
: > "$tmp/npm-user.rc"
: > "$tmp/npm-global.rc"
vendor_pins=(b3fd79533fdb9fcedd077744f7e120920eb6cc97:character.glb
  4fccf561b9b2ef73f611efe21981ef8739080065:ual1.glb
  dc684c2a664927964307e8eb7b27b0000ebf6a18:ual2.glb)
stage_and_build(){
  local arm="$1" ref="$2" dir="$tmp/$1" content file pin
  test "$(git -C "$dir" rev-parse HEAD)" = "$ref"
  test -z "$(git -C "$dir" status --porcelain --untracked-files=no)"
  check_blob "$dir/web/package-lock.json" d8558ced896547ca6e77ce67ba192af647483289
  check_blob "$dir/web/vite.config.ts" 902dcc913712a2d4c5d00ad77bbb740fe7d17028
  check_blob "$dir/web/scripts/install-ci-dependencies.sh" c99efb0d278948e9850c50c2747dd8f68e86761d
  check_blob "$dir/Tools/prepare_web_character_assets.py" 15500b71d28f64060ec40309fa1af17963830f31
  (
   cd "$dir/web"
   node --input-type=module <<'LOCK'
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const entries=Object.values(JSON.parse(readFileSync('package-lock.json','utf8')).packages).filter(p=>p.resolved);
assert.equal(entries.length,194);
for(const p of entries){
 const url=new URL(p.resolved);
 assert.equal(url.origin,'https://registry.npmjs.org');
 assert(!url.username&&!url.password&&/^sha512-/.test(p.integrity??''));
}
LOCK
   npm_config_registry=https://registry.npmjs.org npm_config_userconfig="$tmp/npm-user.rc" npm_config_globalconfig="$tmp/npm-global.rc" \
     bash scripts/install-ci-dependencies.sh
  ) > "$out/$arm-install.log" 2>&1
  for content in runtime "$compat"; do
    test ! -e "$dir/web/public/$content"
    mkdir -p "$dir/web/public/$content"
    for file in RUNTIME_COMMIT.txt SHA256SUMS.txt lifelens_core.js lifelens_core.wasm; do
      test -s "$pages/$content/$file" && test ! -L "$pages/$content/$file"
      cp -- "$pages/$content/$file" "$dir/web/public/$content/$file"
    done
  done
  mkdir -p "$dir/web/public/vendor/characters"
  for pin in "${vendor_pins[@]}"; do
    file="${pin#*:}"
    check_blob "$pages/vendor/characters/$file" "${pin%%:*}"
    test ! -e "$dir/web/public/vendor/characters/$file"
    cp -- "$pages/vendor/characters/$file" "$dir/web/public/vendor/characters/$file"
  done
  (
   cd "$dir"
   env -u APPDEPLOY_VITE_OUT_DIR -u APPDEPLOY_VITE_SOURCEMAP npm --prefix web run build
  ) > "$out/$arm-build.log" 2>&1
  test -z "$(git -C "$dir" status --porcelain --untracked-files=no)"
  test -s "$dir/web/dist/index.html"
  node --input-type=module - "$dir/web/dist" > "$out/$arm-production-entry.sha256" <<'ENTRY'
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync,statSync } from 'node:fs';
import { resolve } from 'node:path';
const dir=process.argv[2];
const html=readFileSync(resolve(dir,'index.html'),'utf8');
const entry=[...html.matchAll(/<script\b[^>]*\bsrc=["'](\.\/assets\/index-[A-Za-z0-9_-]+\.js)["'][^>]*>/g)];
assert.equal(entry.length,1,'expected published relative ./assets/index entry');
const p=resolve(dir,entry[0][1]);
assert(statSync(p).isFile());
console.log(createHash('sha256').update(readFileSync(p)).digest('hex')+'  '+entry[0][1]);
ENTRY
  runtime_check "$dir/web/dist" > "$out/$arm-dist-runtime.log"
  (cd "$dir/web/dist"; find ./field ./vendor/characters -type f -print0 | LC_ALL=C sort -z | xargs -0 -r sha256sum) > "$out/$arm-dist-assets.sha256"
  (cd "$dir/web/dist"; find ./assets -type f -print0 | LC_ALL=C sort -z | xargs -0 -r sha256sum; sha256sum index.html) > "$out/$arm-dist-bundle.sha256"
  for pin in "${vendor_pins[@]}"; do check_blob "$dir/web/dist/vendor/characters/${pin#*:}" "${pin%%:*}"; done
}
stage_and_build baseline "$base"
stage_and_build candidate "$cand"
cmp "$out/baseline-dist-assets.sha256" "$out/candidate-dist-assets.sha256"
printf 'BUILD PASS for both immutable refs. Awaiting Vite live-pixel gate; this is not production visual acceptance.\n' > "$out/status.txt"
# The probe needs actual module identity for the observer and atlas. Preview
# only serves bundles, so use each exact unmodified source Vite server for
# the pixel gate. Built dist manifests above remain independent evidence.
for arm in baseline candidate; do
  port=4173; [[ "$arm" == baseline ]] || port=4174
  (cd "$tmp/$arm/web"; exec node node_modules/vite/bin/vite.js --host 127.0.0.1 --port "$port" --strictPort) > "$out/$arm-vite.log" 2>&1 &
  pids+=("$!")
  endpoint="http://127.0.0.1:$port/"
  for _ in $(seq 1 45); do curl --noproxy '*' --silent --fail --max-time 2 "$endpoint" > /dev/null && break; sleep 1; done
  curl --noproxy '*' --silent --fail --max-time 2 "$endpoint" > /dev/null
done
if node "$probe" http://127.0.0.1:4173/ http://127.0.0.1:4174/ "$pages/runtime" "$out/chromium-vite" "$chrome" "$base" "$cand" > "$out/probe-summary.log" 2>&1; then
  printf 'PASS: pinned 16cee69f/c31c6ef4 production builds; paired equal-phase normal-sandbox Chromium Vite pixel gate. Historical run 50587068977 remains failed. Current refs must be rechecked before integration. Production visual, 10-min A/B and physical devices not tested.\n' > "$out/status.txt"
else
  printf 'FAIL OR BLOCKED: exact Vite Chromium pixel gate. Inspect probe and any collected PNGs. The exact pair differs only in #1554; do not relax A/B/A.\n' > "$out/status.txt"
  exit 1
fi
