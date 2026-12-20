#!/usr/bin/env bash
set -euo pipefail

# Validation-only. All browser I/O is to the normal-sandbox fresh-profile probe
# and the exact built isolated local Vite preview; no user saves are staged.
root=$(git rev-parse --show-toplevel)
cd "$root"
out="$root/artifacts/c04-first-checkpoint"
mkdir -p "$out"
printf 'STOPPED: exact browser acceptance not yet complete.\n' > "$out/status.txt"
[[ "$GITHUB_ACTIONS" == true && "$GITHUB_REPOSITORY" == sjLim91/lifelens-ue ]]
[[ "$GITHUB_EVENT_NAME" == workflow_dispatch && "$GITHUB_REF" == refs/heads/validation/c04-first-checkpoint-1556-4a481180-hangul ]]
[[ "$(id -u)" -ne 0 ]]
(. /etc/os-release; [[ "$ID" == ubuntu && "$VERSION_ID" == 26.04 ]]; printf '%s %s\n' "$ID" "$VERSION_ID") > "$out/runner.txt"
test "$(git rev-parse HEAD)" = "$GITHUB_SHA"
test "$(git rev-list --parents -n 1 HEAD)" = "$GITHUB_SHA $CANDIDATE"
test "$(git rev-parse "$CANDIDATE^{tree}")" = "$CANDIDATE_TREE"
git merge-base --is-ancestor "$BASELINE" "$CANDIDATE"
test "$(git rev-parse "$CANDIDATE:web")" = "$(git rev-parse HEAD:web)"
test "$(git rev-parse "$CANDIDATE:Source/LifeLensCore")" = "$(git rev-parse "$BASELINE:Source/LifeLensCore")"
diff -u <(printf '%s\n' web/src/observer-engine.ts web/tests/runtime-resilience/world-lifecycle.mjs) \
  <(git diff --no-renames --name-only "$BASELINE" "$CANDIDATE")
diff -u <(printf '%s\n' '.github/workflows/field-visual-qa.yml' \
  'Tools/probe_lifelens_first_checkpoint_abort.mjs' 'Tools/run_lifelens_first_checkpoint_abort.sh') \
  <(git diff --no-renames --name-only "$CANDIDATE" HEAD)

pages="$root/.c04-immutable-pages"
test "$(git -C "$pages" rev-parse HEAD)" = "$PAGES_SHA"
for checkout in "$root" "$pages"; do
  if git -C "$checkout" config --local --get-regexp '^http[.].*[.]extraheader$' >/dev/null 2>&1; then
    echo 'STOPPED: checkout retained request credentials' >&2
    exit 1
  fi
done

probe="$root/Tools/probe_lifelens_first_checkpoint_abort.mjs"
node --version >> "$out/runner.txt"
node --check "$probe"
node "$probe" --self-test > "$out/probe-self-test.log"
browser=$(command -v google-chrome)
test -x "$browser"
"$browser" --version >> "$out/runner.txt"
{
  printf 'validation=%s\nbaseline=%s\nbaseline_tree=%s\nbaseline_web=%s\ncandidate=%s\ncandidate_tree=%s\ncandidate_web=%s\ncore_tree=%s\npages=%s\ncore=%s\nreader_floor=%s\n' \
    "$GITHUB_SHA" "$BASELINE" "$(git rev-parse "$BASELINE^{tree}")" "$(git rev-parse "$BASELINE:web")" \
    "$CANDIDATE" "$CANDIDATE_TREE" "$(git rev-parse "$CANDIDATE:web")" \
    "$(git rev-parse "$CANDIDATE:Source/LifeLensCore")" "$PAGES_SHA" "$CORE_SHA" "$VITE_LIFELENS_RUNTIME_FLOOR"
  sha256sum "$probe" "$root/Tools/run_lifelens_first_checkpoint_abort.sh" \
    "$root/.github/workflows/field-visual-qa.yml"
} > "$out/source-provenance.txt"

