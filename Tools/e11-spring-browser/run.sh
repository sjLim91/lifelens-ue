#!/usr/bin/env bash
set -euo pipefail
root=$(git rev-parse --show-toplevel)
cd "$root"
base=3930e399ba382917799cf55b2709518bb4694708
head=910dba07e565d258320029b449409993cbb3f383
pages=46f4c9e4aca2749edf385b7a79624e2304e113bd
core=e79ea98dc8fe2aeced74cd89995a214d728b18d9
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
    git worktree remove --force "$tmp/baseline" 2>/dev/null || true
    git worktree remove --force "$tmp/candidate" 2>/dev/null || true
    rm -rf -- "$tmp"
  fi
  if ((rc)); then printf 'STOPPED: %s (exit %s); no browser acceptance.\n' "$stage" "$rc" >"$out/status.txt"; fi
}
trap cleanup EXIT
printf 'NOT EXECUTED\n' >"$out/status.txt"
[[ "$GITHUB_ACTIONS" == true && "$GITHUB_REPOSITORY" == sjLim91/lifelens-ue && "$(id -u)" -ne 0 ]]
[[ "$GITHUB_EVENT_NAME" == push || "$GITHUB_EVENT_NAME" == workflow_dispatch ]]
[[ "$GITHUB_REF" == refs/heads/validation/e11-spring-7fish-final-composite ]]
[[ "${ImageOS-}" == ubuntu26 && "${ImageVersion-}" == 20261214.36.1 ]]
(. /etc/os-release; [[ "$ID" == ubuntu && "$VERSION_ID" == 26.04 ]] )
test "$(git rev-parse HEAD)" = "$GITHUB_SHA"
test "$(git rev-parse "$base^{tree}")" = 28251029e74abfd68740d2de55135525a85cdff8
test "$(git rev-parse "$head^{tree}")" = 8d4909309300576e86e7b34b52d6e75a82a3fc03
git merge-base --is-ancestor "$head" HEAD
test "$(git rev-parse "$head:Source/LifeLensCore")" = "$(git rev-parse "$base:Source/LifeLensCore")"
diff -u <(printf '%s\n' web/src/render/field-observer-renderer.ts web/tests/field-wildlife-motion/integration.mjs) \
  <(git diff --no-renames --name-only "$base" "$head")
diff -u <(printf '%s\n' .github/workflows/e11-spring-visual.yml Tools/e11-spring-browser/bridge.mjs Tools/e11-spring-browser/probe.mjs Tools/e11-spring-browser/run.sh) \
  <(git diff --no-renames --name-only "$head" HEAD)
test "$(git -C "$p" rev-parse HEAD)" = "$pages"
for d in "$p" "$root"; do
  if git -C "$d" config --local --get-regexp '^http[.].*[.]extraheader$' >/dev/null 2>&1; then exit 1; fi
done
test "$(cat "$p/runtime/RUNTIME_COMMIT.txt")" = "$core"
test "$(git -C "$p" hash-object runtime/SHA256SUMS.txt)" = d07faa0ca523f461415170e8f57f5ee833cf2ada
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
  local mode="$1" dir="$tmp/$1" i
  stage="$mode-sandboxed-Chromium"
  mkdir -p "$out/$mode"
  (cd "$dir/web"; exec node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4194 --strictPort) >"$out/$mode-preview.log" 2>&1 &
  pid=$!
  for i in {1..15}; do
    kill -0 "$pid"; if curl -fsS --noproxy 127.0.0.1 --max-time 2 http://127.0.0.1:4194/ >/dev/null; then break; fi; sleep 1
  done
  timeout --kill-after=8s 125s node "$tool/probe.mjs" "$chrome" "$dir/web/dist" "$out/$mode" "$mode" >"$out/$mode-browser.log" 2>&1
  kill "$pid"; wait "$pid" || true;pid=
}
build baseline "$base"
build candidate "$head"
arm baseline
arm candidate
stage=paired-visual-result
python3 - "$out" <<'PY'
import json,pathlib,sys
root=pathlib.Path(sys.argv[1])
a,b=(json.loads((root/m/'spring-browser.json').read_text()) for m in ('baseline','candidate'))
assert (a['outcome'],b['outcome'])==('REPRODUCED_NO_SPRING_FISH','BROWSER_DREW_AND_RETAINED_SEVEN')
for k in ('core','viewport','browser'):
    assert a[k]==b[k],k
for k in ('viewport','observed'):
    assert a['frame'][k]==b['frame'][k],k
for k in ('runtime/lifelens_core.js','runtime/lifelens_core.wasm','field/wildlife-freshwater-fish.webp'):
    assert a['assets'][k]==b['assets'][k],k
assert a['canvasSha256']!=b['canvasSha256']
PY
printf 'PASS: exact Web pair, natural v4 Spring 0→7 actual atlas draws with retained final canvas pixels. Inspect PNG; no performance, release or device claim.\n' >"$out/status.txt"
