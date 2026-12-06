import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
const read=name=>readFileSync(new URL('../../src/render/'+name+'.ts',import.meta.url),'utf8');
const pure=stripTypeScriptTypes(read('field-decoration-culling')).replace('export function','function');
const outside=new Function(pure+'\nreturn fieldDecorationOutsideView;')();
const sizes={cedar:[176,283,4.6*.57/.48],pine:[254,258,3.6*.57/.48],oak:[270,266,3.2*.57/.48],cliff:[255,251,(.38+.30)*3.8],rock:[239,200,.38+.30],bush:[204,191,.45+.22],flowers:[210,199,.21]};
const source=read('field-asset-atlas');
for(const [k,[w,h]] of Object.entries(sizes))assert(source.match(new RegExp(k+':\\[\\d+,\\d+,'+w+','+h+'\\]')));
let sampled=0,culled=0;
for(const width of [412,915,1440,1830])for(const tile of [16,50,132,382]){
 for(const adult of [12,35,89,190])for(let left=-2*width;left<3*width;left+=17){
  const right=left+tile;
  const bound=Math.max(...Object.values(sizes).map(([w,h,factor])=>adult*factor*Math.max(1,w/h)));
  assert.equal(outside(left,right,width,bound),outside(right,left,width,bound));
  if(!outside(left,right,width,bound))continue;
  culled++;
  for(const [w,h,factor] of Object.values(sizes))for(const u of [0,.04,.28,.5,.94,1]){
   sampled++;
   const x=left+(right-left)*u,r=adult*factor*Math.max(1,w/h);
   assert(x+r<0||x-r>width,'보이는 수관 또는 장식 잘림');
  }
 }
}
assert.equal(outside(-25,-20,412,20),false);
assert.equal(outside(NaN,-999,412,20),false);
assert(culled>100&&sampled>100000);
console.log('보수적 화면 범위 장식 ' + sampled + '건 검증, 보이는 장식 제외 0건');
