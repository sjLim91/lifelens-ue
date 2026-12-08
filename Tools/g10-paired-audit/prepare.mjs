import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const [url,path,out,truth] = process.argv.slice(2);
const hash=b=>createHash('sha256').update(b).digest('hex');
const get=async n=>{const r=await fetch(new URL('runtime/'+n,url+'/')); assert(r.ok); return Buffer.from(await r.arrayBuffer())};
const js=await get('lifelens_core.js'),wasmBinary=await get('lifelens_core.wasm');
assert.equal(hash(wasmBinary),'a614b18a70e862807653f176200b241d07884c10d8cf4a3ec28dff325696d357');
const binary=await readFile(path);
assert.equal(hash(binary),'4d08a28fb450455256e019baad87791a85f88b5f991d50434c0108ce95376e89');
const rec={key:'active-world',schemaVersion:1,worldSeed:'8',minute:29280,savedAtWallMs:1765000000000,snapshotBase64:binary.toString('base64'),earthOrigin:null};
globalThis.window=globalThis;globalThis.document={currentScript:null};
const {default:factory}=await import('data:text/javascript;base64,'+js.toString('base64'));
const mod=await factory({wasmBinary,locateFile:x=>x}),core=new mod.LifeLensWebClient();
try {
  assert(core.restoreSnapshotBase64(rec.snapshotBase64));
  const people=JSON.parse(core.residentsJson()).residents;
  const actor=people.find(p=>String(p.id)==='4');
  assert(actor&&actor.alive!==false&&actor.lifeHistory.some(x=>x.type==='Bereavement'&&x.minute===28080&&x.relatedCharacterIds.map(String).includes('3')));
  await writeFile(out,JSON.stringify(rec));await writeFile(truth,JSON.stringify({people,chosen:'4'}));
} finally { core.delete(); }
