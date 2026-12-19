
import assert from 'node:assert/strict';
import { collectKoreanFontEvidence } from './p15-korean-font-probe.mjs';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { StringDecoder } from 'node:string_decoder';
import { setTimeout as delay } from 'node:timers/promises';

const NOTE = '이동 지표는 생애 상태를 나타내며, 실제 이동 속도가 아닙니다.';
const SEED = '874213954';
const PROFILES = /^(?:yes)$/i;
const FIRST_HANDSHAKE_MS = 30000;
const COMMAND_MS = 9000;
const ORIGINAL_PROBE_WALL_MS = 100000;
function remainingApplicationMs(firstMs) {
  return ORIGINAL_PROBE_WALL_MS - Math.min(COMMAND_MS, Math.max(0, firstMs));
}
function explicitChromeRefusal(stderr) {
  return /no usable sandbox|running as root without --no-sandbox|remote debugging (?:is )?(?:not allowed|disabled|disallowed) by (?:enterprise )?policy|remote debugging requires a non-default data directory/i.test(stderr);
}
const clean = text => String(text ?? '').replace(/\s+/g, ' ').trim();
function readFrames(onFrame) {
  const decoder = new StringDecoder('utf8');
  let pending = '';
  return chunk => {
    pending += decoder.write(chunk);
    assert(pending.length < 16 * 1024 * 1024, 'CDP frame exceeds limit');
    let end;
    while ((end = pending.indexOf('\0')) !== -1) {
      const frame = pending.slice(0, end);
      pending = pending.slice(end + 1);
      if (frame) onFrame(JSON.parse(frame));
    }
  };
}

function checkSandbox({ body, rows }) {
  assert(body.includes('You are adequately sandboxed.'), 'SANDBOX_UNVERIFIED: Chromium did not affirm its sandbox');
  const yes = label => rows.some(([key, val]) => key.toLowerCase() === label && PROFILES.test(val));
  assert(yes('pid namespaces') && yes('seccomp-bpf sandbox'),
    'SANDBOX_UNVERIFIED: PID namespace and seccomp-BPF must both be enabled');
}

function visibleGeometry(el, modal, dialog, viewport, css, hit) {
  const hidden = why => ({ visible: false, why });
  if (!el?.isConnected || !dialog?.open || !modal || !dialog.contains(modal) || !modal.contains(el) ||
      el.closest('dialog') !== dialog) return hidden('outside the current modal');
  const box = r => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
  const intersect = (a, b, x = true, y = true) => ({
    left: x ? Math.max(a.left, b.left) : a.left,
    top: y ? Math.max(a.top, b.top) : a.top,
    right: x ? Math.min(a.right, b.right) : a.right,
    bottom: y ? Math.min(a.bottom, b.bottom) : a.bottom,
  });
  const clipping = value => /^(auto|scroll|hidden|clip)$/.test(value);
  let clip = intersect(viewport, box(modal.getBoundingClientRect()));
  for (let ancestor = el; ancestor; ancestor = ancestor.parentElement) {
    const style = css(ancestor);
    if (ancestor.hidden || style.display === 'none' || style.visibility !== 'visible' ||
        Number(style.opacity) === 0 || style.contentVisibility === 'hidden') return hidden('CSS-hidden ancestor');
    if (ancestor !== el && (clipping(style.overflowX) || clipping(style.overflowY))) {
      const r = ancestor.getBoundingClientRect();
      const left = r.left + ancestor.clientLeft, top = r.top + ancestor.clientTop;
      clip = intersect(clip, {left, top, right: left + ancestor.clientWidth, bottom: top + ancestor.clientHeight},
        clipping(style.overflowX), clipping(style.overflowY));
    }
    if (ancestor === dialog) break;
  }
  for (const r of el.getClientRects()) {
    const clipped = intersect(clip, box(r));
    const w = clipped.right - clipped.left, h = clipped.bottom - clipped.top;
    if (!(w > 0 && h > 0)) continue;
    for (const [x,y] of [[.5,.5],[.25,.5],[.75,.5],[.5,.25],[.5,.75]]) {
      const point = [clipped.left + w*x, clipped.top + h*y];
      const target = hit(...point);
      if (target === el || el.contains(target)) return {visible: true, area: w*h, rect: clipped, point};
    }
  }
  return hidden('offscreen, clipped or covered');
}

