from pathlib import Path
from subprocess import run
import json
p=Path(__file__).resolve().parent;root=p.parent;bin=root/'candidate/web/node_modules/.bin/esbuild'
mods={'paintFieldWorld':'render/field-observer-renderer','ResidentContinuity':'runtime/resident-continuity','FieldSpriteAtlas':'render/field-asset-atlas','drawFieldResident':'render/field-resident-presentation','fieldLifeStageScale':'render/field-resident-actions','fieldResidentAction':'render/field-resident-actions','FieldTerrainCompositor':'render/field-terrain-compositor','FieldResidentMotion':'render/field-resident-presentation','FieldWildlifeMotion':'render/field-wildlife-motion','fieldLightAndWeather':'render/field-weather-presentation'}
driver=(p/'driver.mjs').read_text()
for lane in ('stock','candidate'):
 src=root/lane/'web/src'
 imports='\n'.join('import {'+k+'} from '+json.dumps(str(src/(v+'.ts')))+';' for k,v in mods.items()); entry=p/(lane+'.ts');entry.write_text(imports+'\n'+driver.replace('ATMO',json.dumps(str(src/'render/field-weather-presentation.ts'))))
 run([str(bin),str(entry),'--bundle','--format=esm','--target=es2022','--define:process.env.NODE_ENV="production"','--outfile='+str(p/(lane+'.mjs'))],check=True)
