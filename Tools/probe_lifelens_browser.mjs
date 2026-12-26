#!/usr/bin/env node
// Real browser smoke test: wait for Core bootstrap via DevTools, not Chrome
// --dump-dom (which can hang on unrelated WebLLM/WebGL background requests).
import { matchesPinnedPage } from './pinned_page_urls.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const url = process.argv[2];
const browser = process.argv[3] || 'google-chrome';
if (!url || !/^https?:\/\//.test(url)) throw Error('usage: probe <https-url> [chrome]');
// The optional manifest is created from a single immutable Pages commit.
const expected = new Map();
let expectedWebPath;
const manifest = process.argv[4];
if (manifest) {
  const expectedPaths = new Set([
    'index.html', 'runtime/RUNTIME_COMMIT.txt', 'runtime/lifelens_core.js',
    'runtime/lifelens_core.wasm',
  ]);
  for (const line of readFileSync(manifest, 'utf8').trimEnd().split('\n')) {
    const match = /^([a-f0-9]{64})  (assets\/[A-Za-z0-9_.-]+\.js|index\.html|runtime\/(?:RUNTIME_COMMIT\.txt|lifelens_core\.(?:js|wasm)))$/.exec(line);
    assert(match, 'invalid pinned Pages manifest line');
    const [, digest, relative] = match;
    if (relative.startsWith('assets/')) {
      assert(!expectedWebPath, 'manifest must contain exactly one app entry');
      expectedWebPath = new URL(relative, url).pathname;
    } else {
      assert(expectedPaths.delete(relative), `duplicate manifest path: ${relative}`);
    }
    if (relative !== 'runtime/RUNTIME_COMMIT.txt') {
      const resource = relative === 'index.html' ? new URL(url) : new URL(relative, url);
      expected.set(resource.origin + resource.pathname, digest);
    }
  }
  assert(expectedWebPath && expectedPaths.size === 0, 'incomplete pinned Pages manifest');
}
const profile = mkdtempSync(join(tmpdir(), 'lifelens-live-core-'));
const chrome = spawn(browser, [
  '--headless=new', '--no-sandbox', '--disable-dev-shm-usage',
  '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  '--remote-allow-origins=*', '--remote-debugging-port=0',
  `--user-data-dir=${profile}`, 'about:blank',
], { stdio: 'ignore' });
let socket;
const exceptions = [];
const pending = new Map();
let sequence = 0;
const responses = new Map();
const finished = new Set();
const checked = new Set();
function archiveError(reason) {
  return Error(`Pinned Pages archive: ${reason}`);
}

async function verifyBootNetwork(page) {
  if (!manifest) return true;
  if (!matchesPinnedPage(url, expectedWebPath, page.href, page.entryHref)) {
    throw archiveError('document or app entry URL does not match the pinned Pages origin and path');
  }
  const seen = new Set();
  for (const [requestId, asset] of responses) {
    if (!expected.has(asset)) throw archiveError(`unexpected runtime response ${asset}`);
    if (!finished.has(requestId)) continue;
    if (!checked.has(requestId)) {
      const { body, base64Encoded } = await send('Network.getResponseBody', { requestId });
      const actual = createHash('sha256').update(Buffer.from(body, base64Encoded ? 'base64' : 'utf8')).digest('hex');
      if (actual !== expected.get(asset)) throw archiveError(`wrong response bytes for ${asset}: ${actual}`);
      checked.add(requestId);
    }
    seen.add(asset);
  }
  return seen.size === expected.size;
}

const deadline = Date.now() + 50000;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(Error(`DevTools timeout: ${method}`));
    }, 10000);
    pending.set(id, {
      resolve: result => { clearTimeout(timer); resolve(result); },
      reject: error => { clearTimeout(timer); reject(error); },
    });
    socket.send(JSON.stringify({ id, method, params }));
  });
}
try {
  let port;
  while (Date.now() < deadline) {
    try {
      port = Number(readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]);
      if (port > 0) break;
    } catch {}
    if (chrome.exitCode !== null) throw Error(`Chrome exited ${chrome.exitCode}`);
    await sleep(200);
  }
  assert(port, 'Chrome did not expose its remote debugging port');
  const tabs = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const target = tabs.find(tab => tab.type === 'page');
  assert(target?.webSocketDebuggerUrl, 'Chrome did not open a page target');
  socket = new WebSocket(target.webSocketDebuggerUrl);
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    if (message.id !== undefined) {
      const result = pending.get(message.id);
      if (!result) return;
      pending.delete(message.id);
      if (message.error) result.reject(Error(message.error.message));
      else result.resolve(message.result);
      return;
    }
    if (manifest && message.method === 'Network.responseReceived') {
      const { requestId, response } = message.params;
      const resource = new URL(response.url);
      const asset = resource.origin + resource.pathname;
      // Compatible/raw Core use the same filenames at other URLs. The
      // backend alternative transports the loader and WASM as one JSON body.
      const runtime = /\/lifelens_core\.(js|wasm)$/.test(resource.pathname)
        || resource.pathname === '/api/runtime/core';
      if (response.status === 200 && (expected.has(asset) || runtime)) {
        responses.set(requestId, asset);
      }
    }
    if (manifest && message.method === 'Network.loadingFinished'
        && responses.has(message.params.requestId)) {
      finished.add(message.params.requestId);
    }
    if (message.method === 'Runtime.exceptionThrown') {
      exceptions.push(
        message.params?.exceptionDetails?.exception?.description
        ?? message.params?.exceptionDetails?.text ?? 'Unknown JS exception',
      );
    }
  });
  await Promise.race([
    new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve, { once: true });
      socket.addEventListener('error', reject, { once: true });
    }),
    sleep(10000).then(() => { throw Error('Chrome DevTools WebSocket connection timed out'); }),
  ]);
  await send('Runtime.enable');
  await send('Page.enable');
  if (manifest) {
    await send('Network.enable', { maxTotalBufferSize: 40000000, maxResourceBufferSize: 10000000 });
  }
  // Use product-provided emergency 2D mode; this tests real Core bootstrap
  // without software-WebGL stalls on CI, and never injects fake Core state.
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: "try { localStorage.setItem('lifelens.web.renderMode','legacy-canvas'); } catch (_) {}",
  });
  const navigation = await send('Page.navigate', { url });
  if (navigation.errorText) throw Error(`Chrome navigation failed: ${navigation.errorText}`);
  let latest = {};
  while (Date.now() < deadline) {
    try {
      const output = await send('Runtime.evaluate', {
        expression: `({href:location.href,status:document.querySelector('#status')?.textContent || null,
          living:document.querySelector('#livingOverlay')?.textContent || null,
          error:document.querySelector('.error-card:not(.hidden) #errorText')?.textContent || null,
          entryHref:document.querySelector('script[type="module"][src]')?.src || null})`,
        returnByValue: true,
      });
      const { entryHref, ...state } = output?.result?.value ?? {};
      latest = { ...state, entryPath: entryHref ? new URL(entryHref).pathname : null };
      if (latest.status?.includes('시뮬레이션 코어 연결됨')
          && /인구\s+[1-9]\d*/.test(latest.living || '') && !latest.error
          && await verifyBootNetwork({ ...latest, entryHref })) {
        const statusMarker = manifest ? 'PINNED_CORE_BROWSER_BOOT_PASS' : 'LIVE_LIFELENS_CORE_BROWSER_PASS';
        console.log(statusMarker + ' ' + JSON.stringify(latest));
        process.exitCode = 0;
        break;
      }
      if (latest.status?.includes('시뮬레이션 코어 연결 실패')) {
        throw Error('Actual LifeLensCore boot error: ' + JSON.stringify(latest));
      }
      if (latest.href?.startsWith('chrome-error:')) {
        throw Error('Chrome navigation failed: ' + JSON.stringify(latest));
      }
    } catch (error) {
      if (/Actual LifeLensCore|Chrome navigation failed|Pinned Pages archive/.test(String(error))) throw error;
      // Navigation invalidates old execution contexts; poll the new context.
    }
    await sleep(500);
  }
  if (process.exitCode !== 0) {
    throw Error('Core not ready: ' + JSON.stringify(latest)
      + ' JS exceptions: ' + exceptions.slice(-5).join(' | ').slice(0,1500));
  }
} catch (error) {
  console.error(String(error));
  process.exitCode = 1;
} finally {
  socket?.close();
  chrome.kill('SIGTERM');
  await sleep(500);
  if (chrome.exitCode === null) chrome.kill('SIGKILL');
  rmSync(profile, { recursive: true, force: true });
}


