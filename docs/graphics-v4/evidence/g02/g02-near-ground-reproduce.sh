#!/usr/bin/env bash
set -euo pipefail
# Prepare the Git checkout, public WASM, synthetic seed-generated saves
# and exact-pose hook using g02-combined-reproduce.sh first. Run from its directory.
test -f repo/web/public/gesture-setup.html
test "$(git -C repo rev-parse HEAD)" = 2ef6a2c8ec74bfdfcb9ca170741d169fc62ecefc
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
python3 g02-worker-coalesce-experiment.py
run g02-worker-coalesce-browser.mjs
python3 g02-ground-detail-experiment.py
run g02-dry-substrate-browser.mjs
python3 g02-ground-grain-experiment.py
run g02-dry-grain-browser.mjs
python3 g02-ground-resolution-experiment.py
run g02-highland-detail-browser.mjs
