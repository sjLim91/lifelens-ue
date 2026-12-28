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
const {residentActionCue}=load(fileURLToPath(new URL('../../src/render/resident-action-context.ts',import.meta.url)));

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
const before=JSON.stringify([completed,active]);
const cue=(record,changes={},moving=false)=>residentActionCue({...record,presentation:{...record.presentation,...changes}},[],moving);
const {residentStatusText}=load(fileURLToPath(new URL('../../src/ui/resident-status.ts',import.meta.url)));
const status=(record,changes={},label='Gather')=>residentStatusText({...record,activityLabel:label,presentation:{...record.presentation,...changes}},[]);
for(const label of ['Idle','Gather']){
  assert.equal(status(completed,{},label),'식물성 먹거리 채집 완료');
  assert.equal(status(completed,{civilizationMaterial:'Water',civilizationQuantity:2},label),'물 채집 완료');
}
for(const changes of [{civilizationResourceNode:'0'},{civilizationMaterial:'Unknown'},{civilizationQuantity:0},
  {durationTicks:1},{issuedMinute:-1},{phase:'Moving'}])assert.equal(status(completed,changes),'채집 결과 미확인');
assert.equal(status(active),'물 채집 중');
assert.equal(status(completed,{contextActionToken:undefined}),'식물성 먹거리 채집 중');
assert.equal(cue(completed),null,'a result-only gather must not paint a current action label');
assert.equal(cue(completed,{},true),null,'visual interpolation may not convert a result into travel');
assert.deepEqual(cue(active),{text:'물 채집 중',phase:'Interacting'});
assert.deepEqual(cue(active,{},true),{text:'물 있는 곳으로 이동 중',phase:'Moving'});
assert.deepEqual(cue(completed,{contextActionToken:undefined}),{text:'식물성 먹거리 채집 중',phase:'Interacting'});
assert.deepEqual(cue(completed,{civilizationIntent:'Explore'}),{text:'식물성 먹거리 탐색 중',phase:'Interacting'});
assert.equal(cue(active,{active:false}),null);
assert.equal(JSON.stringify([completed,active]),before);
console.log('PASS completed observe-only Gather leaves no live cue; genuine pending and legacy cues are preserved');
