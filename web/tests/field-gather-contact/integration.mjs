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
const {fieldResidentAction}=load(fileURLToPath(new URL('../../src/render/field-resident-actions.ts',import.meta.url)));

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
const sourceBefore=JSON.stringify([completed,active]);
const view=resident=>fieldResidentAction(resident,resident.gridX,resident.gridY);
assert.deepEqual(view(completed),{pose:'idle',tool:null},'a completed read-model record is not a new reach');
const inContact=view(active);
assert.equal(inContact.pose,'gather');
assert.equal(inContact.tool?.id,'17246528720808737391');
assert.equal(inContact.tool?.parts[0].material,'Clay');
assert.equal(fieldResidentAction(active,active.gridX+10,active.gridY).pose,'idle');
const moving={...active,presentation:{...active.presentation,phase:'Moving'}};
assert.equal(view(moving).pose,'idle');
const legacy={...completed,presentation:{...completed.presentation,contextActionToken:undefined}};
assert.equal(view(legacy).pose,'gather');
assert.equal(view(legacy).tool,null);
assert.equal(JSON.stringify([completed,active]),sourceBefore);
console.log('PASS completed gather does not replay a contact; real pending Clay vessel and legacy fallback preserved');
