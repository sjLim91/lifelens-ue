// Opt-in Linux Chromium probe. Run from repo root with Playwright on NODE_PATH.
// C04_PAGES=<git archive of gh-pages> C04_INPUT=<1274-large.public.bin.gz>
// C04_OUT=<new directory> node web/tests/runtime-resilience/c04-browser-save-memory.mjs
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {readFileSync as read, writeFileSync, mkdirSync, mkdtempSync, rmSync} from 'node:fs';
import {resolve, extname, sep} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {setTimeout as sleep} from 'node:timers/promises';
import {execFileSync} from 'node:child_process';

const require = createRequire(import.meta.url);
const {chromium} = require('playwright');
const env = process.env, pages = resolve(env.C04_PAGES), local = resolve(env.C04_DIST || 'web/dist');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const out = resolve(env.C04_OUT);
const mode = env.C04_MODE || 'app';
assert(['app','pressure','module'].includes(mode), 'Expected app, pressure or module');
const sizes = (env.C04_SIZES || (env.C04_NATURAL ? 'large,small,natural' : 'large,small')).split(',');
assert(sizes.every(s => s==='large' || s==='small' || (s==='natural' && env.C04_NATURAL)));
const repetitions = Number(env.C04_RUNS ?? (mode==='module' ? 8 : 4));
assert(Number.isInteger(repetitions) && repetitions>=1 && repetitions<=8);
mkdirSync(out);
const save = (name, data) => writeFileSync(out + '/' + name + '.json', JSON.stringify(data));
const control = gunzipSync(read(env.C04_INPUT));
assert.equal(sha(control), '211e6dcbcb141b4a9ba16fd5497e865d20fab1288fe8e3be1cc26db488e8c763');
const inputs = {large:control};
if (env.C04_NATURAL) {
  inputs.natural = read(env.C04_NATURAL);
  assert.equal(sha(inputs.natural), '0df879eb5d2bd74f7449d0965355b213976c5c5ea7070ed1e3165dc3af6c4ce9');
}
const args = ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'];
const executablePath = env.CHROME || '/usr/bin/chromium';
const launch = dir => chromium.launchPersistentContext(dir, {
  executablePath, args, headless:true, viewport:{width:390,height:844}
});
const index = read(pages + '/index.html','utf8');
const entry = index.match(/src="\.\/(assets\/index-[^"]+\.js)"/)[1];
const files = ['index.html',entry,'runtime/lifelens_core.js','runtime/lifelens_core.wasm'];
const hashes = root => Object.fromEntries(files.map(f => [f,sha(read(root+'/'+f))]));
const manifest = {args, node:process.version, playwright:require('playwright/package.json').version,
  browser:execFileSync(executablePath,['--version'],{encoding:'utf8'}).trim(),
  pages:hashes(pages), local:hashes(local), core:read(pages+'/runtime/RUNTIME_COMMIT.txt','utf8').trim()};
assert.deepEqual(manifest.pages,manifest.local,'Release inputs differ. Compare matching pins only.');
save('manifest',manifest);
const scripts = new Map();
for (const name of ['offline-world-store','world-writer-lease']) {
  const source = read('web/src/runtime/'+name+'.ts','utf8');
  scripts.set('/'+name+'.js',require('esbuild').transformSync(source,{loader:'ts',format:'esm'}).code);
}
let root;
const host = createServer((req,res) => {
  try {
    const path = new URL(req.url,'http://localhost').pathname;
    if (path === '/blank') return res.writeHead(200,{'Content-Type':'text/html'}).end('<!doctype html>');
    if (scripts.has(path)) return res.writeHead(200,{'Content-Type':'text/javascript'}).end(scripts.get(path));
    const file = resolve(root,'.'+(path==='/'?'/index.html':path));
    if (!file.startsWith(root+sep)) throw Error('outside release');
    const type = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.wasm':'application/wasm',
      '.json':'application/json','.txt':'text/plain','.svg':'image/svg+xml','.webp':'image/webp'}[extname(file)];
    const bytes = read(file);
    res.writeHead(200,{'Content-Type':type||'application/octet-stream','Cache-Control':'no-store'}).end(bytes);
  } catch { res.writeHead(404).end(); }
});
await new Promise(ok => host.listen(0,'127.0.0.1',ok));
const origin = 'http://127.0.0.1:'+host.address().port;

