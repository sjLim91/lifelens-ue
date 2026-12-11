import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
const require=createRequire(import.meta.url);
const compiled=await build({entryPoints:['src/ui/settlement-detail.tsx'],bundle:true,write:false,
  format:'cjs',platform:'node',packages:'external',jsx:'automatic'});
const module={exports:{}};
new Function('require','module','exports',compiled.outputFiles[0].text)(require,module,module.exports);
const {SettlementDetail}=module.exports;
const {createElement}=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
const row=(inventory,totalUnits=8)=>{
  const civilization={available:true,settlements:[{id:'2',gridX:9,gridY:11,residentCount:4,
    facilityCount:1,operationalFacilityCount:1,plannedFacilityCount:0,storageSiteCount:1,active:true,established:true}],
    facilities:[{id:'1',state:'Operational',linkedStorage:'1'}],storages:[{id:'1',inventory,totalUnits}]};
  return renderToStaticMarkup(createElement(SettlementDetail,{snapshot:{selectedSettlementId:'2',civilization,observations:[]}}));
};
const raw=(material,quantity,quality=.5)=>({item:'RawMaterial',material,quantity,quality});
const natural=[raw('Water',1),raw('PlantFood',4,.455),raw('PlantFood',1,.415),raw('PlantFood',1,.37),
  {item:'SimpleContainer',material:'Clay',quantity:1,quality:.786219}];
const text=row(natural);
assert.match(text,/총 8개/);
assert.match(text,/단순 용기 \(점토\) <b>1개<\/b>/);
assert.match(text,/물 <b>1개<\/b>/);
assert.match(text,/식물성 먹거리 <b>6개<\/b>/);
assert.equal((text.match(/식물성 먹거리/g)||[]).length,1);
const mixed=row([raw('Clay',2),{item:'SimpleContainer',material:'Clay',quantity:1},{material:'Clay',quantity:1}],4);
assert.match(mixed,/점토 <b>2개<\/b>/);
assert.match(mixed,/단순 용기 \(점토\) <b>1개<\/b>/);
assert.match(mixed,/미확인 물품 \(점토\) <b>1개<\/b>/);
const empty=row([],0);
assert.match(empty,/총 0개/);assert.doesNotMatch(empty,/<b>\d+개<\/b>/);
assert.doesNotMatch(row([raw('Water',NaN),raw('PlantFood',-1)],0),/<b>\d+개<\/b>/);
console.log('PASS settlement stock distinguishes actual typed items and aggregate display by item plus material');
