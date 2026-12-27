import esbuild from '../candidate/web/node_modules/esbuild/lib/main.js';
import path from 'node:path';
for(const root of ['stock','candidate']){
 const src=path.resolve(root+'/web/src');
 const gather=Object.entries({paintFieldWorld:'render/field-observer-renderer',FieldResidentMotion:'render/field-resident-presentation',FieldSpriteAtlas:'render/field-asset-atlas',FieldTerrainCompositor:'render/field-terrain-compositor',ResidentContinuity:'runtime/resident-continuity',WorldSession:'runtime/world-session',LifeLensCoreBridge:'runtime/core-bridge'}).map(([n,m])=>'export {'+n+'} from '+JSON.stringify(src+'/'+m+'.ts')+';').join('\n');
 await esbuild.build({stdin:{contents:gather,resolveDir:src},bundle:true,format:'esm',outfile:'check/'+root+'.mjs',define:{'import.meta.env.BASE_URL':'"/"','import.meta.env.DEV':'false','process.env.NODE_ENV':'"production"'}});
}