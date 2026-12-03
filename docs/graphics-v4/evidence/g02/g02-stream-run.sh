#!/usr/bin/env bash
set -euo pipefail
mkdir -p results pigment-halo-web
(cd runtime && sha256sum -c SHA256SUMS.txt)
ESBUILD=${ESBUILD:-repo/web/node_modules/.bin/esbuild}
node g02-shifted-fixture.mjs
"$ESBUILD" g02-shifted-probe.ts --bundle --platform=node --format=esm --outfile=g02-shifted-probe.mjs
node g02-shifted-probe.mjs
node g02-land-halo-fixture.mjs
cp results/g02-land-halo-fixture-local.json pigment-halo-web/fixture.json
printf '<!doctype html><meta charset=utf-8><title>G02 terrain material</title><script src="./run.js"></script>' > pigment-halo-web/index.html
"$ESBUILD" g02-land-halo-probe.ts --bundle --platform=browser --format=iife --outfile=pigment-halo-web/run.js
python3 -m http.server 8911 --bind 127.0.0.1 --directory pigment-halo-web >pigment-halo-http.log 2>&1 &
site=$!
trap 'kill "$site" 2>/dev/null || true' EXIT
sleep 1
PRODUCT_COMMIT=$(git -C repo rev-parse HEAD) node g02-land-halo-browser.mjs
