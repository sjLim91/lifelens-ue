import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { StringDecoder } from 'node:string_decoder';
import { setTimeout as delay } from 'node:timers/promises';

// Validation-only; never navigate or inject into a production/user browser.
const origin = 'http://127.0.0.1:4194';
const runPage = origin + '/?view=2.5d';
const dbName = 'LifeLensContinuingWorld', storeName = 'checkpoints';
const cancelBanner = '월드 저장 실패: 저장이 취소됐습니다.';
const legacyBanner = '월드 재현 실패: 재현하기 전 현재 시드의 저장본을 확인하지 못했습니다. 기존 월드의 저장본은 유지했습니다.';
const replayAlert = '재현을 저장하지 못했습니다. 기존 월드를 교체하지 않았습니다.';
const productPins = {
  baseline: '93f5b22c4ad1700fe1cf007f5c4b201dbfd81fe9',
  candidate: '0e3227f11b9ba70e5aadce8f0c5773580f53c807',
};


// Use the same platform-font and cmap checks as D17's isolated Noto proof.
const textHangul = string => [...string].filter(c=>/\p{Script=Hangul}/u.test(c))
  .map(c=>c.codePointAt(0));
const allHangul = [...new Set([cancelBanner, legacyBanner, replayAlert].flatMap(textHangul))];
const nameKey = s => s.trim().toLowerCase();
const hasPoint = (face, point) => face.ranges.some(([a,b])=>point>=a&&point<=(b??a));

function chromeEnvironment(input) {
  const env = Object.fromEntries(['PATH','HOME','TMPDIR','LANG','LC_ALL'].filter(k=>input[k]).map(k=>[k,input[k]]));
  if (input.C04_ISOLATED_FONT_ROOT) {
    assert(input.RUNNER_TEMP,'Missing official runner temporary root');
    const root=resolve(input.C04_ISOLATED_FONT_ROOT);
    assert.equal(root,input.C04_ISOLATED_FONT_ROOT,'Noncanonical isolated font root');
    assert(dirname(root)===resolve(input.RUNNER_TEMP)&&/^c04-font\.[A-Za-z0-9]+$/.test(basename(root)),
      'Unverified isolated font root');
    for (const [key,value] of [['XDG_DATA_HOME',join(root,'unpacked/usr/share')],['XDG_CACHE_HOME',join(root,'cache')]]) {
      assert.equal(input[key],value,'Invalid scoped '+key);
      env[key]=value;
    }
  }
  return env;
}

function fontconfig(env) {
  const r=spawnSync('fc-list',['--format','%{postscriptname}\t%{family}\t%{index}\t%{charset}\n'],
    {encoding:'utf8',timeout:8000,maxBuffer:4*1024*1024,env});
  assert(!r.error&&r.status===0,'FONTCONFIG_UNVERIFIED: '+(r.error?.message??r.status));
  const faces=r.stdout.trim().split('\n').flatMap(line=>{
    const [name,family,index,charset]=line.split('\t');
    if (!name||!charset) return [];
    const tokens=charset.trim().split(/\s+/);
    assert(tokens.every(t=>/^[\da-f]+(?:-[\da-f]+)?$/i.test(t)),'Invalid Fontconfig charset');
    const ranges=tokens.map(s=>s.split('-').map(n=>parseInt(n,16)));
    return [{ps:nameKey(name),family,index,ranges}];
  });
  assert(faces.length,'FONTCONFIG_UNVERIFIED: empty inventory');
  return faces;
}

function fontInventory(faces) {
  const matches=faces.filter(f=>allHangul.every(c=>hasPoint(f,c))).map(({ps,family,index})=>({ps,family,index}));
  return {scope:'OS font inventory only; actual visible label proof requires CDP',required:allHangul.length,count:faces.length,matches};
}

