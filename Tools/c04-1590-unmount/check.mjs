import assert from 'node:assert/strict';
export const pins={input:'b4565cb8906c8ce038924164c97bca31aa5f10fa4613f69eacbeee4c8c7ec544',stock:'4133cf67db71cc913f172357420b62619dbdbc4f',candidate:'f5565e51f6b04063daa6f8bbd97a747fda9e3ea6',pages:'3890c998fad6cb708f3c8eab2ff9ac991fa972a3',js:'d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642',wasm:'65a4a8682cfbbf99c6c144f81df1d8973e1920ef2e6aaff3d8989505112c9121'};
export function checkArm({arm,abort,raw,observed,errors,external,sandbox,codeSha}){
  const r=JSON.parse(raw);const knownRed=arm==='stock'&&abort;
  // The exact previous stock abort was observed releasing before abort.
  // Require that RED comparator, not a safe-state claim about stock.
  assert.equal(r.pass,!knownRed,'controlled RED or strict GREEN mismatch');
  assert.equal(codeSha,pins[arm]);assert.equal(r.stock,arm==='stock');assert.equal(r.abort,abort);
  assert.deepEqual(r.minutes,[480,481,abort?480:481]);
  assert.deepEqual(r.trace,knownRed?['acquire','put','unmounted','release','abort']
    :['acquire','put','unmounted',abort?'abort':'complete','release']);
  assert.deepEqual(r.transactionEvents,abort?[
    {event:'error',releaseAlreadyObserved:false},{event:'abort',releaseAlreadyObserved:knownRed}
  ]:[{event:'complete',releaseAlreadyObserved:false}]);
  assert(Number.isInteger(r.mountedBefore)&&r.mountedBefore>0);assert.equal(r.unmountedAfter,0);assert.equal(r.txEvent,abort?'abort':'complete');assert.equal(r.putCount,1);assert.equal(r.reacquired,true);
  assert.equal(r.hashes.length,3);assert.equal(r.hashes[0],pins.input);assert.equal(r.hashes[1],'f613806a25724a770e76c8f2095e1d29b0b2888cfbf5c43d6239f8fb51946ae6');r.hashes.forEach(h=>assert.match(h,/^[0-9a-f]{64}$/));assert.notEqual(r.hashes[0],r.hashes[1]);assert.equal(r.hashes[2],r.hashes[abort?0:1]);
  assert.equal(r.bytes.length,3);assert.equal(r.bytes[0],17112);assert.equal(r.bytes[1],22480);r.bytes.forEach(n=>assert(Number.isSafeInteger(n)&&n>0));assert.equal(r.bytes[2],r.bytes[abort?0:1]);
  assert.equal(r.unhandled.length,arm==='stock'&&abort?1:0);
  if(r.unhandled.length)assert.match(r.unhandled[0],/AbortError|월드 저장[이을] (취소|실패)|월드 저장에 실패/);
  const unrelated=errors.filter(e=>!(arm==='stock'&&abort&&/AbortError|월드 저장[이을] (취소|실패)|월드 저장에 실패/.test(e)));
  assert.deepEqual(unrelated,[]);assert(errors.length<=1);assert.deepEqual(external,[]);
  assert(observed.includes('js')&&observed.includes('wasm'),'pinned runtime not served');
  assert.equal(sandbox,true,'renderer sandbox not proven');return r;
}
export function checkGroup(rows){
 assert.equal(rows.length,4);assert.equal(new Set(rows.map(x=>x.arm+'-'+x.abort)).size,4);
 for(const row of rows)checkArm(row);
 for(const k of [0,1])assert.equal(new Set(rows.map(x=>JSON.parse(x.raw).hashes[k])).size,1,'controlled save bytes differ between arms');
}
