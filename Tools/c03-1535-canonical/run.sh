#!/usr/bin/env bash
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "$GITHUB_REPOSITORY" == sjLim91/lifelens-ue && "$GITHUB_REF" == refs/heads/validation/c03-1535-canonical-browser && "$(id -u)" != 0 ]]
q=$(realpath "$(dirname "$0")");root=$(pwd);out="$root/evidence-canonical";dist="$root/canonical-fixture";mkdir -p "$out" "$dist"
stage=provenance;server=
trap 'rc=$?;if [[ -n "$server" ]];then kill "$server" 2>/dev/null || true;wait "$server" 2>/dev/null || true;fi;echo "stage=$stage exit=$rc" >"$out/status.txt"' EXIT
test "$(git -C stock rev-parse HEAD)" = d7458412b8a49c208b30017070ffde05a2eb902d
test "$(git -C stock rev-parse HEAD^{tree})" = 386c6cc2f4b7fcc4bb9c226e7f0234c8d136fb90
test "$(git -C candidate rev-parse HEAD)" = 81bc63dbeaf75e66ee583ccddae2102623de3ab4
test "$(git -C candidate rev-parse HEAD^{tree})" = fdc57f6628f106f34221aeff7ccefa1f3bff4de3
test "$(git -C stock rev-parse HEAD:web/src/runtime/offline-world-store.ts)" = 86011ea7e875f980f573ca6cd486084d36fd5d40
test "$(git -C candidate rev-parse HEAD:web/src/runtime/offline-world-store.ts)" = 30b0b53e29f9cc6ed237dbf46a9af8368c65b7a9
test "$(git -C runtime-archive rev-parse HEAD)" = e8a5a0587669e066fc9ceb165e8ae988a7109d12
test "$(cat runtime-archive/runtime/RUNTIME_COMMIT.txt)" = d33daf8ae7f56c029696f8e79b7f11cd8901f099
test "$(git -C pages rev-parse HEAD)" = cef1cafdc007a4fe68a753d6e441f3dcb679a9de
test "$(git -C pages rev-parse HEAD:index.html)" = 988d62b90bb8faf10c89d87b216314993a59c53d
test "$(cat pages/runtime/RUNTIME_COMMIT.txt)" = d7458412b8a49c208b30017070ffde05a2eb902d
for arm in stock candidate;do test -z "$(git -C "$arm" status --porcelain)";done
unset GITHUB_TOKEN GH_TOKEN ACTIONS_RUNTIME_TOKEN ACTIONS_RUNTIME_URL ACTIONS_RESULTS_URL
(cd runtime-archive/runtime;printf '%s\n' 'd2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642  lifelens_core.js' '2fc52dd8d4c88ecc64a3dc2b2f19d538bfcb1064ae259104b94a8a05674c259c  lifelens_core.wasm'|sha256sum --strict -c -)
stage=isolated_adapter_compile
node --test "$q/check.test.mjs" >"$out/oracle-selftest.log"
node "$q/prepare.mjs" "$root/stock" "$root/candidate" "$dist" >"$out/compile.log" 2>&1
cp "$q/"{probe.html,probe.mjs} "$dist"
(cd "$dist";sha256sum *.mjs *.html) >"$out/compiled.sha256"
# Freeze actual security headers against the current published archive BEFORE
# generating the fixed long-world inputs. A subsequent unrelated deployment
# cannot change this isolated, exact-source benchmark's header policy.
stage=actual_public_product_headers
node "$q/serve.mjs" "$dist" "$root/pages" "$out" cef1cafdc007a4fe68a753d6e441f3dcb679a9de 988d62b90bb8faf10c89d87b216314993a59c53d >"$out/server.log" 2>&1 &
server=$!;for _ in $(seq 1 25);do kill -0 "$server";if grep -q '^READY' "$out/server.log";then break;fi;sleep 1;done
grep -q '^READY' "$out/server.log"
stage=actual_core_fixture_replay
timeout --kill-after=5 420 node "$q/generate-fixtures.mjs" "$root/runtime-archive/runtime" "$dist/fixtures" >"$out/generation.log" 2>&1
node --input-type=module - "$q/expected-fixtures.json" "$dist/fixtures/fixtures.json" <<'NODE'
import assert from 'node:assert/strict';import {readFileSync as read} from 'node:fs';
const [x,y]=process.argv.slice(2).map(p=>JSON.parse(read(p,'utf8')));
for(const r of y) delete r.elapsedMs;
assert.deepEqual(x,y,'actual Core generated inputs differ from checked pins');
NODE
cp "$dist/fixtures/fixtures.json" "$out/"
# Latest published Core small controls and all frozen v8 large input restores.
node "$q/verify-current-fixture.mjs" "$root/pages/runtime" "$q/expected-fixtures.json" "$dist/fixtures" >"$out/current-runtime-compatibility.log" 2>&1
stage=actual_native_chromium_paired_adapter
timeout --kill-after=10 480 node "$q/chromium.mjs" "$(command -v google-chrome)" "$out" >"$out/browser.log" 2>&1
stage=actual_native_adapter_complete
