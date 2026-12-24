#!/usr/bin/env bash
set -euo pipefail
# C-01 / #1547. Invoke only inside an authorized GitHub QA-only workflow.
[[ "${GITHUB_ACTIONS:-}" == true && "${GITHUB_REPOSITORY:-}" == sjLim91/lifelens-ue ]]
[[ "${GITHUB_REF:-}" == refs/heads/validation/c01-native-contact-1547 ]]
[[ "${GITHUB_EVENT_NAME:-}" == push || "${GITHUB_EVENT_NAME:-}" == workflow_dispatch ]]
[[ "$(id -u)" -ne 0 ]]
: "${RUNNER_TEMP:?}" "${GITHUB_SHA:?}" "${C01_PY:?}"
repo=$(git rev-parse --show-toplevel)
cd "$repo"
out="$repo/artifacts/c01-native-contact-1547"
mkdir -p "$repo/artifacts"
mkdir "$out"
trap 'rc=$?; printf "QA stopped: run.sh line %s exit %s\n" "$LINENO" "$rc" > "$out/first-failing-line.txt"; exit "$rc"' ERR
printf 'STOPPED: current full equal-reflection strict gate has not passed. Original m535-to-m540 failure and later targeted diagnostic remain distinct.\n' > "$out/status.txt"
(. /etc/os-release; [[ "$ID" == ubuntu && "$VERSION_ID" == 26.04 ]]; printf '%s %s\n' "$ID" "$VERSION_ID") > "$out/runner.txt"
[[ "$(node -p 'process.version')" == v24.22.3 ]]
test "$(git rev-parse HEAD)" = "$GITHUB_SHA"
test -z "$(git status --porcelain --untracked-files=no)"
qa_dir="$repo/Tools/qa-c01-1547"
probe="$qa_dir/probe.mjs"
gen="$qa_dir/find-natural.mjs"
verdict="$qa_dir/contact-verdict.mjs"
selftest="$qa_dir/contact-verdict.test.mjs"
test -s "$probe"; test -s "$gen"; test -s "$verdict"; test -s "$selftest"
pages="$repo/.c01-immutable-pages"
base=1b4ec2beb2de6dccc31164f6711ca9bfe80035e8
base_tree=e6a591f435bbbe3b4c7c64bda4c0ee90fddbe1de
cand=e1b75bd70c4ed7d0e3542fe0ae28fe8f25e2db6f
cand_tree=2ac3f47880652c23b339284ac41618e85d20caab
pr_original=d403191e84daa17fda904c101f21066f152752c2
contact_path=web/src/render/native-wildlife-contact.ts
contact_blob=fb1617b77e6856f6e5af2d1a0756b290f0240fde
pages_pin=9971b2e0e88eacb4209e80123a34aeb6dc9b1142
core=e8ed2ff16df642d608dc5c1a61f7c50e3144432c
export VITE_LIFELENS_RUNTIME_FLOOR=4543e71b3aad26444b0b3567ebfe2b60e49ee177
compat="runtime-compat/$VITE_LIFELENS_RUNTIME_FLOOR"
field_tree=ea57d8dffd2a8610170be714aa145992371441de
wildlife_tree=9ea4d025b76f3c6aebdffc4a4cb5bb153b892e9e
# Only four QA files change. Historical validation source / product trees stay intact.
qa_previous=650a66c2616143da5dc9b193e66397d1611cee3e
test "$(git rev-list --parents -n 1 HEAD)" = "$GITHUB_SHA $qa_previous"
test "$(git rev-parse "$qa_previous^{tree}")" = eb6700d69f8124fa03e31b5f664c429ee10b50d8
diff -u <(printf '%s\n' .github/workflows/c01-native-contact-1547.yml Tools/qa-c01-1547/find-natural.mjs Tools/qa-c01-1547/probe.mjs Tools/qa-c01-1547/run-c01-1547.sh) <(git diff --name-only --no-renames "$qa_previous" HEAD)
git diff --check "$qa_previous" HEAD
for checkout in "$repo" "$pages"; do
  if git -C "$checkout" config --local --get-regexp '^http[.].*[.]extraheader$' >/dev/null 2>&1; then
    echo 'STOPPED: checkout retained request credentials' >&2; exit 1
  fi
