#!/usr/bin/env bash
set -euo pipefail
# 작업 폴더에 별도 체크아웃 baseline/, candidate/, 확인된 runtime/을 준비합니다.
src="$(cd "$(dirname "$0")" && pwd)"
evidence="$(pwd)/baseline/docs/graphics-v4/evidence"
sha=d83359f75721c5a615d2e9fd416f00bcf06ca273
test -n "${CHROME_BIN:?Chromium 실행 경로를 CHROME_BIN에 지정하세요.}"
test -x "$CHROME_BIN"
mkdir -p results
(cd runtime; test "$(cat RUNTIME_COMMIT.txt)" = bd272a4021204c6e47f418e84a9fd26f5c252342; sed 's#Clients/Web/generated/##g' SHA256SUMS.txt | sha256sum -c -)
node "$evidence/g02/g02-directional-relief-fixture.mjs"
for checkout in baseline candidate; do
  test "$(git -C "$checkout" rev-parse HEAD)" = "$sha"
  test -z "$(git -C "$checkout" status --porcelain --untracked-files=no)"
  (
    cd "$checkout"
    touch .g02-test-copy
    if [[ "$checkout" == candidate ]]; then git apply "$src/g02-vertex-lattice.patch"; fi
    mkdir -p web/public/runtime
    cp ../runtime/{lifelens_core.js,lifelens_core.wasm,SHA256SUMS.txt,RUNTIME_COMMIT.txt} web/public/runtime/
    G02_EVIDENCE_ROOT="$evidence" python3 "$evidence/g02/g02-review-source-test-probe.py"
    sed -e 's|repo/web/src|web/src|g' -e "s|k='      workerStats:()=>|k='      workerInfo:()=>|" "$evidence/g02/g02-projected-ridge-live-probe.py" | python3
    python3 - <<'PY'
from pathlib import Path
p=Path('web/src/observer-engine.ts')
s=p.read_text()
needle="      workerInfo:()=>"
assert s.count(needle)==1
p.write_text(s.replace(needle, "      previewTiming:()=> (fieldRenderer as any)?.terrainPainter.previewStats?.()??null,\n"+needle))
PY
    cd web
    npm install --ignore-scripts --no-audit --no-fund
    npm run generate:core-contract
  )
done
(cd baseline/web; exec node_modules/.bin/vite --host 127.0.0.1 --port 8924 --strictPort) >baseline-vite.log 2>&1 & a=$!
(cd candidate/web; exec node_modules/.bin/vite --host 127.0.0.1 --port 8925 --strictPort) >candidate-vite.log 2>&1 & b=$!
trap 'kill "$a" "$b" 2>/dev/null || true' EXIT
for port in 8924 8925; do
  curl --retry 15 --retry-connrefused --retry-delay 1 -fsS "http://127.0.0.1:$port/gesture-setup.html" > /dev/null
done
export PRODUCT_COMMIT="$sha"
node "$src/g02-vertex-parity.mjs"
node "$src/g02-vertex-motion.mjs"
python3 "$src/g02-vertex-summarize.py" > results/g02-vertex-summary.json
