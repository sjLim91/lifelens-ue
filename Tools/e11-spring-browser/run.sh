#!/usr/bin/env bash
set -euo pipefail
root=$(git rev-parse --show-toplevel)
cd "$root"
base=8924f14207a1a6386f217d4d7440fb44e400797f
old_e11=adb39f4058ee39883277eaaad6e7ba8e0403c3d4
head=a3745d565fdb8ea7b3651c30608bc386921f196a
pages=2483d294f92ebc684b1082a23f11f34f2df5f76c
core=8924f14207a1a6386f217d4d7440fb44e400797f
export VITE_LIFELENS_RUNTIME_FLOOR=4543e71b3aad26444b0b3567ebfe2b60e49ee177
compat="runtime-compat/$VITE_LIFELENS_RUNTIME_FLOOR"
p="$root/.e11-immutable-pages"
tool="$root/Tools/e11-spring-browser"
out="$root/artifacts/e11-spring-browser"
mkdir -p "$out"
stage=preflight
pid=
tmp=
cleanup(){
  local rc=$?
  if [[ -n "$pid" ]]; then kill "$pid" 2>/dev/null || true;wait "$pid" 2>/dev/null || true; fi
  if [[ -n "$tmp" ]]; then
    git worktree remove --force "$tmp/candidate" 2>/dev/null || true
    rm -rf -- "$tmp"
  fi
  if ((rc)); then printf 'STOPPED: %s (exit %s); no browser acceptance.\n' "$stage" "$rc" >"$out/status.txt"; fi
}
trap cleanup EXIT
printf 'NOT EXECUTED\n' >"$out/status.txt"
[[ "$GITHUB_ACTIONS" == true && "$GITHUB_REPOSITORY" == sjLim91/lifelens-ue && "$(id -u)" -ne 0 ]]
[[ "$GITHUB_EVENT_NAME" == push || "$GITHUB_EVENT_NAME" == workflow_dispatch ]]
[[ "$GITHUB_REF" == refs/heads/validation/e11-8924-normal-edge-receipt ]]
[[ "${ImageOS-}" == ubuntu26 && "${ImageVersion-}" == 20261214.36.1 ]]
(. /etc/os-release; [[ "$ID" == ubuntu && "$VERSION_ID" == 26.04 ]] )
test "$(git rev-parse HEAD)" = "$GITHUB_SHA"
test "$(git rev-parse "$base^{tree}")" = ddc156d7a07b17ffa042704618fc056b647780d8
test "$(git rev-parse "$head^{tree}")" = 38b802235433d184a94a6d7cfaab1c60c4998838
test "$(git show -s --format=%P "$head")" = "$old_e11 $base"
git merge-base --is-ancestor "$head" HEAD
test "$(git rev-parse "$base:Source/LifeLensCore")" = fbb88dac5386232ee593bdeeed389cd549f6a7d1
test "$(git rev-parse "$head:Source/LifeLensCore")" = fbb88dac5386232ee593bdeeed389cd549f6a7d1
diff -u <(printf '%s\n' web/src/render/field-observer-renderer.ts web/src/render/field-terrain-compositor.ts web/tests/field-wildlife-motion/integration.mjs) \
  <(git diff --no-renames --name-only "$base" "$head")
diff -u <(printf '%s\n' .github/workflows/e11-spring-visual.yml Tools/e11-spring-browser/bridge.mjs Tools/e11-spring-browser/probe.mjs Tools/e11-spring-browser/run.sh) \
  <(git diff --no-renames --name-only "$head" HEAD)
test "$(git -C "$p" rev-parse HEAD)" = "$pages"
test "$(git -C "$p" show -s --format=%s HEAD)" = "preview: $base $base"
for d in "$p" "$root"; do
  if git -C "$d" config --local --get-regexp '^http[.].*[.]extraheader$' >/dev/null 2>&1; then exit 1; fi
