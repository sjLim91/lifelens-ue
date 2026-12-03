#!/usr/bin/env bash
# Use only a disposable repo/ checkout.
set -euo pipefail
mkdir -p results repo/web/public/runtime
(cd runtime && sha256sum -c SHA256SUMS.txt)
cp runtime/{lifelens_core.wasm,lifelens_core.js,SHA256SUMS.txt,RUNTIME_COMMIT.txt} repo/web/public/runtime/
cp g02-live-preview-source.ts repo/web/src/render/field-g02-preview.ts
git -C repo apply ../g02-live-preview.patch
python3 g02-live-verify-instrument.py
(cd repo && patch -p1 < ../g02-live-cache-addition.patch)
(cd repo && patch -p1 < ../g02-live-worker-addition.patch)
cp field-g02-worker-queue.ts field-g02-raster.worker.ts repo/web/src/render/
node trusted-zoom-fixture.mjs
printf '<!doctype html><meta charset=utf-8><title>Local field test</title>' > repo/web/public/gesture-setup.html
(cd repo/web; exec node_modules/.bin/vite --host 127.0.0.1 --port 8917 --strictPort) >g02-worker-vite.log 2>&1 & site=$!
trap 'kill "$site" 2>/dev/null || true' EXIT
sleep 1
PRODUCT_COMMIT=$(git -C repo rev-parse HEAD) node g02-worker-browser.mjs
PRODUCT_COMMIT=$(git -C repo rev-parse HEAD) G02_TRANSFER=bitmap node g02-worker-browser.mjs
PRODUCT_COMMIT=$(git -C repo rev-parse HEAD) G02_TRANSFER=quiet node g02-worker-browser.mjs
PRODUCT_COMMIT=$(git -C repo rev-parse HEAD) node g02-worker-cold-browser.mjs
