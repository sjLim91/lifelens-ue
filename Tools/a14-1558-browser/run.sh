#!/usr/bin/env bash
set -euo pipefail
root=$(git rev-parse --show-toplevel)
cd "$root"
out="$root/artifacts/a14-1558-browser"; mkdir -p "$out"
stage=preflight
pid=
cleanup(){
 local rc=$?
 if [[ -n "$pid" ]]; then kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true; fi
 if [[ $rc -ne 0 ]]; then printf 'STOPPED: %s (exit %s); no acceptance claim.\n' "$stage" "$rc" >"$out/status.txt"; fi
}
trap cleanup EXIT
printf 'NO BROWSER CLAIM: preflight only\n' >"$out/status.txt"
[[ "$GITHUB_ACTIONS" == true && ( "$GITHUB_EVENT_NAME" == workflow_dispatch || "$GITHUB_EVENT_NAME" == push ) && "$GITHUB_REPOSITORY" == sjLim91/lifelens-ue ]]
[[ "$GITHUB_REF" == refs/heads/validation/a14-1558-natural-readout && "$(id -u)" -ne 0 ]]
[[ "${ImageOS-}" == ubuntu26 && "${ImageVersion-}" == 20261214.36.1 ]]
(. /etc/os-release; [[ "$ID" == ubuntu && "$VERSION_ID" == 26.04 ]]; printf '%s/%s %s\n' "$ID" "$VERSION_ID" "$ImageVersion") >"$out/runner.txt"
test "$(git rev-parse HEAD)" = "$GITHUB_SHA"
test "$(git rev-list --parents -n 1 HEAD)" = "$GITHUB_SHA $CANDIDATE"
test "$(git rev-parse "$CANDIDATE^{tree}")" = f28f0fcb3db7597b24a012fd8fcace72e2139827
test "$(git rev-parse "$BASELINE^{tree}")" = d68c5ee5bbcfa5e47ae9aed5bcfedd267433f7bd
test "$(git rev-parse "$CANDIDATE:Source/LifeLensCore")" = "$(git rev-parse "$BASELINE:Source/LifeLensCore")"
diff -u <(printf '%s\n' web/src/ui/world-activity.tsx web/tests/world-technology-status/run.mjs) \
  <(git diff --no-renames --name-only "$BASELINE" "$CANDIDATE")
diff -u <(printf '%s\n' .github/workflows/field-visual-qa.yml Tools/a14-1558-browser/generate.mjs Tools/a14-1558-browser/probe.mjs Tools/a14-1558-browser/run.sh) \
  <(git diff --no-renames --name-only "$CANDIDATE" HEAD)

p="$root/.a14-immutable-pages"
test "$(git -C "$p" rev-parse HEAD)" = "$PAGES"
for d in "$p" "$root"; do
 if git -C "$d" config --local --get-regexp '^http[.].*[.]extraheader$' >/dev/null 2>&1; then exit 1; fi
