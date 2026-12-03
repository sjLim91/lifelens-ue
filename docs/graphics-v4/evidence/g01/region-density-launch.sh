#!/usr/bin/env bash
# 저장소 밖 작업 폴더에서 실행합니다. repo/에는 임시 체크아웃만 두세요.
set -euo pipefail
printf '<!doctype html><meta charset=utf-8><title>Local gesture setup</title>' > repo/web/public/gesture-setup.html
(cd repo/web; exec node_modules/.bin/vite --host 127.0.0.1 --port 8905 --strictPort) >vite-region-density-local.log 2>&1 &
site=$!
trap 'kill "$site" 2>/dev/null || true' EXIT
sleep 2
PRODUCT_COMMIT=$(git -C repo rev-parse HEAD) node region-density-browser.mjs
