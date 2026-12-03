#!/usr/bin/env bash
# 진단용 작업 폴더 바로 안의 repo/는 임시 체크아웃입니다.
set -euo pipefail
mkdir -p triangle-web results
cp scene-readonly-adapter.ts repo/web/src/render/g01-scene-draft-local.ts
cp triangle-view.mjs repo/web/src/render/g01-triangle-adapter-local.mjs
(cd runtime && sha256sum -c SHA256SUMS.txt)
node scene-core-fixture.mjs
cp results/g01-scene-fixture-local.json triangle-web/fixture.json
printf '<!doctype html><meta charset=utf-8><title>G01 terrain</title><script src="./run.js"></script>' > triangle-web/index.html
ESBUILD=${ESBUILD:-repo/web/node_modules/.bin/esbuild}
"$ESBUILD" scene-triangle-probe.ts --bundle --platform=browser --format=iife --outfile=triangle-web/run.js
python3 -m http.server 8907 --bind 127.0.0.1 --directory triangle-web >triangle-http.log 2>&1 &
site=$!
trap 'kill "$site" 2>/dev/null || true' EXIT
sleep 1
PRODUCT_COMMIT=$(git -C repo rev-parse HEAD) node scene-triangle-browser.mjs
# 첫 브라우저가 종료된 뒤 같은 읽기 전용 입력으로 정확한 공유 경계를 시험합니다.
kill "$site" 2>/dev/null || true
mkdir -p edge-web
cp triangle-web/{fixture.json,index.html} edge-web/
"$ESBUILD" scene-triangle-edge-probe.ts --bundle --platform=browser --format=iife --outfile=edge-web/run.js
python3 -m http.server 8908 --bind 127.0.0.1 --directory edge-web >edge-http.log 2>&1 &
site=$!
sleep 1
PRODUCT_COMMIT=$(git -C repo rev-parse HEAD) node scene-triangle-edge-browser.mjs
