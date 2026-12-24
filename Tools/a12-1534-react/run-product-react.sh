#!/usr/bin/env bash
set -euo pipefail
# Only run on the isolated read-only validation branch. Existing strict
# bridge remains untouched and its CSP rejection is recorded separately.
tool=$(cd "$(dirname "$0")" && pwd)
product=$(realpath "${1:?frozen candidate checkout}")
baseline_src=$(realpath "${2:?frozen baseline source checkout}")
base_artifact=$(realpath "${3:?exact baseline official Actions artifact}")
candidate_artifact=$(realpath "${4:?exact candidate official Actions artifact}")
out=$(realpath "${5:?existing new evidence directory}")
[[ "$GITHUB_ACTIONS" == true && "$GITHUB_REPOSITORY" == sjLim91/lifelens-ue && "$GITHUB_REF" == refs/heads/validation/a12-1534-production-membership-react ]]
[[ "$GITHUB_EVENT_NAME" == push || "$GITHUB_EVENT_NAME" == workflow_dispatch ]]
[[ "$(id -u)" -ne 0 && "${ImageOS:-}" == ubuntu26 && -n "${ImageVersion:-}" ]]
base=e8ed2ff16df642d608dc5c1a61f7c50e3144432c
candidate=c2198f01847c1b0c96170336a3733b333ef3e354
[[ "$(git -C "$product" rev-parse HEAD)" == "$candidate" ]]
[[ "$(git -C "$baseline_src" rev-parse HEAD)" == "$base" ]]
[[ "$(git -C "$product" rev-parse HEAD^{tree})" == 3f86ce4fb0368901422c349107dffaeab919dab1 ]]
[[ "$(git -C "$baseline_src" rev-parse HEAD^{tree})" == b97f0b5c35c46a8c8379f666c2987a33a7e17bc9 ]]
[[ "$(git -C "$product" rev-parse HEAD:Source/LifeLensCore)" == 291383dab42ae5cdaec9cb1cdecc7ef137ebe9d9 ]]
[[ "$(git -C "$baseline_src" rev-parse HEAD:Source/LifeLensCore)" == 40493b563dfe62b387248d3bcb811b625723f0ea ]]
[[ "$(git -C "$product" rev-parse HEAD:web)" == aaa09310ac89d940e98b39f33d40a4e986bd5dcb ]]
[[ "$(git -C "$baseline_src" rev-parse HEAD:web)" == aaa09310ac89d940e98b39f33d40a4e986bd5dcb ]]
# Never use a user-controlled or already-running server/profile.
for dir in "$product" "$baseline_src";do
 [[ -z "$(git -C "$dir" status --porcelain --untracked-files=no)" ]]
 if git -C "$dir" config --local --get-regexp '^http[.].*[.]extraheader$' >/dev/null 2>&1;then exit 1;fi
done
unset GITHUB_TOKEN GH_TOKEN ACTIONS_RUNTIME_TOKEN ACTIONS_RUNTIME_URL ACTIONS_RESULTS_URL
unset VITE_LIFELENS_RUNTIME_FLOOR APPDEPLOY_VITE_OUT_DIR APPDEPLOY_VITE_SOURCEMAP
stage=prepare
server_pid=
trap 'rc=$?; if [[ -n "$server_pid" ]]; then kill "$server_pid" 2>/dev/null || true;wait "$server_pid" 2>/dev/null || true;fi; if [[ $rc != 0 ]]; then printf "STOPPED stage=%s exit=%s; no candidate browser acceptance\n" "$stage" "$rc" >"$out/status.txt";fi' EXIT
echo 'NOT RUN: strict bridge remains separately failed CSP gate; product gate not yet tested' >"$out/status.txt"
chrome=$(command -v google-chrome)
{ "$chrome" --version; node --version; g++ --version; ldd --version; } >"$out/runner.txt"
grep -qx 'Google Chrome 159.0.8154.58 ' "$out/runner.txt" || grep -qx 'Google Chrome 159.0.8154.58' "$out/runner.txt"
[[ "$(node -p process.version)" == v24.22.3 ]]
tmp=$(mktemp -d "$RUNNER_TEMP/a12-react-proof.XXXXXX")
mkdir -p "$tmp/baseline" "$tmp/candidate"
cp "$tool"/{serve-isolated.mjs,qa-checkpoint.html,verify-captured.mjs,verify.mjs,official-pins.mjs,react-save-reload.mjs} "$tmp/"
for arm in baseline candidate;do
  dir="$base_artifact";[[ "$arm" == candidate ]] && dir="$candidate_artifact"
  if [[ "$arm" == candidate ]]; then [[ "$(find "$dir" -maxdepth 1 -type f | wc -l)" -eq 2 ]];fi
  for f in lifelens_core.js lifelens_core.wasm;do cp "$dir/$f" "$tmp/$arm/$f";done
