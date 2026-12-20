#!/usr/bin/env bash
set -euo pipefail
# Runs only in a disposable local or official normal-sandbox environment.
test "$#" = 6 || { echo 'args: clean repo, immutable Pages checkout, vetted node_modules, Python with Playwright, real Chrome, new evidence output'; exit 2; }
checkout=$(realpath "$1"); pages=$(realpath "$2"); modules=$(realpath "$3")
py=$(realpath "$(dirname "$4")")/$(basename "$4"); chrome=$(realpath "$(dirname "$5")")/$(basename "$5"); output=$6
here=$(cd -- "$(dirname "$0")" && pwd)
base=3930e399ba382917799cf55b2709518bb4694708
base_tree=28251029e74abfd68740d2de55135525a85cdff8
pinned_pages=${D05_PUBLIC_PAGES_SHA:-}
[[ "$pinned_pages" =~ ^[0-9a-f]{40}$ ]] || { echo 'BLOCKED: no exact released Pages SHA for main 3930e399'; exit 3; }
floor=4543e71b3aad26444b0b3567ebfe2b60e49ee177
test "$(id -u)" -ne 0
test "${GITHUB_ACTIONS:-}" = true
test "${GITHUB_REPOSITORY:-}" = sjLim91/lifelens-ue
test "${GITHUB_REF:-}" = refs/heads/validation/d05-prone-natural-touch-1536
test "${GITHUB_EVENT_NAME:-}" = push
test "$(git -C "$checkout" rev-parse HEAD)" = "$GITHUB_SHA"
prior_validation=22cfdd32ccf1b09b074c38186f8baefbf3c82862
test "$(git -C "$checkout" rev-list --parents -n 1 HEAD)" = "$GITHUB_SHA $prior_validation"
test "$(git -C "$checkout" rev-list --parents -n 1 "$prior_validation")" = "$prior_validation $base"
diff -u <(printf '%s\n' Tools/d05-1536/d05-passive-client.mjs Tools/d05-1536/probe-d05-mobile.py Tools/d05-1536/run-d05-exact-local-chromium.sh) \
  <(git -C "$checkout" diff --no-renames --name-only "$prior_validation" HEAD)
for x in web Source; do
 test "$(git -C "$checkout" rev-parse "HEAD:$x")" = "$(git -C "$checkout" rev-parse "$base:$x")"
done
diff -u <(printf '%s\n' '.github/workflows/field-visual-qa.yml' \
  Tools/d05-1536/after-d05-blobs.txt Tools/d05-1536/d05-passive-client.mjs \
  Tools/d05-1536/d05-prone-hit-latest-review.patch Tools/d05-1536/generate-public-d05-sleep.mjs \
  Tools/d05-1536/probe-d05-mobile.py Tools/d05-1536/run-d05-exact-local-chromium.sh) \
  <(git -C "$checkout" diff --no-renames --name-only "$base" HEAD)
(. /etc/os-release; test "$ID" = ubuntu && test "$VERSION_ID" = 26.04)
for x in "$checkout" "$pages"; do
 ! git -C "$x" config --local --get-regexp '^http[.].*[.]extraheader$' >/dev/null 2>&1
