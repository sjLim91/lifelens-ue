#!/usr/bin/env bash
set -euo pipefail
qa="$GITHUB_WORKSPACE/Tools/b07_qa"
dir=$(mktemp -d "$RUNNER_TEMP/b07-soak.XXXXXX")
trap 'rm -rf "$dir"' EXIT
cd "$dir"
mkdir -p runtime source
BASE=7b8b80a8f1d0524a563d3501027a3a91ce178a14
CAND=d526b03d618464fa5b48fce7caadb3a4de8fb73a
PAGES=244dfe0409f9b5fb8d1f2d6bfb1a5b521d9cb48a
git -C source init -q
git -C source fetch --no-tags --depth=1 https://github.com/sjLim91/lifelens-ue.git "$BASE" "$CAND"
git -C source diff --name-only "$BASE" "$CAND"
for artifact in lifelens_core.js lifelens_core.wasm; do
 curl -fsSL --retry 3 --max-time 45    "https://raw.githubusercontent.com/sjLim91/lifelens-ue/$PAGES/runtime/$artifact" -o "runtime/$artifact"
done
sha256sum -c <<'HASHES'
d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642  runtime/lifelens_core.js
1445c262ad99e04776ae5020e0f55ab86022eee83547298307b851c28ba42e3c  runtime/lifelens_core.wasm
HASHES
cp "$qa/boundaries.json" "$qa/recover.mjs" "$qa/compare.mjs" .
node recover.mjs
node --input-type=commonjs <<'JS'
const assert=require('node:assert/strict'), fs=require('node:fs'), crypto=require('node:crypto');
for(const [m,expected] of [[10079,'6f365c9cce6227c87c80d397c6461d0e08e12cc5dcb8316e920d207807f10069'],[10080,'516479fae9762a118131831a301afe7397b0153948a9c27365e2036073a1c944']]){
 const s=JSON.parse(fs.readFileSync('snap-'+m+'.json'));
 assert.equal(s.minute,m); assert.equal(s.canonicalRoundtrip,true);
 assert.equal(crypto.createHash('sha256').update(Buffer.from(s.snapshotBase64,'base64')).digest('hex'),expected);
}
JS
for arm in baseline candidate; do
  if [ "$arm" = baseline ]; then sha="$BASE"; else sha="$CAND"; fi
  mkdir "$arm-source"
  git -C source archive "$sha" | tar -xf - -C "$arm-source"
  (
    cd "$arm-source"
    python3 "$qa/camera.py"
    mkdir -p web/public/runtime
    cp ../runtime/lifelens_core.{wasm,js} web/public/runtime/
    cd web
    bash scripts/install-ci-dependencies.sh
    npm run build -- --outDir "$dir/$arm-review"
  )
done
export B07_CHROMIUM="$(command -v google-chrome || command -v google-chrome-stable || command -v chromium)"
"$B07_CHROMIUM" --version
node --version
timeout 1400s node compare.mjs 605 both
node --input-type=commonjs <<'JS'
const fs=require('node:fs'),assert=require('node:assert/strict');
const rows=['baseline','candidate'].map(arm=>JSON.parse(fs.readFileSync(arm+'-raw.json','utf8')).summary);
for (const row of rows) {
 assert(row.durationMs >= 600000);
 assert(row.manualDrawCount >= 6500);
 assert.deepEqual(row.errors,[]);
 assert.equal(row.focused.time,'8일차 · 00:00');
 assert.equal(row.finished,row.focused.time);
 assert.equal(row.metrics.width,412);assert.equal(row.metrics.height,915);
 assert(row.frameCount>=18000 && row.frameP95<=50);
}
assert.equal(rows[0].badgeDrawCount,0);
assert(rows[1].badgeDrawCount>=6500);
console.log('B07_MATCHED_MEASUREMENTS '+JSON.stringify(rows));
JS

