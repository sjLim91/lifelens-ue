#!/usr/bin/env bash
set -euo pipefail
# 작업 폴더는 앞선 g02-near-ground-reproduce.sh를 실행한 격리 폴더입니다.
test "$(git -C repo rev-parse HEAD)" = 2ef6a2c8ec74bfdfcb9ca170741d169fc62ecefc
test -s results/gesture-saves-local.json
(cd runtime && sha256sum -c SHA256SUMS.txt)
node g02-land-halo-fixture.mjs
python3 g02-water-guard-census.py
python3 g02-bank-proof-instrument.py
python3 g02-bank-material-experiment.py
run(){
 local driver=$1 site status=0
 (cd repo/web; exec node_modules/.bin/vite --host 127.0.0.1 --port 8924 --strictPort) >"${driver%.mjs}.log" 2>&1 & site=$!
 sleep 1
 PRODUCT_COMMIT=$(git -C repo rev-parse HEAD) node "$driver" || status=$?
 kill "$site" 2>/dev/null || true
 wait "$site" 2>/dev/null || true
 return "$status"
}
run g02-bank-proof-browser.mjs
run g02-bank-shift-proof-browser.mjs
python3 g02-bank-control-experiment.py
run g02-bank-control-proof-browser.mjs
