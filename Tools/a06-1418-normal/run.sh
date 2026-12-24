#!/usr/bin/env bash
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "$GITHUB_REPOSITORY" == sjLim91/lifelens-ue && "$GITHUB_REF" == refs/heads/validation/a06-1418-normal-product-browser && "$(id -u)" != 0 ]]
q=$(realpath "$(dirname "$0")"); root=$(pwd); out="$root/evidence-a06-1418"; mkdir -p "$out"
stage=provenance;server=
trap 'rc=$?; if [[ -n "$server" ]];then kill "$server" 2>/dev/null||true;wait "$server" 2>/dev/null||true;fi;echo "stage=$stage exit=$rc" >"$out/status.txt"' EXIT
# No second Web build: both exact sources have the same Web subtree, and
# the pinned stock Pages uses the exact baseline official runtime.
node --input-type=module - "$q/source-pins.json" <<'NODE'
import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {execFileSync} from 'node:child_process';
const pins=JSON.parse(readFileSync(process.argv[2],'utf8'));
const rev=(d,r)=>execFileSync('git',['-C',d,'rev-parse',r],{encoding:'utf8'}).trim();
for(const name of ['stock','candidate']){
 const d=name+'-source', p=pins[name];
 assert.equal(rev(d,'HEAD'),p.commit);assert.equal(rev(d,'HEAD^{tree}'),p.tree);assert.equal(rev(d,'HEAD:web'),p.webTree);
 assert.equal(rev(d,'HEAD:Source/LifeLensCore/src/Simulation.cpp'),p.simulationBlob);
 assert.equal(rev(d,'HEAD:Source/LifeLensCore/tests/test_knowledge_teaching_budget.cpp'),p.testBlob);
 assert.equal(execFileSync('git',['-C',d,'status','--porcelain'],{encoding:'utf8'}),'');
}
assert.equal(pins.stock.webTree,pins.candidate.webTree);
NODE
cp "$q/source-pins.json" "$q/actual-gate.json" "$out/"
for arm in stock candidate;do
 read -r artifact run head sha < <(node -e 'const p=require(process.argv[1])[process.argv[2]];console.log(p.artifactId,p.runId,p.artifactHead,p.zipSHA)' "$q/source-pins.json" "$arm")
 gh api "repos/$GITHUB_REPOSITORY/actions/artifacts/$artifact" >"$out/$arm-artifact.json"
 gh api "repos/$GITHUB_REPOSITORY/actions/runs/$run" >"$out/$arm-runtime-run.json"
 node --input-type=module - "$out/$arm-artifact.json" "$out/$arm-runtime-run.json" "$artifact" "$run" "$head" "$sha" <<'NODE'
import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const [a,r]=process.argv.slice(2,4).map(p=>JSON.parse(readFileSync(p,'utf8')));
const [id,run,head,sha]=process.argv.slice(4);
assert.deepEqual([String(a.id),a.name,String(a.workflow_run.id),a.workflow_run.head_sha,a.expired,a.digest,r.head_sha,r.conclusion],[id,'lifelens-web-runtime',run,head,false,'sha256:'+sha,head,'success']);
NODE
 gh api "repos/$GITHUB_REPOSITORY/actions/artifacts/$artifact/zip" >"$out/$arm-runtime.zip"
 printf '%s  %s\n' "$sha" "$out/$arm-runtime.zip"|sha256sum --strict -c -
done
unset GITHUB_TOKEN GH_TOKEN ACTIONS_RUNTIME_TOKEN ACTIONS_RUNTIME_URL ACTIONS_RESULTS_URL
python3 - "$q/live-contact-fixture.zlib.base64" "$out/live-contact.bin" <<'PY'
import sys,base64,zlib,hashlib,pathlib
b=zlib.decompress(base64.b64decode(pathlib.Path(sys.argv[1]).read_text()))
assert len(b)==1145338 and hashlib.sha256(b).hexdigest()=='8e01ddb4f74931defcb1d44802948ad3bf37808ff4c7b2644cb4fd75eb443b2d'
pathlib.Path(sys.argv[2]).write_bytes(b)
PY
stage=normal_chromium_dependencies
python3 -m venv "$RUNNER_TEMP/a06-1418-py"
py="$RUNNER_TEMP/a06-1418-py/bin/python"
"$py" -m pip --disable-pip-version-check --no-input install --only-binary=:all: --no-deps --index-url https://pypi.org/simple playwright==1.62.0 pyee==13.0.1 greenlet==3.5.5 typing_extensions==4.16.0 >"$out/install.log" 2>&1
node --check "$q/a06-pages-overlay-serve.mjs"
"$py" "$q/a06-normal-browser-observe.py" --self-test >"$out/static-selftest.log"
stage=exact_pages_overlay
node "$q/a06-pages-overlay-serve.mjs" "$root/pages" "$q/source-pins.json" "$q/actual-gate.json" "$out/stock-runtime.zip" "$out/candidate-runtime.zip" "$out" >"$out/server.log" 2>&1 &
server=$!;for _ in $(seq 1 40);do kill -0 "$server";if [[ "$(grep -c '^READY' "$out/server.log"||true)" == 2 ]];then break;fi;sleep 1;done
test "$(grep -c '^READY' "$out/server.log")" = 2
stage=actual_normal_mobile_browser
timeout --kill-after=10 300 "$py" "$q/a06-normal-browser-observe.py" "$(command -v google-chrome)" http://127.0.0.1:4194/lifelens-ue http://127.0.0.1:4195/lifelens-ue "$out/build-pins.json" "$q/actual-gate.json" "$out/pages-headers.json" "$out/live-contact.bin" "$out/browser" e8ed2ff16df642d608dc5c1a61f7c50e3144432c ca83d04227c7daf85a1ae65cf147bd80aa42a30c >"$out/browser.log" 2>&1
stage=normal_browser_complete
