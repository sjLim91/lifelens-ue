#!/usr/bin/env bash
set -euo pipefail
# 준비된 임시 폴더의 repo/ 는 71b5644805b54025efd5579bb41adbac2523eebb,
# runtime/ 는 공개 WASM과 체크섬, repo/web/node_modules 는 테스트 의존성입니다.
# 실행할 파일은 docs/graphics-v4/evidence/g01 및 g02에서 이 폴더에 복사합니다.
test "$(git -C repo rev-parse HEAD)" = 71b5644805b54025efd5579bb41adbac2523eebb
mkdir -p results repo/web/public/runtime
(cd runtime && sha256sum -c SHA256SUMS.txt)
cp runtime/{lifelens_core.wasm,lifelens_core.js,SHA256SUMS.txt,RUNTIME_COMMIT.txt} repo/web/public/runtime/
cp g02-live-preview-source.ts repo/web/src/render/field-g02-preview.ts
git -C repo apply ../g02-live-preview.patch
python3 g02-live-verify-instrument.py
(cd repo && patch -p1 < ../g02-live-cache-addition.patch && patch -p1 < ../g02-live-worker-addition.patch && patch -p1 < ../g02-native-comparison.patch)
cp field-g02-worker-queue.ts field-g02-raster.worker.ts repo/web/src/render/
# 예전 15초 계측에만 쓰던 식생 설명자 블록은 이 검사에서 사용하지 않습니다.
python3 - <<'PY'
from pathlib import Path
s=Path('g02-flora-descriptor-cache.patch').read_text()
a=s.index('@@ -330,6 +338,10 @@')
b=s.index('\n@@ ',a+4)
Path('g02-relief-flora-local.patch').write_text(s[:a]+s[b+1:])
PY
(cd repo && patch -p1 < ../g02-relief-flora-local.patch)
python3 g02-flora-instrument.py
python3 g02-proof-exact-pose.py
python3 g02-worker-coalesce-experiment.py
python3 g02-ground-detail-experiment.py
python3 g02-ground-grain-experiment.py
python3 g02-ground-resolution-experiment.py
python3 g02-bank-proof-instrument.py
python3 g02-bank-material-experiment.py
printf '<!doctype html><meta charset=utf-8><title>Local field test</title>' >repo/web/public/gesture-setup.html
node g02-directional-relief-fixture.mjs
python3 g02-directional-relief-experiment.py
python3 g02-directional-relief-timing.py
run(){
 local driver=$1 site status=0
 (cd repo/web; exec node_modules/.bin/vite --host 127.0.0.1 --port 8924 --strictPort) >"${driver%.mjs}.log" 2>&1 & site=$!
 sleep 1
 PRODUCT_COMMIT=$(git -C repo rev-parse HEAD) node "$driver" || status=$?
 kill "$site" 2>/dev/null || true
 wait "$site" 2>/dev/null || true
 return "$status"
}
run g02-directional-relief-browser.mjs
python3 g02-oblique-projection-experiment.py
run g02-oblique-projection-browser.mjs
python3 g02-slope-rock-experiment.py
run g02-slope-rock-browser.mjs
