#!/usr/bin/env bash
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "$GITHUB_REPOSITORY" == sjLim91/lifelens-ue && "$GITHUB_REF" == refs/heads/validation/c04-1590-unmount-browser && "$(id -u)" != 0 ]]
q=$(realpath "$(dirname "$0")"); root=$(pwd); out="$root/evidence-unmount";mkdir -p "$out"
stage=provenance
server=
trap 'rc=$?; if [[ -n "$server" ]]; then kill "$server" 2>/dev/null || true; wait "$server" 2>/dev/null || true;fi;echo "stage=$stage exit=$rc" >"$out/status.txt"' EXIT
test "$(git -C pages rev-parse HEAD)" = 9f78709ca80e902f909edcf2c4418c4d260938b7
test "$(git -C pages rev-parse HEAD:index.html)" = bc328aadc0cbff37060954637b6ada0c246a6fde
test "$(cat pages/runtime/RUNTIME_COMMIT.txt)" = 16cee69fa15d1eeeeb73e67c001a90659d934374
unset GITHUB_TOKEN GH_TOKEN ACTIONS_RUNTIME_TOKEN ACTIONS_RUNTIME_URL ACTIONS_RESULTS_URL
(cd pages/runtime;printf '%s\n' 'd2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642  lifelens_core.js' '65a4a8682cfbbf99c6c144f81df1d8973e1920ef2e6aaff3d8989505112c9121  lifelens_core.wasm'|sha256sum --strict -c -)
node --test "$q/check.test.mjs" >"$out/oracle-selftest.log"
stage=fixture_build_only
for arm in stock candidate;do
 sha=16cee69fa15d1eeeeb73e67c001a90659d934374;tree=eee4dcaf4ce294ae3d430375fc4e125fd5ad8194;flag=true;blob=624a1a70892c31af0f788773c43cbe9d645c731f
 if [[ "$arm" == candidate ]];then sha=d79ff086086620f553287433936e210093eab203;tree=b3130ae8971dfdd9c91dbc073450642aee2a3498;flag=false;blob=74c9cdc916ef129fe0e7b594c0c71b4829d80d91;fi
 test "$(git -C "$arm" rev-parse HEAD)" = "$sha";test "$(git -C "$arm" rev-parse HEAD^{tree})" = "$tree"
 test -z "$(git -C "$arm" status --porcelain)";test "$(git -C "$arm" rev-parse HEAD:web/src/observer-engine.ts)" = "$blob";test "$(git -C "$arm" rev-parse HEAD:web/package-lock.json)" = d8558ced896547ca6e77ce67ba192af647483289
 dest="$arm/web/public";cp -a pages/runtime "$dest/runtime";cp -a pages/runtime-compat "$dest/runtime-compat"
 read -r VITE_LIFELENS_RUNTIME_FLOOR _ <"$arm/Tools/lifelens_web_reader.lock";export VITE_LIFELENS_RUNTIME_FLOOR
 test "$VITE_LIFELENS_RUNTIME_FLOOR" = 4543e71b3aad26444b0b3567ebfe2b60e49ee177
 (cd "$dest/runtime-compat/$VITE_LIFELENS_RUNTIME_FLOOR" && sha256sum --strict -c SHA256SUMS.txt)
 (cd "$arm/web"
 test ! -e probe.js;test ! -e probe.html;test ! -e c04.vite.config.mjs
 sed "s/__C04_STOCK__/$flag/" "$q/probe.js" >probe.js
 cp "$q/"{probe.html,c04.vite.config.mjs} .
 bash scripts/install-ci-dependencies.sh
 npm run generate:core-contract
 python3 ../Tools/prepare_web_character_assets.py
 git diff --exit-code HEAD -- src/
 npx --no-install vite build --config c04.vite.config.mjs
 ) >"$out/$arm-fixture-build.log" 2>&1
 printf '{"commit":"%s","pages":"%s","engineBlob":"%s"}\n' "$sha" 9f78709ca80e902f909edcf2c4418c4d260938b7 "$blob" >"$arm/c04-dist/c04-identity.json"
 (cd "$arm/c04-dist";find . -type f -print0|sort -z|xargs -0 sha256sum) >"$out/$arm-fixture-build.sha256"
done
stage=actual_normal_product_headers
node "$q/serve.mjs" "$root/stock/c04-dist" "$root/candidate/c04-dist" "$root/pages" "$out" >"$out/server.log" 2>&1 &
server=$!;for _ in $(seq 1 40);do kill -0 "$server";if [[ "$(grep -c '^READY' "$out/server.log" || true)" = 4 ]];then break;fi;sleep 1;done
test "$(grep -c '^READY' "$out/server.log")" = 4
stage=actual_chromium_controlled_react_unmount
timeout --kill-after=10 510 node "$q/unmount.mjs" "$(command -v google-chrome)" "$out" >"$out/browser.log" 2>&1
stage=controlled_4_arms_completed_strict_csp_gate_separate
