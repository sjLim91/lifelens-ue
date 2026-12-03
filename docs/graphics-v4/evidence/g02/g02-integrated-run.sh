#!/usr/bin/env bash
set -euo pipefail
mkdir -p results g02-integrated-web
(cd runtime && sha256sum -c SHA256SUMS.txt)
node g02-land-halo-fixture.mjs
ESBUILD=${ESBUILD:-repo/web/node_modules/.bin/esbuild}
cp results/g02-land-halo-fixture-local.json g02-integrated-web/fixture.json
printf '<!doctype html><meta charset=utf-8><title>G02 integrated terrain</title><script src="./run.js"></script>' >g02-integrated-web/index.html
"$ESBUILD" g02-integrated-probe.ts --bundle --platform=browser --format=iife --outfile=g02-integrated-web/run.js
python3 -m http.server 8912 --bind 127.0.0.1 --directory g02-integrated-web >g02-integrated-http.log 2>&1 &
site=$!
trap 'kill "$site" 2>/dev/null || true' EXIT
sleep 1
PRODUCT_COMMIT=$(git -C repo rev-parse HEAD) node g02-integrated-browser.mjs
kill "$site" 2>/dev/null || true
mkdir -p g02-frame-cache-web
cp g02-integrated-web/{fixture.json,index.html} g02-frame-cache-web/
"$ESBUILD" g02-frame-cache-probe.ts --bundle --platform=browser --format=iife --outfile=g02-frame-cache-web/run.js
python3 -m http.server 8913 --bind 127.0.0.1 --directory g02-frame-cache-web >g02-frame-cache-http.log 2>&1 &
site=$!
sleep 1
PRODUCT_COMMIT=$(git -C repo rev-parse HEAD) node g02-frame-cache-browser.mjs
