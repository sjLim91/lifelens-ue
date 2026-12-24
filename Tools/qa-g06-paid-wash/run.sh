#!/usr/bin/env bash
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "${GITHUB_REPOSITORY:-}" == sjLim91/lifelens-ue ]]
[[ "${GITHUB_REF:-}" == refs/heads/validation/g06-paid-wash ]]
[[ "${GITHUB_EVENT_NAME:-}" == push || "${GITHUB_EVENT_NAME:-}" == workflow_dispatch ]]
[[ "$(id -u)" -ne 0 ]]
: "${RUNNER_TEMP:?}" "${GITHUB_SHA:?}" "${C01_PY:?}"
repo=$(git rev-parse --show-toplevel)
cd "$repo"
out="$repo/artifacts/g06-paid-wash"
mkdir -p "$repo/artifacts"; mkdir "$out"
# Preserve first failing source line, without printing commands or secrets.
trap 'rc=$?; printf "QA stopped: run.sh line %s exit %s\n" "$LINENO" "$rc" > "$out/first-failing-line.txt"; exit "$rc"' ERR
printf 'STOPPED: actual paired native paid wash visual gate incomplete.\n' > "$out/status.txt"
(. /etc/os-release; [[ "$ID" == ubuntu && "$VERSION_ID" == 26.04 ]]; printf '%s %s\n' "$ID" "$VERSION_ID") > "$out/runner.txt"
[[ "$(node -p 'process.version')" == v24.22.3 ]]
test "$(git rev-parse HEAD)" = "$GITHUB_SHA"
test -z "$(git status --porcelain --untracked-files=no)"
base=e8ed2ff16df642d608dc5c1a61f7c50e3144432c
base_tree=b97f0b5c35c46a8c8379f666c2987a33a7e17bc9
cand=6a9c5a83562a262147b659ec23588db2570862a7
cand_tree=e6a591f435bbbe3b4c7c64bda4c0ee90fddbe1de
pages_pin=a9c7c38a326412a0d1d875e4cca4917c8f13b651
core=e8ed2ff16df642d608dc5c1a61f7c50e3144432c
export VITE_LIFELENS_RUNTIME_FLOOR=4543e71b3aad26444b0b3567ebfe2b60e49ee177
compat="runtime-compat/$VITE_LIFELENS_RUNTIME_FLOOR"
pages="$repo/.g06-immutable-pages"
qa="$repo/Tools/qa-g06-paid-wash"
probe="$qa/probe.mjs"
paths=(web/src/render/resident-interaction-context.ts web/src/render/resident-semantic-motion.ts web/tests/resident-motion/run.mjs)
# The previous validation head is an exact history-preserving merge of
# old QA and the current product baseline; keep it as the sole parent.
qa_previous=df5faeaac26c5fb63f628568f5eaa96d2f181494
qa_prior_fix=81d56396991dcdc8a49dc1d7a9d8fe7cd34f483b
qa_merge_anchor=15a38c7dd24d861450df30401d7af0995a32cd75
# The official checkout needs the anchor's parent objects; depth2 was
# confirmed to truncate the exact previous merge at the shallow boundary.
{
 printf 'shallow=%s\n' "$(git rev-parse --is-shallow-repository)"
 git rev-list --parents -n 1 HEAD
 git rev-list --parents -n 1 "$qa_previous"
 git rev-list --parents -n 1 "$qa_prior_fix"
 git rev-list --parents -n 1 "$qa_merge_anchor"
} > "$out/qa-history-provenance.txt"
# Exact history-preserving merge of the prior validation head and actual
# newly changed product baseline; both immutable parents are required.
test "$(git rev-list --parents -n 1 HEAD)" = "$GITHUB_SHA $qa_previous $base"
test "$(git rev-parse "$qa_previous^{tree}")" = 31d0e302649e479924dc88c00b3429bbdd884090
test "$(git rev-list --parents -n 1 "$qa_previous")" = "$qa_previous $qa_prior_fix"
test "$(git rev-parse "$qa_prior_fix^{tree}")" = 35c376a8996083fa28ab95f6971d562ea724d95c
test "$(git rev-list --parents -n 1 "$qa_prior_fix")" = "$qa_prior_fix $qa_merge_anchor"
test "$(git rev-parse "$qa_merge_anchor^{tree}")" = 4dadb697c66e40d940277ec634ed9173fc09258b
test "$(git rev-list --parents -n 1 "$qa_merge_anchor")" = "$qa_merge_anchor 1e57fefedb2a313a5303f1265a052a93580e0c41 d7458412b8a49c208b30017070ffde05a2eb902d"
git merge-base --is-ancestor "$base" HEAD
diff -u <(printf '%s\n' .github/workflows/g06-paid-wash-browser.yml Tools/qa-g06-paid-wash/fixture.mjs Tools/qa-g06-paid-wash/probe.mjs Tools/qa-g06-paid-wash/run.sh Tools/qa-g06-paid-wash/synthetic-sink-480.gz.b64) <(git diff --name-only "$base" HEAD)
git diff --check "$base" HEAD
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
previous_product=83cc9c3e81f934ef9cf9a56eea55efe134711113
test "$(git rev-list --parents -n 1 "$cand")" = "$cand $previous_product $base"
diff -u <(printf '%s\n' "${paths[@]}") <(git diff --name-only --no-renames "$base" "$cand")
git diff --check "$base" "$cand"
test "$(git rev-parse HEAD:web)" = "$(git rev-parse "$base:web")"
test "$(git rev-parse HEAD:Source)" = "$(git rev-parse "$base:Source")"
test "$(git rev-parse "$base:Source")" = a2dd7132f26f3c0c82d28bcbac367867928f9056
for specimen in "$base" "$cand"; do
  test "$(git rev-parse "$specimen:web/src/observer-engine.ts")" = d850320931c3be379c199b54f79a4503905cddfc
  test "$(git rev-parse "$specimen:web/src/runtime/offline-world-store.ts")" = 30b0b53e29f9cc6ed237dbf46a9af8368c65b7a9