done
test "$(cat "$p/runtime/RUNTIME_COMMIT.txt")" = "$core"
test "$(git -C "$p" hash-object runtime/SHA256SUMS.txt)" = 7578958bfd53c1376cdb258ccfabdf532ae0f32c
test "$(cat "$p/$compat/RUNTIME_COMMIT.txt")" = "$VITE_LIFELENS_RUNTIME_FLOOR"
test "$(git -C "$p" hash-object "$compat/SHA256SUMS.txt")" = 34a63ae237310e280cbcba50dcc9753e1b2d513f
(cd "$p/runtime"; sha256sum --strict --check SHA256SUMS.txt)
(cd "$p/$compat"; sha256sum --strict --check SHA256SUMS.txt)
chrome=$(command -v google-chrome); test -x "$chrome"
{
  printf 'checkout=%s\nbaseline=%s\ncandidate=%s\npages=%s\ncore=%s\n' "$GITHUB_SHA" "$base" "$head" "$pages" "$core"
  printf '%s %s\n' "$ImageOS" "$ImageVersion"
  "$chrome" --version;node --version
  sha256sum "$tool/"{bridge.mjs,probe.mjs,run.sh}
} >"$out/provenance.txt"
node --check "$tool/bridge.mjs"
node "$tool/probe.mjs" --self-test >"$out/self-test.log"
tmp=$(mktemp -d "$RUNNER_TEMP/e11-spring.XXXXXX")
build(){
  local mode="$1" commit="$2" dir="$tmp/$1" pin file
  stage="$mode-build"
  git -c advice.detachedHead=false worktree add --detach "$dir" "$commit"
  test "$(git -C "$dir" hash-object web/public/field/wildlife-freshwater-fish.webp)" = fbd4026376a03058d0bd0f1c6f7f84c49157506d
  test "$(git -C "$dir" hash-object web/index.html)" = a6a2a5d4105af81b34cd135e1be59ff5dcb1bc75
  test "$(git -C "$dir" hash-object web/src/render/field-observer-renderer.ts)" = 25e766c5394d91658c7f0800a43bca03be331261
  test "$(git -C "$dir" hash-object web/src/render/field-terrain-compositor.ts)" = 0d39b711baa4a32522501ade1b30b9fd8ff2579a
  test "$(git -C "$dir" hash-object web/tests/field-wildlife-motion/integration.mjs)" = 9e89370f950361da76af13886b611b98780ce1ab
  test "$(git -C "$dir" hash-object web/src/observer-engine.ts)" = 624a1a70892c31af0f788773c43cbe9d645c731f
  test "$(git -C "$dir" hash-object web/src/runtime/core-bridge.ts)" = 1f3dd8eca7828d2fd611d6ce0c370577a483f4d8
  test "$(git -C "$dir" hash-object web/src/runtime/runtime-loading.ts)" = 11932958adf510c701d157109c465425d1f6f398
  test "$(git -C "$dir" hash-object web/tests/runtime-resilience/world-lifecycle.mjs)" = 11fd58a9ee1a35dde54c6fbe2150a593c456d9e4
  test ! -e "$dir/web/public/runtime"
  test ! -e "$dir/web/public/$compat"
  mkdir -p "$dir/web/public/runtime-compat" "$dir/web/public/vendor/characters"
  cp -a "$p/runtime" "$dir/web/public/runtime"
  cp -a "$p/$compat" "$dir/web/public/$compat"
  for pin in b3fd79533fdb9fcedd077744f7e120920eb6cc97:character.glb 4fccf561b9b2ef73f611efe21981ef8739080065:ual1.glb dc684c2a664927964307e8eb7b27b0000ebf6a18:ual2.glb; do
    file="${pin#*:}"
    cp -- "$p/vendor/characters/$file" "$dir/web/public/vendor/characters/$file"
    test "$(git -C "$dir" hash-object "web/public/vendor/characters/$file")" = "${pin%%:*}"
  done
  mkdir "$dir/web/tests/e11-spring-visual"
  cp -- "$tool/bridge.mjs" "$dir/web/tests/e11-spring-visual/bridge.mjs"
  python3 - "$dir/web/index.html" <<'PY'
import pathlib,sys
p=pathlib.Path(sys.argv[1]); text=p.read_text()
main='<script type="module" src="./src/main.tsx"></script>'
assert text.count(main)==1
p.write_text(text.replace(main,'<script type="module" src="./tests/e11-spring-visual/bridge.mjs"></script>\n    '+main))
PY
  test "$(git -C "$dir" diff --name-only)" = web/index.html
  (
    cd "$dir/web"
    node --input-type=module <<'LOCK'
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const entries=Object.values(JSON.parse(readFileSync('package-lock.json','utf8')).packages).filter(p=>p.resolved);
assert.equal(entries.length,194);
for(const p of entries){const u=new URL(p.resolved);assert.equal(u.origin,'https://registry.npmjs.org');assert(!u.username&&!u.password&&/^sha512-/.test(p.integrity??''));}
LOCK
    : >"$tmp/npm-user.rc"; : >"$tmp/npm-global.rc"
    npm_config_registry=https://registry.npmjs.org npm_config_userconfig="$tmp/npm-user.rc" npm_config_globalconfig="$tmp/npm-global.rc" \
      bash scripts/install-ci-dependencies.sh
    env -u APPDEPLOY_VITE_OUT_DIR -u APPDEPLOY_VITE_SOURCEMAP npm run build
  ) >"$out/$mode-build.log" 2>&1
}
arm(){
  local mode="$1" dir="$tmp/$1" i ready=false rc
  stage="$mode-sandboxed-Chromium"
  mkdir -p "$out/$mode" || return 1
  (cd "$dir/web"; exec node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4194 --strictPort) >"$out/$mode-preview.log" 2>&1 &
  pid=$!
  for i in {1..15}; do
    if ! kill -0 "$pid" 2>/dev/null; then break; fi
    if curl -fsS --noproxy 127.0.0.1 --max-time 2 http://127.0.0.1:4194/ >/dev/null; then ready=true;break;fi
    sleep 1
  done
  rc=1
  if [[ "$ready" == true ]]; then
    if timeout --kill-after=8s 125s node "$tool/probe.mjs" "$chrome" "$dir/web/dist" "$out/$mode" >"$out/$mode-browser.log" 2>&1; then
      rc=0
    else
      rc=$?
    fi
  fi
  kill "$pid" 2>/dev/null || true
  wait "$pid" 2>/dev/null || true
  pid=
  return "$rc"
}
build candidate "$head"
# Preserve the actual combined normal PNG and exact-repeat PNG; no second app arm.
if arm candidate; then rc=0;else rc=$?;fi
printf 'candidate=%s\n' "$rc" >"$out/arms-status.txt"
stage=combined-newest-edge-summary
test "$rc" = 0
python3 - "$out" <<'PY'
import json,pathlib,sys
root=pathlib.Path(sys.argv[1])
s=json.loads((root/'candidate/spring-browser.json').read_text())
assert s['outcome']=='NEWEST_NORMAL_EDGE_RECEIPT_PASS'
assert s['prototypesRestored'] and s['repeat']['comparison']['whole']==0
assert s['canvasSha256']==s['repeatCanvasSha256']
assert len(s['frame']['observed'])==len(s['frame']['rows'])==7 and s['requests']['wasm']>=1
assert s['edge']['ordinaryCoverage']['uncovered']==0 and s['edge']['unclippedCoverage']['uncovered']>0
(root/'scope-summary.json').write_text(json.dumps({
    'normalObserved':s['frame']['observed'],'normalStamps':len(s['frame']['rows']),
    'edge':s['edge'],'repeatFinalRGBA':s['repeat']['comparison']['whole'],
    'core':s['core'],'browser':s['browser'],'viewport':s['viewport'],'assets':s['assets'],
    'scope':'one combined normal app; exactly one stamp omission and only its owner clip control',
},indent=2))
PY
printf 'PASS: newest combined normal bootstrap, seven actual stamps, one edge and exact A-repeat. No fallback, performance, physical device or release claim.\n' >"$out/status.txt"
