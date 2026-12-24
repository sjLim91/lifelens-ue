#!/usr/bin/env bash
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "${GITHUB_REPOSITORY:-}" == sjLim91/lifelens-ue ]]
[[ "${GITHUB_REF:-}" == refs/heads/validation/d07-paused-sleep ]]
[[ "${GITHUB_EVENT_NAME:-}" == push || "${GITHUB_EVENT_NAME:-}" == workflow_dispatch ]]
[[ "$(id -u)" -ne 0 ]]
: "${RUNNER_TEMP:?}" "${GITHUB_SHA:?}" "${C01_PY:?}"
repo=$(git rev-parse --show-toplevel)
cd "$repo"
out="$repo/artifacts/d07-paused-sleep"
mkdir -p "$repo/artifacts"; mkdir "$out"
printf 'STOPPED: actual paired paused native sleep browser gate incomplete.\n' > "$out/status.txt"
(. /etc/os-release; [[ "$ID" == ubuntu && "$VERSION_ID" == 26.04 ]]; printf '%s %s\n' "$ID" "$VERSION_ID") > "$out/runner.txt"
[[ "$(node -p 'process.version')" == v24.22.3 ]]
test "$(git rev-parse HEAD)" = "$GITHUB_SHA"
test -z "$(git status --porcelain --untracked-files=no)"
base=60c3cf38bc6bc608436e2603e82c9e841e2f7dc3
base_tree=1028c65c38b63ceec66ca7c6e638289a448e1ab6
cand=b5233272d33860d9fda5c1f5f5513e533043350c
cand_tree=4b9658eb7417212459c408cf971b9ea8a658bdc3
pages_pin=c6d2979017d3adede36a30d87f33fb3e6b79e82a
core=16cee69fa15d1eeeeb73e67c001a90659d934374
export VITE_LIFELENS_RUNTIME_FLOOR=4543e71b3aad26444b0b3567ebfe2b60e49ee177
compat="runtime-compat/$VITE_LIFELENS_RUNTIME_FLOOR"
pages="$repo/.d07-immutable-pages"
qa="$repo/Tools/qa-d07-paused-sleep"
probe="$qa/probe.mjs"
paths=(web/src/render/resident-sleep-motion.ts web/src/render/resident-world-layer.ts web/tests/resident-motion/run.mjs)
qa_previous=a17e4b754eaeefeb2171637e1b263bac36268df1
test "$(git rev-list --parents -n 1 HEAD)" = "$GITHUB_SHA $qa_previous"
test "$(git rev-parse "$qa_previous^{tree}")" = 1527a45b570890a82e2d49b1113d224be04e76c6
diff -u <(printf '%s\n' .github/workflows/d07-paused-sleep-browser.yml Tools/qa-d07-paused-sleep/probe.mjs Tools/qa-d07-paused-sleep/run.sh) <(git diff --name-only "$qa_previous" HEAD)
git diff --check "$qa_previous" HEAD
for checkout in "$repo" "$pages"; do
  if git -C "$checkout" config --local --get-regexp '^http[.].*[.]extraheader$' >/dev/null 2>&1; then
    echo 'STOPPED: checkout retained request credentials' >&2; exit 1
  fi
done
# This public fetch is limited to the exact immutable candidate and its base.
if ! git cat-file -e "$cand^{commit}"; then
  GIT_TERMINAL_PROMPT=0 git -c credential.helper= -c http.extraHeader= fetch --no-tags --depth=2 https://github.com/sjLim91/lifelens-ue.git "$cand"
  test "$(git rev-parse FETCH_HEAD)" = "$cand"
