import assert from 'node:assert/strict';
import { matchesPinnedPage } from '../../../Tools/pinned_page_urls.mjs';

const base = 'https://sjlim91.github.io/lifelens-ue/?live-core-probe=1';
const path = '/lifelens-ue/assets/index-123.js';
const entry = new URL(path, base).href;
const check = (doc, script) => matchesPinnedPage(base, path, doc, script);
assert(check(base, entry));
assert(check(base + '#view', entry + '?v=42'));
for (const change of [
  href => href.replace('sjlim91.github.io', 'other.invalid'),
  href => href.replace('https:', 'http:'),
  href => href.replace('.io/', '.io:8080/'),
  href => href.replace('lifelens-ue/', 'other/'),
  href => href.replace('https://', 'https://user@'),
  () => null,
  () => 'invalid',
]) {
  assert.equal(check(change(base), entry), false);
  assert.equal(check(base, change(entry)), false);
}
assert.equal(check(base, entry.replace('123', '124')), false);
console.log('C13 pinned document and module URL checks passed');