done
test "$(git rev-parse "$cand:Source")" = "$(git rev-parse "$base:Source")"
for pair in \
  '4f8898d5fbe25ac503834fd74a3c0e8c02421afc:1fbe4895b8d3a9f9c7c6dafffd67e841b1f74862:web/src/render/resident-interaction-context.ts' \
  '71f564b84badda852fec34a786edef5f2a456441:be4f4b4a67b1df39e5639b2b99af0acb748f23df:web/src/render/resident-semantic-motion.ts' \
  '1b708f107e48a8d4d3e4b48953a4cbae7f0c435e:ea17204f20f376662dac73b2dc93347278b95997:web/tests/resident-motion/run.mjs'; do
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
  printf 'qa=%s\nbaseline=%s\nbaseline_tree=%s\ncandidate=%s\ncandidate_tree=%s\npages=%s\ncore=%s\n' "$GITHUB_SHA" "$base" "$base_tree" "$cand" "$cand_tree" "$pages_pin" "$core"
  printf 'prior_scoped_run=51577296908\nprior_artifact_sha256=2e437e46122e59138637f62ca29a633a6b11eec7746f2cc6327edb94ae0e405a\nprior_artifact_limit=original side camera obscures natural resident; supplementary normal orbit captures are separate\nprior_preflight_failure_run=51579478917\nprior_preflight_failure_sha256=abf3edb36c8e1148589200d16062eff785e72b0b9e0c4b79ab4a2935c2f4a891\nprior_preflight_failure_reason=old single-parent validation check rejected exact history-preserving merge; no product/browser stage ran\nprior_second_preflight_failure_run=51579827913\nprior_second_preflight_failure_sha256=5dc9e3d65caeb79c5295ba2d4eea3d69fbddaa426cb953c7b82be19a0bcb83e8\nprior_second_preflight_failure_reason=depth2 shallow checkout hid merge anchor parents from git rev-list; no product/browser stage ran\nprior_current_browser_failure_run=51580600118\nprior_current_browser_failure_sha256=81b5e16736eb2871374239410b92e0b022cc7532d64cad3dd4390fab47c9122f\nprior_current_browser_failure_reason=actual stock primary WASM body HTTP200 aborted at product 6000ms timeout; no pose reached; static bytes and both builds validated\nnext_targeted_change=direct same-origin requests with only cross-origin route blocking, actual body and server timings diagnostic; product timeout unchanged\n'
  sha256sum "$probe" "$0"
} > "$out/source-provenance.txt"
chrome=$(command -v google-chrome);test -x "$chrome"
"$chrome" --version >> "$out/runner.txt";node --version >> "$out/runner.txt"
C01_PLAYWRIGHT_PACKAGE=$("$C01_PY" -c 'import importlib.metadata,pathlib,playwright; assert importlib.metadata.version("playwright")=="1.62.0"; print(pathlib.Path(playwright.__file__).parent/"driver/package")')
export C01_PLAYWRIGHT_PACKAGE
node --input-type=commonjs -e 'const p=process.env.C01_PLAYWRIGHT_PACKAGE;if(require(p+"/package.json").version!=="1.62.0")process.exit(1)'
node --check "$probe";node --check "$qa/fixture.mjs"
node "$qa/fixture.mjs" "$pages/runtime" "$out/natural-and-controlled-fixtures.json" > "$out/fixture-timeline.log"
printf '%s  %s\n' 5c3fdb705e27f0a4b9ce4b55c77b508a909812f518c4c73084fcc9a5720b90a8 "$out/natural-and-controlled-fixtures.json" | sha256sum --strict -c - > "$out/fixture-pin.log"
tmp=$(mktemp -d "$RUNNER_TEMP/lifelens-g06.XXXXXX")
pids=();cleanup(){ local p; for p in "${pids[@]}"; do kill "$p" 2>/dev/null || true; wait "$p" 2>/dev/null || true; done; };trap cleanup EXIT
git -c advice.detachedHead=false worktree add --detach "$tmp/baseline" "$base"
git -c advice.detachedHead=false worktree add --detach "$tmp/candidate" "$cand"
vendor_pins=(b3fd79533fdb9fcedd077744f7e120920eb6cc97:character.glb 4fccf561b9b2ef73f611efe21981ef8739080065:ual1.glb dc684c2a664927964307e8eb7b27b0000ebf6a18:ual2.glb)
for arm in baseline candidate; do
  dir="$tmp/$arm"
  check_blob "$dir/web/package-lock.json" d8558ced896547ca6e77ce67ba192af647483289
  check_blob "$dir/web/vite.config.ts" 902dcc913712a2d4c5d00ad77bbb740fe7d17028
  check_blob "$dir/web/scripts/install-ci-dependencies.sh" c99efb0d278948e9850c50c2747dd8f68e86761d
  check_blob "$dir/web/tests/native-resident/vite.config.mjs" 528dd18d851c30c0020e2f40fe648f8717bfc3df
  check_blob "$dir/web/tests/native-resident/observer-bridge.mjs" d55dcf2bc389cfa34115fca369a39a5a2c97be5f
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
# Reuse one pinned dependency install. Each immutable checkout receives
# exactly one sequential test-instrumented product bundle, using the existing
# official native-resident QA Vite config. No dev optimizer or source reload.
: > "$tmp/npm-user.rc";: > "$tmp/npm-global.rc"
(cd "$tmp/baseline/web"; npm_config_registry=https://registry.npmjs.org npm_config_userconfig="$tmp/npm-user.rc" npm_config_globalconfig="$tmp/npm-global.rc" bash scripts/install-ci-dependencies.sh) > "$out/dependency-install.log" 2>&1
ln -s "$tmp/baseline/web/node_modules" "$tmp/candidate/web/node_modules"
for arm in baseline candidate; do
  dir="$tmp/$arm";test -z "$(git -C "$dir" status --porcelain --untracked-files=no)"
  (cd "$dir/web";node node_modules/vite/bin/vite.js build --config tests/native-resident/vite.config.mjs --outDir "$tmp/$arm-dist") > "$out/$arm-build.log" 2>&1
  runtime_check "$tmp/$arm-dist" > "$out/$arm-dist-runtime.log"
  test -s "$tmp/$arm-dist/index.html"
  # Confirm that the existing test bridge is actually in the built bundle.
  grep -l '__nativeResidentObserver' "$tmp/$arm-dist"/assets/*.js > "$out/$arm-observer-bridge-entry.txt"
  (cd "$tmp/$arm-dist";find ./assets ./vendor/characters -type f -print0 | LC_ALL=C sort -z | xargs -0 -r sha256sum;sha256sum index.html) > "$out/$arm-dist-artifacts.sha256"
  test -z "$(git -C "$dir" status --porcelain --untracked-files=no)"
done
for arm in baseline candidate; do
  port=4173;[[ "$arm" == baseline ]]||port=4174
  # Serve exact compiled static product assets. Like the normal production
  # probe, never synthesize missing runtime files or return a SPA fallback for
  # a missing WASM/JS. No development server's optimizer involved.
  (exec node --input-type=module - "$tmp/$arm-dist" "$port" <<'SERVER'
import http from 'node:http';
import {createReadStream} from 'node:fs';
import {stat} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
const root=resolve(process.argv[2]),port=Number(process.argv[3]);
const type={'.html':'text/html; charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.wasm':'application/wasm','.css':'text/css','.glb':'model/gltf-binary','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.json':'application/json','.txt':'text/plain'};
http.createServer(async(req,res)=>{
 const path=new URL(req.url,'http://127.0.0.1').pathname;
 const primary=/^\/runtime\/lifelens_core\.(js|wasm)$/.test(path);
 const began=Date.now();let expectedBytes=null;
 if(primary){
  const note=event=>console.log(JSON.stringify({path,event,wallMs:Date.now(),elapsedMs:Date.now()-began,expectedBytes,writableFinished:res.writableFinished}));
  note('request');res.once('finish',()=>note('finished'));res.once('close',()=>note('closed'));
 }
 if(path==='/favicon.ico'){res.writeHead(204);res.end();return;}
 const f=resolve(root,'.'+(path==='/'?'/index.html':path));
 if(!f.startsWith(root+'/')){res.writeHead(403);res.end();return;}
 try{
  const st=await stat(f);if(!st.isFile())throw Error('not a file');
  expectedBytes=st.size;
  res.writeHead(200,{'Content-Type':type[extname(f)]??'application/octet-stream','Content-Length':st.size,'Cache-Control':'no-store'});
  createReadStream(f).pipe(res);
 }catch{res.writeHead(404);res.end();}
}).listen(port,'127.0.0.1');
SERVER
  ) > "$out/$arm-http.log" 2>&1 &
  pids+=("$!");endpoint="http://127.0.0.1:$port/"
  for _ in $(seq 1 45);do curl --noproxy '*' --silent --fail --max-time 2 "$endpoint" >/dev/null&&break;sleep 1;done
  curl --noproxy '*' --silent --fail --max-time 2 "$endpoint" >/dev/null
  # Exact actual HTTP primary route proof BEFORE the normal browser is booted.
  curl --noproxy '*' --silent --fail "$endpoint"runtime/lifelens_core.js | sha256sum > "$out/$arm-http-js.sha256"
  curl --noproxy '*' --silent --fail "$endpoint"runtime/lifelens_core.wasm | sha256sum > "$out/$arm-http-wasm.sha256"
  grep -q '^d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642 ' "$out/$arm-http-js.sha256"
  grep -q '^ceffc7cf849f92f05d99c2fefef4c68da40767265a0817616cf92552f7f811d9 ' "$out/$arm-http-wasm.sha256"
done
if node "$probe" http://127.0.0.1:4173/ http://127.0.0.1:4174/ "$pages/runtime" "$out/natural-and-controlled-fixtures.json" "$out/chromium-vite" "$chrome" "$base" "$cand" > "$out/probe-summary.log" 2>&1;then
  printf 'PASS scoped actual G06 normal native paid local and Sink wash, unpaid/finished controls; supplementary actual product-orbit cameras captured. Full art/contact/readability is separately judged from raw images, not this binding gate. No physical-device, 10-min or broad performance claim.\n' > "$out/status.txt"
else
  printf 'FAIL OR BLOCKED scoped actual G06 paid wash native observation. Keep genuine Core receipts and inspect actual browser evidence; no fake motion or relaxed gate.\n' > "$out/status.txt";exit 1
fi
