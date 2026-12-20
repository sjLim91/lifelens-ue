#!/usr/bin/env bash
set -euo pipefail
# C-01 / #1547. Invoke only inside an authorized GitHub QA-only workflow.
[[ "${GITHUB_ACTIONS:-}" == true && "${GITHUB_REPOSITORY:-}" == sjLim91/lifelens-ue ]]
[[ "$(id -u)" -ne 0 ]]
: "${RUNNER_TEMP:?}" "${GITHUB_SHA:?}" "${C01_PY:?}"
export C01_1547_COMPARE_MODE="${C01_1547_COMPARE_MODE:-ab}"
if [[ "$C01_1547_COMPARE_MODE" == aa-only ]]; then
  [[ "${GITHUB_REF:-}" == refs/heads/validation/c01-native-contact-1547-aa && "${GITHUB_EVENT_NAME:-}" == push ]]
else
  [[ "$C01_1547_COMPARE_MODE" == ab && "${GITHUB_REF:-}" == refs/heads/validation/c01-native-contact-1547 ]]
  [[ "${GITHUB_EVENT_NAME:-}" == push || "${GITHUB_EVENT_NAME:-}" == workflow_dispatch ]]
fi
repo=$(git rev-parse --show-toplevel)
cd "$repo"
out="$repo/artifacts/c01-native-contact-1547"
mkdir -p "$repo/artifacts"
mkdir "$out"
printf 'STOPPED: the supplemental m839-to-m840 diagnostic has not passed. Original official m535-to-m540 run 50587458370 remains failed.\n' > "$out/status.txt"
(. /etc/os-release; [[ "$ID" == ubuntu && "$VERSION_ID" == 26.04 ]]; printf '%s %s\n' "$ID" "$VERSION_ID") > "$out/runner.txt"
[[ "$(node -p 'process.version')" == v24.22.3 ]]
test "$(git rev-parse HEAD)" = "$GITHUB_SHA"
test -z "$(git status --porcelain --untracked-files=no)"
qa_parent=497a96ddd6ddac7234a69cbdb6221eb727752075
if [[ "$C01_1547_COMPARE_MODE" == aa-only ]]; then
  test "$(git rev-list --parents -n 1 HEAD)" = "$GITHUB_SHA $qa_parent"
  diff -u <(printf '%s\n' .github/workflows/c01-native-contact-1547-aa.yml Tools/qa-c01-1547/aa-raster.mjs \
      Tools/qa-c01-1547/aa-raster.test.mjs Tools/qa-c01-1547/probe.mjs Tools/qa-c01-1547/run-c01-1547.sh) \
    <(git diff --name-only --no-renames "$qa_parent" HEAD)
  git diff --check "$qa_parent" HEAD