function geometrySelfTest() {
  const rect = (left,top,right,bottom) => ({left,top,right,bottom});
  const vp = rect(0,0,390,844);
  const mk = (parent,r) => ({parentElement:parent,r,isConnected:true,clientLeft:0,clientTop:0,
    get clientWidth(){return this.r.right-this.r.left;}, get clientHeight(){return this.r.bottom-this.r.top;},
    getBoundingClientRect(){return this.r;},getClientRects(){return [this.r];},
    contains(el){for(let a=el;a;a=a.parentElement)if(a===this)return true;return false;},
    closest(){return dialog;}});
  const dialog=mk(null,vp);dialog.open=true;
  const modal=mk(dialog,rect(0,440,390,844));
  const scroller=mk(modal,rect(10,510,380,825));scroller.scrolling=true;
  const title=mk(modal,rect(30,450,360,495));
  const note=mk(scroller,rect(16,660,370,690));
  const style = e => ({display:'block',visibility:e.invisible?'hidden':'visible',opacity:'1',
    overflowX:'visible',overflowY:e.scrolling?'auto':'visible'});
  const hit=(x,y)=>[title,note].find(e=>x>=e.r.left&&x<e.r.right&&y>=e.r.top&&y<e.r.bottom);
  const test=(el,pointer=hit)=>visibleGeometry(el,modal,dialog,vp,style,pointer);
  assert(test(title).area>0);assert(test(note).area>0);
  note.r=rect(16,825,370,850);assert.equal(test(note).visible,false);
  note.r=rect(16,844,370,864);assert.equal(test(note).visible,false);
  note.r=rect(16,660,370,690);assert.equal(test(note,()=>scroller).visible,false);
  note.invisible=true;assert.equal(test(note).visible,false);
  note.invisible=false;dialog.open=false;assert.equal(test(note).visible,false);
}

function checkReadout(r) {
  assert.equal(r.seed, SEED);
  assert.equal(r.count, 4);
  assert(r.selectedName && r.selectedName === r.detailName, 'Wrong resident was selected');
  assert.equal(r.movement, '이동 지표 99%');
  assert.equal(r.note, NOTE);
  assert.equal(r.health, '활동 능력 100%');
  assert.equal(r.oldLabel, false);
  assert(r.geometry?.subject?.visible && r.geometry.subject.area > 0, 'Selected resident title is not exposed in the current modal');
  assert(r.geometry?.note?.visible && r.geometry.note.area > 0, 'Movement explanation is not exposed in the current modal');
  assert(/^1일차 · (?:0[89]|1[0-9]|2[0-3]):[0-5][0-9]$/.test(r.clock), 'Not the fresh day-1 game window');
  assert.deepEqual([r.width, r.height], [390, 844]);
}

function selfTest() {
  geometrySelfTest();
  assert.deepEqual([0, 5200, 9000, 30000].map(remainingApplicationMs), [100000, 94800, 91000, 91000]);
  assert.equal(explicitChromeRefusal('No usable sandbox!'), true);
  assert.equal(explicitChromeRefusal('DevTools remote debugging is disabled by policy'), true);
  assert.equal(explicitChromeRefusal('Failed to connect to the bus; SSL handshake failed; net_error -3'), false);
  const msgs = [];
  const read = readFrames(x => msgs.push(x));
  const input = Buffer.from('{"id":7,"result":{"value":"주민"}}\0{"method":"Runtime.exceptionThrown"}\0');
  for (let offset = 0; offset < input.length; offset += 2) read(input.subarray(offset, offset + 2));
  assert.deepEqual(msgs, [{ id: 7, result: { value: '주민' } }, { method: 'Runtime.exceptionThrown' }]);
  const sandbox = { body: 'You are adequately sandboxed.', rows: [['PID namespaces', 'Yes'], ['Seccomp-BPF sandbox', 'Yes']] };
  assert.doesNotThrow(() => checkSandbox(sandbox));
  assert.throws(() => checkSandbox({ ...sandbox, rows: [['PID namespaces', 'No'], ['Seccomp-BPF sandbox', 'Yes']] }));
  const view = { seed: SEED, count: 4, selectedName: '서준', detailName: '서준', movement: '이동 지표 99%', note: NOTE, health: '활동 능력 100%', oldLabel: false, width: 390, height: 844, clock: '1일차 · 08:00', geometry: {subject:{visible:true,area:24},note:{visible:true,area:24}} };
  assert.doesNotThrow(() => checkReadout(view));
  for (const alternate of [{ seed: '42' }, { movement: '이동 능력 99%' }, { detailName: '민석' }, { health: '활동 능력 99%' }, { note: '' }, { clock: '2일차 · 08:00' }, { geometry: {subject:{visible:true,area:24},note:{visible:true,area:0}} }])
    assert.throws(() => checkReadout({ ...view, ...alternate }));
  console.log('resident readout probe self-test passed (no Chromium)');
}