function glyphProof(text, usage, faces) {
  const points=textHangul(text), unique=[...new Set(points)];
  assert(points.length&&Array.isArray(usage),'PLATFORM_FONTS_UNVERIFIED');
  const rows=usage.filter(r=>r.isCustomFont===false&&Number.isSafeInteger(r.glyphCount)&&r.glyphCount>0&&r.postScriptName)
    .map(r=>({r,matches:faces.filter(f=>f.ps===nameKey(r.postScriptName))}));
  // Use the reported PostScript face(s), never infer from a generic family.
  const covers=(row,cp)=>row.matches.length>0&&row.matches.every(f=>hasPoint(f,cp));
  const missing=unique.filter(cp=>!rows.some(row=>covers(row,cp))).map(cp=>'U+'+cp.toString(16).toUpperCase());
  const proven=rows.filter(row=>unique.some(cp=>covers(row,cp))).reduce((n,row)=>n+row.r.glyphCount,0);
  return {text,required:points.length,proven,missing,usage,pass:missing.length===0&&proven>=points.length};
}

function renderedLabel(selector, text, interactive) {
  const matches=document.querySelectorAll(selector);
  if(matches.length!==1)return null;
  const node=matches[0];
  if(node.textContent.trim()!==text||!node.checkVisibility({opacityProperty:true,visibilityProperty:true,contentVisibilityAuto:true}))return null;
  const range=document.createRange();
  range.selectNodeContents(node);
  const rects=[...range.getClientRects()].filter(r=>r.width>0&&r.height>0);
  if(!rects.length||!rects.every(r=>r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight))return null;
  // The CSS banner intentionally has pointer-events:none. Keep its CSS and
  // use its actual layout + visible PNG; use hit testing for the modal alert.
  if(interactive&&!rects.every(r=>node.contains(document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2))))return null;
  return node;
}

function installFirstAbortProbe(expectedOrigin, env = globalThis) {
  if (env.location.origin !== expectedOrigin || env.location.pathname !== '/') return;
  const originalPut = env.IDBObjectStore.prototype.put;
  const state = { hold: true, attempts: [], aborts: [], completions: [] };
  env.IDBObjectStore.prototype.put = function(...args) {
    const tx = this.transaction;
    if (tx.db.name !== 'LifeLensContinuingWorld' || tx.mode !== 'readwrite'
        || this.name !== 'checkpoints' || args[0]?.key !== 'active-world') {
      return Reflect.apply(originalPut, this, args);
    }
    const { worldSeed, minute } = args[0];
    const attempt = { n: state.attempts.length + 1, worldSeed, minute, heldAtPut: state.hold };
    state.attempts.push(attempt);
    const req = Reflect.apply(originalPut, this, args);
    tx.addEventListener('abort', event => state.aborts.push({
      n: attempt.n, trusted: event.isTrusted, errorName: tx.error?.name ?? null,
    }), { once: true });
    tx.addEventListener('complete', event => state.completions.push({
      n: attempt.n, trusted: event.isTrusted, errorName: tx.error?.name ?? null,
    }), { once: true });
    if (attempt.heldAtPut) req.addEventListener('success', event => {
      // Let the real request succeed, then roll back the real transaction before
      // commit. Neither the request result nor an exception is fabricated.
      attempt.putSuccessTrusted = event.isTrusted;
      tx.abort();
    }, { once: true });
    return req;
  };
  env.__lifeLensC04Probe = state;
}

async function readProof() {
  const r = indexedDB.open('LifeLensContinuingWorld', 1);
  const db = await new Promise((ok, fail) => {
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
    r.onupgradeneeded = () => { r.transaction.abort(); fail(Error('App did not create world storage')); };
  });
  try {
    const tx = db.transaction('checkpoints', 'readonly');
    const s = tx.objectStore('checkpoints'), count = s.count(), get = s.get('active-world');
    const rec = await new Promise((ok, fail) => {
      tx.oncomplete = () => ok({ count: count.result, row: get.result });
      tx.onabort = () => fail(tx.error ?? Error('proof read aborted'));
    });
    if (!rec.row) return { count: rec.count, row: null };
    const { worldSeed, minute, snapshotBase64 } = rec.row;
    const bytes = Uint8Array.from(atob(snapshotBase64), c => c.charCodeAt(0));
    const d = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    return { count: rec.count, row: {
      worldSeed, minute, bytes: bytes.length,
      sha256: [...d].map(b => b.toString(16).padStart(2, '0')).join(''),
    } };
  } finally { db.close(); }
}