fi
qa_dir="$repo/Tools/qa-c01-1547"
probe="$qa_dir/probe.mjs"
gen="$qa_dir/find-natural.mjs"
verdict="$qa_dir/contact-verdict.mjs"
selftest="$qa_dir/contact-verdict.test.mjs"
aa_raster="$qa_dir/aa-raster.mjs"
aa_tests="$qa_dir/aa-raster.test.mjs"
test -s "$probe"; test -s "$gen"; test -s "$verdict"; test -s "$selftest"; test -s "$aa_raster"; test -s "$aa_tests"
pages="$repo/.c01-immutable-pages"
base=6b4faf5949f4298e1c22b488a7ccf01e284bbacd
base_tree=d68c5ee5bbcfa5e47ae9aed5bcfedd267433f7bd
cand=8b78560ba2e2b095d785824376c6e6d972d008e5
cand_tree=fb8660808198f0dea1c8f27fc5aa9931945a4720
pr_original=35bdc8a6042974d0824c95be653303d82126487b
contact_path=web/src/render/native-wildlife-contact.ts
contact_blob=fb1617b77e6856f6e5af2d1a0756b290f0240fde
pages_pin=2752aefe36da4dc6e332e9288717dbf73337d3b0
core=e79ea98dc8fe2aeced74cd89995a214d728b18d9
export VITE_LIFELENS_RUNTIME_FLOOR=4543e71b3aad26444b0b3567ebfe2b60e49ee177
compat="runtime-compat/$VITE_LIFELENS_RUNTIME_FLOOR"
field_tree=ea57d8dffd2a8610170be714aa145992371441de
wildlife_tree=9ea4d025b76f3c6aebdffc4a4cb5bb153b892e9e
test "$(git rev-parse "$base^{tree}")" = "$base_tree"
test "$(git rev-parse "$cand^{tree}")" = "$cand_tree"
test "$(git rev-list --parents -n 1 "$cand")" = "$cand $pr_original $base"
git merge-base --is-ancestor "$base" "$cand"
test "$(git rev-parse "$cand:web")" = e107cecd00b29c5ae8c43b6e8b29a3c07e867306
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
test "$(git rev-parse HEAD:web)" = "$(git rev-parse "$base:web")"
test "$(git rev-parse HEAD:Source)" = "$(git rev-parse "$base:Source")"
for checkout in "$repo" "$pages"; do
  if git -C "$checkout" config --local --get-regexp '^http[.].*[.]extraheader$' >/dev/null 2>&1; then
    echo 'STOPPED: checkout retained request credentials' >&2; exit 1
  fi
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
  check_blob "$public/runtime/RUNTIME_COMMIT.txt" 0b74cc1ca0d091fddc1fa1dc3a154478d7b6f5bb
  check_blob "$public/runtime/SHA256SUMS.txt" d07faa0ca523f461415170e8f57f5ee833cf2ada
  check_blob "$public/$compat/SHA256SUMS.txt" 34a63ae237310e280cbcba50dcc9753e1b2d513f
  (cd "$public/runtime"; sha256sum --strict --check "$out/runtime-expected.sha256")
  (cd "$public/$compat"; sha256sum --strict --check SHA256SUMS.txt)
}
cat > "$out/runtime-expected.sha256" <<'HASHES'
d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642  lifelens_core.js
5a21656c426345d0fb33a432672470a3a385989d6c6ef88f309446bf4418f2a7  lifelens_core.wasm
HASHES
runtime_check "$pages" > "$out/pages-runtime.log"
{
  printf 'qa_commit=%s\nbaseline=%s\nbaseline_tree=%s\ncandidate=%s\ncandidate_tree=%s\npr_original_parent=%s\nintegration_parent=%s\nproduct_blob=%s\npages=%s\ncore=%s\nfield_tree=%s\n' \
    "$GITHUB_SHA" "$base" "$base_tree" "$cand" "$cand_tree" "$pr_original" "$base" "$contact_blob" "$pages_pin" "$core" "$field_tree"
  printf 'comparison_mode=%s\nqa_parent=%s\n' "$C01_1547_COMPARE_MODE" "$qa_parent"
  sha256sum "$probe" "$gen" "$verdict" "$selftest" "$aa_raster" "$aa_tests" "$0"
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
node --test "$selftest" "$aa_tests" > "$out/walk-verdict-selftest.log"
node "$gen" "$pages/runtime" "$out/natural-manifest.json" > "$out/natural-fixture.log"
printf '%s  %s\n' 2a74defb4682f0415cf139514c77091872c1eb6b16e2a25fd08b99dfd4dbfd7e "$out/natural-manifest.json" | sha256sum --strict --check > "$out/natural-fixture-pin.log"
tmp=$(mktemp -d "$RUNNER_TEMP/lifelens-c01-1547.XXXXXX")
pids=()
cleanup(){
  local p
  for p in "${pids[@]}"; do kill "$p" 2>/dev/null || true; wait "$p" 2>/dev/null || true; done
}
trap cleanup EXIT
if [[ "$C01_1547_COMPARE_MODE" == aa-only ]]; then
  second="$base"
  printf 'A/A same baseline twice: %s\noriginal A/B run 50589198021 remains failed.\n' "$base" > "$out/aa-scope.txt"
  printf 'STOPPED: A/A diagnostic only; original A/B is not accepted.\n' > "$out/status.txt"
else
  second="$cand"
fi
git -c advice.detachedHead=false worktree add --detach "$tmp/baseline" "$base"
git -c advice.detachedHead=false worktree add --detach "$tmp/candidate" "$second"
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
stage_and_build candidate "$second"
cmp "$out/baseline-dist-assets.sha256" "$out/candidate-dist-assets.sha256"
if [[ "$C01_1547_COMPARE_MODE" == aa-only ]]; then
  cmp "$out/baseline-dist-bundle.sha256" "$out/candidate-dist-bundle.sha256"
  cmp "$out/baseline-production-entry.sha256" "$out/candidate-production-entry.sha256"
  printf 'A/A two independent source roots for the same baseline built; awaiting normal Chromium. Original A/B remains failed.\n' > "$out/status.txt"
else
  printf 'BUILD AND NATURAL FIXTURE PASS for immutable refs; awaiting normal Chromium native contact.\n' > "$out/status.txt"
fi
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
  if [[ "$C01_1547_COMPARE_MODE" == aa-only ]]; then
    printf 'A/A REPEATED EXACT in the two scoped scenes, diagnostic only; original A/B 50589198021 remains failed. Not candidate acceptance, merge, deployment or performance evidence.\n' > "$out/status.txt"
  else
    printf 'PASS: supplemental m839-to-m840 natural 1x walk/contact diagnostic and strict paired pixels in normal Chromium Vite (near/mid). Original m535-to-m540 record unchanged. Short held-scene frame records only; no 10-min/physical-device/production visual acceptance.\n' > "$out/status.txt"
  fi
else
  if [[ "$C01_1547_COMPARE_MODE" == aa-only ]]; then
    printf 'A/A FAILED OR BLOCKED, diagnostic only; inspect aa-raster-exact.json and raw capture. Original A/B remains failed. No gate exception.\n' > "$out/status.txt"
  else
    printf 'FAIL OR BLOCKED: supplemental natural walk/contact Chromium gate. Inspect raw.json before failure.json; retain original official m535-to-m540 failure. Do not relax gait, native LOD, pose, exact A/B equality or pixel stability.\n' > "$out/status.txt"
  fi
  exit 1
fi