tmp=$(mktemp -d "$RUNNER_TEMP/lifelens-c04-exact.XXXXXX")
preview_pid=
cleanup_preview() {
  if [[ -n "$preview_pid" ]]; then
    kill "$preview_pid" 2>/dev/null || true
    wait "$preview_pid" 2>/dev/null || true
    preview_pid=
  fi
}
# Worktrees belong to the ephemeral runner only; no rm/reset on a real checkout.
trap cleanup_preview EXIT
git -c advice.detachedHead=false worktree add --detach "$tmp/baseline" "$BASELINE"
git -c advice.detachedHead=false worktree add --detach "$tmp/candidate" "$CANDIDATE"

check_git_blob() {
  local dir="$1" file="$2" expected="$3"
  test -f "$dir/$file" && test ! -L "$dir/$file"
  test "$(git -C "$dir" hash-object "$file")" = "$expected"
}
check_disk_blob() {
  test "$(git hash-object "$1")" = "$2"
}

compat="runtime-compat/$VITE_LIFELENS_RUNTIME_FLOOR"
test "$(git -C "$pages" rev-parse HEAD:runtime/SHA256SUMS.txt)" = 2ebfcc2c09d1db5259f503c8acbf2a0fb74e9a62
test "$(git -C "$pages" rev-parse "HEAD:$compat/SHA256SUMS.txt")" = 34a63ae237310e280cbcba50dcc9753e1b2d513f
check_git_blob "$pages" runtime/RUNTIME_COMMIT.txt cabc53084afd194f394a81054b03c9efebf81d16
test "$(cat "$pages/runtime/RUNTIME_COMMIT.txt")" = "$CORE_SHA"
test "$(cat "$pages/$compat/RUNTIME_COMMIT.txt")" = "$VITE_LIFELENS_RUNTIME_FLOOR"
cat > "$out/runtime-expected.sha256" <<'HASHES'
d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642  lifelens_core.js
9e8f092ee492ce66b5a76f6afad1af9b2237589a9c86afce49f6cce06a314c79  lifelens_core.wasm
HASHES
(cd "$pages/runtime" && sha256sum --strict --check "$out/runtime-expected.sha256")
(cd "$pages/$compat" && sha256sum --strict --check SHA256SUMS.txt)
for content in runtime "$compat"; do
  for file in RUNTIME_COMMIT.txt SHA256SUMS.txt lifelens_core.js lifelens_core.wasm; do
    test -s "$pages/$content/$file" && test ! -L "$pages/$content/$file"
  done
done

