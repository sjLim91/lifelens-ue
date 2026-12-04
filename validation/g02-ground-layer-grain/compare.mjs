import fs from 'node:fs';import assert from 'node:assert/strict';
const [x,y]=['calibrated','calibrated-fast'].map(k=>JSON.parse(fs.readFileSync('results/'+k+'-shore-layer.json','utf8')));
for(let i=0;i<x.length;i++){
 const {ground:a,...base}=x[i],{ground:b,...test}=y[i];assert.deepEqual(base,test,'mapping or protected coast changed at '+JSON.stringify(base.view));
}
assert(x.some((a,i)=>a.ground!==y[i].ground),'actual land material was not exercised');
console.log('G02_FAST_GRAIN_PROTECTED_FINAL '+JSON.stringify({rows:x.map(a=>[a.view,a.protectedCount,a.protectedHash]),changes:x.map((a,i)=>a.ground!==y[i].ground)}));