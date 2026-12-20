#!/usr/bin/env bash
set -euo pipefail
root=$(git rev-parse --show-toplevel)
cd "$root"
out="$root/artifacts/c04-ext9-green-1576"
mkdir -p "$out"
printf 'STOPPED: candidate actual Chrome evidence not complete.\n' > "$out/status.txt"
[[ "$GITHUB_ACTIONS" == true && "$GITHUB_REPOSITORY" == sjLim91/lifelens-ue &&
   "$GITHUB_EVENT_NAME" == push && "$GITHUB_REF" == refs/heads/validation/c04-ext9-green-1576 &&
   "$(id -u)" -ne 0 && "$(git rev-parse HEAD)" == "$GITHUB_SHA" ]]
(. /etc/os-release; [[ "$ID" == ubuntu && "$VERSION_ID" == 26.04 ]])
test "$(node --version)" = v24.22.3
candidate=7db82ebd73d94bcdbcc844af5057c1d365054d26
prior_attempt=21de3287699434552787b8649f087b701bba260a
prior_tree=8a6dc75ffa4aa857eee9fbb5c5e1cb0c1826f928
first_attempt=e747be3773dce395e6762894b90a3440ded27255
candidate_tree=00740c416183dae8e70c157f4360d625789471bc
published=53cc1484aa649c374b4f729d0d416c1bd241bc2e
published_tree=d77e09552e202afd0d6984690a745a3e9cfc54b0
stock_qa=312d6c74bce1b01e3b299238a4175169a11d3380
main=cc5b3a0d6725eb95e682e8c06fdd16294e380c82
floor=4543e71b3aad26444b0b3567ebfe2b60e49ee177
prod="$root/.c04-exact-product"
pages="$root/.c04-published"
prior="$root/.c04-stock-proof"
helper="$prior/Tools/c04-ext9-fallback-browser.py"
input="$prior/Tools/c04-ext9-fallback-input.mjs"
probe="$root/Tools/c04-ext9-green-1576.py"
[[ "$(git rev-parse HEAD^)" == "$prior_attempt" && "$(git rev-parse "$prior_attempt^")" == "$first_attempt" &&
   "$(git rev-parse "$first_attempt^")" == "$candidate" &&
   "$(git rev-parse "$prior_attempt^{tree}")" == "$prior_tree" ]]
diff -u <(printf '%s\n' '.github/workflows/c04-ext9-green-1576.yml' 'Tools/c04-ext9-green-1576.py' 'Tools/run_c04_ext9_green_1576.sh') \
  <(git diff --no-renames --name-only "$prior_attempt" HEAD)
diff -u <(printf '%s\n' '.github/workflows/c04-ext9-green-1576.yml' 'Tools/c04-ext9-green-1576.py' \
          'Tools/run_c04_ext9_green_1576.sh') <(git diff --no-renames --name-only "$candidate" HEAD)
[[ "$(git -C "$prod" rev-parse HEAD)" == "$candidate" && "$(git -C "$prod" rev-parse HEAD^{tree})" == "$candidate_tree" &&
   "$(git -C "$pages" rev-parse HEAD)" == "$published" && "$(git -C "$pages" rev-parse HEAD^{tree})" == "$published_tree" &&
   "$(git -C "$prior" rev-parse HEAD)" == "$stock_qa" ]]
for dir in "$root" "$prod" "$pages" "$prior"; do
  if git -C "$dir" config --local --get-regexp '^http[.].*[.]extraheader$' >/dev/null 2>&1; then
    echo 'STOPPED: checkout retained credentials' >&2; exit 1
  fi
done
check_live() {
  local live
  live=$(timeout 25s git -C "$prod" ls-remote --exit-code --refs origin \
    refs/heads/main refs/heads/gh-pages refs/heads/dot/c04-preserve-unsupported-exit-checkpoint)
  [[ "$(awk '$2=="refs/heads/main"{print $1}' <<< "$live")" == "$main" &&
     "$(awk '$2=="refs/heads/gh-pages"{print $1}' <<< "$live")" == "$published" &&
     "$(awk '$2=="refs/heads/dot/c04-preserve-unsupported-exit-checkpoint"{print $1}' <<< "$live")" == "$candidate" ]]
}
check_live
printf '%s  %s\n' a38ffee4db70e15410ade4ada1c3a7e651f74d9f3b4438703013f614c5555371 "$helper" \
  87170399f7124b9805bbf22deb781ba75847ec5f051fa5bf71b047f64dbdc261 "$input" \
  5bd9245f0bed12907a07cdf2b67278684cd41c8d79bff3992f97e0e7ec4c38f4 "$probe" | sha256sum --strict --check
