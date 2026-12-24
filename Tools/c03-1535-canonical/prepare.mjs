// Isolated adapter only, from exact production TypeScript. No product source patches.
// Instrumented lane is independent of all timing samples.
import assert from 'node:assert/strict';
import {readFileSync as read,writeFileSync as write,mkdirSync as mkdir} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
const [stock,candidate,out]=process.argv.slice(2);
const hash=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
mkdir(out,{recursive:true});
for(const [arm,path,expect] of [['stock',stock,'86011ea7e875f980f573ca6cd486084d36fd5d40'],['candidate',candidate,'30b0b53e29f9cc6ed237dbf46a9af8368c65b7a9']]){
 const src=read(join(path,'web/src/runtime/offline-world-store.ts'));assert.equal(hash(src),expect);
 const plain=stripTypeScriptTypes(src.toString(),{mode:'transform'});
 assert(!/^import\s/m.test(plain),'unexpected runtime dependency in isolated adapter');
 const marker='function canonicalBase64(text) {';
 assert.equal(plain.split(marker).length,2);
 const trace=plain.replace(marker,'function canonicalBase64Raw(text) {')+`
 let observation = null;
 export function beginBase64Observation(predecessor, incoming) { if(observation)throw Error('observation already active'); observation={predecessor,incoming,scans:[]}; }
 export function finishBase64Observation(){if(!observation)throw Error('no observation');const result=observation.scans;observation=null;return result;}
 function canonicalBase64(text){ const ok=canonicalBase64Raw(text);if(observation)observation.scans.push({lane:text===observation.incoming?'incoming':text===observation.predecessor?'predecessor':'other',length:text.length,ok});return ok;}
 `;
 write(join(out,arm+'.mjs'),plain);write(join(out,arm+'-instrumented.mjs'),trace);
}
const source=read(join(stock,'web/src/runtime/world-writer-lease.ts')),same=read(join(candidate,'web/src/runtime/world-writer-lease.ts'));
assert.deepEqual(source,same,'adapter optimization must not change lock authority');
write(join(out,'lease.mjs'),stripTypeScriptTypes(source.toString(),{mode:'transform'}));
