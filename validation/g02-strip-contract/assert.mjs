import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const a=JSON.parse(await fs.readFile('results/soak-strips.json','utf8'));
const verdict=a.results.map(r=>({name:r.name,used:r.strips,timingComparable:false,
  actual:r.measured.costs.find(r=>r.name==='qaStripContract')??null}));
const n=verdict.filter(r=>r.used).length;
assert(n>0);
assert(verdict.every(r=>r.used===Boolean(r.actual)));
await fs.writeFile('results/core-field-comparison.json',JSON.stringify({scene:a.scene,seed:a.seed,n,verdict},null,2));
console.log('G02_STRIP_FULL_PAYLOAD '+JSON.stringify({scene:a.scene,seed:a.seed,n,verdict}));
assert(verdict.every(v=>!v.actual||v.actual.mismatch===null),'an optimized Core observation differs from the original full observation');
