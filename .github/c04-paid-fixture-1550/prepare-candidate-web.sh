#!/usr/bin/env bash
# Build the held #1564 Web tree. Never serve the immutable comparison checkout.
set -euo pipefail
umask 077
test "$GITHUB_EVENT_NAME" = workflow_dispatch
test "$GITHUB_REF" = refs/heads/dot/c04-1550-paid-browser-validation-candidate-1564-combined
test "$GITHUB_REPOSITORY" = sjLim91/lifelens-ue
test "$(id -u)" -gt 0
case "$C04_PAID_TMP" in "$RUNNER_TEMP"/lifelens-c04-paid.[A-Za-z0-9]*) ;; *) exit 1 ;; esac
test "$(dirname "$C04_PAID_TMP")" = "$RUNNER_TEMP"
test ! -L "$C04_PAID_TMP"
readonly stock=e06f573cb96dead3933f35f837320498b9898cfd
readonly web_base=cb5cc314f1f3e5024551555df4701418eafca7fa
readonly reviewed_feature=04cffb6ebc922e67d4bf4b1ee933369da41e92ca
readonly source_tree=92e735d13aa6e12d92eb36c3b10a8c079f6a2921
readonly web_tree=a00bf45ea9137c725a516dcbce7a26cbb7d7eb8f
readonly pages_sha=f5f4df9af40fc980369edb6681ac25c093f8b392
readonly head=2936225a67f8d71d5cc5714c798f370ffbf86a4f
readonly core_tree=a981b57d4bd638666dfd00bb1e6b8b9a380f1475
readonly src="$GITHUB_WORKSPACE/c04_candidate_source"
readonly pages="$GITHUB_WORKSPACE/c04_candidate_pages"
readonly stage="$C04_PAID_TMP/candidate-source"
readonly dist="$C04_PAID_TMP/candidate-dist"
readonly out="$C04_PAID_TMP/report/browser"
readonly floor=4543e71b3aad26444b0b3567ebfe2b60e49ee177
test "$(node --version)" = v24.22.3
test "$(git -C "$src" rev-parse HEAD)" = "$head"
# This reviewed head merges the held #1564 and the fresh #1563 main, not an e06-only child.
test "$(git -C "$src" rev-list --parents -n 1 HEAD)" = "$head $reviewed_feature $web_base"
test "$(git -C "$src" rev-parse HEAD^{tree})" = "$source_tree"
test "$(git -C "$src" rev-parse HEAD:web)" = "$web_tree"
test "$(git -C "$src" rev-parse HEAD:Source/LifeLensCore)" = "$core_tree"
test "$(git -C "$src" diff --name-only "$web_base" HEAD)" = web/src/App.tsx
test "$(git -C "$src" rev-parse HEAD:web/src/App.tsx)" = fecf36636c2d7164763bedde284229bc525b1bad
test "$(git -C "$src" rev-parse HEAD:web/package-lock.json)" = d8558ced896547ca6e77ce67ba192af647483289
test "$(git -C "$pages" rev-parse HEAD)" = "$pages_sha"
test "$(tr -d '\r\n' < "$pages/runtime/RUNTIME_COMMIT.txt")" = "$stock"
test "$(git -C "$pages" rev-parse HEAD:runtime/RUNTIME_COMMIT.txt)" = cabc53084afd194f394a81054b03c9efebf81d16
test "$(git -C "$pages" rev-parse HEAD:runtime/SHA256SUMS.txt)" = 2ebfcc2c09d1db5259f503c8acbf2a0fb74e9a62
(cd "$pages/runtime" && sha256sum --strict -c SHA256SUMS.txt)
git -C "$src" rev-parse HEAD HEAD^{tree} HEAD:web HEAD:Source/LifeLensCore
mkdir "$stage"
git -C "$src" archive HEAD | tar -xf - -C "$stage"
# Reuse only the three verified CC0 blobs from Pages, not its old HTML/entry/CSS.
mkdir -p "$stage/web/public/vendor/characters"
for asset in character.glb ual1.glb ual2.glb; do
  test -f "$pages/vendor/characters/$asset" && test ! -L "$pages/vendor/characters/$asset"
  install -m 0644 "$pages/vendor/characters/$asset" "$stage/web/public/vendor/characters/$asset"
done
test "$(git hash-object "$stage/web/public/vendor/characters/character.glb")" = b3fd79533fdb9fcedd077744f7e120920eb6cc97
test "$(git hash-object "$stage/web/public/vendor/characters/ual1.glb")" = 4fccf561b9b2ef73f611efe21981ef8739080065
test "$(git hash-object "$stage/web/public/vendor/characters/ual2.glb")" = dc684c2a664927964307e8eb7b27b0000ebf6a18
(
  cd "$stage/web"
  bash scripts/install-ci-dependencies.sh
  export VITE_LIFELENS_RUNTIME_FLOOR="$floor" APPDEPLOY_VITE_OUT_DIR="$dist" APPDEPLOY_VITE_SOURCEMAP=''
  npm run build
)
test -f "$dist/index.html" && test ! -L "$dist"
mkdir -p "$dist/runtime"
for asset in RUNTIME_COMMIT.txt SHA256SUMS.txt lifelens_core.js lifelens_core.wasm; do
  test -f "$pages/runtime/$asset" && test ! -L "$pages/runtime/$asset"
  install -m 0644 "$pages/runtime/$asset" "$dist/runtime/$asset"
done
(cd "$dist/runtime" && sha256sum --strict -c SHA256SUMS.txt)
python3 - "$dist" "$out/candidate-build.json" "$head" "$web_base" "$stock" "$pages_sha" "$floor" \
  "$source_tree" "$web_tree" <<'PY'
import hashlib, json, pathlib, re, sys
from html.parser import HTMLParser
dist, output = map(pathlib.Path, sys.argv[1:3])
head, web_base, core, pages, floor, source_tree, web_tree = sys.argv[3:]
class Entries(HTMLParser):
    def __init__(self):
        super().__init__()
        self.modules, self.styles = [], []
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'script' and a.get('type') == 'module':
            self.modules.append(a.get('src'))
        if tag == 'link' and a.get('rel') == 'stylesheet':
            self.styles.append(a.get('href'))
web = Entries()
web.feed((dist/'index.html').read_text())
def verify_entry(entries, ext):
    if len(entries) != 1 or not re.fullmatch(r'\./assets/index-[A-Za-z0-9_-]+[.]'+ext, entries[0] or ''):
        raise ValueError(f'expected one local bundled index {ext}')
    return entries[0][2:]
entry, css = verify_entry(web.modules, 'js'), verify_entry(web.styles, 'css')
if floor.encode() not in (dist/entry).read_bytes():
    raise ValueError('candidate runtime-reader floor drift')
files = {}
for name in ('index.html', entry, css):
    p = dist/name
    if p.is_symlink() or not p.is_file() or not p.resolve().is_relative_to(dist.resolve()):
        raise ValueError(f'invalid dist entry {name}')
    b = p.read_bytes()
    files[name] = dict(bytes=len(b), sha256=hashlib.sha256(b).hexdigest(),
                       gitBlob=hashlib.sha1(f'blob {len(b)}\0'.encode()+b).hexdigest())
receipt = dict(source='candidate-build-not-published', head=head, webBase=web_base, core=core, corePages=pages,
               sourceTree=source_tree, webTree=web_tree, runtimeReaderFloor=floor,
               entry=entry, css=css, files=files)
output.write_text(json.dumps(receipt, indent=2)+'\n')
PY