function sandboxOkay(text, rows) {
  return text.includes('You are adequately sandboxed.')
    && ['pid namespaces', 'seccomp-bpf sandbox'].every(name =>
      rows.some(([k, v]) => k.toLowerCase() === name && v === 'Yes'));
}

function verifyReplay({ mode, original, banner, alert, before, after, attempts, aborts, completions, dialogs, seed }) {
  assert.equal(original, cancelBanner);
  if (mode === 'candidate') assert.equal(banner, original, 'candidate must retain the first save failure');
  else assert.equal(banner, legacyBanner, 'baseline must exhibit the specific wrong durable-save claim');
  assert.equal(alert, replayAlert);
  assert.deepEqual(before, { count: 0, row: null });
  assert.deepEqual(after, before);
  assert.equal(attempts.length, 1, 'periodic/bystander write raced the replay; result is inconclusive');
  assert.equal(attempts[0].worldSeed, seed);
  assert.equal(attempts[0].putSuccessTrusted, true);
  assert.deepEqual(aborts, [{ n: 1, trusted: true, errorName: null }]);
  assert.deepEqual(completions, []);
  assert.equal(dialogs, 1);
}

function selfTest() {
  class Store {
    constructor(name, tx) { this.name = name; this.transaction = tx; }
    put(v) { this.v = v; this.req = new EventTarget(); return this.req; }
  }
  const env = { location: { origin, pathname: '/' }, IDBObjectStore: Store };
  installFirstAbortProbe(origin, env);
  function createTx(dbName) {
    return Object.assign(new EventTarget(), {
      db: { name: dbName }, mode: 'readwrite', error: null,
      abort() { this.dispatchEvent(new Event('abort')); },
    });
  }
  const tx = createTx(dbName), s = new Store(storeName, tx);
  new Store(storeName, createTx('other')).put({ key: 'active-world' }).dispatchEvent(new Event('success'));
  s.put({ key: 'another' }).dispatchEvent(new Event('success'));
  assert.deepEqual(env.__lifeLensC04Probe.attempts, []);
  s.put({ key: 'active-world', worldSeed: '42', minute: 1 }).dispatchEvent(new Event('success'));
  assert.deepEqual(env.__lifeLensC04Probe.attempts, [{ n: 1, worldSeed: '42', minute: 1, heldAtPut: true, putSuccessTrusted: false }]);
  assert.deepEqual(env.__lifeLensC04Probe.aborts, [{ n: 1, trusted: false, errorName: null }]);
  env.__lifeLensC04Probe.hold = false;
  const tx2 = createTx(dbName);
  new Store(storeName, tx2).put({ key: 'active-world', worldSeed: '42', minute: 2 }).dispatchEvent(new Event('success'));
  tx2.dispatchEvent(new Event('complete'));
  assert.equal(env.__lifeLensC04Probe.aborts.length, 1);
  assert.deepEqual(env.__lifeLensC04Probe.completions, [{ n: 2, trusted: false, errorName: null }]);
  assert(sandboxOkay('You are adequately sandboxed.', [['PID namespaces','Yes'],['Seccomp-BPF sandbox','Yes']]));
  assert(!sandboxOkay('You are adequately sandboxed.', [['PID namespaces','Yes'],['Seccomp-BPF sandbox','No']]));
  const empty = { count: 0, row: null };
  const proof = { mode:'candidate', original: cancelBanner, banner: cancelBanner, alert: replayAlert, before:empty,after:empty, seed:'42', attempts:[{worldSeed:'42',putSuccessTrusted:true}], aborts:[{n:1,trusted:true,errorName:null}], completions:[], dialogs:1 };
  verifyReplay(proof);
  verifyReplay({ ...proof, mode:'baseline', banner:legacyBanner });
  for (const bad of [{ banner:legacyBanner }, { aborts:env.__lifeLensC04Probe.aborts },
    { after:{count:1,row:{}} }, { attempts:[{},{}] }, { dialogs:0 }])
    assert.throws(() => verifyReplay({ ...proof, ...bad }));
  const fontRoot='/runner/temp/c04-font.Xz78';
  const scoped={PATH:'/usr/bin',HOME:'/runner',RUNNER_TEMP:'/runner/temp',C04_ISOLATED_FONT_ROOT:fontRoot,
    XDG_DATA_HOME:fontRoot+'/unpacked/usr/share',XDG_CACHE_HOME:fontRoot+'/cache'};
  assert.deepEqual(chromeEnvironment(scoped),{PATH:'/usr/bin',HOME:'/runner',
    XDG_DATA_HOME:scoped.XDG_DATA_HOME,XDG_CACHE_HOME:scoped.XDG_CACHE_HOME});
  assert.throws(()=>chromeEnvironment({...scoped,XDG_CACHE_HOME:'/unexpected'}));
  assert.throws(()=>chromeEnvironment({...scoped,C04_ISOLATED_FONT_ROOT:'/unexpected/c04-font.Xz78'}));
  const rows=[{postScriptName:'NotoSansCJKkr',isCustomFont:false,glyphCount:textHangul(cancelBanner).length}];
  const faces=[{ps:'notosanscjkkr',ranges:[[0xac00,0xd7a3]]}];
  assert(glyphProof(cancelBanner,rows,faces).pass);
  assert(!glyphProof(cancelBanner,[{...rows[0],isCustomFont:true}],faces).pass);
  assert(!glyphProof(cancelBanner,[{...rows[0],glyphCount:1}],faces).pass);
  assert(!glyphProof(cancelBanner,[{...rows[0],postScriptName:'UnknownFont'}],faces).pass);
  assert(!glyphProof(cancelBanner,rows,[...faces,{ps:'notosanscjkkr',ranges:[[0x10,0x7f]]}]).pass);
  console.log('Self-test PASS; rejects non-native aborts, unscoped font paths, wrong/custom faces and missing glyph evidence. No browser was run.');
}

