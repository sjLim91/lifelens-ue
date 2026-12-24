#!/usr/bin/env bash
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "$GITHUB_REPOSITORY" == sjLim91/lifelens-ue && "$GITHUB_REF" == refs/heads/validation/a08-1575-d33-product-browser && "$(id -u)" != 0 ]]
q=$(realpath "$(dirname "$0")"); root=$(pwd); out="$root/evidence-a08-1575";mkdir -p "$out"
stage=provenance
server=
trap 'rc=$?; if [[ -n "$server" ]]; then kill "$server" 2>/dev/null||true; wait "$server" 2>/dev/null||true;fi; echo "stage=$stage exit=$rc" >"$out/status.txt"' EXIT
test "$(git -C pages rev-parse HEAD)" = 85379756b9ab3377e3b9288ab059ff86fa0d4ab8
test "$(git -C pages rev-parse HEAD:index.html)" = 7a27914e65ab7da44f43f3d44bdeceb30532804c
test "$(cat pages/runtime/RUNTIME_COMMIT.txt)" = d532f5bf00e4801d2996ce60831d7c14ab8f77c9
test -z "$(git -C pages status --porcelain)"
test "$(git -C candidate rev-parse HEAD)" = c311ed423c01b8d9b36a47ce3129b126ec1c3878
test "$(git -C candidate rev-parse HEAD^{tree})" = 388f01c05f5dacdac4c0fe0be594d175666b84c1
test "$(git -C candidate rev-parse HEAD:Source/LifeLensCore)" = 754b790f42283dd12d97f1099e050134b7065e63
test "$(git -C candidate rev-parse HEAD:web)" = aaa09310ac89d940e98b39f33d40a4e986bd5dcb
test -z "$(git -C candidate status --porcelain)"
test "$(git -C stock-source rev-parse HEAD)" = d532f5bf00e4801d2996ce60831d7c14ab8f77c9
test "$(git -C stock-source rev-parse HEAD^{tree})" = 98622686b9418a977e49fed3293bd2606eaa7f01
test "$(git -C stock-source rev-parse HEAD:web)" = f714db3f350b9e17d06850d9d3530e8ba344ef70
test "$(git -C stock-source rev-parse HEAD:Source/LifeLensCore)" = 291383dab42ae5cdaec9cb1cdecc7ef137ebe9d9
test -z "$(git -C stock-source status --porcelain)"
test "$(git -C pages log -1 --format=%s)" = "preview: d532f5bf00e4801d2996ce60831d7c14ab8f77c9 d532f5bf00e4801d2996ce60831d7c14ab8f77c9"
python "$q/check-source.py" "$root/stock-source" "$root/candidate" > "$out/exact-combined-source.json" 
gh api "repos/$GITHUB_REPOSITORY/actions/artifacts/17766402950" > "$out/artifact.json"
gh api "repos/$GITHUB_REPOSITORY/actions/runs/51582379767" > "$out/runtime-run.json"
node -e 'const fs=require("fs"),a=JSON.parse(fs.readFileSync(process.argv[1])),r=JSON.parse(fs.readFileSync(process.argv[2]));require("assert").deepStrictEqual([a.id,a.name,a.workflow_run.head_sha,a.workflow_run.id,a.expired,a.digest,r.head_sha,r.conclusion],[17766402950,"lifelens-web-runtime","c311ed423c01b8d9b36a47ce3129b126ec1c3878",51582379767,false,"sha256:019a05ba27c438851248b857a9aa7b39160ac8a00e5313bbd7d9c56fab1395b9","c311ed423c01b8d9b36a47ce3129b126ec1c3878","success"])' "$out/artifact.json" "$out/runtime-run.json"
gh api "repos/$GITHUB_REPOSITORY/actions/artifacts/17766402950/zip" > "$out/candidate-runtime.zip"
printf '%s  %s\n' 019a05ba27c438851248b857a9aa7b39160ac8a00e5313bbd7d9c56fab1395b9 "$out/candidate-runtime.zip"|sha256sum --strict -c -
mkdir -p candidate-runtime
python -c 'import zipfile,sys,pathlib; z=zipfile.ZipFile(sys.argv[1]); assert sorted(z.namelist())==["lifelens_core.js","lifelens_core.wasm"]; [pathlib.Path(sys.argv[2],f).write_bytes(z.read(f)) for f in z.namelist()]' "$out/candidate-runtime.zip" "$root/candidate-runtime"
unset GITHUB_TOKEN GH_TOKEN ACTIONS_RUNTIME_TOKEN ACTIONS_RUNTIME_URL ACTIONS_RESULTS_URL
stage=serve_exact_pages_plus_official_runtime
node "$q/serve.mjs" "$root/pages" "$root/candidate-runtime" "$out" >"$out/server.log" 2>&1 &
server=$!
for _ in $(seq 1 40);do kill -0 "$server";if [[ "$(grep -c '^READY' "$out/server.log"||true)" == 2 ]];then break;fi;sleep 1;done
test "$(grep -c '^READY' "$out/server.log")" = 2
stage=actual_exact_wasm_core_control
node "$q/oracle.mjs" "$root/pages" "$root/candidate-runtime" "$out" core >"$out/oracle-core.log"
stage=actual_normal_mobile_chromium
timeout --kill-after=10 420 node "$q/product.mjs" "$(command -v google-chrome)" "$out" >"$out/browser.log" 2>&1
stage=verify_browser_saved_bytes_coordinates
node "$q/oracle.mjs" "$root/pages" "$root/candidate-runtime" "$out" browser >"$out/oracle-browser.log"
stage=complete_normal_chromium_scope
