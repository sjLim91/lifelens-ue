#!/usr/bin/env bash
set -euo pipefail
# 실제 높이 및 모바일 조작 재현에서 만든 임시 폴더를 사용합니다.
test "$(git -C repo rev-parse HEAD)" = 1a4484c5103859a6afe29cdc1394dd0f0d3f041d
test -s results/g02-directional-relief-saves-local.json
(cd runtime && sha256sum -c SHA256SUMS.txt)
run(){
 local script=$1 site rc=0
 (cd repo/web;exec node_modules/.bin/vite --host 127.0.0.1 --port 8924 --strictPort) >"${script%.mjs}.log" 2>&1 & site=$!
 sleep 1
 PRODUCT_COMMIT=$(git -C repo rev-parse HEAD) node "$script" || rc=$?
 kill "$site" 2>/dev/null||true
 wait "$site" 2>/dev/null||true
 return "$rc"
}
run g02-projected-bitmap-safety-browser.mjs
run g02-projected-bitmap-live-browser.mjs