fi
test "$(git rev-parse "$base^{tree}")" = "$base_tree"
test "$(git rev-parse "$cand^{tree}")" = "$cand_tree"
previous_product=9bf85aa44befd252d545f4bd184b0d4385ae2b06
test "$(git rev-list --parents -n 1 "$cand")" = "$cand $previous_product $base"
diff -u <(printf '%s\n' "${paths[@]}") <(git diff --name-only --no-renames "$base" "$cand")
git diff --check "$base" "$cand"
test "$(git rev-parse HEAD:web)" = "$(git rev-parse "$qa_previous:web")"
test "$(git rev-parse HEAD:Source)" = "$(git rev-parse "$base:Source")"
test "$(git rev-parse "$base:Source")" = 34df7b6d84cb41a0ba8dd36aa3c00621288d4e5f
for specimen in "$base" "$cand"; do
  test "$(git rev-parse "$specimen:web/src/observer-engine.ts")" = 74c9cdc916ef129fe0e7b594c0c71b4829d80d91
  test "$(git rev-parse "$specimen:web/src/runtime/offline-world-store.ts")" = be64f0bff7d86b7f71df12679293bf386991a54e
done
test "$(git rev-parse "$cand:Source")" = "$(git rev-parse "$base:Source")"
for pair in   '59a6f3b9825556e632759eefd1cf561274e036f7:7fd2ea84e0b4e705d04820087c853b9daf28afa0:web/src/render/resident-sleep-motion.ts'   '033fb3dfa66cd956aa98dccd5b933902798515a5:78408b7dcb7b84533440e35a90c5d45ea5bae9ed:web/src/render/resident-world-layer.ts'   '5c245f8db98c4091c8cd2c4d36f1823190e11f77:1b708f107e48a8d4d3e4b48953a4cbae7f0c435e:web/tests/resident-motion/run.mjs'; do
  IFS=: read -r old new path <<<"$pair"
  test "$(git rev-parse "$base:$path")" = "$old"
  test "$(git rev-parse "$cand:$path")" = "$new"
done
git diff --no-renames --full-index "$base" "$cand" > "$out/pr-exact.patch"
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
  printf 'qa=%s\nbaseline=%s\nbaseline_tree=%s\ncandidate=%s\ncandidate_tree=%s\npages=%s\ncore=%s\n' "$GITHUB_SHA" "$base" "$base_tree" "$cand" "$cand_tree" "$pages_pin" "$core"
  sha256sum "$probe" "$0"
} > "$out/source-provenance.txt"
chrome=$(command -v google-chrome);test -x "$chrome"
"$chrome" --version >> "$out/runner.txt";node --version >> "$out/runner.txt"
C01_PLAYWRIGHT_PACKAGE=$("$C01_PY" -c 'import importlib.metadata,pathlib,playwright; assert importlib.metadata.version("playwright")=="1.62.0"; print(pathlib.Path(playwright.__file__).parent/"driver/package")')
export C01_PLAYWRIGHT_PACKAGE
node --input-type=commonjs -e 'const p=process.env.C01_PLAYWRIGHT_PACKAGE;if(require(p+"/package.json").version!=="1.62.0")process.exit(1)'
node --check "$probe"
tmp=$(mktemp -d "$RUNNER_TEMP/lifelens-d07.XXXXXX")
pids=();cleanup(){ local p; for p in "${pids[@]}"; do kill "$p" 2>/dev/null || true; wait "$p" 2>/dev/null || true; done; };trap cleanup EXIT
git -c advice.detachedHead=false worktree add --detach "$tmp/baseline" "$base"
git -c advice.detachedHead=false worktree add --detach "$tmp/candidate" "$cand"
vendor_pins=(b3fd79533fdb9fcedd077744f7e120920eb6cc97:character.glb 4fccf561b9b2ef73f611efe21981ef8739080065:ual1.glb dc684c2a664927964307e8eb7b27b0000ebf6a18:ual2.glb)
for arm in baseline candidate; do
  dir="$tmp/$arm"
  check_blob "$dir/web/package-lock.json" d8558ced896547ca6e77ce67ba192af647483289
  check_blob "$dir/web/vite.config.ts" 902dcc913712a2d4c5d00ad77bbb740fe7d17028
  check_blob "$dir/web/scripts/install-ci-dependencies.sh" c99efb0d278948e9850c50c2747dd8f68e86761d
  for content in runtime "$compat"; do
    test ! -e "$dir/web/public/$content";mkdir -p "$dir/web/public/$content"
    for file in RUNTIME_COMMIT.txt SHA256SUMS.txt lifelens_core.js lifelens_core.wasm; do
      test -s "$pages/$content/$file" && test ! -L "$pages/$content/$file";cp -- "$pages/$content/$file" "$dir/web/public/$content/$file"
    done
  done
  mkdir -p "$dir/web/public/vendor/characters"
  for pin in "${vendor_pins[@]}"; do
    file="${pin#*:}";check_blob "$pages/vendor/characters/$file" "${pin%%:*}"
    test ! -e "$dir/web/public/vendor/characters/$file";cp -- "$pages/vendor/characters/$file" "$dir/web/public/vendor/characters/$file"
  done
  runtime_check "$dir/web/public" > "$out/$arm-runtime.log"
