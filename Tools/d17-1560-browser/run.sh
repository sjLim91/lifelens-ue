#!/usr/bin/env bash
set -euo pipefail
root=$(git rev-parse --show-toplevel)
cd "$root"
out="$root/artifacts/d17-1560-browser"
mkdir -p "$out"
stage=preflight
pid=
font_stage=
cleanup(){
 local rc=$?
 if [[ -n "$pid" ]]; then kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true; fi
 if [[ -n "$font_stage" ]]; then rm -rf -- "$font_stage"; fi
 if [[ $rc -ne 0 ]]; then printf 'STOPPED: %s (exit %s); no browser acceptance.\n' "$stage" "$rc" >"$out/status.txt"; fi
}
trap cleanup EXIT
printf 'NO BROWSER CLAIM: preflight only\n' >"$out/status.txt"
BASE=689b8c3626ab12f18fcadd051d4cd9924afd0c2a
BASE_TREE=806cc9fd2dcc263071347f27fa4da02502dbaae5
HEAD_EXPECTED=8226ef9eeb38bdc2901fa8203c880e50c4a0944f
TREE_EXPECTED=d91fe1209bb375add695f5c98efca6dc3d7f2606
PAGES=1dd66befbcf94b9e1a2e51d30987ddd819a66ca9
PUBLIC_ENTRY=index-CvM8XlNk.js
PUBLIC_ENTRY_SHA256=c3ab4f02ea72249e5edff471b038d8825f8954c35ccdbc51caff402af4a395e7
CORE=e79ea98dc8fe2aeced74cd89995a214d728b18d9
export VITE_LIFELENS_RUNTIME_FLOOR=4543e71b3aad26444b0b3567ebfe2b60e49ee177
[[ "$GITHUB_ACTIONS" == true && ( "$GITHUB_EVENT_NAME" == workflow_dispatch || "$GITHUB_EVENT_NAME" == push ) && "$GITHUB_REPOSITORY" == sjLim91/lifelens-ue ]]
[[ "$GITHUB_REF" == refs/heads/validation/d17-1560-browser && "$(id -u)" -ne 0 ]]
[[ "${ImageOS-}" == ubuntu26 && "${ImageVersion-}" == 20261214.36.1 ]]
(. /etc/os-release; [[ "$ID" == ubuntu && "$VERSION_ID" == 26.04 ]]; printf '%s/%s %s\n' "$ID" "$VERSION_ID" "$ImageVersion") >"$out/runner.txt"
test "$(git rev-parse HEAD)" = "$GITHUB_SHA"
git merge-base --is-ancestor "$HEAD_EXPECTED" HEAD
test "$(git rev-parse "$HEAD_EXPECTED^{tree}")" = "$TREE_EXPECTED"
test "$(git rev-parse "$BASE^{tree}")" = "$BASE_TREE"
test "$(git rev-parse "$HEAD_EXPECTED:Source/LifeLensCore")" = "$(git rev-parse "$BASE:Source/LifeLensCore")"
diff -u <(printf '%s\n' web/src/state/human-traces.ts web/tests/human-traces/run.mjs) \
  <(git diff --no-renames --name-only "$BASE" "$HEAD_EXPECTED")
diff -u <(printf '%s\n' .github/workflows/field-visual-qa.yml Tools/d17-1560-browser/generate.mjs Tools/d17-1560-browser/probe.mjs Tools/d17-1560-browser/run.sh) \
  <(git diff --no-renames --name-only "$HEAD_EXPECTED" HEAD)
p="$root/.d17-immutable-pages"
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
tool="$root/Tools/d17-1560-browser"; probe="$tool/probe.mjs"; gen="$tool/generate.mjs"
node --check "$probe"; node --check "$gen"
{ node "$probe" --self-test; node "$gen" --self-test; } >"$out/self-test.log"
chrome=$(command -v google-chrome); test -x "$chrome"; "$chrome" --version >>"$out/runner.txt"
node --version >>"$out/runner.txt"
printf 'validation=%s\nbaseline=%s\ncandidate=%s\npages=%s\ncore=%s\n' "$GITHUB_SHA" "$BASE" "$HEAD_EXPECTED" "$PAGES" "$CORE" >"$out/provenance.txt"
sha256sum "$probe" "$gen" "$tool/run.sh" >>"$out/provenance.txt"
printf 'published_entry=%s\nexpected_public_entry_sha256=%s\n' "$PUBLIC_ENTRY" "$PUBLIC_ENTRY_SHA256" >>"$out/provenance.txt"
stage=existing-normal-Chromium-Hangul-inventory
test -x "$(command -v fc-list)"
if node "$probe" --inventory-preflight >"$out/fonts-original.json"; then
 printf 'Original runner fonts cover the scoped Hangul labels.\n' >"$out/font-source.txt"
