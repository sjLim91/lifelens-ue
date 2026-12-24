import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync as read,mkdirSync as mkdir,writeFileSync as write} from 'node:fs';
import {join} from 'node:path';
const [runtime,m480,out]=process.argv.slice(2);
const h=x=>createHash('sha256').update(x).digest('hex');
const js=read(join(runtime,'lifelens_core.js')),wasmBinary=read(join(runtime,'lifelens_core.wasm'));
assert.equal(h(js),'d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642');
assert.equal(h(wasmBinary),'65a4a8682cfbbf99c6c144f81df1d8973e1920ef2e6aaff3d8989505112c9121');
const repairInput=Buffer.from(read(m480,'utf8').trim(),'base64');
assert.deepEqual([repairInput.length,h(repairInput)],[16877,'19c77127c9f3d2453c61101768f06cb73a3041a150ab2d4aa863423a0467af03']);
globalThis.window=globalThis;globalThis.document={currentScript:null};globalThis.fetch=async()=>{throw Error('no external requests');};
const {default:create}=await import('data:text/javascript;base64,'+js.toString('base64'));
const M=await create({wasmBinary,locateFile:x=>x});
const packed=c=>Buffer.from(c.saveSnapshotBase64(),'base64');
const perceive=c=>JSON.parse(c.residentsJson()).residents.find(r=>r.id==='2');
const time=c=>JSON.parse(c.worldOverviewJson()).minute;
const results=[],files=[];
for(const kind of ['repair','normal']){
 const c=new M.LifeLensWebClient(), resumed=new M.LifeLensWebClient();
 try{
  if(kind==='repair'){
   assert(c.restoreSnapshotBase64(repairInput.toString('base64')));assert.equal(time(c),480);c.runMinutes(7);
  }else{
   assert(c.newGame('874213954','',4));assert.equal(time(c),480);c.runMinutes(100);
  }
  const repair=kind==='repair', before=packed(c), minute=time(c), pending=perceive(c);
  assert.equal(minute,repair?487:580);
  const digest=h(before);
  assert.deepEqual([before.length,digest],repair?[22736,'cb42ef6f16b6f1bb0ecf4dc00b9d6b06e5ecf416e12ce071ac271ba2be7fe729']
    :[55938,'889d0f129dd9eb4078ad093d118073dbbead4a200f1a7ebc40ab6ead119f07e3']);
  assert.equal(pending.name,repair?'Hyunwoo':'Minseok');
  assert.equal(pending.presentation.contextActionToken,repair?'1':'19');
  assert.equal(resumed.restoreSnapshotBase64(before.toString('base64')),true);
  resumed.runMinutes(1);c.runMinutes(1);
  assert.equal(time(c),minute+1);
  const after=packed(c), r=perceive(c), afterDigest=h(after);
  assert.deepEqual(after,packed(resumed));
  assert.equal(afterDigest,repair?'8f7a5831c02d8c4889488009ea3f10aef87135827debc21a136860bfa4d90587'
    :'b3b11b1c249cdf38eec858eed05afcc30e5ccdd56756a2f82e648088f6049769');
  const receipt=r.civilization.invention.events.find(e=>e.kind===4);
  if(repair){assert.equal(receipt?.rawUnits,1);assert.equal(receipt?.effect,.45);assert.equal(receipt?.minute,487);}
  else {assert(!receipt);assert.equal(r.presentation.civilizationTechnique,'PrimitiveStorage');}
  const name=repair?'compound-m487.wasm.bin':'plan-before.llsave';
  files.push([name,before]);
  results.push({kind,actor:r.name,minute,savedBefore:{sha256:digest,bytes:before.length},observedMinute:time(c),
   savedAfter:{sha256:afterDigest,bytes:after.length},repairReceipt:receipt??null,reopenMatches:true});
 }finally{c.delete();resumed.delete();}
}
mkdir(out,{mode:0o700,recursive:true});
for(const [name,data] of files)write(join(out,name),data,{flag:'wx',mode:0o600});
console.log(JSON.stringify({scope:'generated locally on exact same pinned 65a4a868 Core; one naturally selected plan, one synthetic paid-repair control; save bodies never printed',results},null,2));
