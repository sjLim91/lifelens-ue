import assert from 'node:assert/strict';
export const pins={stock:'d33daf8ae7f56c029696f8e79b7f11cd8901f099',candidate:'2be6689ab4a55bda413331231cea61830fbaa8c5',pages:'8fabbbc6a78b92c3de3580a419d0e2b9615ec3ee',js:'d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642',wasm:'2fc52dd8d4c88ecc64a3dc2b2f19d538bfcb1064ae259104b94a8a05674c259c',A:'b4565cb8906c8ce038924164c97bca31aa5f10fa4613f69eacbeee4c8c7ec544',B:'f613806a25724a770e76c8f2095e1d29b0b2888cfbf5c43d6239f8fb51946ae6',C:'c862c13b0140cbd132658324d98e7b61972cb7baa17631fb238a915d1628c9b8'};
export function checkArm(row){
 const {arm,test,loss,raw,errors,external,observed,sandbox}=row,r=JSON.parse(raw);assert.equal(r.pass,true);assert.equal(row.codeSha,pins[arm]);assert.equal(r.stock,arm==='stock');assert.equal(r.test,test);assert.equal(r.loss,loss);assert.equal(r.denied.denied,true);assert.equal(sandbox,true);assert.deepEqual(external,[]);assert.deepEqual(errors,[]);assert.deepEqual(r.unhandled,[]);assert(observed.includes('js')&&observed.includes('wasm'));assert.equal(r.revoked,loss);
 if(loss){assert.equal(r.controlPeer.granted,true);assert.equal(r.controlPeer.mode,'exclusive');assert(r.trace.includes('old-lock-rejected:AbortError'));assert.deepEqual(r.peerStillOwnerAfterStaleCleanup,{count:1,peerAwaitingRelease:true});if(arm==='candidate'){assert.equal(r.displaySpeed,0);assert.equal(r.actionsReady,false);assert(!r.steps.some(x=>x.revoked&&x.to>x.from));}}
 if(test==='queue'){
  assert.equal(r.firstFinish,'complete');assert(r.queuedCapture.some(x=>x.minute===482&&!x.revoked));assert.deepEqual(r.initial,[480,pins.A]);assert.deepEqual(r.B,[481,pins.B]);assert.deepEqual(r.C,[482,pins.C]);assert.equal(r.peerRead.seed,'77');assert.equal(r.peerRead.bytes,22480);
  const expect=loss&&arm==='candidate'?r.B:r.C;assert.deepEqual(r.durable,expect);assert.deepEqual([r.peerRead.minute,r.peerRead.sha256],expect);
  assert.equal(r.puts[0].minute,481);assert.equal(r.puts[0].revoked,false);
  if(loss&&arm==='candidate'){assert(!r.puts.some(x=>x.revoked));assert.deepEqual(r.after,r.lossState);assert.equal(r.runtime,'error');}
  else{assert(r.puts.some(x=>x.minute===482&&x.revoked===loss));assert(r.after[0]>r.lossState[0]);}
 }else{
  assert.equal(r.provider,'deterministic controlled existing test hook, not Qwen');assert.equal(r.minute,480);
  if(loss&&arm==='candidate'){assert(!r.submits.some(x=>x.revoked&&x.changed));assert.equal(r.before,r.after);assert.equal(r.status,'error');assert.equal(r.suspended,true);}
  else{assert(r.submits.some(x=>x.accepted&&x.changed&&x.revoked===loss));assert.notEqual(r.before,r.after);}
 }return r;
}
export function checkGroup(rows){assert.equal(rows.length,8);assert.equal(new Set(rows.map(x=>[x.arm,x.test,x.loss].join('/'))).size,8);for(const row of rows)checkArm(row);}