else
 # Same Ubuntu 26.04 package and digest accepted in #1558 and the #1553 D17 probe.
 stage=isolated-pinned-Ubuntu-Hangul-font
 font_stage=$(mktemp -d "$RUNNER_TEMP/d17-font.XXXXXX")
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
 ) >"$out/font-source.txt" 2>&1
 export D17_ISOLATED_FONT_ROOT="$font_stage"
 export XDG_DATA_HOME="$font_stage/unpacked/usr/share"
 export XDG_CACHE_HOME="$font_stage/cache"
 mkdir -p "$XDG_CACHE_HOME"
 test -d "$XDG_DATA_HOME/fonts"
 fc-cache -f "$XDG_DATA_HOME/fonts"
fi
stage=effective-normal-Chromium-Hangul-inventory
node "$probe" --inventory-preflight >"$out/fonts-effective.json"
stage=canonical-natural-e79-input-single-execution
tmp=$(mktemp -d "$RUNNER_TEMP/d17-1560-natural.XXXXXX")
timeout 55s node "$gen" "$p/runtime" "$tmp/seed42" >"$out/natural-generator.log" 2>&1
cp -- "$tmp/seed42/fixtures.json" "$out/natural-core-proof.json"
build(){
 local mode="$1" rev="$2" blob="$3" test_blob="$4" dir="$tmp/$1" vendor f pin
 stage="$mode-build-and-provenance"
 git -c advice.detachedHead=false worktree add --detach "$dir" "$rev"
 test "$(git -C "$dir" hash-object web/src/state/human-traces.ts)" = "$blob"
 test "$(git -C "$dir" hash-object web/tests/human-traces/run.mjs)" = "$test_blob"
 test "$(git -C "$dir" hash-object web/src/ui/human-traces.tsx)" = 464880f90124cb0397c1a42d7db156122589abee
 test "$(git -C "$dir" hash-object web/src/ui/world-activity.tsx)" = f7edffa21316195677d4ca45d87fb119a30eea03
 test "$(git -C "$dir" hash-object web/src/render/field-scene-clarity.ts)" = b75f355217b7724c125eaee90e908cb01c53efdb
 test "$(git -C "$dir" hash-object web/public/field/dwell-early.webp)" = 69ae4950bc10e8888deb69020b3af1a7c6f5d7f2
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
import {readFileSync} from 'node:fs';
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
browser_arm(){
 local mode="$1" dir="$tmp/$1" n f received
 stage="$mode-sandboxed-production-browser"
 mkdir -p "$out/$mode"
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
 timeout --kill-after=10s 285s node "$probe" "$chrome" "$tmp/seed42" "$dir/web/dist" "$out/$mode" "$mode" >"$out/$mode-browser.log" 2>&1
 kill "$pid";wait "$pid" || true;pid=
}
build baseline "$BASE" 43b21ccc588d8b9a9b7d4c1341b0e4a81a9a599d 98ddad0f849c26d498f91311880d9e9684bc3ecf
build candidate "$HEAD_EXPECTED" 04c7eba6e6e99504fba101110c3192d43f9c0b33 e25c54deefcb22b4704a4cd7c92b197a13f59146
browser_arm baseline
browser_arm candidate
stage=identical-observations-and-visible-label-delta
cmp "$out/baseline-transport.sha256" "$out/candidate-transport.sha256"
python3 - "$out" <<'RESULT'
import json,pathlib,sys
d=pathlib.Path(sys.argv[1])
a,b=(json.loads((d/n/'shelter-probe.json').read_text()) for n in ('baseline','candidate'))
assert (a['outcome'],b['outcome'])==('REPRODUCED_BASELINE_OLD_WORDING_FIVE_NATURAL_STATES','PASS_CANDIDATE_BROWSER_FIVE_NATURAL_STATES')
assert a['core']==b['core'] and a['browser']==b['browser'] and a['viewport']==b['viewport']
assert len(a['runs'])==len(b['runs'])==5
for x,y in zip(a['runs'],b['runs']):
    for key in ('label','fixture','coreObservation'):
        assert x[key]==y[key]
    assert x['restore']['record']==y['restore']['record']==x['fixture']
    xx=x['selection']['fonts']['state']['text']; yy=y['selection']['fonts']['state']['text']
    if x['label'] in ('fully-paid-no-work','storage-fully-paid'):
        assert (xx,yy)==('자재 모으는 중','자재 납품 완료 · 시공 전')
    else:
        assert xx==yy
    if 'paint' in x:
        p,q=x['paint'],y['paint']; assert p['phase']==q['phase']
        assert len(p['parts'])==len(q['parts']) and len(p['ground'])==len(q['ground'])
        assert max(abs(p['ring'][k]-q['ring'][k]) for k in ('x','y'))<=.85
        assert [(s['name'],s['crop']) for s in p['parts']]==[(s['name'],s['crop']) for s in q['parts']]
    for z in (x,y):
        assert z['restore']['fonts']['state']['text']==z['selection']['fonts']['state']['text']
        assert all(f['pass'] for f in z['selection']['fonts'].values())
        assert all(f['pass'] for f in z['restore']['fonts'].values())
RESULT
printf 'PASS: exact paired production Web + same Core; natural five controls, real sandboxed Chrome and reload. Inspect PNG. Not a deployment or physical-phone result.\n' > "$out/status.txt"