// Observe native transactions without retaining the cloned checkpoint or changing a request.
function observe(startMinute) {
  // Use the existing mobile controls. Hold a real advanced minute for repeated saves.
  let opened=false,settings=false;
  const observer=new MutationObserver(()=>{
    const clock=document.querySelector('#timeLabel')?.textContent?.match(/^(\d+)일차 · (\d+):(\d+)$/);
    if (!clock || document.querySelector('.status-copy')?.textContent!=='연결됨') return;
    const minute=(Number(clock[1])-1)*1440+Number(clock[2])*60+Number(clock[3]);
    const pause=document.querySelector('button[title="일시정지"]');
    if (!pause) {
      const menu=[...document.querySelectorAll('.mobile-navigation button')].find(b=>b.textContent.trim()==='메뉴');
      const option=[...document.querySelectorAll('dialog[open] .mobile-menu-grid button')]
        .find(b=>b.querySelector('strong')?.textContent==='월드 설정');
      if (!opened && menu) {opened=true; menu.click();}
      else if (!settings && option) {settings=true; option.click();}
    } else if (!pause.disabled && minute>startMinute) {
      if (pause.getAttribute('aria-pressed')!=='true') pause.click();
      window.held=minute;
      observer.disconnect();
    }
  });
  observer.observe(document,{subtree:true,childList:true,attributes:true});
  const events = window.events = [];
  const original = IDBDatabase.prototype.transaction;
  IDBDatabase.prototype.transaction = function(...args) {
    const tx = original.apply(this,args);
    if (this.name !== 'LifeLensContinuingWorld') return tx;
    const row = {mode:tx.mode,start:performance.now()};
    events.push(row);
    for (const event of ['complete','abort']) tx.addEventListener(event,()=>{
      Object.assign(row,{end:performance.now(),event,error:tx.error?.name});
    });
    return tx;
  };
  const put = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = function(...args) {
    if (this.name==='checkpoints') {
      const r=args[0];
      events.push({put:performance.now(),minute:r.minute,chars:r.snapshotBase64.length});
    }
    return put.apply(this,args);
  };
  // Observe exported linear capacity without reading or copying the buffer.
  for (const key of ['instantiate','instantiateStreaming']) {
    const start=WebAssembly[key];
    WebAssembly[key]=async function(...args) {
      const result=await start.apply(this,args);
      const memory=Object.values((result.instance||result).exports).find(x=>x instanceof WebAssembly.Memory);
      if (memory) window.linearBytes=()=>memory.buffer.byteLength;
      return result;
    };
  }
}
const inspect = async page => page.evaluate(async () => {
  const store=await import('/offline-world-store.js');
  const r=await store.readPersistedWorld();
  const bytes=Uint8Array.fromBase64(r.snapshotBase64);
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  return {minute:r.minute,bytes:bytes.length,sha:new Uint8Array(digest).toHex(),wall:r.savedAtWallMs};
});
async function seed(ctx, size) {
  const page=ctx.pages()[0];
  await page.goto(origin+'/blank');
  if (size==='small' && !inputs.small) {
    const raw=await page.evaluate(async()=>{
      const m=await (await import('/runtime/lifelens_core.js')).default();
      const w=new m.LifeLensWebClient();
      if (!w.newGame('777331','',4)) throw Error('new game');
      const snapshot=w.saveSnapshotBase64();
      w.delete();
      return snapshot;
    });
    inputs.small=Buffer.from(raw,'base64');
  }
  const bytes=inputs[size];
  await page.evaluate(async record=>{
    const store=await import('/offline-world-store.js');
    await store.writePersistedWorld(record);
  },{key:'active-world',schemaVersion:1,minute:bytes.readInt32LE(16),worldSeed:bytes.readBigUInt64LE(20).toString(),
    earthOrigin:null,savedAtWallMs:1,snapshotBase64:bytes.toString('base64')});
  const r=await inspect(page);
  assert.equal(r.sha,sha(bytes));
  return r;
}