done
cp "$tmp/candidate/lifelens_core.js" "$tmp/candidate-runtime.mjs"
(cd "$tmp";printf '%s  %s\n'  d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642 baseline/lifelens_core.js  d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642 candidate/lifelens_core.js  ceffc7cf849f92f05d99c2fefef4c68da40767265a0817616cf92552f7f811d9 baseline/lifelens_core.wasm  526443214d7c3cc3084b50ff24d74fcb56d0ad82937ea5f6557f64eea6a41a0f candidate/lifelens_core.wasm | sha256sum --strict --check) >"$out/runtime.sha256"
echo "baseline=$base; candidate=$candidate; baseline runtime origin e8ed2ff16df642d608dc5c1a61f7c50e3144432c; candidate runtime origin c2198f01847c1b0c96170336a3733b333ef3e354 artifact17765523642 (run51582029899); Pages a9c7c38a326412a0d1d875e4cca4917c8f13b651" >"$out/provenance.txt"
(cd "$tool"; sha256sum *.mjs *.html *.cpp *.bin.gz.b64 run-product-react.sh README.ko.md) >"$out/source.sha256"
pages=$(dirname "$base_artifact")
test "$(git -C "$pages" rev-parse HEAD)" = a9c7c38a326412a0d1d875e4cca4917c8f13b651
test "$(git -C "$pages" rev-parse HEAD:index.html)" = 408b391a7674746b6ee2324713f033bdc62f25e4
test "$(cat "$pages/runtime/RUNTIME_COMMIT.txt")" = e8ed2ff16df642d608dc5c1a61f7c50e3144432c
test -z "$(git -C "$pages" status --porcelain)"
stage=unchanged-approved-fixture
for kind in a1 a2;do base64 --decode "$tool/$kind-m719.bin.gz.b64" | gzip --decompress > "$tmp/$kind-m719.bin"; test "$(wc -c <"$tmp/$kind-m719.bin")" = 75025;done
(cd "$tmp";printf '%s  %s\n' 4a9dbe6821c8624854825e05ae82bbdf1e13f78fde7db1dafc8689d4bb9a2c9c a1-m719.bin 41f8624dc29ed61c6a7e8e21728528c0f65198e9186074a52815169e5d043f07 a2-m719.bin | sha256sum --strict --check) >"$out/fixtures.sha256"
stage=exact_core_bridge
(cd "$tmp"; node --input-type=module - <<'JS'
import {readFileSync as read} from 'node:fs';
import factory from './candidate-runtime.mjs';
import {verify,pins,digest,same} from './verify.mjs';
import {actualLatest} from './official-pins.mjs';
const build=await actualLatest('candidate');same(await digest(read('baseline/lifelens_core.js')),pins.js,'baseline JS');
console.log(JSON.stringify({productSourceHead:build.productHead,runtimeProducerHead:build.head,baselineProductSourceHead:pins.base,baselineRuntimeProducerHead:pins.baseCore,bridge:await verify(factory,{baselineBinary:read('baseline/lifelens_core.wasm'),candidateBinary:read('candidate/lifelens_core.wasm'),a1:read('a1-m719.bin'),a2:read('a2-m719.bin')},build)},null,2));
JS
) >"$out/bridge-proof.json"
stage=actual-react-browser
cd "$tmp"
node serve-isolated.mjs "$pages" "$out" >"$out/isolated-server.log" 2>&1 &
server_pid=$!
# Expected four loopback port mappings only; never connect to a different
# server if our process failed to bind.
for n in $(seq 1 30);do
 kill -0 "$server_pid"
 if [[ "$(grep -c '^READY http://127.0.0.1:4612[1-4]$' "$out/isolated-server.log" || true)" -eq 4 ]];then break;fi
 sleep 1
done
[[ "$(grep -c '^READY http://127.0.0.1:4612[1-4]$' "$out/isolated-server.log")" -eq 4 ]]
kill -0 "$server_pid"
timeout --kill-after=10s 360s node react-save-reload.mjs "$chrome" "$out" >"$out/browser.log" 2>&1
echo 'PASS product React/IndexedDB mobile controls, strict bridge still separate failed gate; not deployed/live/physical phone' >"$out/status.txt"
