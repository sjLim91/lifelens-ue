import fs from 'node:fs';
import a from 'node:assert/strict';
globalThis.window=globalThis;globalThis.document={currentScript:null};
const {default:factory}=await import('data:text/javascript;base64,'+fs.readFileSync('runtime/lifelens_core.js').toString('base64'));
const m=await factory({wasmBinary:fs.readFileSync('runtime/lifelens_core.wasm'),locateFile:x=>x});
const out=[];
for(const seed of ['2','8','12345']){
 const c=new m.LifeLensWebClient();a(c.newGame(seed,'',4));
 const w=JSON.parse(c.worldOverviewJson()),r=JSON.parse(c.residentsJson());
 a.equal(w.worldSeed,seed);a.equal(r.residents.length,4);
 out.push({seed,residents:r.residents});c.delete();
}
fs.writeFileSync('repo/web/public/identity-fixture.json',JSON.stringify(out));
