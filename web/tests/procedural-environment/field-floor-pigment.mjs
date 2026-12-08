import assert from 'node:assert/strict';
import { source } from './compile.mjs';
const { fieldNaturalFloorColor }=await source('render/field-natural-art.ts');

const base={waterKind:'None',elevation01:.55,grassCoverage01:.71,
  forestCoverage01:.2,rockCoverage01:.2,wetlandCoverage01:.2};
const distance=(a,b)=>Math.max(...[1,3,5].map(i=>Math.abs(
  Number.parseInt(a.slice(i,i+2),16)-Number.parseInt(b.slice(i,i+2),16))));
for(const [key,cutoff] of [
  ['forestCoverage01',.60],['rockCoverage01',.65],['wetlandCoverage01',.54],
]){
  const colorAt=(coverage)=>fieldNaturalFloorColor({...base,[key]:coverage});
  assert(distance(colorAt(cutoff-.0001),colorAt(cutoff+.0001))<=1,
    key+' must not have a visible pigment step at the old threshold');
  assert(distance(colorAt(cutoff-.04),colorAt(cutoff+.04))>=5,
    key+' should still have a recognizable material transition');
  for(let i=-5;i<5;i++)assert(distance(colorAt(cutoff+i*.01),colorAt(cutoff+(i+1)*.01))<=4,
    key+' should distribute the transition across adjacent coverages');
}
for(const [sample,color] of [
  [base,'#6e9059'],
  [{...base,forestCoverage01:.9},'#577c4c'],
  [{...base,rockCoverage01:.87},'#798465'],
  [{...base,wetlandCoverage01:.82},'#608967'],
  [{...base,waterKind:'Spring',forestCoverage01:.6001},'#5b7e4d'],
  [{...base,waterKind:'Ocean'},'#508c9a'],
  [{...base,waterKind:'Coast'},'#b9b58b'],
  [{...base,forestCoverage01:.92,rockCoverage01:.93,wetlandCoverage01:.94},'#5c8768'],
])assert.equal(fieldNaturalFloorColor(sample),color,'preserve established dominant and coast colors');
const { fieldWorldGroundColor }=await source('render/field-terrain-compositor.ts');
const west={...base,x:0,y:0,forestCoverage01:.5999};
const east={...base,x:1,y:0,forestCoverage01:.6001};
const lookup=(x,y)=>y===0?(x===0?west:x===1?east:undefined):undefined;
for(let i=0;i<=20;i++){
  const v=i/20;
  const left=fieldWorldGroundColor('77',0,0,1,v,lookup,undefined,true);
  const right=fieldWorldGroundColor('77',1,0,0,v,lookup,undefined,true);
  assert(left.every((channel,index)=>Math.abs(channel-right[index])<1e-9),
    'keep projected ground palette continuous at an observed chunk edge');
}
console.log('PASS G02 continuous field materials and strong-surface controls');
