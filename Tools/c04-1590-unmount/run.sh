#!/usr/bin/env bash
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "$GITHUB_REPOSITORY" == sjLim91/lifelens-ue && "$GITHUB_REF" == refs/heads/validation/c04-1590-unmount-browser && "$(id -u)" != 0 ]]
q=$(realpath "$(dirname "$0")"); root=$(pwd); out="$root/evidence-unmount";mkdir -p "$out"
stage=provenance
server=
trap 'rc=$?; if [[ -n "$server" ]]; then kill "$server" 2>/dev/null || true; wait "$server" 2>/dev/null || true;fi;echo "stage=$stage exit=$rc" >"$out/status.txt"' EXIT
test "$(git -C pages rev-parse HEAD)" = 3890c998fad6cb708f3c8eab2ff9ac991fa972a3
test "$(git -C pages rev-parse HEAD:index.html)" = 111c401300135e50a3bf3bf4c5f13f7c3ad80a8a
test "$(cat pages/runtime/RUNTIME_COMMIT.txt)" = 16cee69fa15d1eeeeb73e67c001a90659d934374
unset GITHUB_TOKEN GH_TOKEN ACTIONS_RUNTIME_TOKEN ACTIONS_RUNTIME_URL ACTIONS_RESULTS_URL
(cd pages/runtime;printf '%s\n' 'd2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642  lifelens_core.js' '65a4a8682cfbbf99c6c144f81df1d8973e1920ef2e6aaff3d8989505112c9121  lifelens_core.wasm'|sha256sum --strict -c -)
node --test "$q/check.test.mjs" >"$out/oracle-selftest.log"
stage=fixture_build_only
for arm in stock candidate;do
 sha=4133cf67db71cc913f172357420b62619dbdbc4f;tree=39c2c70089de1b6e2b344ae3a4b9b6ddda7628a6;flag=true;blob=624a1a70892c31af0f788773c43cbe9d645c731f
 if [[ "$arm" == candidate ]];then sha=f5565e51f6b04063daa6f8bbd97a747fda9e3ea6;tree=1028c65c38b63ceec66ca7c6e638289a448e1ab6;flag=false;blob=74c9cdc916ef129fe0e7b594c0c71b4829d80d91;fi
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
 printf '{"commit":"%s","pages":"%s","engineBlob":"%s"}\n' "$sha" 3890c998fad6cb708f3c8eab2ff9ac991fa972a3 "$blob" >"$arm/c04-dist/c04-identity.json"
 (cd "$arm/c04-dist";find . -type f -print0|sort -z|xargs -0 sha256sum) >"$out/$arm-fixture-build.sha256"
done
stage=actual_normal_product_headers
node "$q/serve.mjs" "$root/stock/c04-dist" "$root/candidate/c04-dist" "$root/pages" "$out" >"$out/server.log" 2>&1 &
server=$!;for _ in $(seq 1 40);do kill -0 "$server";if [[ "$(grep -c '^READY' "$out/server.log" || true)" = 4 ]];then break;fi;sleep 1;done
test "$(grep -c '^READY' "$out/server.log")" = 4
stage=actual_chromium_controlled_react_unmount
timeout --kill-after=10 510 node "$q/unmount.mjs" "$(command -v google-chrome)" "$out" >"$out/browser.log" 2>&1
stage=controlled_4_arms_completed_strict_csp_gate_separate
