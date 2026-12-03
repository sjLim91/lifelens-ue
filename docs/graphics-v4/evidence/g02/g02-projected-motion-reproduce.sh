#!/usr/bin/env bash
set -euo pipefail
# g02-projected-ridge-reproduce.sh로 재현한 기존 기준 웹 작업 폴더에서 실행합니다.
test "$(git -C repo rev-parse HEAD)" = 1a4484c5103859a6afe29cdc1394dd0f0d3f041d
test -s results/g02-directional-relief-saves-local.json
test -f repo/web/public/gesture-setup.html
(cd runtime && sha256sum -c SHA256SUMS.txt)
run(){
 local driver=$1 site status=0
 (cd repo/web; exec node_modules/.bin/vite --host 127.0.0.1 --port 8924 --strictPort) >"${driver%.mjs}.log" 2>&1 & site=$!
 sleep 1
 PRODUCT_COMMIT=$(git -C repo rev-parse HEAD) node "$driver" || status=$?
 kill "$site" 2>/dev/null || true
 wait "$site" 2>/dev/null || true
 return "$status"
}
python3 g02-projected-ridge-live-probe.py
run g02-projected-ridge-live-browser.mjs
python3 g02-projected-error-budget.py
run g02-projected-lod-live-browser.mjs
run g02-projected-lod-safety-browser.mjs
python3 g02-projected-motion-summary.py