done
test "$(cat "$p/runtime/RUNTIME_COMMIT.txt")" = "$CORE"
test "$(git -C "$p" hash-object runtime/SHA256SUMS.txt)" = d07faa0ca523f461415170e8f57f5ee833cf2ada
compat="runtime-compat/$VITE_LIFELENS_RUNTIME_FLOOR"
test "$(cat "$p/$compat/RUNTIME_COMMIT.txt")" = "$VITE_LIFELENS_RUNTIME_FLOOR"
test "$(git -C "$p" hash-object "$compat/SHA256SUMS.txt")" = 34a63ae237310e280cbcba50dcc9753e1b2d513f
(cd "$p/runtime"; sha256sum --strict --check SHA256SUMS.txt)
(cd "$p/$compat"; sha256sum --strict --check SHA256SUMS.txt)
tool="$root/Tools/a14-1558-browser"; probe="$tool/probe.mjs"; gen="$tool/generate.mjs"
node --check "$probe"; node --check "$gen"
node "$probe" --self-test >"$out/self-test.log"
chrome=$(command -v google-chrome); test -x "$chrome"
"$chrome" --version >>"$out/runner.txt"; node --version >>"$out/runner.txt"
printf 'validation=%s\nbase=%s\ncandidate=%s\npages=%s\ncore=%s\n' "$GITHUB_SHA" "$BASELINE" "$CANDIDATE" "$PAGES" "$CORE" >"$out/provenance.txt"
sha256sum "$probe" "$gen" "$tool/run.sh" >>"$out/provenance.txt"
stage=canonical-public-wasm-natural-world
tmp=$(mktemp -d "$RUNNER_TEMP/a14-1558-natural.XXXXXX")
node "$gen" "$p/runtime" "$tmp" write >"$out/natural-generator.log" 2>&1
cp -- "$tmp/seed17-m3990-proof.json" "$out/natural-core-proof.json"
test "$(wc -c <"$tmp/seed17-m3990.bin")" = 288750
printf '%s  %s\n' 5b3751df151c6138e667fbcee25a4c373b0ed1f9b82092217f72ee82fa3f232b "$tmp/seed17-m3990.bin" | sha256sum --strict --check

stage=normal-rendered-Hangul-preflight
# Previously verified normal Actions shell, isolated hashed font when required only.
test -x "$(command -v fc-list)"
if node "$probe" --inventory-preflight > "$out/fontconfig-before.json"; then
  printf 'Original runner font covers the scoped Hangul strings.\n' > "$out/font-source.txt"
