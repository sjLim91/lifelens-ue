from pathlib import Path
from subprocess import run
import json
p=Path(__file__).resolve().parent; root=p.parent
for lane in ('stock','candidate'):
 src=root/lane/'web/src'; entry=p/(lane+'.ts')
 imports='import * as T from '+json.dumps(str(root/'candidate/web/node_modules/three/build/three.module.js'))+';\nimport {WildlifeLayer} from '+json.dumps(str(src/'render/wildlife-layer.ts'))+';\n'
 entry.write_text(imports+(p/'measure.ts.txt').read_text())
 run([str(root/'candidate/web/node_modules/.bin/esbuild'),str(entry),'--bundle','--format=esm','--target=es2022','--define:process.env.NODE_ENV="production"','--outfile='+str(p/(lane+'.mjs'))],check=True)