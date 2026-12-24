#!/usr/bin/env bash
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "$GITHUB_REPOSITORY" == sjLim91/lifelens-ue && "$GITHUB_REF" == refs/heads/validation/k06-monotonic-clock-browser && "$(id -u)" != 0 ]]
q=$(realpath "$(dirname "$0")");root=$(pwd);out="$root/evidence-k06-clock";mkdir -p "$out"
stage=provenance;server=
trap 'rc=$?;if [[ -n "$server" ]];then kill "$server" 2>/dev/null||true;wait "$server" 2>/dev/null||true;fi;echo "stage=$stage exit=$rc" >"$out/status.txt"' EXIT
node --input-type=module - "$q/pins.mjs" "$out/provenance.json" <<'NODE'
import assert from 'node:assert/strict';import {readFileSync as read,writeFileSync as write} from 'node:fs';import {execFileSync as exec} from 'node:child_process';import {createHash} from 'node:crypto';import {pathToFileURL} from 'node:url';
const {pins}=await import(pathToFileURL(process.argv[2]));const git=(dir,...args)=>exec('git',['-C',dir,...args],{encoding:'utf8'}).trim();
const rows=[];for(const arm of ['stock','candidate']){const p=arm+'-source',row={arm,head:git(p,'rev-parse','HEAD'),tree:git(p,'rev-parse','HEAD^{tree}'),web:git(p,'rev-parse','HEAD:web'),source:git(p,'rev-parse','HEAD:Source')};assert.deepEqual([row.head,row.tree,row.web,row.source],[pins[arm],pins[arm+'Tree'],pins[arm+'Web'],pins.coreSource]);assert.equal(git(p,'status','--porcelain'),'');rows.push(row)}
assert.equal(git('pages','rev-parse','HEAD'),pins.pages);assert.equal(git('pages','rev-parse','HEAD:index.html'),pins.index);assert.equal(read('pages/runtime/RUNTIME_COMMIT.txt','utf8').trim(),pins.runtimeCommit);for(const ext of ['js','wasm'])assert.equal(createHash('sha256').update(read('pages/runtime/lifelens_core.'+ext)).digest('hex'),pins[ext]);
write(process.argv[3],JSON.stringify({pins,rows},null,2)+'\n');
NODE
unset GITHUB_TOKEN GH_TOKEN ACTIONS_RUNTIME_TOKEN ACTIONS_RUNTIME_URL ACTIONS_RESULTS_URL
node --test "$q/check.test.mjs" >"$out/oracle-selftest.log"
stage=exact_component_source_preparation
mkdir -p "$root/clock-fixture/runtime"
node "$q/prepare.mjs" "$root/stock-source" "$root/candidate-source" "$root/clock-fixture" >"$out/source-preparation.log" 2>&1
cp "$q"/{probe.html,probe.mjs,authority.html,authority.mjs,pins.mjs} "$root/clock-fixture/"
cp pages/runtime/{lifelens_core.js,lifelens_core.wasm} "$root/clock-fixture/runtime/"
find "$root/clock-fixture" -name '*.mjs' -print0|xargs -0 -n 1 node --check
find "$root/clock-fixture" -type f -print0|sort -z|xargs -0 sha256sum >"$out/fixture-file-hashes.txt"
stage=actual_public_headers_and_exact_runtime
node "$q/serve.mjs" "$root/clock-fixture" "$root/pages" "$out" >"$out/server.log" 2>&1 &
server=$!;for _ in $(seq 1 45);do kill -0 "$server";if [[ "$(grep -c '^READY' "$out/server.log"||true)" == 2 ]];then break;fi;sleep 1;done
test "$(grep -c '^READY' "$out/server.log")" = 2
stage=actual_native_chromium_clock_and_authority_loss
timeout --kill-after=10 480 node "$q/chromium.mjs" "$(command -v google-chrome)" "$out" >"$out/browser.log" 2>&1
stage=actual_chromium_complete