done
test -x "$chrome" && "$chrome" --version
test -x "$py" && "$py" -c 'import playwright'
test -r "$modules/typescript/lib/typescript.js" && test -r "$modules/vite/bin/vite.js"
test "$(git -C "$checkout" rev-parse "$base^{tree}")" = "$base_tree"
test "$(git -C "$pages" rev-parse HEAD)" = "$pinned_pages"
test "$(git -C "$pages" show -s --format=%s "$pinned_pages")" = "preview: $base $base"
test -z "$(git -C "$pages" status --porcelain --untracked-files=no)"
test "$(cat "$pages/runtime/RUNTIME_COMMIT.txt")" = e79ea98dc8fe2aeced74cd89995a214d728b18d9
test "$(git -C "$pages" rev-parse HEAD:runtime/SHA256SUMS.txt)" = d07faa0ca523f461415170e8f57f5ee833cf2ada
test "$(git -C "$pages" rev-parse "HEAD:runtime-compat/$floor/SHA256SUMS.txt")" = 34a63ae237310e280cbcba50dcc9753e1b2d513f
for d in runtime "runtime-compat/$floor"; do (cd "$pages/$d"; sha256sum --strict -c SHA256SUMS.txt); done
test ! -e "$output"
mkdir "$output"; output=$(realpath "$output")
tmp=$(mktemp -d "${RUNNER_TEMP:-/tmp}/lifelens-d05-browser.XXXXXX")
declare -a pid=()
cleanup() {
 for p in "${pid[@]}"; do kill "$p" 2>/dev/null || :; wait "$p" 2>/dev/null || :; done
 # Worktree inputs/fixtures below are exclusively ours. Existing repositories/saves are not cleaned.
}
trap cleanup EXIT
for arm in reference candidate; do
 d="$tmp/$arm"
 git -C "$checkout" -c advice.detachedHead=false worktree add --detach "$d" "$base"
 test "$(git -C "$d" rev-parse HEAD)" = "$base"
 test "$(git -C "$d" hash-object web/package-lock.json)" = d8558ced896547ca6e77ce67ba192af647483289
 if [[ $arm == candidate ]]; then
  git -C "$d" apply --check --index "$here/d05-prone-hit-latest-review.patch"
  git -C "$d" apply --index "$here/d05-prone-hit-latest-review.patch"
  diff -u <(printf '%s\n' web/src/render/field-observer-renderer.ts web/src/render/field-resident-presentation.ts web/tests/presentation/field-resident-f2a-checks.mjs) <(git -C "$d" diff --cached --name-only)
  while read -r hash path; do test "$(git -C "$d" hash-object "$path")" = "$hash"; done < "$here/after-d05-blobs.txt"
 fi
 cp -a --reflink=auto "$modules" "$d/web/node_modules"
 for p in runtime "runtime-compat/$floor"; do
  test ! -e "$d/web/public/$p"; mkdir -p "$d/web/public/$p"
  for f in RUNTIME_COMMIT.txt SHA256SUMS.txt lifelens_core.js lifelens_core.wasm; do cp "$pages/$p/$f" "$d/web/public/$p/$f"; done
 done
 for item in b3fd79533fdb9fcedd077744f7e120920eb6cc97:character.glb 4fccf561b9b2ef73f611efe21981ef8739080065:ual1.glb dc684c2a664927964307e8eb7b27b0000ebf6a18:ual2.glb; do
  f=${item#*:}; test "$(git -C "$pages" hash-object "vendor/characters/$f")" = "${item%%:*}"
  mkdir -p "$d/web/public/vendor/characters";cp "$pages/vendor/characters/$f" "$d/web/public/vendor/characters/$f"
 done
 port=4183;[[ "$arm" == reference ]] || port=4184
 (cd "$d/web"; export VITE_LIFELENS_RUNTIME_FLOOR="$floor"; exec node ./node_modules/vite/bin/vite.js --host 127.0.0.1 --port "$port" --strictPort) > "$output/$arm-source-app.log" 2>&1 &
 pid+=("$!")
 done
for port in 4183 4184; do
 ready=no
 for i in $(seq 1 20); do if curl --fail --silent --max-time 1 "http://127.0.0.1:$port/" >/dev/null; then ready=yes;break;fi;sleep 1;done
 test "$ready" = yes
done
printf 'runner=%s\nreference=%s\nvalidation=%s\npages=%s\n' "$(node --version)" "$(git -C "$checkout" show -s --format='%H %T' "$base")" "$GITHUB_SHA" "$pinned_pages" > "$output/source-pins.txt"
(cd "$here"; sha256sum after-d05-blobs.txt d05-passive-client.mjs d05-prone-hit-latest-review.patch generate-public-d05-sleep.mjs probe-d05-mobile.py run-d05-exact-local-chromium.sh) >> "$output/source-pins.txt"
cp "$pages/runtime/lifelens_core.js" "$tmp/core.mjs"
node "$here/generate-public-d05-sleep.mjs" "$tmp/core.mjs" "$pages/runtime/lifelens_core.wasm" "$tmp/generated" > "$output/fixture-metadata-only.json"
"$py" -B "$here/probe-d05-mobile.py" --manifest "$tmp/generated/manifest.json" --hook "$here/d05-passive-client.mjs" --reference http://127.0.0.1:4183/ --candidate http://127.0.0.1:4184/ --browser "$chrome" --out "$output/chromium"
