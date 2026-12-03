#!/usr/bin/env bash
set -euo pipefail
# Start in the temporary directory already prepared by g02-flora-reproduce.sh.
# It contains repo/web/node_modules, a verified runtime, CDP drivers and fixture saves.
test -s results/gesture-saves-local.json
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
run g02-combined-interactive-browser.mjs
run g02-combined-long-browser.mjs
run g02-combined-proof-browser.mjs
python3 g02-proof-exact-pose.py
run g02-combined-proof-exact-browser.mjs
python3 g02-combined-montage.py
python3 g02-combined-metrics.py results/g02-worker-combined-interactive-local.json > g02-combined-short-metrics.json
python3 g02-combined-metrics.py results/g02-worker-combined-long-local.json > g02-combined-long-metrics.json
