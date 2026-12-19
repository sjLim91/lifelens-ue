
import assert from 'node:assert/strict';
import { verifyC04PaidBuildingReload } from './probe-paid-ui.mjs';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { StringDecoder } from 'node:string_decoder';
import { setTimeout as delay } from 'node:timers/promises';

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

async function main() {
  const [urlArg, browser, out] = process.argv.slice(2);
  assert(process.env.GITHUB_ACTIONS === 'true' && process.getuid?.() > 0, 'Only the unprivileged GitHub runner is supported');
  const app = new URL(urlArg);
  assert(app.origin === 'http://127.0.0.1:4192' && app.pathname === '/' && app.search === '?view=2.5d', 'Wrong runner-local endpoint');
  assert(browser?.endsWith('/google-chrome') && out, 'Expected the runner-installed Google Chrome and an artifact directory');
  assert(process.env.RUNNER_TEMP && process.env.C04_PAID_TMP);
  const dir = mkdtempSync(join(process.env.RUNNER_TEMP, 'lifelens-sandboxed-c04-'));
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
  let stderr = '', failure, browserClosed = false, next = 1, sessionId;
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
    if (message.method === 'Fetch.requestPaused') {
      const u=new URL(payload.request.url), local=u.origin===app.origin;
      if(!local) evidence.errors.push('Unexpected non-loopback app request: '+u.origin);
      void send(local?'Fetch.continueRequest':'Fetch.failRequest',
        local?{requestId:payload.requestId}:{requestId:payload.requestId,errorReason:'BlockedByClient'},sessionId).catch(stop);
      return;
    }
    if (message.method === 'Page.javascriptDialogOpening') stop(new Error('Unexpected dialog; no response sent'));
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
    const { targetInfos } = await send('Target.getTargets');
    const pages=targetInfos.filter(t=>t.type==='page');
    assert.equal(pages.length,1,'exactly one fresh browser page required');
    assert.equal(pages[0].url,'about:blank','no existing page in ephemeral profile');
    const { targetId }=pages[0];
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
    await send('Fetch.enable',{patterns:['http://*','https://*'].map(urlPattern=>({urlPattern,requestStage:'Request'}))},sessionId);
    await verifyC04PaidBuildingReload({send,sessionId,app:app.href,generatedDirectory:process.env.C04_PAID_TMP,out,
      sandbox:evidence.sandbox,errors:evidence.errors});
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
    writeFileSync(join(out, 'c04-browser-driver.json'), JSON.stringify(evidence, null, 2) + '\n');
  }
}

await main();
