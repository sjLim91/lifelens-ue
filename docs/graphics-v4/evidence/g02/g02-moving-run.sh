#!/usr/bin/env bash
set -euo pipefail
mkdir -p results g02-moving-web g02-fractional-web
(cd runtime && sha256sum -c SHA256SUMS.txt)
node g02-land-halo-fixture.mjs
cp g02-integrated-renderer.ts g02-moving-renderer.ts
patch g02-moving-renderer.ts < g02-raster-band.patch
ESBUILD=${ESBUILD:-repo/web/node_modules/.bin/esbuild}
run(){
 local folder=$1 transport=$2 script=$3 port=$4 server
 cp results/g02-land-halo-fixture-local.json "$folder/fixture.json"
 printf '<!doctype html><meta charset=utf-8><title>G02 terrain pan</title><script src="./run.js"></script>' >"$folder/index.html"
 "$ESBUILD" "$script" --bundle --platform=browser --format=iife --outfile="$folder/run.js"
 python3 -m http.server "$port" --bind 127.0.0.1 --directory "$folder" >"$folder/server.log" 2>&1 &
 server=$!
 sleep 1
 local result=0
 PRODUCT_COMMIT=$(git -C repo rev-parse HEAD) node "$transport" || result=$?
 kill "$server" 2>/dev/null || true
 return "$result"
}
run g02-moving-web g02-moving-browser.mjs g02-moving-probe.ts 8914
run g02-fractional-web g02-fractional-browser.mjs g02-fractional-probe.ts 8915