done
# Both exact source roots use the same checked lockfile. One isolated dependency
# install; no repetitive bundle builds. Normal Web/production-build CI remains
# a separate mandatory product check.
: > "$tmp/npm-user.rc";: > "$tmp/npm-global.rc"
(cd "$tmp/baseline/web"; npm_config_registry=https://registry.npmjs.org npm_config_userconfig="$tmp/npm-user.rc" npm_config_globalconfig="$tmp/npm-global.rc" bash scripts/install-ci-dependencies.sh) > "$out/dependency-install.log" 2>&1
ln -s "$tmp/baseline/web/node_modules" "$tmp/candidate/web/node_modules"
for arm in baseline candidate; do
  dir="$tmp/$arm";test -z "$(git -C "$dir" status --porcelain --untracked-files=no)"
  port=4173;[[ "$arm" == baseline ]]||port=4174
  # Preserve the actual source/config; independent optimizer cache prevents a
  # concurrent dependency optimizer from rewriting the other arm's entries.
  (cd "$dir/web";exec node --input-type=module - "$port" <<'VITE'
import {createServer} from 'vite';
import {resolve} from 'node:path';
const root=process.cwd();
const server=await createServer({root,cacheDir:resolve(root,'.d07-vite-cache'),
  // The actual original Vite logs reported these exact late dependencies
  // and reloads. Restrict optimizer scanning to the real product entry rather
  // than unrelated old HTML test fixtures; include only observed product deps.
  optimizeDeps:{entries:['index.html'],include:['react-dom/client','three','@mlc-ai/web-llm','three/addons/loaders/GLTFLoader.js','three/addons/utils/SkeletonUtils.js']},
  server:{host:'127.0.0.1',port:Number(process.argv[2]),strictPort:true}});
await server.listen();server.printUrls();
VITE
  ) > "$out/$arm-vite.log" 2>&1 &
  pids+=("$!");endpoint="http://127.0.0.1:$port/"
  for _ in $(seq 1 45);do curl --noproxy '*' --silent --fail --max-time 2 "$endpoint" >/dev/null&&break;sleep 1;done
  curl --noproxy '*' --silent --fail --max-time 2 "$endpoint" >/dev/null
done
if node "$probe" http://127.0.0.1:4173/ http://127.0.0.1:4174/ "$pages/runtime" "$out/chromium-vite" "$chrome" "$base" "$cand" > "$out/probe-summary.log" 2>&1;then
  printf 'PASS scoped actual D07 first native sleep observation. No physical-device/10-min/performance/production-visual claim. Exact product CI remains separate.\n' > "$out/status.txt"
else
  printf 'FAIL OR BLOCKED scoped D07 native sleep observation. Inspect preserved actual browser evidence; do not relax or substitute offline CPU frames.\n' > "$out/status.txt";exit 1
fi