async function main() {
  if (process.argv[2] === '--self-test') return selfTest();
  if (process.argv[2] === '--inventory-preflight') {
    const inventory=fontInventory(fontconfig(chromeEnvironment(process.env)));
    console.log(JSON.stringify(inventory));
    if (!inventory.matches.length) process.exitCode=1;
    return;
  }
  const [chrome, out, mode, expectedCore] = process.argv.slice(2);
  assert(chrome?.startsWith('/') && ['google-chrome','google-chrome-stable'].includes(basename(chrome)));
  assert(out && Object.hasOwn(productPins, mode) && /^[0-9a-f]{40}$/.test(expectedCore ?? ''));
  assert(process.getuid() !== 0, 'normal sandbox requires unprivileged runner');
  assert.equal(process.env.GITHUB_ACTIONS, 'true');
  assert.equal(process.env.GITHUB_EVENT_NAME, 'workflow_dispatch');
  assert.equal(process.env.GITHUB_REPOSITORY, 'sjLim91/lifelens-ue');
  assert.equal(process.env.C04_OBSERVER_SOURCE_BLOB, productPins[mode], 'workflow must pin and verify exact observer source');
  const marker = origin + '/runtime/RUNTIME_COMMIT.txt';
  const markerResponse = await fetch(marker, { redirect: 'error', signal: AbortSignal.timeout(3500) });
  assert.equal(markerResponse.status, 200);
  assert.equal((await markerResponse.text()).trim(), expectedCore);
  mkdirSync(out, { recursive:true });
  const output = { mode, core: expectedCore, observerBlob: productPins[mode], scope:'isolated synthetic world boot, native IDB abort, mobile viewport only', outcome:'STOPPED', errors: [], blockedExternalOrigins: [] };
  const profile = mkdtempSync(join(process.env.RUNNER_TEMP ?? tmpdir(), 'lifelens-c04-1556-'));
  const env=chromeEnvironment(process.env), faces=fontconfig(env);
  output.fontEnvironment={...fontInventory(faces),scoped:!!process.env.C04_ISOLATED_FONT_ROOT};
  assert(output.fontEnvironment.matches.length,'No platform face covers the scoped Hangul strings');
  output.koreanFonts={};
  const child = spawn(chrome, ['--headless=new','--lang=en-US','--no-first-run','--disable-background-networking','--remote-debugging-pipe','--user-data-dir='+profile,'about:blank'],
    {env,stdio:['ignore','ignore','pipe','pipe','pipe']});
  const exited = new Promise(ok => child.once('close',ok));
  let alive=true; exited.then(() => { alive=false; });
  let err, wireText='', stderr='', next=0, session, dialogExpected, dialogs=0;
  const pending = new Map(), decoder = new StringDecoder('utf8');
  const fail = e => { err ??= e; for (const p of pending.values()) p.reject(err); pending.clear(); };
  exited.then(() => fail(Error('Chrome exited')));
  function send(method, params={}, sessionId=undefined) {
    if (err) return Promise.reject(err);
    return new Promise((resolve,reject) => {
      const id=++next;
      const t=setTimeout(()=>{ pending.delete(id); reject(Error('CDP timeout: '+method)); },id===1?20000:6000);
      pending.set(id, { resolve:v=>{clearTimeout(t);resolve(v);}, reject:e=>{clearTimeout(t);reject(e);} });
      child.stdio[3].write(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})})+'\0', e=>{if(e) fail(e);});
    });
  }
  child.on('error',fail);
  for (const i of [3,4]) child.stdio[i].on('error',fail);
  child.stderr.setEncoding('utf8').on('data',v=>{
    stderr=(stderr+v).slice(-3500);
    if (/no usable sandbox|remote debugging .* (?:not allowed|disabled|disallowed).*policy/i.test(stderr))
      fail(Error('Normal Chrome sandbox or permitted diagnostics refused; no fallback'));
  });
  child.stdio[4].on('data',v=>{
    wireText+=decoder.write(v);
    try {
      for (let at; (at=wireText.indexOf('\0'))!==-1;) {
        const m=JSON.parse(wireText.slice(0,at)); wireText=wireText.slice(at+1);
        if (m.id) {
          const p=pending.get(m.id); pending.delete(m.id);
          if (m.error) p?.reject(Error(m.error.message)); else p?.resolve(m.result);
        }
        if (m.sessionId!==session) continue;
        const q=m.params;
        if (m.method==='Fetch.requestPaused') {
          const destination=new URL(q.request.url);
          if (destination.origin!==origin) {
            output.blockedExternalOrigins.push(destination.origin);
            void send('Fetch.failRequest',{requestId:q.requestId,errorReason:'BlockedByClient'},session).catch(fail);
          } else void send('Fetch.continueRequest',{requestId:q.requestId},session).catch(fail);
        }
        if (m.method==='Page.javascriptDialogOpening') {
          if (q.type!=='confirm'||!dialogExpected||q.message!==dialogExpected||dialogs!==0) {
            fail(Error('Unexpected dialogue; never approve arbitrary prompts')); continue;
          }
          ++dialogs;
          void send('Page.handleJavaScriptDialog',{accept:true},session).catch(fail);
        }
        if (m.method==='Runtime.exceptionThrown') output.errors.push(q.exceptionDetails?.text??'Runtime exception');
        if (m.method==='Runtime.consoleAPICalled'&&q.type==='error') output.errors.push(q.args?.[0]?.value??'Console error');
      }
    } catch(e){ fail(e); }
  });
  async function evaluate(expression, awaitPromise=false) {
    const r=await send('Runtime.evaluate',{expression,awaitPromise,returnByValue:true},session);
    assert(!r.exceptionDetails,'Page evaluation threw: '+r.exceptionDetails?.text);
    return r.result.value;
  }
  async function wait(label, check, ms=4000) {
    const end=Date.now()+ms;
    do {
      if(err) throw err;
      assert.deepEqual(output.errors,[]);
      const val=await check(); if(val) return val; await delay(50);
    } while(Date.now()<end);
    throw Error('Timed out: '+label);
  }
  async function open(browserContextId) {
    const t=await send('Target.createTarget',{url:'about:blank',...(browserContextId?{browserContextId}:{})});
    ({sessionId:session}=await send('Target.attachToTarget',{targetId:t.targetId,flatten:true}));
    await send('Page.enable',{},session);
    return t.targetId;
  }
  async function tap(selector, text) {
    const point=await wait('visible, unobstructed control: '+text,()=>evaluate("("+(function(sel,label) {
      const matches=[...document.querySelectorAll(sel)].filter(n=>!n.disabled&&
        n.getClientRects().length&&n.textContent.replace(/\s+/g,' ').trim().includes(label));
      if (matches.length!==1) return false;
      const n=matches[0], r=n.getBoundingClientRect(), x=r.left+r.width/2,y=r.top+r.height/2;
      return n.contains(document.elementFromPoint(x,y))?{x,y}:false;
    }).toString()+")("+JSON.stringify(selector)+","+JSON.stringify(text)+")"));
    await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]},session);
    await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]},session);
  }
  const dbProof=()=>evaluate('('+readProof.toString()+')()',true);
  const bannerSel='.offline-world-banner[role=status]';
  const replayAlertSel='dialog[open] .mobile-seed-detail [role=alert]';
  async function recordFont(key,selector,expected,interactive=false) {
    assert(expected===cancelBanner||expected===legacyBanner||expected===replayAlert);
    const r=await send('Runtime.evaluate',{expression:'('+renderedLabel.toString()+')('+
      [selector,expected,interactive].map(x=>JSON.stringify(x)).join(',')+')',returnByValue:false},session);
    const objectId=r.result?.objectId;
    assert(!r.exceptionDetails&&objectId,'Expected laid-out label not found: '+key);
    try {
      const {nodeId}=await send('DOM.requestNode',{objectId},session);
      assert(nodeId>0,'No CDP node for actual label: '+key);
      const {fonts}=await send('CSS.getPlatformFontsForNode',{nodeId},session);
      const proof=glyphProof(expected,fonts,faces);
      output.koreanFonts[key]=proof;
      assert(proof.pass,'Actual Hangul platform glyph coverage not established: '+key);
    } finally { await send('Runtime.releaseObject',{objectId},session); }
  }
  const bannerNow=()=>evaluate('document.querySelector('+JSON.stringify(bannerSel)+')?.textContent ?? ""');
  async function shot(name) {
    const r=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false},session);
    const png=Buffer.from(r.data,'base64');
    assert(png.length>1000&&png.readUInt32BE(16)===390&&png.readUInt32BE(20)===844);
    writeFileSync(join(out,name+'.png'),png);
    return createHash('sha256').update(png).digest('hex');
  }
  try {
    output.browser=(await send('Browser.getVersion')).product;
    const attestation=await open();
    await send('Page.navigate',{url:'chrome://sandbox/'},session);
    output.sandbox=await wait('sandbox health',()=>evaluate("location.href==='chrome://sandbox/' && document.querySelector('tr') && ({text:document.body.innerText,rows:[...document.querySelectorAll('tr')].map(r=>[...r.cells].map(c=>c.innerText.trim()))})"));
    assert(sandboxOkay(output.sandbox.text,output.sandbox.rows),'Normal PID namespace and seccomp-BPF not proven');
    await send('Target.closeTarget',{targetId:attestation});
    const {browserContextId}=await send('Target.createBrowserContext',{disposeOnDetach:true});
    await open(browserContextId);
    await send('Runtime.enable',{},session);
    await send('Fetch.enable',{patterns:[{urlPattern:'http://*'},{urlPattern:'https://*'}]},session);
    await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true},session);
    await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1},session);
    await send('Page.navigate',{url:marker},session);
    await wait('marker isolation',()=>evaluate('location.href==='+JSON.stringify(marker)+' && document.body?.textContent.trim()==='+JSON.stringify(expectedCore)));
    output.initial=await evaluate('(async()=>({databases:await indexedDB.databases(),session:sessionStorage.length,local:localStorage.length}))()',true);
    assert.deepEqual(output.initial,{databases:[],session:0,local:0});
    await send('Page.addScriptToEvaluateOnNewDocument',{source:'('+installFirstAbortProbe.toString()+')('+JSON.stringify(origin)+')'},session);
    const navigation=await send('Page.navigate',{url:runPage},session);
    assert(!navigation.errorText,navigation.errorText);
    const boot=await wait('Core started, native first write abort observed',()=>evaluate("document.querySelector('#status')?.textContent.includes('시뮬레이션 코어 연결됨') && window.__lifeLensC04Probe?.aborts.length===1 && !!document.querySelector('.offline-world-banner')"),18000);
    assert(boot);
    const original=await bannerNow(), before=await dbProof();
    assert.equal(original,cancelBanner);
    assert.deepEqual(before,{count:0,row:null});
    await send('DOM.enable',{},session);
    await send('CSS.enable',{},session);
    await send('DOM.getDocument',{depth:0},session);
    assert.equal(await evaluate('document.fonts.ready.then(() => true)',true),true,'Fonts not ready');
    await recordFont('firstAbortBanner',bannerSel,original);
    output.firstAbortShot=await shot(mode+'-first-abort');
    await tap('.mobile-navigation button','메뉴');
    await tap('dialog[open] .mobile-world-summary button','현재 시드');
    const seed=await wait('concrete seed label',()=>evaluate("document.querySelector('.mobile-seed-detail > strong')?.textContent.match(/^#([0-9]+)$/)?.[1]"));
    dialogExpected='현재 세계를 종료하고 시드 #'+seed+'로 처음부터 재현할까요?';
    await tap('dialog[open] .mobile-seed-detail button','이 시드로 재현');
    const alert=await wait('explicit replay failure alert',()=>evaluate("document.querySelector('dialog[open] .mobile-seed-detail [role=alert]')?.textContent.trim()"));
    const banner=await bannerNow(), after=await dbProof();
    const {attempts,aborts,completions}=await evaluate('window.__lifeLensC04Probe');
    output.replay={mode,original,banner,alert,before,after,attempts,aborts,completions,dialogs,seed};
    verifyReplay(output.replay);
    await recordFont('replayRejection',replayAlertSel,alert,true);
    output.replayShot=await shot(mode+'-replay-rejected');
    await tap('dialog[open] .mobile-modal-close','×');
    await wait('mobile confirmation dismissed without navigation',()=>evaluate('!document.querySelector("dialog[open]")&&location.href==='+JSON.stringify(runPage)));
    assert.equal(await bannerNow(),banner);
    await recordFont('postReplayBanner',bannerSel,banner);
    output.bannerShot=await shot(mode+'-notice-after-close');
    if (mode==='candidate') {
      const gate=await evaluate('(()=>{const p=window.__lifeLensC04Probe;if(p.attempts.length!==1||p.completions.length!==0)return false;p.hold=false;return true})()');
      assert(gate,'a different write raced the recovery boundary');
      await wait('next ordinary periodic commit and warning clear',()=>evaluate("window.__lifeLensC04Probe?.completions.length===1 && !document.querySelector('.offline-world-banner')"),17000);
      const p=await evaluate('window.__lifeLensC04Probe'), recovered=await dbProof();
      output.recovery={stats:p,db:recovered,notice:await bannerNow()};
      assert.equal(p.attempts.length,2);
      assert.equal(p.attempts[1].heldAtPut,false);
      assert.equal(p.aborts.length,1);
      assert.deepEqual(p.completions,[{n:2,trusted:true,errorName:null}]);
      assert.equal(recovered.count,1);
      assert.equal(recovered.row?.worldSeed,seed);
      assert.equal(recovered.row?.minute,p.attempts[1].minute);
      assert(recovered.row?.bytes>0);
      assert.match(recovered.row.sha256,/^[0-9a-f]{64}$/);
      assert.equal(output.recovery.notice,'');
      output.recoveryShot=await shot(mode+'-next-save-clears-warning');
    }
    await send('Target.disposeBrowserContext',{browserContextId});
    assert.deepEqual(output.errors,[]);
    assert.deepEqual(output.blockedExternalOrigins,[],'candidate or baseline attempted a non-loopback HTTP(S) dependency');
    output.outcome=mode==='baseline'?'REPRODUCED_EXACT_WRONG_NOTICE':'PASS_ACTUAL_IDB_ABORT_AND_RECOVERY';
  } catch(e) {
    output.failure=e.message; throw e;
  } finally {
    if(alive&&!err) void send('Browser.close').catch(()=>{});
    if(alive) await Promise.race([exited,delay(1400)]);
    if(alive){ child.kill('SIGTERM'); await Promise.race([exited,delay(1400)]); }
    if(!alive) rmSync(profile,{recursive:true,force:true});
    else { output.outcome='STOPPED'; output.failure='Chrome did not close'; process.exitCode=1; }
    output.stderr=stderr;
    writeFileSync(join(out,mode+'-probe.json'),JSON.stringify(output,null,2)+'\n');
  }
}
await main();