else
  font_stage=$(mktemp -d "$RUNNER_TEMP/c04-font.XXXXXX")
  (
    cd "$font_stage"
    version='1:20240730+repack1-1build1'
    apt-get download "fonts-noto-cjk=$version"
    set -- ./*.deb
    test "$#" -eq 1
    test "$(dpkg-deb -f "$1" Package)" = fonts-noto-cjk
    test "$(dpkg-deb -f "$1" Version)" = "$version"
    printf '%s  %s\n' be378a571b8f49b4b9146f7d13b31990950d35ee3e0bf1999f554c3ed5670dc0 "$1" | sha256sum --strict --check
    dpkg-deb -x "$1" unpacked
  ) > "$out/font-source.txt" 2>&1
  export C04_ISOLATED_FONT_ROOT="$font_stage"
  export XDG_DATA_HOME="$font_stage/unpacked/usr/share"
  export XDG_CACHE_HOME="$font_stage/cache"
  mkdir -p "$XDG_CACHE_HOME"
  test -d "$XDG_DATA_HOME/fonts"
  fc-cache -f "$XDG_DATA_HOME/fonts"
fi
node "$probe" --inventory-preflight > "$out/fontconfig-effective.json"

build(){
 local mode="$1" id="$2" ui="$3" dir="$tmp/$1" vendor f pin
 stage="$mode-exact-search-and-build"
 git -c advice.detachedHead=false worktree add --detach "$dir" "$id"
 test "$(git -C "$dir" hash-object web/src/ui/world-activity.tsx)" = "$ui"
 test "$(git -C "$dir" hash-object web/package-lock.json)" = d8558ced896547ca6e77ce67ba192af647483289
 test ! -e "$dir/web/public/runtime"; test ! -e "$dir/web/public/$compat"
 mkdir -p "$dir/web/public/runtime-compat"
 cp -a "$p/runtime" "$dir/web/public/runtime"; cp -a "$p/$compat" "$dir/web/public/$compat"
 vendor="$dir/web/public/vendor/characters";mkdir -p "$vendor"
 for pin in b3fd79533fdb9fcedd077744f7e120920eb6cc97:character.glb 4fccf561b9b2ef73f611efe21981ef8739080065:ual1.glb dc684c2a664927964307e8eb7b27b0000ebf6a18:ual2.glb; do
  f=${pin#*:}; cp -- "$p/vendor/characters/$f" "$vendor/$f"; test "$(git -C "$dir" hash-object "$vendor/$f")" = "${pin%%:*}"
 done
 (
  cd "$dir/web"
  node --input-type=module <<'LOCK'
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const entries=Object.values(JSON.parse(readFileSync('package-lock.json','utf8')).packages).filter(p=>p.resolved);
assert.equal(entries.length,194);
for(const p of entries){const u=new URL(p.resolved);assert.equal(u.origin,'https://registry.npmjs.org');assert(!u.username&&!u.password&&/^sha512-/.test(p.integrity??''));}
LOCK
  : >"$tmp/npm-user.rc"; : >"$tmp/npm-global.rc"
  npm_config_registry=https://registry.npmjs.org npm_config_userconfig="$tmp/npm-user.rc" npm_config_globalconfig="$tmp/npm-global.rc" \
    bash scripts/install-ci-dependencies.sh
 ) >"$out/$mode-install.log" 2>&1
 (cd "$dir"; env -u APPDEPLOY_VITE_OUT_DIR -u APPDEPLOY_VITE_SOURCEMAP npm --prefix web run build) >"$out/$mode-build.log" 2>&1
}
arm(){
 local mode="$1" dir="$tmp/$1" n f received
 stage="$mode-browser"
 (cd "$dir/web";exec node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4194 --strictPort) >"$out/$mode-preview.log" 2>&1 &
 pid=$!
 for n in {1..15}; do
  kill -0 "$pid";if curl --fail --silent --noproxy 127.0.0.1 --max-time 2 http://127.0.0.1:4194/ >/dev/null; then break; fi;sleep 1
 done
 for f in runtime/RUNTIME_COMMIT.txt runtime/SHA256SUMS.txt runtime/lifelens_core.js runtime/lifelens_core.wasm; do
  received=$(curl --fail --silent --noproxy 127.0.0.1 --max-time 10 "http://127.0.0.1:4194/$f" | sha256sum | cut -d' ' -f1)
  test "$received" = "$(sha256sum "$p/$f" | cut -d' ' -f1)"
  printf '%s  %s\n' "$received" "$f"
 done >"$out/$mode-transport.sha256"
 sha256sum "$dir/web/dist/index.html" "$dir"/web/dist/assets/index-*.js >"$out/$mode-web.sha256"
 timeout --kill-after=8s 75s node "$probe" "$chrome" "$out" "$mode" "$CORE" "$tmp/seed17-m3990.bin" >"$out/$mode-probe.log" 2>&1
 kill "$pid";wait "$pid" || true;pid=
}
build baseline "$BASELINE" 70cfc99773a9c4991ff9b3304d9b1c7a2e50f8d0
build candidate "$CANDIDATE" f7edffa21316195677d4ca45d87fb119a30eea03
arm baseline
arm candidate
stage=final-evidence
cmp "$out/baseline-transport.sha256" "$out/candidate-transport.sha256"
python3 - "$out" <<'RESULT'
import json,pathlib,sys
d=pathlib.Path(sys.argv[1])
a,b=(json.loads((d/(n+'-probe.json')).read_text()) for n in ('baseline','candidate'))
assert a['initial']==b['initial'] and a['browser']==b['browser'] and a['core']==b['core']
assert (a['outcome'],b['outcome'])==('REPRODUCED_FALSE_COMPLETE_DIFFUSION','PASS_DISTINCT_NATURAL_COUNTS')
for v in (a,b):
    assert v['loadedExpectedWasm'] and v['korean']['pass'] and not v['blockedExternalOrigins'] and not v['errors']
    assert 3990<=v['worldMinute']<=4110 and 3990<=v['afterCaptureWorldMinute']<=4110
assert '전체 전파 완료' in a['after'] and '재현 가능 2/4명' in b['after'] and '전체 전파 완료' not in b['after']
RESULT
printf 'PASS actual isolated Chromium two exact Web builds × same unchanged Core; inspect PNG and limits. Not a published build.\n' >"$out/status.txt"
