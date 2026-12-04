#!/usr/bin/env bash
set -euo pipefail
base="$1"
mkdir -p owner-motion results/blender-user
curl -fsSL --retry 2 --max-time 75 'https://opengameart.org/sites/default/files/universal_animation_librarystandard.zip' -o owner-motion/u1.zip
curl -fsSL --retry 2 --max-time 75 'https://opengameart.org/sites/default/files/universal_animation_library_2standard.zip' -o owner-motion/u2.zip
unzip -p owner-motion/u1.zip '*/AL_Standard.fbx' > owner-motion/owner1.fbx
unzip -p owner-motion/u2.zip '*/UAL2_Standard.glb' > "$base/ual2.glb"
test "$(sha256sum owner-motion/owner1.fbx | cut -d' ' -f1)" = c836c5d47de2a414818f7644632ac43aa84475df6709f4514b9410d232800fd9
test "$(sha256sum "$base/ual2.glb" | cut -d' ' -f1)" = 0815dd05531cae9bc313fc9c0ba81330bc72f8e19ec45f73738e74ddc5796a43
for n in 1 2; do unzip -p "owner-motion/u$n.zip" '*/License.txt' | grep -iq CC0; done
XDG_CONFIG_HOME="$PWD/results/blender-user" blender -b -t 3 --python-exit-code 5 --python validation/validation/g04-creator-unreal/convert.py -- owner-motion/owner1.fbx "$base/ual1.glb" | tee results/author-export.txt
python3 - "$base/ual1.glb" <<'PY'
from pathlib import Path
import json,sys,struct
p=Path(sys.argv[1]);d=p.read_bytes()
o=json.loads(d[20:20+struct.unpack_from('<I',d,12)[0]])
a=next(x for x in o.get('animations',[]) if x['name']=='Idle_Loop')
nodes={o['nodes'][c['target']['node']]['name'] for c in a['channels']}
assert {'pelvis','Head','upperarm_l','upperarm_r','foot_l','foot_r'}<=nodes
assert len(o['animations'])>=43
print('G04_CREATOR_UE_BIND',len(o['animations']),len(nodes))
PY
sha256sum owner-motion/owner1.fbx "$base/ual1.glb" "$base/ual2.glb" | tee results/creator-unreal-hashes.txt
python3 - <<'PY'
from pathlib import Path
p=Path('repo/web/src/render/resident-world-layer.ts')
s=p.read_text();a="      return this.loader.loadAsync(fallback);"
assert s.count(a)==1
p.write_text(s.replace(a,"      if(file==='ual1.glb'||file==='ual2.glb')throw Error('Pinned creator animation failed: '+file);\n"+a))
PY