done
# Fetch only the public pinned exact merge commit and its two immediate parents.
if ! git cat-file -e "$cand^{commit}" || ! git cat-file -e "$base^{commit}"; then
  GIT_TERMINAL_PROMPT=0 git -c credential.helper= -c http.extraHeader= fetch --no-tags --depth=2 https://github.com/sjLim91/lifelens-ue.git "$cand"
  test "$(git rev-parse FETCH_HEAD)" = "$cand"
fi
# Web-only later main can retain the same exact authoritative C++ tree.
test "$(git rev-parse "$base:Source")" = a2dd7132f26f3c0c82d28bcbac367867928f9056
test "$(git rev-parse "$base^{tree}")" = "$base_tree"
test "$(git rev-parse "$cand^{tree}")" = "$cand_tree"
test "$(git rev-list --parents -n 1 "$cand")" = "e1b75bd70c4ed7d0e3542fe0ae28fe8f25e2db6f d403191e84daa17fda904c101f21066f152752c2 1b4ec2beb2de6dccc31164f6711ca9bfe80035e8"
git merge-base --is-ancestor "$base" "$cand"
test "$(git rev-parse "$cand:web")" = 5ee7146b479198b642e770dd74ae398e18047a91
test "$(git rev-parse "$base:$contact_path")" = 529f743c8f70e98eb3d39f1e8ea53010217e3fde
test "$(git rev-parse "$cand:$contact_path")" = "$contact_blob"
# No path filter: any additional Web or other product change is a hard failure.
test "$(git diff --no-renames --name-only "$base" "$cand")" = "$contact_path"
test "$(git diff --no-renames --numstat "$base" "$cand")" = "$(printf '2\t2\t%s' "$contact_path")"
git diff --check "$base" "$cand"
git diff --no-renames --name-status "$base" "$cand" > "$out/pr-scope.txt";
git diff --no-renames --full-index "$base" "$cand" > "$out/pr-exact.patch"
# Reject accidental product content in a validation-only branch; a dedicated
# QA branch rooted at current main has no reason to alter either product tree.
test "$(git rev-parse HEAD:web)" = 8ab40f02432bce32476ae661e4162e82bba4226d
test "$(git rev-parse HEAD:Source)" = 26f86d650f7ad3d6c27ecec7ceefb24c02958104
test "$(git rev-parse "$base:web")" = f714db3f350b9e17d06850d9d3530e8ba344ef70
test "$(git rev-parse "$base:Source")" = a2dd7132f26f3c0c82d28bcbac367867928f9056
test "$(git rev-parse "$cand:Source")" = "$(git rev-parse "$base:Source")"
for ref in "$base" "$cand"; do
  test "$(git rev-parse "$ref:web/src/render/water-layer.ts")" = 9a68c654f16c31cde057505948ddba56f7859bf2
  test "$(git rev-parse "$ref:web/src/render/world-scene.ts")" = b34a08f6297f2e2f167ceca7781530718e66083d
  test "$(git rev-parse "$ref:web/src/render/world-renderer.ts")" = 35d5afcc6b3d86ed5505fd7e261d3b29792c3267
done

for ref in "$base" "$cand"; do
  test "$(git rev-parse "$ref:web/public/field")" = "$field_tree"
  test "$(git rev-parse "$ref:web/public/vendor/wildlife")" = "$wildlife_tree"