async function main() {
  const [urlArg, browser, out] = process.argv.slice(2);
  if (urlArg === '--self-test') { selfTest(); return; }
  assert(process.env.GITHUB_ACTIONS === 'true' && process.getuid?.() > 0, 'Only the unprivileged GitHub runner is supported');
  const app = new URL(urlArg);
  assert(app.origin === 'http://127.0.0.1:4192' && app.pathname === '/' && app.search === '?view=2.5d', 'Wrong runner-local endpoint');
  assert(browser?.endsWith('/google-chrome') && out, 'Expected the runner-installed Google Chrome and an artifact directory');
  const dir = mkdtempSync(join(tmpdir(), 'lifelens-sandboxed-resident-'));
  mkdirSync(out, { recursive: true });
  const evidence = { outcome: 'STOPPED', app: app.href, viewport: [390, 844], runtime: {}, errors: [] };
  const launchedAt = performance.now();
  const sinceLaunch = () => Math.round(performance.now() - launchedAt);
  const initial = evidence.initialPipe = {
    budgetMs: FIRST_HANDSHAKE_MS, spawnMs: null, fd3QueuedMs: null, fd3WriteCallbackMs: null,
    fd3Bytes: 0, fd4FirstByteMs: null, fd4Bytes: 0, fd4FirstFrameMs: null, fd4Frames: 0,
    fd4EndMs: null, firstStderrMs: null, lastStderrMs: null, deadlineMs: null, resultMs: null, failureMs: null,
  };
  let initialSettled = false, sandboxAttested = false, applicationTimer;
  const env = Object.fromEntries(['PATH', 'HOME', 'TMPDIR', 'LANG', 'LC_ALL'].filter(k => process.env[k]).map(k => [k, process.env[k]]));
  // The host probe and the browser must see the same verification-only font location.
  // Do not pass a general environment, credentials, or persistent paths.
  if (process.env.P15_ISOLATED_FONT_ROOT) {
    assert(process.env.RUNNER_TEMP, 'Missing runner temporary root');
    const root = resolve(process.env.P15_ISOLATED_FONT_ROOT);
    const parent = resolve(process.env.RUNNER_TEMP);
    assert(dirname(root) === parent && /^p15-font\.[A-Za-z0-9]+$/.test(basename(root)), 'Unexpected isolated font root');
    for (const [key, expected] of [['XDG_DATA_HOME', join(root, 'unpacked/usr/share')], ['XDG_CACHE_HOME', join(root, 'cache')]]) {
      assert.equal(process.env[key], expected, 'Unexpected font directory');
      env[key] = expected;
    }
    evidence.fontEnvironment = 'isolated runner scope';
  }
  const child = spawn(browser, ['--headless=new', '--lang=en-US', '--no-first-run',
    '--remote-debugging-pipe', '--user-data-dir=' + dir, 'about:blank'], {
    env, stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'],
  });
  const pending = new Map();
  let stderr = '', failure, browserClosed = false, next = 1, sessionId, confirmedSeed = false, seedConfirmationArmed = false;
  const runtimeRequests = new Map();
  const traceUrl = url => typeof url === 'string' && (url === app.href || /\/lifelens_core\.(js|wasm)(?:\?|$)/.test(url));
  const closed = new Promise(resolve => child.once('close', () => { browserClosed = true; resolve(); }));
  function stop(err) {
    failure ??= err;
    for (const p of pending.values()) p.reject(failure);
    pending.clear();
  }
  const onTerm = () => stop(new Error('Runner probe timeout'));
  process.once('SIGTERM', onTerm);
  child.once('spawn', () => { initial.spawnMs = sinceLaunch(); });
  child.on('error', stop);
  child.on('exit', (code, signal) => {
    evidence.chromeExit = {ms:sinceLaunch(),code,signal};
    stop(new Error('Chrome exited (' + code + '/' + signal + ')'));
  });
  child.stderr?.setEncoding('utf8').on('data', text => {
    stderr = (stderr + text).slice(-4000);
    if (!initialSettled) {
      initial.firstStderrMs ??= sinceLaunch();
      initial.lastStderrMs = sinceLaunch();
    }
    if (!sandboxAttested && explicitChromeRefusal(stderr)) stop(new Error('Chrome explicitly refused sandboxed startup or DevTools; no fallback'));
  });
  child.stdio[3].on('error', stop);
  child.stdio[4].on('error', stop);
  child.stdio[4].once('end', () => {
    initial.fd4EndMs = sinceLaunch();
    if (!initialSettled) stop(new Error('Chrome closed fd4 before the first CDP response'));
  });
  function send(method, params = {}, session) {
    if (failure) return Promise.reject(failure);
    const id = next++;
    const first = id === 1 && method === 'Browser.getVersion';
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        if (first) initial.deadlineMs = sinceLaunch();
        reject(new Error('Timed out: ' + method));
      }, first ? FIRST_HANDSHAKE_MS : COMMAND_MS);
      pending.set(id, { resolve(x) { clearTimeout(timer); resolve(x); }, reject(e) { clearTimeout(timer); reject(e); } });
      const wire = JSON.stringify({ id, method, params, ...(session ? { sessionId: session } : {}) }) + '\0';
      if (first) {
        initial.fd3QueuedMs = sinceLaunch();
        initial.fd3Bytes = Buffer.byteLength(wire);
        initial.fd3WriteAccepted = child.stdio[3].write(wire, error => {
          initial.fd3WriteCallbackMs = sinceLaunch();
          if (error) stop(error);
        });
      } else child.stdio[3].write(wire);
    });
  }
  const receive = readFrames(message => {
    if (!initialSettled) {
      initial.fd4FirstFrameMs ??= sinceLaunch();
      initial.fd4Frames++;
    }
    if (message.id) {
      const p = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) p?.reject(new Error(message.error.message));
      else p?.resolve(message.result);
    }
    if (message.sessionId !== sessionId) return;
    const payload = message.params ?? {};
    if (message.method === 'Runtime.exceptionThrown') evidence.errors.push(payload.exceptionDetails?.text ?? 'Uncaught runtime error');
    if (message.method === 'Runtime.consoleAPICalled' && payload.type === 'error')
      evidence.errors.push('App console error: ' + (payload.args?.[0]?.value ?? 'unknown'));
    if (message.method === 'Network.requestWillBeSent' && traceUrl(payload.request.url))
      runtimeRequests.set(payload.requestId, payload.request.url);
    if (message.method === 'Network.loadingFailed' && runtimeRequests.has(payload.requestId))
      evidence.errors.push('HTTP load failed: ' + runtimeRequests.get(payload.requestId) + ' ' + payload.errorText);
    if (message.method === 'Network.responseReceived' && traceUrl(payload.response.url)) {
      if (payload.response.url !== app.href) evidence.runtime[payload.response.url] = payload.response.status;
      if (payload.response.status !== 200) evidence.errors.push('HTTP status ' + payload.response.status + ': ' + payload.response.url);
    }
    if (message.method === 'Page.javascriptDialogOpening') {
      const approvedFixture = seedConfirmationArmed && !confirmedSeed && payload.type === 'confirm' &&
        payload.url === app.href && payload.message === '현재 세계를 종료하고 시드 #874213954로 다시 시작할까요?';
      if (!approvedFixture) { stop(new Error('Unexpected or unarmed dialog; no response sent')); return; }
      seedConfirmationArmed = false;
      void send('Page.handleJavaScriptDialog', { accept: true }, sessionId)
        .then(() => { confirmedSeed = true; }, stop);
    }
  });
  child.stdio[4].on('data', chunk => {
    if (!initialSettled) {
      initial.fd4FirstByteMs ??= sinceLaunch();
      initial.fd4Bytes += chunk.length;
    }
    try { receive(chunk); } catch (error) { stop(error); }
  });
  const js = async expression => {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId);
    assert(!result.exceptionDetails, 'Evaluation failed: ' + result.exceptionDetails?.text);
    return result.result.value;
  };
  const until = async (label, expression, ms = 16000) => {
    const end = Date.now() + ms;
    do {
      if (evidence.errors.length) throw Error('Page error: ' + evidence.errors[0]);
      const value = await js(expression);
      if (value) return value;
      await delay(100);
    } while (Date.now() < end);
    throw Error('Timed out: ' + label);
  };
  const click = async (selector, label) => {
    const expression = `(() => {const a=[...document.querySelectorAll(${JSON.stringify(selector)})]
      .find(e=>!e.disabled&&e.getClientRects().length&&(${JSON.stringify(label)}===null||
      e.textContent.trim()===${JSON.stringify(label)}||e.querySelector('strong')?.textContent.trim()===${JSON.stringify(label)}));
      if(!a)return false; a.click();return true})()`;
    // An opened confirm dialog can pause its initiating evaluate; the CDP
    // event handler above approves only the literal scratch-world fixture.
    await until(label ?? selector, expression);
  };
  try {
    try {
      evidence.browser = (await send('Browser.getVersion')).product;
      initial.resultMs = sinceLaunch();
    } catch (error) {
      initial.failureMs = sinceLaunch();
      throw error;
    } finally { initialSettled = true; }
    evidence.applicationBudgetMs = remainingApplicationMs(sinceLaunch());
    applicationTimer = setTimeout(() => stop(new Error('Original post-handshake verification wall budget reached')), evidence.applicationBudgetMs);
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    ({ sessionId } = await send('Target.attachToTarget', { targetId, flatten: true }));
    await send('Page.enable', {}, sessionId);
    await send('Runtime.enable', {}, sessionId);
    await send('Page.navigate', { url: 'chrome://sandbox/' }, sessionId);
    evidence.sandbox = await until('sandbox attestation', `(() => {
      if(location.href!=='chrome://sandbox/' || !document.body?.innerText) return false;
      const rows=[...document.querySelectorAll('tr')].map(r=>[...r.cells].map(c=>c.innerText.trim()));
      return rows.length ? {body:document.body.innerText,rows} : false;
    })()`);
    checkSandbox(evidence.sandbox);
    sandboxAttested = true;
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }, sessionId);
    await send('Network.enable', {}, sessionId);
    const navigate = await send('Page.navigate', { url: app.href }, sessionId);
    assert(!navigate.errorText, 'App navigation failed: ' + navigate.errorText);
    await until('authorized Core world ready', `!!document.querySelector('#worldCanvas') &&
      !!document.querySelector('.mobile-observation-controls .world-recenter:not([disabled])')`, 45000);
    await click('.mobile-navigation button', '메뉴');
    await click('dialog[open] .mobile-menu-grid button', '월드 설정');
    await click('dialog[open] .mobile-settings-disclosure summary', '새 세계 · 시드로 다시 시작');
    await until('visible seed input', `(() => {const e=document.querySelector('dialog[open] .mobile-seed-input input');
      if(!e?.getClientRects().length)return false; e.focus();return document.activeElement===e})()`);
    await send('Input.insertText', { text: SEED }, sessionId);
    assert(await js(`document.querySelector('dialog[open] .mobile-seed-input input')?.value === '${SEED}'`), 'Seed input differs');
    seedConfirmationArmed = true;
    await click('dialog[open] .mobile-world-controls button', '입력한 시드로 생성');
    await until('explicit seed form closed', '!document.querySelector("dialog[open]")');
    assert(confirmedSeed && !seedConfirmationArmed, 'Explicit seed confirmation was not observed');
    await click('.mobile-navigation button', '메뉴');
    const seedSelector = 'dialog[open] .mobile-world-summary button b';
    const actualSeed = await until('exact Core seed', `(() => {
      const seed=document.querySelector(${JSON.stringify(seedSelector)})?.textContent.trim();
      return seed==='#${SEED}' ? seed.slice(1) : false;
    })()`);
    await click('dialog[open] .mobile-menu-grid button', '주민');
    const roster = await until('four resident cards', `(() => {const cards=[...document.querySelectorAll('dialog[open] #residentList .resident-card-button')];
      return cards.length===4 ? cards.map(card=>card.querySelector('.resident-title strong').textContent.trim()) : false})()`);
    await click('dialog[open] #residentList .resident-card-button:first-child', null);
    const selectedName = await until('selected resident summary', `document.querySelector('.mobile-resident-observation strong')?.textContent.trim()`);
    assert.equal(selectedName, roster[0]);
    await click('.mobile-resident-observation button', '상세 보기');
    const readout = await until('focused resident', `(() => {
      const a=document.querySelector('dialog[open] .mobile-modal-resident article.focused-life');
      if(!a) return false;
      const text=(e)=>e?.textContent.replace(/\\s+/g,' ').trim()??'';
      const blocks=[...a.querySelectorAll('.focused-life-section')];
      const body=blocks.find(e=>text(e.querySelector('h3'))==='신체 / 생애 조건');
      if(!body) return false;
      const entries=[...body.querySelectorAll('.focused-life-chips > span')].map(text);
      const health=[...a.querySelectorAll('.focused-life-chips > span')].map(text).find(s=>s.startsWith('활동 능력 '));
      const note=body.querySelector('p'); note?.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
      return {detailName:text(a.querySelector('.focused-life-heading strong')), movement:entries.find(s=>s.startsWith('이동 지표 ')),
        note:text(note), health, oldLabel:entries.some(s=>s.startsWith('이동 능력 ')), width:innerWidth,height:innerHeight,
        clock:text(document.querySelector('#timeLabel'))};
    })()`);
    const geometry = await js(`(() => {
      const dialog=document.querySelector('dialog[open].mobile-resident-detail-backdrop');
      const modal=dialog?.querySelector('.mobile-modal-resident');
      const subject=modal?.querySelector('.mobile-modal-header #mobile-modal-title');
      const note=[...(modal?.querySelectorAll('.focused-life-section p')??[])]
        .find(p=>p.textContent.trim()===${JSON.stringify(NOTE)});
      const v=window.visualViewport;
      const left=v?.offsetLeft??0,top=v?.offsetTop??0;
      const viewport={left,top,right:left+(v?.width??innerWidth),bottom:top+(v?.height??innerHeight)};
      const measure=${visibleGeometry.toString()};
      return {subjectName:subject?.innerText.trim(),viewport,
        subject:measure(subject,modal,dialog,viewport,e=>getComputedStyle(e),(x,y)=>document.elementFromPoint(x,y)),
        note:measure(note,modal,dialog,viewport,e=>getComputedStyle(e),(x,y)=>document.elementFromPoint(x,y))};
    })()`);
    evidence.readout = { ...readout, selectedName, seed: actualSeed, count: roster.length, geometry };
    assert.equal(geometry.subjectName, selectedName, 'The displayed modal title is for a different resident');
    checkReadout(evidence.readout);
    const runtime = Object.entries(evidence.runtime).sort();
    assert.deepEqual(runtime, [['lifelens_core.js', 200], ['lifelens_core.wasm', 200]].map(([name, status]) => [new URL('runtime/' + name, app).href, status]));
    assert.equal(evidence.errors.length, 0);
    const screenshot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }, sessionId);
    const png = Buffer.from(screenshot.data, 'base64');
    assert(png.length > 1000 && png.readUInt32BE(16) === 390 && png.readUInt32BE(20) === 844, 'Wrong PNG viewport');
    writeFileSync(join(out, 'resident-390x844.png'), png);
    evidence.screenshotSHA256 = createHash('sha256').update(png).digest('hex');
    evidence.koreanFonts = await collectKoreanFontEvidence(send, sessionId, evidence.readout);
    assert(Object.values(evidence.koreanFonts).every(row => row.outcome === 'FONT_EVIDENCE_ONLY'), 'Actual used font coverage not established');
    evidence.outcome = 'PASS';
  } catch (error) {
    evidence.failure = error.message;
    throw error;
  } finally {
    clearTimeout(applicationTimer);
    if (!browserClosed) {
      void send('Browser.close').catch(() => {});
      await Promise.race([closed, delay(1800)]);
    }
    if (!browserClosed) {
      child.kill('SIGTERM');
      await Promise.race([closed, delay(1800)]);
    }
    if (browserClosed) rmSync(dir, { recursive: true, force: true });
    else {
      evidence.outcome = 'STOPPED';
      evidence.failure = 'Browser did not exit within budget';
      process.exitCode = 1;
    }
    process.removeListener('SIGTERM', onTerm);
    evidence.stderr = stderr;
    writeFileSync(join(out, 'resident-probe.json'), JSON.stringify(evidence, null, 2) + '\n');
  }
}

await main();
