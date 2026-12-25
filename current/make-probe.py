from pathlib import Path
from subprocess import run
import json
p=Path(__file__).resolve().parent;root=p.parent
for lane in ['stock','candidate']:
 s=root/lane/'web/src/render'
 entry=p/(lane+'.ts')
 entry.write_text('import {FieldResidentMotion,drawFieldResident} from '+json.dumps(str(s/'field-resident-presentation.ts'))+';\nimport {FieldSpriteAtlas} from '+json.dumps(str(s/'field-asset-atlas.ts'))+';\n'+(p/'probe.mjs').read_text())
 run([str(root/'candidate/web/node_modules/.bin/esbuild'),str(entry),'--bundle','--format=esm','--target=es2022','--outfile='+str(p/(lane+'.mjs'))],check=True)