[[ "$(git -C "$prod" rev-parse "HEAD:web/package-lock.json")" == d8558ced896547ca6e77ce67ba192af647483289 &&
   "$(git -C "$prod" rev-parse "HEAD:web/src/runtime/offline-world-store.ts")" == 871e48abd8cdf9b13b7934037f9f1620c23f8072 ]]
[[ -z "$(git -C "$prod" ls-files web/public/runtime web/public/runtime-compat)" ]]
[[ ! -e "$prod/web/public/runtime" && ! -e "$prod/web/public/runtime-compat" ]]
( cd "$pages/runtime"; sha256sum --strict -c SHA256SUMS.txt )
( cd "$pages/runtime-compat/$floor"; sha256sum --strict -c SHA256SUMS.txt )
cp -a -- "$pages/runtime" "$pages/runtime-compat" "$prod/web/public/"
# Not deployment: native public release pair is copied byte-for-byte over the
# locked normal Web build. No native rebuild, mode substitute, or shipping.
(
  cd "$prod/web"
  bash scripts/install-ci-dependencies.sh
  npm run typecheck
  VITE_LIFELENS_RUNTIME_FLOOR="$floor" npm run build
) > "$out/web-build.log" 2> "$out/web-build-stderr.log"
for dir in "$prod" "$pages" "$prior"; do
  [[ -z "$(git -C "$dir" status --porcelain --untracked-files=no)" ]]
done
"$RUNNER_TEMP/c04-ext9-green-venv/bin/python" - "$prod" "$candidate" "$candidate_tree" "$floor" <<'PY' > "$out/build-manifest.json"
import hashlib,json,pathlib,re,sys
root=pathlib.Path(sys.argv[1]); dist=root/'web'/'dist'
hash_file=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
html=(dist/'index.html').read_bytes()
entries=re.findall(rb'<script\b[^>]*type="module"[^>]*src="\./(assets/index-[A-Za-z0-9_-]+\.js)"',html)
assert len(entries)==1
entry=entries[0].decode()
paths=['index.html',entry,'runtime/lifelens_core.js','runtime/lifelens_core.wasm',
       f'runtime-compat/{sys.argv[4]}/lifelens_core.js',f'runtime-compat/{sys.argv[4]}/lifelens_core.wasm']
print(json.dumps(dict(head=sys.argv[2],tree=sys.argv[3],preimageRun='50595120561',
  headEntry=entry,hashes={x:hash_file(dist/x) for x in paths},
  lockSha=hash_file(root/'web'/'package-lock.json')),sort_keys=True))
PY
tmp=$(mktemp -d "$RUNNER_TEMP/c04-ext9-green-fixture.XXXXXX")
trap 'rm -rf -- "$tmp"' EXIT
cp -- "$probe" "$helper" "$tmp/"
node "$input" "$pages/runtime/lifelens_core.js" "$pages/runtime-compat/$floor/lifelens_core.wasm" \
  "$pages/runtime/lifelens_core.wasm" "$prod/web/src/runtime/offline-world-store.ts" "$tmp" \
  > "$out/native-controlled-provenance.jsonl" 2> "$out/native-stderr.log"
check_live
browser=$(command -v google-chrome)
test -x "$browser"
"$browser" --version > "$out/browser-version.txt"
py="$RUNNER_TEMP/c04-ext9-green-venv/bin/python"
timeout --kill-after=10s 120s "$py" "$tmp/c04-ext9-green-1576.py" --source "$prod" --published "$pages" \
  --fixture "$tmp" --chrome "$browser" --build-manifest "$out/build-manifest.json" \
  2> "$out/browser-stderr.log" | tee "$out/browser.jsonl"
"$py" - "$out/browser.jsonl" <<'PY' > "$out/scope-summary.json"
import json,sys
from pathlib import Path
rows=[json.loads(x) for x in Path(sys.argv[1]).read_text().splitlines() if x]
assert [r['stage'] for r in rows]==['NORMAL_SANDBOX','OBSERVED','OBSERVED','SCOPED_RESULT']
p,a=rows[1:3]
assert p['case']=='protected-retry' and p['holdSeconds']>=16 and p['protected']['tx']==[]
assert p['protected']['pending'] is not None and p['protected']['removed']==[]
assert p['nativePagehide']=={'trusted':True,'unchanged':True,'tx':0,'put':0,'mutations':0,'removals':0}
assert p['sameWindowButton']=='다시 연결' and p['outcome']=='B_DURABLE_AFTER_ONE_NATIVE_COMMIT'
assert a['case']=='a-only' and a['actualNativePuts']==0
assert rows[-1]['realUserData'] is False and rows[-1]['publicPageInteracted'] is False
print(json.dumps(rows[-1],ensure_ascii=False))
PY
printf 'PASS: exact product preserved A and pending B over 16s and recovered B after actual same-tab retry.\n' > "$out/status.txt"
