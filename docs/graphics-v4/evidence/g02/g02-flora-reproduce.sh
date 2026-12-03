#!/usr/bin/env bash
set -euo pipefail
mkdir -p results repo/web/public/runtime
(cd runtime && sha256sum -c SHA256SUMS.txt)
cp runtime/{lifelens_core.wasm,lifelens_core.js,SHA256SUMS.txt,RUNTIME_COMMIT.txt} repo/web/public/runtime/
cp g02-live-preview-source.ts repo/web/src/render/field-g02-preview.ts
git -C repo apply ../g02-live-preview.patch
python3 g02-live-verify-instrument.py
(cd repo && patch -p1 < ../g02-live-cache-addition.patch && patch -p1 < ../g02-live-worker-addition.patch && patch -p1 < ../g02-native-comparison.patch)
cp field-g02-worker-queue.ts field-g02-raster.worker.ts repo/web/src/render/
(cd repo && patch -p1 < ../g02-flora-descriptor-cache.patch)
python3 g02-flora-instrument.py
node trusted-zoom-fixture.mjs
printf '<!doctype html><meta charset=utf-8><title>Local field test</title>' > repo/web/public/gesture-setup.html
run(){
 local port=$1 driver=$2 site result=0
 (cd repo/web; exec node_modules/.bin/vite --host 127.0.0.1 --port "$port" --strictPort) >"g02-flora-${port}.log" 2>&1 & site=$!
 sleep 1
 PRODUCT_COMMIT=$(git -C repo rev-parse HEAD) node "$driver" || result=$?
 kill "$site" 2>/dev/null || true
 return "$result"
}
run 8922 g02-flora-interactive-browser.mjs
run 8923 g02-flora-reverse-browser.mjs