// Separate OS and CDP loops. A synchronous WASM call can stall the V8 sampler.
async function measure(page, name, action, delay=5) {
  const ctx=page.context(), session=await ctx.newCDPSession(page);
  const browser=await ctx.browser().newBrowserCDPSession();
  const processes=async()=> (await browser.send('SystemInfo.getProcessInfo')).processInfo
    .filter(p=>['browser','renderer'].includes(p.type)).map(p=>[p.type,p.id]);
  let ids=await processes(), running=true;
  const t0=performance.now(), now=()=>Math.round((performance.now()-t0)*10)/10;
  const raw={ids,os:[],v8:[]};
  function rss(pid) {
    try { return Number(read('/proc/'+pid+'/status','utf8').match(/VmRSS:\s+(\d+)/)[1])*1024; }
    catch { return null; }
  }
  // os = [elapsed ms, RSS bytes in ids order...]
  // v8 = [request ms, response ms, used JS, backing store, embedder heap]
  const timer=setInterval(()=>raw.os.push([now(),...ids.map(([,pid])=>rss(pid))]),delay);
  const sample=(async()=>{
    while (running) {
      const t=now();
      const h=await session.send('Runtime.getHeapUsage');
      raw.v8.push([t,now(),h.usedSize,h.backingStorageSize,h.embedderHeapUsedSize]);
      if (running) await sleep(delay);
    }
  })();
  try {
    raw.begin=await page.evaluate(()=>performance.now());
    raw.result=await action();
    raw.end=await page.evaluate(()=>performance.now());
  } finally {
    running=false;
    clearInterval(timer);
    await sample;
    raw.endIds=await processes();
    save(name+'-trace',raw);
    await session.detach();
    await browser.detach();
  }
  const peak=(rows,i)=>Math.max(...rows.map(r=>r[i]));
  return {name,result:raw.result,ms:raw.end-raw.begin,
    heap:peak(raw.v8,2),backing:peak(raw.v8,3),rss:ids.map((p,i)=>[p[0],peak(raw.os,i+1)]),
    stablePids:JSON.stringify(ids.toSorted())===JSON.stringify(raw.endIds.toSorted())};
}
// A real read-only transaction stays ahead of the product writer across two
// 15 s ticks. No intercepted request, data, clock or completion is supplied.
async function holdReader() {
  const db=await new Promise((ok,no)=>{
    const request=indexedDB.open('LifeLensContinuingWorld');
    request.onsuccess=()=>ok(request.result);
    request.onerror=()=>no(request.error);
  });
  const tx=db.transaction('checkpoints','readonly');
  const store=tx.objectStore('checkpoints');
  const stats=window.pressure={start:performance.now(),count:0};
  tx.oncomplete=()=>{stats.end=performance.now();db.close();};
  function keepActive(){
    stats.count++;
    const writer=window.events.find(e=>e.mode==='readwrite');
    if (!writer || performance.now()-writer.start<18000) {
      if (performance.now()-stats.start<43000) store.count().onsuccess=keepActive;
    }
  }
  keepActive();
}
async function ui(name,size,quota,pressure=false) {
  const dir=mkdtempSync(out+'/profile-');
  let ctx=await launch(dir);
  const report={name,size,quota,errors:[]};
  try {
    report.input=await seed(ctx,size);
    await ctx.close();
    ctx=await launch(dir);
    const p=ctx.pages()[0];
    p.on('pageerror',e=>report.errors.push(e.message));
    await p.goto(origin+'/blank');
    const cd=await ctx.newCDPSession(p);
    if (quota) await cd.send('Storage.overrideQuotaForOrigin',{origin,quotaSize:1});
    report.cold=await inspect(p);
    assert.deepEqual(report.cold,report.input);
    await p.addInitScript(observe,report.input.minute);
    await p.goto(origin+'/?view=2.5d',{waitUntil:'domcontentloaded'});
    const wait=fn=>p.waitForFunction(fn,null,{timeout:65000,polling:100});
    try {
      await wait(()=>window.held>0);
      report.ready=await p.evaluate(()=>({held:window.held,time:performance.now(),linear:window.linearBytes?.()}));
      if (pressure) await p.evaluate(holdReader);
      if (quota) {
        await wait(()=>events.some(e=>e.event==='abort'&&e.error==='QuotaExceededError') &&
          document.body.innerText.includes('저장 공간이 부족합니다.'));
        report.notice=await p.locator('.offline-world-banner').innerText();
        report.blocked=await inspect(p);
        assert.deepEqual(report.blocked,report.input);
        await cd.send('Storage.overrideQuotaForOrigin',{origin,quotaSize:128*1024*1024});
      }
      report.auto=await measure(p,name,async()=>{
        await wait(()=>events.some(e=>e.mode==='readwrite'&&e.event==='complete') &&
          !document.body.innerText.includes('저장 공간이 부족합니다.'));
        return p.evaluate(()=>({time:performance.now(),linear:window.linearBytes?.(),events}));
      },15);
      report.committed=await inspect(p);
      assert(report.committed.minute>report.input.minute);
      assert.equal(report.committed.minute,report.auto.result.events.filter(e=>e.put).at(-1).minute);
      if (pressure) {
        report.pressure=await p.evaluate(()=>window.pressure);
        const writers=report.auto.result.events.filter(e=>e.mode==='readwrite');
        assert.equal(writers.length,1);
        assert(report.pressure.end-writers[0].start>=18000);
        await wait(()=>events.filter(e=>e.mode==='readwrite'&&e.event==='complete').length>=2);
        report.repeated=await inspect(p);
        report.after=await p.evaluate(()=>events);
        assert.equal(report.committed.sha,report.repeated.sha);
        assert(report.repeated.wall>report.committed.wall);
      }
      assert.deepEqual(report.errors,[]);
    } catch(e) {
      report.failure=await p.evaluate(()=>({events,text:document.body.innerText.slice(0,400)}));
      throw e;
    }
    await ctx.close();
    ctx=await launch(dir);
    const verify=ctx.pages()[0];
    await verify.goto(origin+'/blank');
    report.reopened=await inspect(verify);
    assert.deepEqual(report.reopened,report.repeated??report.committed);
    console.log(JSON.stringify(report));
  } finally {
    save(name,report);
    await ctx.close();
    rmSync(dir,{recursive:true,force:true});
  }
}
const labels=['A','B','B','A','A','B','B','A'];
async function runUI() {
  if (mode==='pressure') {
    for (const label of ['A','B']) {
      root=label==='A'?pages:local;
      await ui('pressure-'+label,'large',false,true);
    }
    return;
  }
  for (const [i,label] of labels.entries()) {
    if (i>=repetitions) break;
    root=label==='A'?pages:local;
    for (const size of sizes) {
      await ui('app-'+size+'-'+i+label,size,false);
    }
  }
  for (const label of ['B','A']) {
    root=label==='A'?pages:local;
    await ui('quota-'+label,inputs.natural?'natural':'large',true);
  }
}
if (mode!=='module') {
  try {await runUI();} finally {host.close();}
}

