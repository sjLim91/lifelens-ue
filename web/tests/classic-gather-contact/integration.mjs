import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import ts from 'typescript';

const cache=new Map();
function load(file){
  if(cache.has(file))return cache.get(file);
  const module={exports:{}};
  cache.set(file,module.exports);
  const {outputText}=ts.transpileModule(readFileSync(file,'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
  });
  new Function('exports','module','require',outputText)(module.exports,module,spec=>{
    assert(spec.startsWith('.'),spec);
    return load(resolve(dirname(file),spec+'.ts'));
  });
  cache.set(file,module.exports);
  return module.exports;
}
const {ResidentProductionTargets}=load(fileURLToPath(new URL('../../src/render/resident-production-context.ts',import.meta.url)));
const {WORLD_GRID_CONTRACT}=load(fileURLToPath(new URL('../../src/runtime/lifelens-contract.ts',import.meta.url)));

// Unedited accepted WASM c297c1bf, seed 12345: previous result at m2319 and pending contact at m6601.
const completed={
  "id": "4",
  "alive": true,
  "hasPosition": true,
  "gridX": -770,
  "gridY": -568,
  "presentation": {
    "artifactTool": {
      "id": "17246528720808737391",
      "designId": "15171401966717868459",
      "creatorId": "4",
      "createdMinute": 1169,
      "durability": 0.787,
      "uses": 1,
      "repairs": 0,
      "cutting": 0,
      "digging": 0,
      "carrying": 2.25,
      "heating": 0,
      "parts": [
        {
          "material": "Clay",
          "shape": 3,
          "joint": 0,
          "size": 3
        }
      ]
    },
    "active": true,
    "kind": "Civilization",
    "phase": "Interacting",
    "civilizationIntent": "Gather",
    "civilizationMaterial": "PlantFood",
    "civilizationResourceNode": "5175694477217127641",
    "civilizationQuantity": 5,
    "hasTargetGrid": true,
    "targetGridX": -771,
    "targetGridY": -567,
    "contextActionToken": "0",
    "issuedMinute": 2318,
    "durationTicks": 0
  }
};
const active={
  "id": "4",
  "alive": true,
  "hasPosition": true,
  "gridX": -780,
  "gridY": -561,
  "presentation": {
    "artifactTool": {
      "id": "17246528720808737391",
      "designId": "15171401966717868459",
      "creatorId": "4",
      "createdMinute": 1169,
      "durability": 0.787,
      "uses": 4,
      "repairs": 0,
      "cutting": 0,
      "digging": 0,
      "carrying": 2.25,
      "heating": 0,
      "parts": [
        {
          "material": "Clay",
          "shape": 3,
          "joint": 0,
          "size": 3
        }
      ]
    },
    "active": true,
    "kind": "Civilization",
    "phase": "Interacting",
    "civilizationIntent": "Gather",
    "civilizationMaterial": "Water",
    "civilizationResourceNode": "5274666758294284622",
    "civilizationQuantity": 3,
    "hasTargetGrid": true,
    "targetGridX": -781,
    "targetGridY": -560,
    "contextActionToken": "284",
    "issuedMinute": 6600,
    "durationTicks": 5
  }
};
const targets=new ResidentProductionTargets();
const before=JSON.stringify([completed,active]);
const resource=record=>({id:record.presentation.civilizationResourceNode,material:record.presentation.civilizationMaterial,
  gridX:record.presentation.targetGridX,gridY:record.presentation.targetGridY,quantity:20});
const resources=[resource(completed),resource(active)];
targets.setSnapshot({available:true,resources});
const contact=(record,change={},dx=0)=> {
  const {worldUnitsPerChunk:size,gridCellsPerChunk:span}=WORLD_GRID_CONTRACT;
  const cx=Math.floor(record.gridX/span),cy=Math.floor(record.gridY/span);
  return targets.interacting({...record.presentation,...change},(record.gridX/span-cx-.5)*size+dx,
    (record.gridY/span-cy-.5)*size,cx,cy);
};
assert.equal(targets.resolve(completed.presentation)?.id,resources[0].id,'completed result still resolves its real site');
assert.equal(contact(completed),false,'zero-token completed gather cannot replay classic 3D hand contact');
assert.equal(contact(active),true,'real pending Water gather still contacts its exact site');
assert.equal(contact(completed,{contextActionToken:undefined}),true,'existing missing-token legacy presentation unchanged');
assert.equal(contact(active,{phase:'Moving'}),false);
assert.equal(contact(active,{},2),false);
assert.equal(contact(active,{civilizationResourceNode:'1'}),false);
assert.equal(contact(active,{civilizationMaterial:'Clay'}),false);
assert.equal(JSON.stringify([completed,active]),before);
console.log('PASS classic 3D completed gather suppresses active contact; pending resource, range and legacy controls preserved');