done
test "$(git -C "$pages" rev-parse HEAD)" = "$pages_pin"
test "$(git -C "$pages" rev-parse HEAD:vendor/wildlife)" = "$wildlife_tree"
check_blob(){ local p="$1" pin="$2"; test -s "$p" && test ! -L "$p"; test "$(git hash-object "$p")" = "$pin"; }
runtime_check(){
  local public="$1"
  test "$(cat "$public/runtime/RUNTIME_COMMIT.txt")" = "$core"
  test "$(cat "$public/$compat/RUNTIME_COMMIT.txt")" = "$VITE_LIFELENS_RUNTIME_FLOOR"
  check_blob "$public/runtime/RUNTIME_COMMIT.txt" d592581bfb471b8730b9b5e79af6955ff6c6ccb0
  check_blob "$public/runtime/SHA256SUMS.txt" c3eb8a5eb92019bb2add7d2bbc554b8cc9b8052e
  check_blob "$public/$compat/SHA256SUMS.txt" 34a63ae237310e280cbcba50dcc9753e1b2d513f
  (cd "$public/runtime"; sha256sum --strict --check "$out/runtime-expected.sha256")
  (cd "$public/$compat"; sha256sum --strict --check SHA256SUMS.txt)
}
cat > "$out/runtime-expected.sha256" <<'HASHES'
d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642  lifelens_core.js
ceffc7cf849f92f05d99c2fefef4c68da40767265a0817616cf92552f7f811d9  lifelens_core.wasm
HASHES
runtime_check "$pages" > "$out/pages-runtime.log"
{
  printf 'qa_commit=%s\nbaseline=%s\nbaseline_tree=%s\ncandidate=%s\ncandidate_tree=%s\npr_original_parent=%s\nintegration_parent=%s\nproduct_blob=%s\npages=%s\ncore=%s\nfield_tree=%s\n' \
    "$GITHUB_SHA" "$base" "$base_tree" "$cand" "$cand_tree" "$pr_original" "$base" "$contact_blob" "$pages_pin" "$core" "$field_tree"
  sha256sum "$probe" "$gen" "$verdict" "$selftest" "$0"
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
node --check "$gen"
node --test "$selftest" > "$out/walk-verdict-selftest.log"
node "$gen" "$pages/runtime" "$out/natural-manifest.json" > "$out/natural-fixture.log"
printf '%s  %s\n' d173443b6e5f1f661d44f37f7a4a33e6d3bf5bd95073181dfb05732e6497ea26 "$out/natural-manifest.json" | sha256sum --strict --check > "$out/natural-fixture-pin.log"
tmp=$(mktemp -d "$RUNNER_TEMP/lifelens-c01-1547.XXXXXX")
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
  (cd "$dir/web/dist"; find ./field ./vendor/characters ./vendor/wildlife -type f -print0 | LC_ALL=C sort -z | xargs -0 -r sha256sum) > "$out/$arm-dist-assets.sha256"
  (cd "$dir/web/dist"; find ./assets -type f -print0 | LC_ALL=C sort -z | xargs -0 -r sha256sum; sha256sum index.html) > "$out/$arm-dist-bundle.sha256"
  for pin in "${vendor_pins[@]}"; do check_blob "$dir/web/dist/vendor/characters/${pin#*:}" "${pin%%:*}"; done
}
stage_and_build baseline "$base"
stage_and_build candidate "$cand"
cmp "$out/baseline-dist-assets.sha256" "$out/candidate-dist-assets.sha256"
printf 'BUILD AND NATURAL FIXTURE PASS for immutable refs; awaiting normal Chromium native contact.\n' > "$out/status.txt"
# The probe needs actual module identity for the observer and native contact layer. Preview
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
if node "$probe" http://127.0.0.1:4173/ http://127.0.0.1:4174/ "$out/natural-manifest.json" "$out/chromium-vite" "$chrome" > "$out/probe-summary.log" 2>&1; then
  if [[ "${C01_1547_EQ_REFLECTION:-0}" == 1 ]]; then
    printf 'PASS: exact current full 4-arm / 8-shot neutral actual reflection refresh and strict full pixel + contact gate. Earlier unmodified cache and m535-to-m540 failures retained. No broad performance claim.\n' > "$out/status.txt"
  elif [[ "${C01_1547_REFLECTION_DIAG:-0}" == 1 ]]; then
    printf 'DIAGNOSTIC ONLY: exact normal fresh reflection pairs compared. Original native contact gate remains unresolved; no merge/acceptance.\n' > "$out/status.txt"
  else
  printf 'PASS: supplemental m839-to-m840 natural 1x walk/contact diagnostic and strict paired pixels in normal Chromium Vite (near/mid). Original m535-to-m540 record unchanged. Short held-scene frame records only; no 10-min/physical-device/production visual acceptance.\n' > "$out/status.txt"
  fi
else
  printf 'FAIL OR BLOCKED: supplemental natural walk/contact Chromium gate. Inspect raw.json before failure.json; retain original official m535-to-m540 failure. Do not relax gait, native LOD, pose, exact A/B equality or pixel stability.\n' > "$out/status.txt"
  exit 1
fi