stage_and_build() {
  local dir="$1" mode="$2" expected_ref="$3" observer="$4" test_blob="$5" content file
  test "$(git -C "$dir" rev-parse HEAD)" = "$expected_ref"
  test -z "$(git -C "$dir" status --porcelain --untracked-files=no)"
  check_git_blob "$dir" web/src/observer-engine.ts "$observer"
  check_git_blob "$dir" web/tests/runtime-resilience/world-lifecycle.mjs "$test_blob"
  check_git_blob "$dir" web/package-lock.json d8558ced896547ca6e77ce67ba192af647483289
  check_git_blob "$dir" web/scripts/install-ci-dependencies.sh c99efb0d278948e9850c50c2747dd8f68e86761d
  check_git_blob "$dir" Tools/prepare_web_character_assets.py 15500b71d28f64060ec40309fa1af17963830f31
  (
    cd "$dir/web"
    # Existing exact lockfile is complete (194 public packages); fail if another
    # registry, a credentials URL, or an unpinned package enters the graph.
    node --input-type=module <<'LOCKFILE'
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const resolved=Object.values(JSON.parse(readFileSync('package-lock.json','utf8')).packages).filter(p=>p.resolved);
assert.equal(resolved.length,194);
for(const p of resolved){
 const u=new URL(p.resolved);
 assert.equal(u.origin,'https://registry.npmjs.org');
 assert(!u.username&&!u.password&&/^sha512-/.test(p.integrity??''));
}
LOCKFILE
    # npm must not load one config path twice, even when both are blank.
    : > "$tmp/npm-user.rc"
    : > "$tmp/npm-global.rc"
    npm_config_registry=https://registry.npmjs.org npm_config_userconfig="$tmp/npm-user.rc" npm_config_globalconfig="$tmp/npm-global.rc" \
      bash scripts/install-ci-dependencies.sh
  ) > "$out/$mode-install.log" 2>&1
  for content in runtime "$compat"; do
    test ! -e "$dir/web/public/$content"
    mkdir -p "$dir/web/public/$content"
    for file in RUNTIME_COMMIT.txt SHA256SUMS.txt lifelens_core.js lifelens_core.wasm; do
      cp -- "$pages/$content/$file" "$dir/web/public/$content/$file"
    done
  done
  local vendor=web/public/vendor/characters pin
  mkdir -p "$dir/$vendor"
  for pin in b3fd79533fdb9fcedd077744f7e120920eb6cc97:character.glb \
    4fccf561b9b2ef73f611efe21981ef8739080065:ual1.glb \
    dc684c2a664927964307e8eb7b27b0000ebf6a18:ual2.glb; do
    file=${pin#*:}
    check_git_blob "$pages" "vendor/characters/$file" "${pin%%:*}"
    cp -- "$pages/vendor/characters/$file" "$dir/$vendor/$file"
    check_disk_blob "$dir/$vendor/$file" "${pin%%:*}"
  done
  # The existing asset preparation script checks these exact already-staged
  # blobs and therefore never calls its downloadable fallback.
  (cd "$dir"; env -u APPDEPLOY_VITE_OUT_DIR -u APPDEPLOY_VITE_SOURCEMAP npm --prefix web run build) \
    > "$out/$mode-build.log" 2>&1
  local dist="$dir/web/dist"
  test "$(cat "$dist/runtime/RUNTIME_COMMIT.txt")" = "$CORE_SHA"
  test "$(cat "$dist/$compat/RUNTIME_COMMIT.txt")" = "$VITE_LIFELENS_RUNTIME_FLOOR"
  check_git_blob "$dist" runtime/SHA256SUMS.txt 2ebfcc2c09d1db5259f503c8acbf2a0fb74e9a62
  check_git_blob "$dist" "$compat/SHA256SUMS.txt" 34a63ae237310e280cbcba50dcc9753e1b2d513f
  (cd "$dist/runtime" && sha256sum --strict --check "$out/runtime-expected.sha256")
  (cd "$dist/$compat" && sha256sum --strict --check SHA256SUMS.txt)
  for pin in b3fd79533fdb9fcedd077744f7e120920eb6cc97:character.glb \
    4fccf561b9b2ef73f611efe21981ef8739080065:ual1.glb \
    dc684c2a664927964307e8eb7b27b0000ebf6a18:ual2.glb; do
    check_disk_blob "$dist/vendor/characters/${pin#*:}" "${pin%%:*}"
  done
  test "$(git -C "$dir" hash-object web/src/observer-engine.ts)" = "$observer"
  test "$(git -C "$dir" hash-object web/tests/runtime-resilience/world-lifecycle.mjs)" = "$test_blob"
}

baseline_observer=93f5b22c4ad1700fe1cf007f5c4b201dbfd81fe9
candidate_observer=0e3227f11b9ba70e5aadce8f0c5773580f53c807
stage_and_build "$tmp/baseline" baseline "$BASELINE" "$baseline_observer" b69dc898183b5fa01c464dbfa0514bb3ec1e99d2
stage_and_build "$tmp/candidate" candidate "$CANDIDATE" "$candidate_observer" 94d050512fe08ed935a4358a7b68057ae19e1796

run_arm() {
  local mode="$1" observer="$2" dir="$tmp/$1" n
  (
    cd "$dir/web"
    exec node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4194 --strictPort
  ) > "$out/$mode-preview.log" 2>&1 &
  preview_pid=$!
  for n in {1..15}; do
    kill -0 "$preview_pid"
    if curl --noproxy 127.0.0.1 --fail --silent --max-time 2 http://127.0.0.1:4194/ >/dev/null; then break; fi
    sleep 1
  done
  # Reconcile exact loopback-served HTML, CSS, JS, runtime/compat and pre-staged
  # CC0 bytes to the local build before the first Chrome launch of each arm.
  python3 - "$dir/web/dist" "$mode" <<'PROOF' > "$out/$mode-build-receipt.json"
from hashlib import sha256
import json, os, pathlib, re, sys, urllib.request
dist = pathlib.Path(sys.argv[1]).resolve()
root = 'http://127.0.0.1:4194/'
html = (dist / 'index.html').read_text()
entry, = re.findall(r'<script[^>]*\ssrc="(?:/|\./)?(assets/index-[A-Za-z0-9_-]+\.js)"', html)
css, = re.findall(r'<link[^>]*\shref="(?:/|\./)?(assets/index-[A-Za-z0-9_-]+\.css)"', html)
floor = os.environ['VITE_LIFELENS_RUNTIME_FLOOR']
assert floor.encode() in (dist / entry).read_bytes()
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None
opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
names = ['index.html', entry, css, 'field/meadow-floor.webp'] + [
    f'{d}/{file}' for d in ('runtime', 'runtime-compat/' + floor)
    for file in ('RUNTIME_COMMIT.txt', 'SHA256SUMS.txt', 'lifelens_core.js', 'lifelens_core.wasm')
] + ['vendor/characters/' + name for name in ('character.glb', 'ual1.glb', 'ual2.glb')]
files = {}
for name in names:
    disk = (dist / name).read_bytes()
    with opener.open(root + ('' if name == 'index.html' else name), timeout=5) as res:
        assert res.status == 200 and res.geturl().startswith(root)
        assert res.read(len(disk) + 1) == disk, name
    files[name] = {'size': len(disk), 'sha256': sha256(disk).hexdigest()}
print(json.dumps({'arm': sys.argv[2], 'origin': root, 'readerFloor': floor, 'files': files}, indent=2))
PROOF
  C04_OBSERVER_SOURCE_BLOB="$observer" timeout --kill-after=10s 75s \
    node "$probe" "$browser" "$out" "$mode" "$CORE_SHA" \
    > "$out/$mode-driver.log" 2>&1
  cleanup_preview
}
# Exact isolated Noto fixture previously used by D17 validation 0421568754.
# No global installation, altered product CSS, Chrome flags, or new page origin.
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

run_arm baseline "$baseline_observer"
run_arm candidate "$candidate_observer"
python3 - "$out" <<'RESULT'
import json, pathlib, sys
d = pathlib.Path(sys.argv[1])
def load(file):
    return json.loads((d / file).read_text())
a, b = (load(mode + '-probe.json') for mode in ('baseline', 'candidate'))
for row in (a, b):
    assert row['errors'] == row['blockedExternalOrigins'] == []
    assert row['replay']['before'] == row['replay']['after'] == {'count':0,'row':None}
    assert {k: v['text'] for k,v in row['koreanFonts'].items()} == {
        'firstAbortBanner': row['replay']['original'],
        'replayRejection': row['replay']['alert'],
        'postReplayBanner': row['replay']['banner'],
    }
    assert all(v['pass'] and not v['missing'] for v in row['koreanFonts'].values())
assert a['outcome'] == 'REPRODUCED_EXACT_WRONG_NOTICE'
assert b['outcome'] == 'PASS_ACTUAL_IDB_ABORT_AND_RECOVERY'
assert a['browser'] == b['browser']
af, bf = (load(mode + '-build-receipt.json')['files'] for mode in ('baseline', 'candidate'))
common = [x for x in af if not x.startswith('assets/') and x != 'index.html']
assert common and all(af[x] == bf[x] for x in common)
assert a['observerBlob'] != b['observerBlob']
assert next(k for k in af if k.endswith('.js') and k.startswith('assets/')) != next(k for k in bf if k.endswith('.js') and k.startswith('assets/'))
RESULT
printf 'PASS: exact normal-sandbox browser A/B with native IndexedDB gates and scoped platform Hangul coverage; inspect the PNGs for readability.\n' > "$out/status.txt"
