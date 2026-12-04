#!/usr/bin/env bash
set -euo pipefail
base="$1"
mkdir -p creator-download
curl -fsSL --retry 2 --max-time 75 'https://opengameart.org/sites/default/files/universal_animation_librarystandard.zip' -o creator-download/ual1.zip
curl -fsSL --retry 2 --max-time 75 'https://opengameart.org/sites/default/files/universal_animation_library_2standard.zip' -o creator-download/ual2.zip
unzip -p creator-download/ual1.zip '*/AnimationLibrary_Godot_Standard.glb' > "$base/ual1.glb"
unzip -p creator-download/ual2.zip '*/UAL2_Standard.glb' > "$base/ual2.glb"
test "$(sha256sum "$base/ual1.glb" | cut -d' ' -f1)" = 1b7bf67866360665426bb99e4c71bd619f19b408453c24e30f0c3071601eee5c
test "$(sha256sum "$base/ual2.glb" | cut -d' ' -f1)" = 0815dd05531cae9bc313fc9c0ba81330bc72f8e19ec45f73738e74ddc5796a43
for n in 1 2; do unzip -p "creator-download/ual$n.zip" '*/License.txt' | grep -iq 'CC0'; done
sha256sum "$base/ual1.glb" "$base/ual2.glb" | tee results/animation-creator-hashes.txt
# An explicit loader error is evidence; never silently use a mirror during this audit.
python3 - <<'PY'
from pathlib import Path
p=Path('repo/web/src/render/resident-world-layer.ts')
s=p.read_text()
a="      return this.loader.loadAsync(fallback);"
assert s.count(a)==1
p.write_text(s.replace(a,"      if(file==='ual1.glb'||file==='ual2.glb')throw Error('Pinned creator animation failed: '+file);\n"+a))
PY
