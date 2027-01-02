// Standalone suite: no package.json or the shared tests.json needs to change.
// Run from repository root: node web/tests/runtime-resilience/run.mjs
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import ts from 'typescript';
import './world-session.mjs';
import './world-lifecycle.mjs';
import './offline-world.mjs';
import './paused-world.mjs';
import './world-writer-lease.mjs';
import './render-failover.mjs';
import './pinned-reader-package.mjs';
// This fixture overrides browser globals while exercising async lock loss.
// Run it after the existing static-import fixtures have restored theirs.
await import('./writer-advance-loss.mjs');

const root = resolve(import.meta.dirname, '../..');
const temporary = mkdtempSync(join(tmpdir(), 'lifelens-runtime-'));
const require = createRequire(import.meta.url);
let passed = 0;
async function test(name, action) {
  await action(); passed++; console.log(`PASS ${name}`);
}
function compile(name, source) {
  writeFileSync(join(temporary, `${name}.js`), ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText);
  return require(join(temporary, `${name}.js`));
}
try {
  const loading = compile('runtime-loading', readFileSync(join(root, 'src/runtime/runtime-loading.ts'), 'utf8'));
  const responses = compile('core-response', readFileSync(join(root, 'src/runtime/core-response.ts'), 'utf8'));
  const valid = { js: 'export default () => {};', wasmBuffer: Uint8Array.from([0,97,115,109,1,0,0,0]).buffer };
  const text = value => JSON.stringify(value);
  const durableRestore = compile('durable-runtime-restore',
    readFileSync(join(root,'src/runtime/durable-runtime-restore.ts'),'utf8'));
  await test('reject incompatible initialized runtime without changing authority; next opens exact save', async()=>{
    const record = Object.freeze({snapshotBase64:'fixture-exact', worldSeed:'7', minute:720, earthOrigin:null});
    const discarded=[], attempts=[];
    const getCandidate=(tag,decode,worldSeed='7',minute=720,earth={available:false})=>({
      restoreSnapshotBase64(bytes){assert.equal(bytes,record.snapshotBase64);attempts.push(tag);return decode;},
      createEarthWorld(){throw Error('unbound save cannot bind Earth');},
      worldOverview:()=>({worldSeed,minute}),earthScenario:()=>earth,
      dispose(){discarded.push(tag);},
    });
    const clients=[getCandidate('old',false),getCandidate('wrong-world',true,'8'),
      getCandidate('wrong-minute',true,'7',721),getCandidate('wrong-earth',true,'7',720,{available:true}),
      getCandidate('current',true)];
    const accept=client=>durableRestore.restoreDurableRuntime(client,record);
    const selected=await loading.connectRuntimeSources(clients.map((c,index)=>({
      name:'source-'+index,load:async()=>valid,
    })),async()=>loading.verifyRuntimeCandidate(clients[attempts.length],accept));
    assert.equal(selected,clients.at(-1));
    assert.deepEqual(attempts,['old','wrong-world','wrong-minute','wrong-earth','current']);
    assert.deepEqual(discarded,attempts.slice(0,4));
    const old=getCandidate('unreadable',false);
    await assert.rejects(loading.connectRuntimeSources([{name:'fallback',load:async()=>valid}],async ()=>
      loading.verifyRuntimeCandidate(old,accept)), /월드를 열 수 없습니다/);
    assert.equal(discarded.at(-1),'unreadable');
  });
  await test('durable Earth identity permits only rounding, not a moved origin', ()=>{
    const saved={worldSeed:'42',minute:600,earthOrigin:{latitudeDeg:35.1,longitudeDeg:127.03},snapshotBase64:'contents'};
    let bind, delta=1e-12;
    const mock={createEarthWorld(...args){bind=args;return true;},
      restoreSnapshotBase64(bytes){assert.equal(bytes,'contents');return true;},
      worldOverview:()=>({worldSeed:'42',minute:600}),
      earthScenario:()=>({available:true,latitudeDeg:35.1+delta,longitudeDeg:127.03})};
    durableRestore.restoreDurableRuntime(mock,saved);
    assert.deepEqual(bind,['42',35.1,127.03]);
    delta=.0001;
    assert.throws(()=>durableRestore.restoreDurableRuntime(mock,saved),/시작 위치/);
    delta=NaN;
    assert.throws(()=>durableRestore.restoreDurableRuntime(mock,saved),/시작 위치/);
  });
  await test('a successful response is read completely', async () => {
    assert.equal(await loading.readRuntimeResponse('/runtime', r => r.text(), 100, async () => new Response('ready')), 'ready');
  });
  await test('HTTP errors retain status and source', async () => {
    await assert.rejects(loading.readRuntimeResponse('/missing', r => r.text(), 100, async () => new Response('missing', {status:404})), /HTTP 404.*missing/);
  });
  await test('deadline aborts a stalled body after headers arrived', async () => {
    let signal;
    await assert.rejects(loading.readRuntimeResponse('/body', r => r.text(), 15, async (_url, options) => {
      signal = options.signal;
      return {ok:true,text:() => new Promise(() => {})};
    }), /timed out/);
    assert.equal(signal.aborted, true);
  });
  await test('deadline still settles if fetch ignores its abort signal', async () => {
    await assert.rejects(loading.readRuntimeResponse('/headers', r=>r.text(), 15, () => new Promise(()=>{})), /timed out/);
  });
  await test('successful load clears its abort deadline', async () => {
    let signal;
    await loading.readRuntimeResponse('/ok', r=>r.text(), 10, async (_url, options) => {
      signal=options.signal; return new Response('ok');
    });
    await new Promise(resolve=>setTimeout(resolve,25));
    assert.equal(signal.aborted,false);
  });
  await test('HTML, empty script and damaged WASM are rejected', () => {
    for (const js of ['', '  <!doctype html><html>']) assert.throws(()=>loading.validateRuntimeBytes({...valid,js}));
    for (const wasmBuffer of [new ArrayBuffer(0),new TextEncoder().encode('<html>').buffer]) {
      assert.throws(()=>loading.validateRuntimeBytes({...valid,wasmBuffer}),/binary header/);
    }
    assert.equal(loading.validateRuntimeBytes(valid),valid);
  });
  await test('verified Core WASM bytes feed Emscripten directly without blob or refetch', () => {
    const source = Uint8Array.from([0,97,115,109,1,0,0,0, 9,11,13]).buffer;
    const options = loading.emscriptenRuntimeOptions({
      js: 'export default () => {};', wasmBuffer: source,
      moduleUrl: './runtime/lifelens_core.js',
    });
    assert(options.wasmBinary instanceof Uint8Array);
    assert.equal(options.wasmBinary.buffer, source,
      'Core must instantiate the exact network-validated byte pair');
    assert.deepEqual([...options.wasmBinary], [0,97,115,109,1,0,0,0,9,11,13]);
    assert.equal(options.locateFile('lifelens_core.wasm'), 'lifelens_core.wasm');
    assert.equal(options.locateFile('unrelated.bin'), 'unrelated.bin');
    const bytes = loading.validateRuntimeBytes({
      js: 'export default () => {};', wasmBuffer: source,
      moduleUrl: './runtime/lifelens_core.js',
    });
    assert.equal(bytes.moduleUrl, './runtime/lifelens_core.js');
  });
  await test('initialization failure retries a complete second pair', async () => {
    const seen=[];
    const result=await loading.connectRuntimeSources([
      {name:'first',load:async()=>({...valid,js:'broken'})},
      {name:'second',load:async()=>valid},
      {name:'unused',load:async()=>{throw Error('must not run');}},
    ],async payload=>{seen.push(payload.js);if(payload.js==='broken')throw Error('link failure');return 'connected';});
    assert.equal(result,'connected');assert.deepEqual(seen,['broken',valid.js]);
  });
  await test('all failed sources fail closed with their reasons', async () => {
    await assert.rejects(loading.connectRuntimeSources([
      {name:'same-origin',load:async()=>{throw Error('offline');}},
      {name:'backend',load:async()=>({...valid,js:'<html>'})},
    ],async()=>{throw Error('unexpected');}), /same-origin: offline.*backend: Core JavaScript/);
  });
  await test('initialization deadline bounds a stalled factory', async () => {
    await assert.rejects(loading.withRuntimeDeadline(new Promise(()=>{}),15,'WASM'),/WASM timed out/);
  });
  await test('late initialization rejection is handled after timeout', async () => {
    await assert.rejects(loading.withRuntimeDeadline(new Promise((_,reject)=>setTimeout(()=>reject(Error('late')),30)),10,'WASM'));
    await new Promise(resolve=>setTimeout(resolve,40));
  });
  await test('invalid overview cannot turn into zero living residents', () => {
    for(const value of ['{','null','[]',text({}),text({minute:480,livingResidents:'4'}),text({minute:480,livingResidents:-1}),text({available:false,minute:0,livingResidents:0})]) {
      assert.throws(()=>responses.readWorldOverview(value));
    }
  });
  await test('authoritative extinction and 64-bit seed remain valid', () => {
    const value={available:true,minute:480,livingResidents:0,worldSeed:'18446744073709551615'};
    assert.deepEqual(responses.readWorldOverview(text(value)),value);
  });
  await test('resident IDs are retained as exact strings', () => {
    const value={available:true,residents:[{id:'18446744073709551615',name:'주민',hasPosition:true,gridX:1,gridY:-1}]};
    assert.deepEqual(responses.readResidents(text(value)),value);
  });
  await test('malformed or duplicate identities never enter the renderer', () => {
    for(const residents of [[null],[{id:1,name:'x'}],[{id:'a',name:'x'},{id:'a',name:'y'}],[{id:'a',name:'x',hasPosition:true,gridX:'2',gridY:3}]]) {
      assert.throws(()=>responses.readResidents(text({available:true,residents})));
    }
    assert.throws(()=>responses.readResidents('null'));
    assert.throws(()=>responses.readResidents('{}'));
  });
  await test('unavailable resident response stays unavailable', () => {
    assert.deepEqual(responses.readResidents(text({available:false})),{available:false,residents:[]});
  });
  // Exercise actual bridge methods with a fake ABI, not a second implementation.
  // core-bridge now imports the shared cognition contract, so preserve that
  // production dependency in this flat standalone-test compiler.
  compile(
    'resident-mind-contract',
    readFileSync(join(root,'src/cognition/resident-mind-contract.ts'),'utf8'),
  );
  compile(
    'cognitive-contract',
    readFileSync(join(root,'src/cognition/cognitive-contract.ts'),'utf8'),
  );
  compile('cognitive-causal-journal', readFileSync(join(root,'src/cognition/cognitive-causal-journal.ts'),'utf8'));
  compile(
    'autonomous-goal-preview',
    readFileSync(join(root,'src/cognition/autonomous-goal-preview.ts'),'utf8'),
  );
  // Compile the new Core-certified Earth observer contract alongside the
  // real Core bridge. A fake seed/site must not be silently treated as truth.
  compile(
    'core-earth-scenario',
    readFileSync(join(root,'src/earth/core-earth-scenario.ts'),'utf8'),
  );
  compile(
    'core-earth-solar',
    readFileSync(join(root,'src/earth/core-earth-solar.ts'),'utf8'),
  );
  const bridgeSource=readFileSync(join(root,'src/runtime/core-bridge.ts'),'utf8')
    .replaceAll('import.meta.env.BASE_URL',"'./'")
    .replaceAll('../cognition/cognitive-contract','./cognitive-contract')
    .replaceAll('../cognition/cognitive-causal-journal','./cognitive-causal-journal')
    .replaceAll('../cognition/autonomous-goal-preview','./autonomous-goal-preview')
    .replaceAll('../earth/core-earth-scenario','./core-earth-scenario')
    .replaceAll('../earth/core-earth-solar','./core-earth-solar');
  assert.match(bridgeSource, /emscriptenRuntimeOptions\(payload\)/,
    'real bridge must instantiate verified in-memory WASM bytes');
  assert.match(bridgeSource, /absoluteUrl\.origin === window\.location\.origin/,
    'browser only imports validated same-origin JS URLs, never remote code directly');
  assert.doesNotMatch(bridgeSource, /createObjectURL\(\s*new Blob\(\[payload\.wasmBuffer\]/,
    'browser cannot request an extra WASM blob URL');
  const {LifeLensCoreBridge,loadRuntimeFromDirectory}=compile('core-bridge',
    bridgeSource+'\nexport { loadRuntimeFromDirectory };');
  await test('durable restore distinguishes an unreadable Earth response from an ordinary world', () => {
    const saved = Object.freeze({ worldSeed:'7', minute:720, snapshotBase64:'exact', earthOrigin:null });
    const overview = { worldSeed:'7', minute:720, livingResidents:4, generationVersion:4 };
    const make = earthScenarioJson => new LifeLensCoreBridge({
      restoreSnapshotBase64(bytes) { assert.equal(bytes, saved.snapshotBase64); return true; },
      worldOverviewJson: () => text(overview),
      earthScenarioJson,
    });
    for (const read of [
      () => { throw Error('reader failed'); }, () => '{', () => 'null', () => '{}',
      () => '{"available":0}', () => '{"available":true,"worldSeed":"8"}',
    ]) {
      const candidate = make(read);
      assert.equal(candidate.earthScenario(overview).available, false);
      assert.throws(() => durableRestore.restoreDurableRuntime(candidate, saved), /지구 시작 위치/);
    }
    durableRestore.restoreDurableRuntime(make(undefined), saved);
    durableRestore.restoreDurableRuntime(make(() => '{"available":false}'), saved);
  });
  await test('failed runtime directory stops its sibling download without cancelling a fallback pair', async () => {
    const originalFetch=globalThis.fetch;
    try {
      for (const failed of ['js','wasm']) {
        const signals=[];
        globalThis.fetch=async (url,{signal})=>{
          signals.push(signal);
          if (url.startsWith('/next/')) return new Response(url.endsWith('.js')?valid.js:valid.wasmBuffer);
          if (url.endsWith('.'+failed)) return new Response('',{status:503});
          return {ok:true,text:pendingBody,arrayBuffer:pendingBody};
          function pendingBody() {
            return new Promise((_,reject)=>{
              if (signal.aborted) reject(signal.reason);
              else signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
            });
          }
        };
        const policy={requestTimeoutMs:250,initializationTimeoutMs:500};
        await assert.rejects(loadRuntimeFromDirectory('/bad/',policy),
          new RegExp('HTTP 503.*lifelens_core\\.'+failed));
        assert.equal(signals[failed==='js'?1:0].aborted,true);
        const next=loading.validateRuntimeBytes(await loadRuntimeFromDirectory('/next/',policy));
        assert.equal(next.js,valid.js); assert.deepEqual(next.wasmBuffer,valid.wasmBuffer);
        assert.equal(signals.length,4);
        assert(signals.slice(2).every(signal=>!signal.aborted));
      }
    } finally { globalThis.fetch=originalFetch; }
  });
  await test('bridge propagates corrupt overview instead of fabricating empty state', () => {
    const bridge=new LifeLensCoreBridge({worldOverviewJson:()=>'{'});
    assert.throws(()=>bridge.worldOverview(),/invalid JSON/);
  });
  await test('bridge preserves valid data through the actual ABI methods', () => {
    const overview={minute:500,livingResidents:4};
    const residents={available:true,residents:[{id:'1',name:'주민'}]};
    const runtime={available:true,residents:[{id:'1',name:'주민',needs:{thirst:0.7}}]};
    const traces={available:true,centerChunkX:0,centerChunkY:0,radiusChunks:8,humanTraces:{total:0,entries:[]}};
    const bridge=new LifeLensCoreBridge({
      worldOverviewJson:()=>text(overview),
      residentsJson:()=>text(residents),
      residentRuntimeJson:()=>text(runtime),
      humanTracesWindowJson:()=>text(traces),
    });
    assert.deepEqual(bridge.worldOverview(),overview);
    assert.deepEqual(bridge.residents(),residents);
    assert.deepEqual(bridge.residentRuntime(),runtime);
    assert.deepEqual(bridge.humanTracesWindow(0,0,8),traces);
  });
  function replayFixture(outcome = 'success') {
    const seed = '9007199254740999';
    const oldSnapshot = Buffer.from('original authoritative checkpoint').toString('base64');
    const newSnapshot = Buffer.from('new detached replay checkpoint').toString('base64');
    let allocations = 0;
    const deleted = [];
    const authority = {
      worldOverviewJson: () => text({ worldSeed: seed, minute: 623, livingResidents: 4 }),
      saveSnapshotBase64: () => oldSnapshot,
      newGame: () => assert.fail('replay must not restart the authoritative client'),
      delete: () => deleted.push('authority'),
    };
    const bridge = new LifeLensCoreBridge(authority, () => {
      allocations++;
      return {
        newGame: (...args) => {
          assert.deepEqual(args, [seed, '', 4]);
          if (outcome === 'exception') throw Error('newGame threw');
          return outcome !== 'creation refused';
        },
        worldOverviewJson: () => text({
          worldSeed: outcome === 'wrong seed' ? '42' : seed,
          minute: outcome === 'invalid minute' ? -1 : 480,
          livingResidents: 4,
        }),
        saveSnapshotBase64: () => outcome === 'empty save' ? '' : newSnapshot,
        delete: () => deleted.push('detached'),
      };
    });
    return { bridge, seed, oldSnapshot, newSnapshot, deleted, allocations: () => allocations };
  }

  await test('same-seed replay stages a second Core client without changing authority', () => {
    const f = replayFixture();
    const staged = f.bridge.prepareSameSeedReplay();
    assert.notEqual(staged.bridge, f.bridge);
    assert.equal(staged.worldSeed, f.seed);
    assert.equal(staged.minute, 480);
    assert.equal(staged.snapshotBase64, f.newSnapshot);
    assert.equal(f.bridge.worldOverview().minute, 623);
    assert.equal(f.bridge.saveSnapshotBase64(), f.oldSnapshot);
    assert.equal(f.allocations(), 1);
    assert.deepEqual(f.deleted, []);
    staged.bridge.dispose();
    assert.deepEqual(f.deleted, ['detached']);
    assert.equal(f.bridge.saveSnapshotBase64(), f.oldSnapshot);
  });

  await test('failed replay preparations delete only their detached clients', () => {
    for (const [outcome, error] of [
      ['creation refused', /재현에 실패/],
      ['exception', /newGame threw/],
      ['wrong seed', /시드 또는 시각/],
      ['invalid minute', /invalid counts\/time/],
      ['empty save', /월드 저장에 실패/],
    ]) {
      const f = replayFixture(outcome);
      assert.throws(() => f.bridge.prepareSameSeedReplay(), error);
      assert.equal(f.allocations(), 1);
      assert.deepEqual(f.deleted, ['detached']);
      assert.equal(f.bridge.saveSnapshotBase64(), f.oldSnapshot);
    }
  });

  await test('explicit Genesis detaches both ordinary and validated Earth Core clients', () => {
    const originalSeed = '88', requestedSeed = '00042', coreSeed = '42';
    const oldSave = Buffer.from('original checkpoint A').toString('base64');
    const newSave = Buffer.from('detached Genesis B').toString('base64');
    const origin = {latitudeDeg:40.4,longitudeDeg:-3.7};
    const disposed = [];
    function fixture(form) {
      const prior = { worldOverviewJson:()=>text({worldSeed:originalSeed,minute:486,livingResidents:4}),
        saveSnapshotBase64:()=>oldSave, delete:()=>assert.fail('original authority touched') };
      return new LifeLensCoreBridge(prior, () => ({
        newGame: (...args) => { assert.deepEqual(args,[requestedSeed,'',4]); return true; },
        newEarthGame: (...args) => {
          assert.deepEqual(args,[requestedSeed,origin.latitudeDeg,origin.longitudeDeg,4]);
          return form!=='rejected';
        },
        worldOverviewJson:()=>text({worldSeed:coreSeed,minute:480,livingResidents:4,generationVersion:4}),
        earthScenarioJson:()=>text(form==='ordinary'?{available:false}:{
          available:true,worldSeed:coreSeed,generationVersion:4,source:'CoreEarthScenario',regionId:'44',
          latitudeDeg:origin.latitudeDeg,longitudeDeg:form==='wrong geo'?3.7:origin.longitudeDeg,
          originGridX:500,originGridY:600,earthDataVersion:'real-mask-v1',singleOrigin:true,
          terrainGeographicallyConditioned:false,metricScaleProvisional:true,snapshotPersistence:true,
        }),
        saveSnapshotBase64:()=>newSave, delete:()=>disposed.push(form),
      }));
    }
    for (const form of ['ordinary','Earth']) {
      const prior=fixture(form);
      const prepared=prior.prepareExplicitNewWorld(requestedSeed,form==='ordinary'?null:origin);
      assert.equal(prepared.worldSeed,coreSeed,'seed normalization belongs to Core, not the Web form');
      assert.equal(prepared.minute,480);
      assert.equal(prepared.snapshotBase64,newSave);
      assert.equal(prior.saveSnapshotBase64(),oldSave);
      assert.deepEqual(prepared.earthOrigin,form==='ordinary'?null:origin);
      prepared.bridge.dispose();
    }
    assert.throws(()=>fixture('rejected').prepareExplicitNewWorld(requestedSeed,origin),/선택한 조건/);
    assert.throws(()=>fixture('wrong geo').prepareExplicitNewWorld(requestedSeed,origin),/지구 시작 위치/);
    assert.deepEqual(disposed,['ordinary','Earth','rejected','wrong geo']);
  });

  await test('lightweight observer endpoints fail back to legacy snapshots', () => {
    const residents={available:true,residents:[{id:'1',name:'주민'}]};
    const terrain={
      available:true,
      centerChunkX:0,
      centerChunkY:0,
      radiusChunks:1,
      chunks:[],
      humanTraces:{total:1,entries:[]},
    };
    const bridge=new LifeLensCoreBridge({
      residentsJson:()=>text(residents),
      terrainWindowJson:()=>text(terrain),
    });
    assert.deepEqual(bridge.residentRuntime(),residents);
    assert.deepEqual(bridge.humanTracesWindow(0,0,1),{
      available:true,
      centerChunkX:0,
      centerChunkY:0,
      radiusChunks:1,
      humanTraces:terrain.humanTraces,
    });
  });
  console.log(`${passed} runtime resilience checks passed`);
} finally { rmSync(temporary,{recursive:true,force:true}); }

