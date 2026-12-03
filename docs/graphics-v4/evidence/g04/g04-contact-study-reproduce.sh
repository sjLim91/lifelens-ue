#!/usr/bin/env bash
set -euo pipefail
# 임시 폴더 안 repo/는 제품 기준 코드의 작업 복사본입니다.
test "$(git -C repo rev-parse HEAD)" = 232ceb6fe86a0f59390f838fc3bd7556f4965bb5
mkdir -p results repo/web/public/runtime
(cd runtime && sha256sum -c SHA256SUMS.txt)
cp runtime/{lifelens_core.js,lifelens_core.wasm,RUNTIME_COMMIT.txt,SHA256SUMS.txt} repo/web/public/runtime/
printf '<!doctype html><meta charset=utf-8><title>Local field test</title>' >repo/web/public/gesture-setup.html
python3 g04-contact-atlas-audit.py
node g02-directional-relief-fixture.mjs
python3 g04-contact-study-instrument.py
(cd repo/web; exec node_modules/.bin/vite --host 127.0.0.1 --port 8924 --strictPort) >g04-contact-study-vite.log 2>&1 & site=$!
trap 'kill "$site" 2>/dev/null || true' EXIT
sleep 1
PRODUCT_COMMIT=$(git -C repo rev-parse HEAD) node g04-contact-study-browser.mjs
