import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';

const dist = process.argv[2];
assert.ok(dist, 'usage: node verify-legacy-review-route.mjs <dist>');
const route = join(dist, 'g02-review');
assert.deepEqual(await readdir(route), ['index.html'], 'legacy path must not ship another product or runtime');
assert.match(await readFile(join(dist, 'index.html'), 'utf8'), /lifelens-bootstrap/);

const html = await readFile(join(route, 'index.html'), 'utf8');
assert.match(html, /<a href="\.\.\/">/);
assert.doesNotMatch(html, /<(?:iframe|object|style|base)\b|<script[^>]+src=|LifeLensContinuingWorld|indexedDB|localStorage|navigator\.locks|<meta[^>]+refresh/i);
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
assert.equal(scripts.length, 1);
const redirect = href => {
  let target;
  runInNewContext(scripts[0][1], {
    URL,
    window: { location: { href, replace: destination => {
      assert.equal(target, undefined);
      target = destination;
    } } },
  }, { timeout: 1000 });
  return target;
};
for (const base of ['https://example.test/', 'https://example.test/lifelens-ue/']) {
  for (const suffix of ['g02-review', 'g02-review/', 'g02-review/index.html']) {
    assert.equal(redirect(base + suffix), base);
    assert.equal(redirect(base + suffix + '?view=region&safe=1&world-style=illustrated&terrain=legacy&residentWalk=legacy&next=https://elsewhere.test/#//elsewhere.test'), base + '?view=region&safe=1&world-style=illustrated&terrain=legacy&residentWalk=legacy');
    assert.equal(redirect(base + suffix + '?view=bogus&safe=0&view=legacy&redirect=//elsewhere.test'), base);
  }
  assert.equal(redirect(base), undefined, 'canonical product must not loop');
  assert.equal(redirect(base + 'g02-review-other'), undefined);
  assert.equal(redirect(base + 'g02-review/not-this-page.html'), undefined);
}
console.log('Verified official root, legacy link, approved display query, and no legacy runtime');
