#!/usr/bin/env bash
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "$GITHUB_REPOSITORY" == sjLim91/lifelens-ue && "$GITHUB_REF" == refs/heads/validation/a08-1575-d33-product-browser && "$(id -u)" != 0 ]]
q=$(realpath "$(dirname "$0")"); root=$(pwd); out="$root/evidence-a08-1575";mkdir -p "$out"
stage=provenance
server=
trap 'rc=$?; if [[ -n "$server" ]]; then kill "$server" 2>/dev/null||true; wait "$server" 2>/dev/null||true;fi; echo "stage=$stage exit=$rc" >"$out/status.txt"' EXIT
test "$(git -C pages rev-parse HEAD)" = cef1cafdc007a4fe68a753d6e441f3dcb679a9de
test "$(git -C pages rev-parse HEAD:index.html)" = 988d62b90bb8faf10c89d87b216314993a59c53d
test "$(cat pages/runtime/RUNTIME_COMMIT.txt)" = d7458412b8a49c208b30017070ffde05a2eb902d
test -z "$(git -C pages status --porcelain)"
test "$(git -C candidate rev-parse HEAD)" = 9a870c8b9b43cf7fd50a620944326887ea60f42b
test "$(git -C candidate rev-parse HEAD^{tree})" = 2f5a7617490eac8a6c8baf48fcda70fdd9767a00
test "$(git -C candidate rev-parse HEAD:Source/LifeLensCore)" = 704eb2284e5733a9ef3f3d1b563a5fee8ca5c2fb
test "$(git -C candidate rev-parse HEAD:web)" = b178ec7abefb31f5bdd70d1b202b56575fab88e7
test -z "$(git -C candidate status --porcelain)"
test "$(git -C stock-source rev-parse HEAD)" = d7458412b8a49c208b30017070ffde05a2eb902d
test "$(git -C stock-source rev-parse HEAD^{tree})" = 386c6cc2f4b7fcc4bb9c226e7f0234c8d136fb90
test "$(git -C stock-source rev-parse HEAD:web)" = b178ec7abefb31f5bdd70d1b202b56575fab88e7
test "$(git -C stock-source rev-parse HEAD:Source/LifeLensCore)" = f0a167da296b91354fbb6ccad487062634c1b1ea
test -z "$(git -C stock-source status --porcelain)"
test "$(git -C pages log -1 --format=%s)" = "preview: d7458412b8a49c208b30017070ffde05a2eb902d d7458412b8a49c208b30017070ffde05a2eb902d"
python "$q/check-source.py" "$root/stock-source" "$root/candidate" > "$out/exact-combined-source.json" 
gh api "repos/$GITHUB_REPOSITORY/actions/artifacts/17764523500" > "$out/artifact.json"
gh api "repos/$GITHUB_REPOSITORY/actions/runs/51579060835" > "$out/runtime-run.json"
node -e 'const fs=require("fs"),a=JSON.parse(fs.readFileSync(process.argv[1])),r=JSON.parse(fs.readFileSync(process.argv[2]));require("assert").deepStrictEqual([a.id,a.name,a.workflow_run.head_sha,a.workflow_run.id,a.expired,a.digest,r.head_sha,r.conclusion],[17764523500,"lifelens-web-runtime","9a870c8b9b43cf7fd50a620944326887ea60f42b",51579060835,false,"sha256:838b547584cbf5a4b8a258c146db7440ec2de6a8210e22df7141fbaf61f7eb1a","9a870c8b9b43cf7fd50a620944326887ea60f42b","success"])' "$out/artifact.json" "$out/runtime-run.json"
gh api "repos/$GITHUB_REPOSITORY/actions/artifacts/17764523500/zip" > "$out/candidate-runtime.zip"
printf '%s  %s\n' 838b547584cbf5a4b8a258c146db7440ec2de6a8210e22df7141fbaf61f7eb1a "$out/candidate-runtime.zip"|sha256sum --strict -c -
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
