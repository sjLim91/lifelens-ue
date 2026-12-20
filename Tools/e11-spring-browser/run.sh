#!/usr/bin/env bash
set -euo pipefail
root=$(git rev-parse --show-toplevel)
cd "$root"
base=cc5b3a0d6725eb95e682e8c06fdd16294e380c82
old_gate=910dba07e565d258320029b449409993cbb3f383
head=6564a4429fee99397a832a02162991513f648b16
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
[[ "$GITHUB_REF" == refs/heads/validation/e11-spring-release-clip-acceptance ]]
[[ "${ImageOS-}" == ubuntu26 && "${ImageVersion-}" == 20261214.36.1 ]]
(. /etc/os-release; [[ "$ID" == ubuntu && "$VERSION_ID" == 26.04 ]] )
test "$(git rev-parse HEAD)" = "$GITHUB_SHA"
test "$(git rev-parse "$base^{tree}")" = 526b73239f370b1ddfe9ad12c1f9349e64797022
test "$(git rev-parse "$head^{tree}")" = dda1ad68c37143124523e8b11a94259af92135d6
test "$(git show -s --format=%P "$head")" = "$old_gate $base"
git merge-base --is-ancestor "$head" HEAD
test "$(git rev-parse "$head:Source/LifeLensCore")" = "$(git rev-parse "$base:Source/LifeLensCore")"
diff -u <(printf '%s\n' web/src/render/field-observer-renderer.ts web/src/render/field-terrain-compositor.ts web/tests/field-wildlife-motion/integration.mjs) \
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
  if [[ "$mode" == baseline ]]; then
    # Controlled, temporary cc5 worktree with ONLY the original #1574 admission source.
    git show "$old_gate:web/src/render/field-observer-renderer.ts" >"$dir/web/src/render/field-observer-renderer.ts"
    git show "$old_gate:web/tests/field-wildlife-motion/integration.mjs" >"$dir/web/tests/field-wildlife-motion/integration.mjs"
    test "$(git -C "$dir" hash-object web/src/render/field-observer-renderer.ts)" = d5d1845342ca678c45f9caf759b7f5af57a90ceb
    test "$(git -C "$dir" hash-object web/tests/field-wildlife-motion/integration.mjs)" = 80b7c00f3fe244e0b65996f2a1ebef35f5cbee56
    test "$(git -C "$dir" hash-object web/src/render/field-terrain-compositor.ts)" = b8b939ecf7b864f2b0a9e99e1e914a7b3b104164
    # Temporary index only: compare its Git tree without making a commit or changing the real index.
    GIT_INDEX_FILE="$tmp/unclipped-index" git -C "$dir" read-tree "$base"
    GIT_INDEX_FILE="$tmp/unclipped-index" git -C "$dir" add -- web/src/render/field-observer-renderer.ts web/tests/field-wildlife-motion/integration.mjs
    test "$(GIT_INDEX_FILE="$tmp/unclipped-index" git -C "$dir" write-tree)" = 8bb0315b1cf45bbaad6e7279d2b9dffb5dc0bf05
  else
    test "$(git -C "$dir" hash-object web/src/render/field-observer-renderer.ts)" = 25e766c5394d91658c7f0800a43bca03be331261
    test "$(git -C "$dir" hash-object web/src/render/field-terrain-compositor.ts)" = 0d39b711baa4a32522501ade1b30b9fd8ff2579a
    test "$(git -C "$dir" hash-object web/tests/field-wildlife-motion/integration.mjs)" = 9e89370f950361da76af13886b611b98780ce1ab
  fi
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
  if [[ "$mode" == baseline ]]; then
    diff -u <(printf '%s\n' web/index.html web/src/render/field-observer-renderer.ts web/tests/field-wildlife-motion/integration.mjs) \
      <(git -C "$dir" diff --name-only)
  else
    test "$(git -C "$dir" diff --name-only)" = web/index.html
  fi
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
  if [[ "$mode" == legacy ]]; then dir="$tmp/candidate";fi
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
    if timeout --kill-after=8s 125s node "$tool/probe.mjs" "$chrome" "$dir/web/dist" "$out/$mode" "$mode" >"$out/$mode-browser.log" 2>&1; then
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
build baseline "$base"
build candidate "$head"
# Preserve available normal captures even if one arm cannot pass.
if arm baseline; then a_rc=0;else a_rc=$?;fi
if arm candidate; then b_rc=0;else b_rc=$?;fi
if arm legacy; then l_rc=0;else l_rc=$?;fi
printf 'baseline=%s\ncandidate=%s\nlegacy=%s\n' "$a_rc" "$b_rc" "$l_rc" >"$out/arms-status.txt"
stage=paired-visual-result
test "$a_rc,$b_rc,$l_rc" = "0,0,0"
python3 - "$out" <<'PY'
import json,pathlib,sys
root=pathlib.Path(sys.argv[1])
a,b,l=(json.loads((root/m/'spring-browser.json').read_text()) for m in ('baseline','candidate','legacy'))
assert (a['outcome'],b['outcome'],l['outcome'])==('UNCLIPPED_SEVEN_OBSERVED','CLIPPED_SEVEN_OBSERVED','LEGACY_NO_SPRING_STAMPS')
for k in ('core','viewport','browser'):
    assert a[k]==b[k]==l[k],k
for k in ('viewport','observed'):
    assert a['frame'][k]==b['frame'][k],k
assert b['frame']['observed']==l['frame']['observed']
for k in ('runtime/lifelens_core.js','runtime/lifelens_core.wasm','field/wildlife-freshwater-fish.webp'):
    assert a['assets'][k]==b['assets'][k]==l['assets'][k],k
ids=[x['id'] for x in b['frame']['observed']]
def optical(arm):
    return {p['id']:(p['b'],p['spriteSource'],p['destination']) for p in arm['frame']['rows']}
def changes(arm):
    return {v['comparison']['omit']:set(map(tuple,v['comparison']['coordinates'])) for v in arm['controls']}
assert optical(a)==optical(b),'anchor, geometry or same-phase atlas crop changed'
old,new=changes(a),changes(b)
for fish in ids[:6]:
    assert new[fish]==old[fish] and new[fish],('non-edge final pixel set changed',fish)
edge=ids[-1]; old_edge,new_edge=old[edge],new[edge]
assert new_edge and new_edge<old_edge,'edge must retain pixels and lose only out-of-mask coverage'
r=next(x for x in b['frame']['rows'] if x['id']==edge)
k=r['b'];mask=r['maskAlpha']
zero_old=[(x,y) for x,y in old_edge if mask[(y-k['y'])*k['w']+(x-k['x'])]==0]
assert zero_old and all(p not in new_edge for p in zero_old),'untrusted bank bleed was not eliminated'
assert a['canvasSha256']!=b['canvasSha256']
(root/'scope-summary.json').write_text(json.dumps({'six_exact':{i:len(new[i]) for i in ids[:6]},
 'edge_old':len(old_edge),'edge_new':len(new_edge),'edge_zero_coverage_removed':len(zero_old),
 'candidate_mask_coverage':b['coverage'],'legacy_actor_draws':len(l['frame']['rows'])},indent=2))
PY
printf 'PASS: exact cc5 comparison, same-phase six unchanged and clipped edge visibly retained; normal legacy no Spring stamp. No performance, device or release claim.\n' >"$out/status.txt"
