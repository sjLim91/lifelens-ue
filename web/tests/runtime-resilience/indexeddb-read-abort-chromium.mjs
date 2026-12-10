// Run explicitly with Node 22.13+ and Playwright/Chromium available:
// LIFELENS_PLAYWRIGHT_MODULE=playwright LIFELENS_CHROMIUM_EXECUTABLE=/path/to/chromium node web/tests/runtime-resilience/indexeddb-read-abort-chromium.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { stripTypeScriptTypes } from 'node:module';

const playwright = await import(process.env.LIFELENS_PLAYWRIGHT_MODULE || 'playwright');
const chromium = playwright.chromium || playwright.default.chromium;
const js = stripTypeScriptTypes(readFileSync(new URL('../../src/runtime/offline-world-store.ts', import.meta.url), 'utf8'));
const server = createServer((req, res) => {
  const module = req.url === '/checkpoint.js';
  res.writeHead(200, { 'Content-Type': module ? 'text/javascript' : 'text/html' });
  res.end(module ? js : '<title>Isolated IndexedDB abort regression</title>');
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch({
    headless: true,
    ...(process.env.LIFELENS_CHROMIUM_EXECUTABLE
      ? { executablePath: process.env.LIFELENS_CHROMIUM_EXECUTABLE } : {}),
  });
  const page = await browser.newPage();
  const exceptions = [];
  page.on('pageerror', error => exceptions.push(String(error)));
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  const result = await page.evaluate(async () => {
    const { readPersistedWorld, writePersistedWorld } = await import('/checkpoint.js');
    const base = { key: 'active-world', schemaVersion: 1, worldSeed: '20202', minute: 1,
      savedAtWallMs: 1000, snapshotBase64: btoa('baseline-checkpoint'), earthOrigin: null };
    const next = { ...base, minute: 2, savedAtWallMs: 2000, snapshotBase64: btoa('candidate-checkpoint') };
    await writePersistedWorld(base);
    const oldGet = IDBObjectStore.prototype.get;
    const oldPut = IDBObjectStore.prototype.put;
    const exercise = async phase => {
      let triggered = false;
      IDBObjectStore.prototype[phase] = function (...args) {
        const request = (phase === 'get' ? oldGet : oldPut).apply(this, args);
        if (!triggered && this.transaction.mode === 'readwrite') {
          triggered = true;
          this.transaction.abort();
        }
        return request;
      };
      let rejection;
      try { await writePersistedWorld(next); }
      catch (error) { rejection = error.name; }
      finally { IDBObjectStore.prototype[phase] = phase === 'get' ? oldGet : oldPut; }
      return { triggered, rejection, stored: await readPersistedWorld() };
    };
    const readAbort = await exercise('get');
    const writeAbort = await exercise('put');
    await writePersistedWorld(next);
    return { base, next, readAbort, writeAbort, resumed: await readPersistedWorld() };
  });
  for (const abort of [result.readAbort, result.writeAbort]) {
    assert.equal(abort.triggered, true);
    assert.ok(['AbortError', 'Error'].includes(abort.rejection), `unexpected rejection ${abort.rejection}`);
    assert.deepEqual(abort.stored, result.base);
  }
  assert.deepEqual(result.resumed, result.next);
  assert.deepEqual(exceptions, []);
  console.log(`Chromium ${browser.version()}: read abort and write abort reject without stray page errors; baseline intact and next commit succeeds`);
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
