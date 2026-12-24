#!/usr/bin/env bash
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "$GITHUB_REPOSITORY" == sjLim91/lifelens-ue && "$GITHUB_REF" == refs/heads/validation/c04-1590-product-browser && "$(id -u)" != 0 ]]
q=$(realpath "$(dirname "$0")"); root=$(pwd); out="$root/evidence"; mkdir -p "$out"
test "$(git -C pages rev-parse HEAD)" = 9f78709ca80e902f909edcf2c4418c4d260938b7
test "$(git -C pages rev-parse HEAD:index.html)" = bc328aadc0cbff37060954637b6ada0c246a6fde
test "$(cat pages/runtime/RUNTIME_COMMIT.txt)" = 16cee69fa15d1eeeeb73e67c001a90659d934374
stage=build
server=
trap 'rc=$?; if [[ -n "$server" ]]; then kill "$server" 2>/dev/null || true; wait "$server" 2>/dev/null || true; fi; echo "stage=$stage exit=$rc" >"$out/status.txt"' EXIT
unset GITHUB_TOKEN GH_TOKEN ACTIONS_RUNTIME_TOKEN ACTIONS_RUNTIME_URL ACTIONS_RESULTS_URL
for arm in stock candidate;do
 sha=16cee69fa15d1eeeeb73e67c001a90659d934374; tree=1a806152ee47f0d42b74b043c058356196016364; root_tree=eee4dcaf4ce294ae3d430375fc4e125fd5ad8194
 if [[ "$arm" == candidate ]];then sha=d79ff086086620f553287433936e210093eab203;tree=32c71b9cc68953c7d99d7e17ab6f8612a016a350;root_tree=b3130ae8971dfdd9c91dbc073450642aee2a3498;fi
 test "$(git -C "$arm" rev-parse HEAD)" = "$sha"; test "$(git -C "$arm" rev-parse HEAD^{tree})" = "$root_tree"; test "$(git -C "$arm" rev-parse HEAD:Source/LifeLensCore)" = af21c8ccd66761e03d6add5326983c1a4a4e6d25; test "$(git -C "$arm" rev-parse HEAD:web)" = "$tree"
 test -z "$(git -C "$arm" status --porcelain)"; test "$(git -C "$arm" rev-parse HEAD:web/package-lock.json)" = d8558ced896547ca6e77ce67ba192af647483289
 read -r VITE_LIFELENS_RUNTIME_FLOOR _ <"$arm/Tools/lifelens_web_reader.lock"; export VITE_LIFELENS_RUNTIME_FLOOR
 test "$VITE_LIFELENS_RUNTIME_FLOOR" = 4543e71b3aad26444b0b3567ebfe2b60e49ee177
 dest="$arm/web/public"; cp -a pages/runtime "$dest/runtime"; cp -a pages/runtime-compat "$dest/runtime-compat"
 (cd "$dest/runtime-compat/$VITE_LIFELENS_RUNTIME_FLOOR" && sha256sum --strict -c SHA256SUMS.txt)
 (cd "$arm/web" && bash scripts/install-ci-dependencies.sh && npm run typecheck && npm run build) >"$out/$arm-build.log" 2>&1
 git -C "$arm" diff --exit-code HEAD -- web/src
 (cd "$arm/web/dist" && find . -type f -print0 | sort -z | xargs -0 sha256sum) >"$out/$arm-build.sha256"
 echo "$arm $sha web/$tree" >>"$out/source.txt"
done
stage=seed
node "$q/seed-input.mjs" "$root/pages/runtime" "$out"
stage=production_headers
node "$q/serve.mjs" "$root/stock/web/dist" "$root/candidate/web/dist" "$root/pages" "$out" >"$out/server.log" 2>&1 &
server=$!; for _ in $(seq 1 40); do kill -0 "$server";if [[ "$(grep -c '^READY' "$out/server.log" || true)" = 2 ]];then break;fi;sleep 1;done
test "$(grep -c '^READY' "$out/server.log")" = 2
stage=normal_browser
timeout --kill-after=10 240 node "$q/product.mjs" "$(command -v google-chrome)" "$out" >"$out/browser.log" 2>&1
stage=independent_same_minute_oracle
node "$q/seed-input.mjs" "$root/pages/runtime" "$out" "$out"/{stock,candidate}-{before,after}.json >"$out/receipts-oracle.log"
stage=separate_normal_gate_completed
