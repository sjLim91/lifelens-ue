import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

export function parsePinnedAssets(text, url) {
  const expected = new Map();
  let expectedWebPath;
  const expectedPaths = new Set([
    'index.html', 'runtime/RUNTIME_COMMIT.txt', 'runtime/lifelens_core.js',
    'runtime/lifelens_core.wasm',
  ]);
  for (const line of text.replace(/\r?\n$/, '').split(/\r?\n/)) {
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
  return { expected, expectedWebPath };
}

export function archiveError(reason) {
  return Error(`Pinned Pages archive: ${reason}`);
}

export async function verifyPinnedResponses({ expected, responses, finished, checked, send }) {
  const seen = new Set();
  for (const [requestId, asset] of responses) {
    if (!expected.has(asset)) throw archiveError(`unexpected runtime response ${asset}`);
    // A completed copy cannot vouch for another request to the same URL.
    if (!finished.has(requestId)) return false;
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