// The direct probe loads the repository's two unmodified store/lock modules
// (type erasure only) alongside the selected release's real WASM loader.
async function setup() {
  const store=await import('/offline-world-store.js');
  const locks=await import('/world-writer-lease.js');
  const m=await (await import('/runtime/lifelens_core.js')).default();
  const lease=await locks.acquireWorldWriterLease();
  const initial=await store.readPersistedWorld();
  const w=new m.LifeLensWebClient();
  const hash=async text=>{
    const bytes=Uint8Array.fromBase64(text);
    const sum=await crypto.subtle.digest('SHA-256',bytes);
    return {sha:new Uint8Array(sum).toHex(),bytes:bytes.length};
  };
  const verify=async record=>{
    const saved=await store.readPersistedWorld();
    if (!store.samePersistedCheckpoint(saved,record) || saved.savedAtWallMs!==record.savedAtWallMs)
      throw Error('durable mismatch');
    return {minute:saved.minute,...await hash(saved.snapshotBase64)};
  };
  const restore=text=>{
    if (!w.restoreSnapshotBase64(text)) throw Error('restore rejected');
  };
  const save=(minute,wall)=>({...initial,minute,savedAtWallMs:wall,snapshotBase64:w.saveSnapshotBase64()});
  window.replay=async()=>{
    const rows=[];
    for (const step of [0,1,60]) {
      restore(initial.snapshotBase64);
      if (step) w.runMinutes(step);
      const record=save(initial.minute+step,step+2);
      const info=await hash(record.snapshotBase64);
      const header=new DataView(Uint8Array.fromBase64(record.snapshotBase64.slice(0,40)).buffer);
      if (header.getInt32(16,true)!==record.minute) throw Error('minute mismatch');
      restore(record.snapshotBase64);
      const again=w.saveSnapshotBase64();
      if (record.snapshotBase64!==again) throw Error('roundtrip mismatch at '+step);
      await store.writePersistedWorld(record,undefined,lease);
      rows.push({step,...info,durable:await verify(record)});
    }
    return rows;
  };
  let base;
  window.warm=async()=>{
    base=await store.readPersistedWorld();
    restore(base.snapshotBase64);
    const r=save(base.minute,base.savedAtWallMs+1);
    if (base.snapshotBase64!==r.snapshotBase64) throw Error('warm mismatch');
    await store.writePersistedWorld(r,undefined,lease);
    base=r;
  };
  window.loop=async count=>{
    const runs=[];
    for(let i=0;i<count;i++){
      const start=performance.now();
      const r=await store.readPersistedWorld();
      const loaded=performance.now();
      restore(r.snapshotBase64);
      const restored=performance.now();
      const next=save(r.minute,r.savedAtWallMs+1);
      const captured=performance.now();
      const cas=i%4===1 || i%4===2;
      await store.writePersistedWorld(next,cas?r:undefined,lease);
      const done=performance.now();
      if (next.snapshotBase64!==r.snapshotBase64) throw Error('paused mismatch');
      runs.push({cas,start,read:loaded-start,restore:restored-loaded,encode:captured-restored,
        write:done-captured,end:done,linear:window.linearBytes()});
      base=next;
    }
    return runs;
  };
  window.conflict=async()=>{
    const predecessor=base;
    const first=save(base.minute,base.savedAtWallMs+1);
    const second=save(base.minute,base.savedAtWallMs+2);
    const attempts=await Promise.allSettled([first,second].map(r=>store.writePersistedWorld(r,base,lease)));
    const winner=attempts.findIndex(a=>a.status==='fulfilled');
    if (attempts.filter(a=>a.status==='fulfilled').length!==1) throw Error('CAS winner count');
    base=[first,second][winner];
    const lost=attempts[1-winner].reason.message;
    const rejected=async (record,cas)=>{
      try {await store.writePersistedWorld(record,cas,lease);}
      catch(e){return e.message;}
      throw Error('unexpected commit');
    };
    const stale=await rejected({...base,savedAtWallMs:200},predecessor);
    const corrupt=await rejected({...base,snapshotBase64:'!'+base.snapshotBase64.slice(1)});
    lease.release();
    const released=await rejected({...base,savedAtWallMs:201});
    return {winner,lost,stale,corrupt,released,wall:base.savedAtWallMs,final:await verify(base)};
  };
}
async function probe(name,size) {
  const dir=mkdtempSync(out+'/module-');
  let ctx=await launch(dir);
  const report={name,size};
  try {
    report.input=await seed(ctx,size);
    await ctx.close();
    ctx=await launch(dir);
    const p=ctx.pages()[0];
    await p.addInitScript(observe);
    await p.goto(origin+'/blank');
    report.cold=await inspect(p);
    assert.deepEqual(report.cold,report.input);
    await p.evaluate(setup);
    report.replay=await p.evaluate(()=>window.replay());
    const other=await ctx.newPage();
    await other.goto(origin+'/blank');
    report.busy=await other.evaluate(async()=>{
      try {await (await import('/world-writer-lease.js')).acquireWorldWriterLease();}
      catch(e){return e.message;}
    });
    assert.match(report.busy,/다른 탭/);
    await other.close();
    await p.evaluate(()=>window.warm());
    const cd=await ctx.newCDPSession(p);
    await cd.send('HeapProfiler.collectGarbage');
    report.measured=await measure(p,name,()=>p.evaluate(()=>window.loop(8)),2);
    report.events=await p.evaluate(()=>window.events);
    report.cas=await p.evaluate(()=>window.conflict());
    assert.match(report.cas.lost,/달라져/);
    assert.match(report.cas.stale,/달라져/);
    assert.match(report.cas.released,/잠금/);
    assert.match(report.cas.corrupt,/유효하지/);
    await ctx.close();
    ctx=await launch(dir);
    const check=ctx.pages()[0];
    await check.goto(origin+'/blank');
    report.reopened=await inspect(check);
    assert.equal(report.reopened.sha,report.replay.at(-1).sha);
    assert.equal(report.reopened.wall,report.cas.wall);
    assert.equal(report.reopened.minute,report.input.minute+60);
    console.log(JSON.stringify(report));
    return report;
  } finally {
    save(name,report);
    await ctx.close();
    rmSync(dir,{recursive:true,force:true});
  }
}
if (mode==='module') {
  const expected={};
  try {
    for (const [i,label] of labels.entries()) {
      if (i>=repetitions) break;
      root=label==='A'?pages:local;
      for (const size of sizes) {
        const row=await probe('direct-'+size+'-'+i+label,size);
        expected[size]??=row.replay;
        assert.deepEqual(row.replay,expected[size]);
      }
    }
  } finally {host.close();}
}
