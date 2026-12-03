#!/usr/bin/env bash
# 증거 파일을 임시 repo/ 체크아웃 바로 바깥에 복사한 후 실행합니다.
set -euo pipefail
mkdir -p results scene-web
(cp scene-readonly-adapter.ts repo/web/src/render/g01-scene-draft-local.ts
 cp scene-canvas-lifecycle.ts repo/web/src/render/g01-scene-lifecycle-local.ts)
(cd runtime && sha256sum -c SHA256SUMS.txt)
node scene-core-fixture.mjs
ESBUILD=${ESBUILD:-repo/web/node_modules/.bin/esbuild}
"$ESBUILD" scene-invariant-probe.ts --bundle --platform=node --format=esm --outfile=scene-invariant-probe.mjs
node scene-invariant-probe.mjs
cp results/g01-scene-fixture-local.json scene-web/fixture.json
printf '<!doctype html><meta charset=utf-8><title>G01 local scene harness</title><script src="./run.js"></script>' > scene-web/index.html
"$ESBUILD" scene-lifecycle-probe.ts --bundle --platform=browser --format=iife --outfile=scene-web/run.js
python3 -m http.server 8906 --bind 127.0.0.1 --directory scene-web >scene-http.log 2>&1 &
site=$!
trap 'kill "$site" 2>/dev/null || true' EXIT
sleep 1
PRODUCT_COMMIT=$(git -C repo rev-parse HEAD) node scene-lifecycle-browser.mjs
