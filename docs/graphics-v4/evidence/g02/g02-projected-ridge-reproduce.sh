#!/usr/bin/env bash
set -euo pipefail
# 임시 폴더 repo/에서 기준 main의 웹 소스를 사용합니다.
test "$(git -C repo rev-parse HEAD)" = 1a4484c5103859a6afe29cdc1394dd0f0d3f041d
E=repo/docs/graphics-v4/evidence
mkdir -p results repo/web/public/runtime
(cd runtime && sha256sum -c SHA256SUMS.txt)
cp runtime/{lifelens_core.js,lifelens_core.wasm,RUNTIME_COMMIT.txt,SHA256SUMS.txt} repo/web/public/runtime/
printf '<!doctype html><meta charset=utf-8><title>Local field test</title>' >repo/web/public/gesture-setup.html
node "$E/g02/g02-directional-relief-fixture.mjs"
python3 "$E/g04/g04-contact-study-instrument.py"
python3 g02-projected-ridge-probe.py
cp "$E/g02/g02-live-preview-source.ts" repo/web/src/render/field-g02-preview.ts
git -C repo apply docs/graphics-v4/evidence/g02/g02-live-preview.patch
run(){
 local driver=$1 site status=0
 (cd repo/web; exec node_modules/.bin/vite --host 127.0.0.1 --port 8924 --strictPort) >"${driver%.mjs}.log" 2>&1 & site=$!
 sleep 1
 PRODUCT_COMMIT=$(git -C repo rev-parse HEAD) node "$driver" || status=$?
 kill "$site" 2>/dev/null || true
 wait "$site" 2>/dev/null || true
 return "$status"
}
run g02-projected-ridge-pair-browser.mjs
git -C repo apply --include='web/src/render/**' docs/graphics-v4/evidence/g02/g02-live-cache-addition.patch
git -C repo apply --include='web/src/render/**' docs/graphics-v4/evidence/g02/g02-live-worker-addition.patch
cp "$E/g02"/field-g02-{worker-queue.ts,raster.worker.ts} repo/web/src/render/
python3 - <<'PY'
from pathlib import Path
import re
root=Path('repo/docs/graphics-v4/evidence/g02')
parts=re.split(r'(?m)(?=^@@ )',(root/'g02-flora-descriptor-cache.patch').read_text())
assert sum('__g02FloraItems' in a for a in parts)==1
Path('g02-ridge-flora.patch').write_text(''.join(a for a in parts if '__g02FloraItems' not in a))
p=Path('repo/web/src/observer-engine.ts')
s=p.read_text()
k='      mappedGround:()=>'
assert s.count(k)==1
t=(root/'g02-bank-proof-instrument.py').read_text().split('s=s.replace(key,"""',1)[1].split('"""+key)',1)[0]
p.write_text(s.replace(k,"      workerStats:()=> (fieldRenderer as any)?.terrainPainter.previewStats().worker,\n"+t+k))
PY
(cd repo && patch -p1 < ../g02-ridge-flora.patch)
python3 g02-visible-ground-anchors-patch.py
run g02-projected-ridge-worker-browser.mjs
