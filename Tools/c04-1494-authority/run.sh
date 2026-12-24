#!/usr/bin/env bash
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "$GITHUB_REPOSITORY" == sjLim91/lifelens-ue && "$GITHUB_REF" == refs/heads/validation/c04-1494-authority-browser && "$(id -u)" != 0 ]]
q=$(realpath "$(dirname "$0")"); root=$(pwd); out="$root/evidence-authority";mkdir -p "$out"
stage=provenance
server=
trap 'rc=$?; if [[ -n "$server" ]]; then kill "$server" 2>/dev/null || true; wait "$server" 2>/dev/null || true;fi;echo "stage=$stage exit=$rc" >"$out/status.txt"' EXIT
test "$(git -C pages rev-parse HEAD)" = 8fabbbc6a78b92c3de3580a419d0e2b9615ec3ee
test "$(git -C pages rev-parse HEAD:index.html)" = d47eb7514bb9b52a6b56a581dce83e1ff3f805d2
test "$(cat pages/runtime/RUNTIME_COMMIT.txt)" = d33daf8ae7f56c029696f8e79b7f11cd8901f099
unset GITHUB_TOKEN GH_TOKEN ACTIONS_RUNTIME_TOKEN ACTIONS_RUNTIME_URL ACTIONS_RESULTS_URL
(cd pages/runtime;printf '%s\n' 'd2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642  lifelens_core.js' '2fc52dd8d4c88ecc64a3dc2b2f19d538bfcb1064ae259104b94a8a05674c259c  lifelens_core.wasm'|sha256sum --strict -c -)
node --test "$q/check.test.mjs" >"$out/oracle-selftest.log"
stage=fixture_build_only
for arm in stock candidate;do
 sha=d33daf8ae7f56c029696f8e79b7f11cd8901f099;tree=c5c026f434d1ca908e018c944cd2513b50b4de82;flag=true;blob=74c9cdc916ef129fe0e7b594c0c71b4829d80d91
 if [[ "$arm" == candidate ]];then sha=2be6689ab4a55bda413331231cea61830fbaa8c5;tree=a0966983574452adb019223f2b238e6d0bee8292;flag=false;blob=d850320931c3be379c199b54f79a4503905cddfc;fi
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
 printf '{"commit":"%s","pages":"%s","engineBlob":"%s"}\n' "$sha" 8fabbbc6a78b92c3de3580a419d0e2b9615ec3ee "$blob" >"$arm/c04-dist/c04-identity.json"
 (cd "$arm/c04-dist";find . -type f -print0|sort -z|xargs -0 sha256sum) >"$out/$arm-fixture-build.sha256"
done
stage=actual_normal_product_headers
node "$q/serve.mjs" "$root/stock/c04-dist" "$root/candidate/c04-dist" "$root/pages" "$out" >"$out/server.log" 2>&1 &
server=$!;for _ in $(seq 1 40);do kill -0 "$server";if [[ "$(grep -c '^READY' "$out/server.log" || true)" = 8 ]];then break;fi;sleep 1;done
test "$(grep -c '^READY' "$out/server.log")" = 8
stage=actual_chromium_real_tabs_idb_and_controlled_ai
timeout --kill-after=10 930 node "$q/authority.mjs" "$(command -v google-chrome)" "$out" >"$out/browser.log" 2>&1
stage=actual_8_arms_completed
