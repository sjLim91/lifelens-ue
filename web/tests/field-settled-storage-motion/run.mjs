import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { build } from 'esbuild';

const require = createRequire(import.meta.url);
async function bundled(entry) {
  const bundle = await build({entryPoints:[entry],bundle:true,write:false,
    format:'cjs',platform:'node',packages:'external'});
  const module={exports:{}};
  new Function('require','module','exports',bundle.outputFiles[0].text)(require,module,module.exports);
  return module.exports;
}
const {fieldResidentAction}=await bundled('src/render/field-resident-actions.ts');
const {FieldResidentMotion}=await bundled('src/render/field-resident-presentation.ts');

// Observed on public WASM #1440, seed 874213954 and founder seed
// 5901341880753099292: Store m3507 (stock 0 -> 1) and Retrieve m3801
// (stock 3 -> 2), storage 1. Core kept each completed receipt as Interacting.
for (const [id,intent,minute,pendingToken] of [['4','Store',3507,'145'],['2','Retrieve',3801,'150']]) {
  const presentation=Object.freeze({active:true,kind:'Civilization',phase:'Interacting',
    civilizationIntent:intent,civilizationMaterial:'PlantFood',civilizationQuantity:1,
    civilizationStorage:'1',hasTargetGrid:true,targetGridX:1153,targetGridY:572,
    issuedMinute:minute-1,contextActionToken:'0',durationTicks:0});
  const resident=Object.freeze({id,alive:true,hasPosition:true,gridX:1152,gridY:571,
    lifeStage:'Adult',presentation});
  assert.equal(fieldResidentAction(resident,1152,571).pose,'idle');
  assert.equal(new FieldResidentMotion().frame(
    resident,1152,571,1200,undefined,undefined,undefined,undefined,minute,
  ).pose,'idle');
  assert.equal(resident.presentation,presentation);

  // Nonzero tokens were observed naturally on approach. Contact and
  // omitted-token cases exercise the existing presentation contract only.
  const pending={...presentation,contextActionToken:pendingToken,durationTicks:3};
  assert.equal(fieldResidentAction({...resident,presentation:pending},1152,571).pose,'work');
  assert.equal(fieldResidentAction({...resident,presentation:{...pending,phase:'Moving'}},1152,571).pose,'idle');
  const {contextActionToken,...legacy}=pending;
  assert.equal(fieldResidentAction({...resident,presentation:legacy},1152,571).pose,'work');
}
console.log('PASS G06 does not repeat finished storage work; live contact and legacy readings remain unchanged');
