#!/usr/bin/env bash
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "$GITHUB_REPOSITORY" == sjLim91/lifelens-ue && "$GITHUB_REF" == refs/heads/validation/a08-1575-d33-product-browser && "$(id -u)" != 0 ]]
q=$(realpath "$(dirname "$0")"); root=$(pwd); out="$root/evidence-a08-1575";mkdir -p "$out"
stage=provenance
server=
trap 'rc=$?; if [[ -n "$server" ]]; then kill "$server" 2>/dev/null||true; wait "$server" 2>/dev/null||true;fi; echo "stage=$stage exit=$rc" >"$out/status.txt"' EXIT
test "$(git -C pages rev-parse HEAD)" = 8fabbbc6a78b92c3de3580a419d0e2b9615ec3ee
test "$(git -C pages rev-parse HEAD:index.html)" = d47eb7514bb9b52a6b56a581dce83e1ff3f805d2
test "$(cat pages/runtime/RUNTIME_COMMIT.txt)" = d33daf8ae7f56c029696f8e79b7f11cd8901f099
test -z "$(git -C pages status --porcelain)"
test "$(git -C candidate rev-parse HEAD)" = 3fe1956693d0d56f8b5747eb4306c99131f1a418
test "$(git -C candidate rev-parse HEAD^{tree})" = 7762caf563fd75c0042c2fa99ba42224f657cf30
test "$(git -C candidate rev-parse HEAD:Source/LifeLensCore)" = c440731fe9c298fc586c0bde037259a0b22ec4e5
test "$(git -C candidate rev-parse HEAD:web)" = b94b28e0864e457d6e0981076d2c3d43b278ab2c
test -z "$(git -C candidate status --porcelain)"
test "$(git -C stock-source rev-parse HEAD)" = d33daf8ae7f56c029696f8e79b7f11cd8901f099
test "$(git -C stock-source rev-parse HEAD^{tree})" = c5c026f434d1ca908e018c944cd2513b50b4de82
test "$(git -C stock-source rev-parse HEAD:web)" = b94b28e0864e457d6e0981076d2c3d43b278ab2c
test "$(git -C stock-source rev-parse HEAD:Source/LifeLensCore)" = e240fcf847566fa018e0a2cf87b129f1acb03596
test -z "$(git -C stock-source status --porcelain)"
test "$(git -C pages log -1 --format=%s)" = "preview: d33daf8ae7f56c029696f8e79b7f11cd8901f099 d33daf8ae7f56c029696f8e79b7f11cd8901f099"
python "$q/check-source.py" "$root/stock-source" "$root/candidate" > "$out/exact-combined-source.json" 
gh api "repos/$GITHUB_REPOSITORY/actions/artifacts/17762269391" > "$out/artifact.json"
gh api "repos/$GITHUB_REPOSITORY/actions/runs/51574104978" > "$out/runtime-run.json"
node -e 'const fs=require("fs"),a=JSON.parse(fs.readFileSync(process.argv[1])),r=JSON.parse(fs.readFileSync(process.argv[2]));require("assert").deepStrictEqual([a.id,a.name,a.workflow_run.head_sha,a.workflow_run.id,a.expired,a.digest,r.head_sha,r.conclusion],[17762269391,"lifelens-web-runtime","3fe1956693d0d56f8b5747eb4306c99131f1a418",51574104978,false,"sha256:03915c9e5612777828c8988a836cc783eb2a9ea850c3121cd78d69e063fc58db","3fe1956693d0d56f8b5747eb4306c99131f1a418","success"])' "$out/artifact.json" "$out/runtime-run.json"
gh api "repos/$GITHUB_REPOSITORY/actions/artifacts/17762269391/zip" > "$out/candidate-runtime.zip"
printf '%s  %s\n' 03915c9e5612777828c8988a836cc783eb2a9ea850c3121cd78d69e063fc58db "$out/candidate-runtime.zip"|sha256sum --strict -c -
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
