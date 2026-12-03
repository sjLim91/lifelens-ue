#!/usr/bin/env bash
# repo/는 운영본이 아닌 임시 체크아웃입니다.
set -euo pipefail
mkdir -p results g02-web
(cd runtime && sha256sum -c SHA256SUMS.txt)
node scene-core-fixture.mjs
ESBUILD=${ESBUILD:-repo/web/node_modules/.bin/esbuild}
"$ESBUILD" g02-height-error-probe.ts --bundle --platform=node --format=esm --outfile=g02-height-error-probe.mjs
node g02-height-error-probe.mjs
cp results/g01-scene-fixture-local.json g02-web/fixture.json
printf '<!doctype html><meta charset=utf-8><title>G02 terrain geometry</title><script src="./run.js"></script>' > g02-web/index.html
"$ESBUILD" g02-adaptive-browser-probe.ts --bundle --platform=browser --format=iife --outfile=g02-web/run.js
python3 -m http.server 8909 --bind 127.0.0.1 --directory g02-web >g02-http.log 2>&1 &
site=$!
trap 'kill "$site" 2>/dev/null || true' EXIT
sleep 1
PRODUCT_COMMIT=$(git -C repo rev-parse HEAD) node g02-adaptive-browser.mjs
