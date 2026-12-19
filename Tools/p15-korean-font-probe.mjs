import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const note = '이동 지표는 생애 상태를 나타내며, 실제 이동 속도가 아닙니다.';
const expected = { subject: '서준', movement: '이동 지표 99%', health: '활동 능력 100%', note };
const clean = text => String(text ?? '').replace(/\s+/g, ' ').trim();
const hangul = text => Array.from(text.normalize('NFC')).filter(c => /\p{Script=Hangul}/u.test(c));
const lowercase = text => text.trim().toLowerCase();

function fontconfig() {
  // Read this runner's effective catalogue; never install fonts or change configuration.
  const result = spawnSync('fc-list', ['--format', '%{postscriptname}\\t%{family}\\t%{index}\\t%{charset}\\n'],
    { encoding: 'utf8', timeout: 8000, maxBuffer: 4 * 1024 * 1024 });
  if (result.error || result.status !== 0) throw new Error('FONTCONFIG_UNVERIFIED: ' + (result.error?.message ?? result.status));
  const faces = result.stdout.trim().split('\n').flatMap(line => {
    const [ps, family, index, charset] = line.split('\t');
    if (!ps || !charset) return [];
    const ranges = charset.trim().split(/\s+/).map(range => range.split('-').map(s => Number.parseInt(s, 16)));
    assert(ranges.every(r => r.length <= 2 && r.every(Number.isFinite)), 'Unexpected Fontconfig charset');
    return [{ ps: lowercase(ps), family, index, ranges }];
  });
  assert(faces.length > 0, 'FONTCONFIG_UNVERIFIED: no inspectable OS faces');
  return faces;
}
const covers = (face, cp) => face.ranges.some(([lo, hi]) => lo <= cp && cp <= (hi ?? lo));
function checkCoverage(text, usage, faces) {
  const chars = hangul(text).map(c => c.codePointAt(0));
  const unique = [...new Set(chars)];
  assert(chars.length && Array.isArray(usage), 'PLATFORM_FONTS_UNVERIFIED');
  const rows = usage.filter(row => Number.isFinite(row.glyphCount) && row.glyphCount > 0).map(row => ({
    ...row, matches: !row.isCustomFont && row.postScriptName
      ? faces.filter(face => face.ps === lowercase(row.postScriptName)) : []
  }));
  // Be conservative for an ambiguous PostScript name; require coverage in each match.
  const supported = (faceMatches, cp) => faceMatches.length > 0 && faceMatches.every(face => covers(face, cp));
  const usedHangulFaceGlyphs = rows.filter(r => unique.some(cp => supported(r.matches, cp))).reduce((n,r) => n+r.glyphCount,0);
  const absent = test => unique.filter(cp => !test(cp)).map(cp => 'U+' + cp.toString(16).toUpperCase());
  const missingFromOs = absent(cp => faces.some(face => covers(face, cp)));
  const missingFromUsedFaces = absent(cp => rows.some(row => supported(row.matches, cp)));
  const candidate = missingFromUsedFaces.length === 0 && usedHangulFaceGlyphs >= chars.length;
  return { requiredHangulSyllables: chars.length, uniqueHangulSyllables: unique.length, usedHangulFaceGlyphs,
    missingFromOs, missingFromUsedFaces, usage, outcome: candidate ? 'FONT_EVIDENCE_ONLY' : 'FONT_COVERAGE_NOT_ESTABLISHED' };
}

function element(key, text) {
  const modal = document.querySelector('dialog[open].mobile-resident-detail-backdrop .mobile-modal-resident');
  if (!modal) throw Error('Current resident modal missing');
  const selector = { subject: '.mobile-modal-header #mobile-modal-title', movement: 'article.focused-life .focused-life-chips > span',
    health: 'article.focused-life .focused-life-chips > span', note: 'article.focused-life .focused-life-section p' }[key];
  const matches = [...modal.querySelectorAll(selector)].filter(e => (e.textContent??'').replace(/\s+/g,' ').trim() === text);
  if (matches.length !== 1) throw Error('Exact readout locator did not yield one element: ' + key);
  return matches[0];
}

// Only in the existing app target, AFTER existing scenario/readout/geometry checks,
// BEFORE its unmodified screenshot. Never change browser flags, test fixture, or app state.
export async function collectKoreanFontEvidence(send, sessionId, readout) {
  assert(readout.geometry?.subject?.visible && readout.geometry?.note?.visible, 'Readout geometry not seen');
  const faces = fontconfig();
  await send('DOM.enable', {}, sessionId);
  await send('CSS.enable', {}, sessionId);
  await send('DOM.getDocument', { depth: 0 }, sessionId);
  const ready = await send('Runtime.evaluate',
    { expression: 'document.fonts.ready.then(() => true)', returnByValue: true, awaitPromise: true }, sessionId);
  assert(!ready.exceptionDetails && ready.result?.value === true, 'Font readiness not observed');
  const result = {};
  for (const [key,text] of Object.entries(expected)) {
    assert.equal(clean(key === 'subject' ? readout.selectedName : readout[key]), text);
    const response = await send('Runtime.evaluate', { expression: '('+element.toString()+')('+JSON.stringify(key)+','+JSON.stringify(text)+')', returnByValue: false }, sessionId);
    const objectId = response.result?.objectId;
    assert(!response.exceptionDetails && objectId, 'CDP did not return existing readout node: ' + key);
    try {
      const {nodeId} = await send('DOM.requestNode', {objectId}, sessionId);
      assert(nodeId > 0, 'CDP readout DOM node missing: ' + key);
      const {fonts} = await send('CSS.getPlatformFontsForNode', {nodeId}, sessionId);
      result[key] = checkCoverage(text, fonts, faces);
    } finally {
      await send('Runtime.releaseObject', {objectId}, sessionId);
    }
  }
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && process.argv.includes('--self-test')) {
  assert.deepEqual(Object.values(expected).map(t=>hangul(t).length), [2,4,4,25]);
  const all = { ps:'synthetic-cjk',ranges:[[0xac00,0xd7a3]] };
  const latin = { ps:'synthetic-latin',ranges:[[0x20,0x7e]] };
  const row = (ps,glyphCount,isCustomFont=false) => ({familyName:ps,postScriptName:ps,isCustomFont,glyphCount});
  for (const text of Object.values(expected)) {
    const n=hangul(text).length;
    assert.equal(checkCoverage(text,[row('synthetic-cjk',n)],[all,latin]).outcome,'FONT_EVIDENCE_ONLY');
    assert.equal(checkCoverage(text,[row('synthetic-latin',n*20)],[all,latin]).outcome,'FONT_COVERAGE_NOT_ESTABLISHED');
    assert.equal(checkCoverage(text,[row('synthetic-cjk',n-1)],[all]).outcome,'FONT_COVERAGE_NOT_ESTABLISHED');
    assert.equal(checkCoverage(text,[row('synthetic-cjk',n,true)],[all]).outcome,'FONT_COVERAGE_NOT_ESTABLISHED');
    assert.equal(checkCoverage(text,[row('synthetic-cjk',n)],[latin]).outcome,'FONT_COVERAGE_NOT_ESTABLISHED');
  }
  console.log('20 deterministic coverage controls PASS; no browser');
  if(process.argv.includes('--local-fontconfig')) {
    const faces=fontconfig();
    const chars=[...new Set(Object.values(expected).flatMap(hangul).map(c=>c.codePointAt(0)))];
    const face=faces.find(f=>/notosanscjkkr-regular/i.test(f.ps)&&chars.every(c=>covers(f,c)));
    console.log(JSON.stringify({ scope:'DOT ONLY, not GitHub runner', allExpectedDistinctHangul: chars.length, matchingFace: face?.family??null, postScriptName: face?.ps??null }));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && process.argv.includes('--inventory-preflight')) {
  const faces = fontconfig();
  const chars = [...new Set(Object.values(expected).flatMap(hangul).map(c => c.codePointAt(0)))];
  const matching = faces.filter(f => chars.every(c => covers(f,c))).map(f => ({family:f.family, postScriptName:f.ps}));
  console.log(JSON.stringify({scope:'runner font inventory only; not visual acceptance', required:chars.length, currentFaces:faces.length, matching}));
  if (!matching.length) process.exitCode=1;
}
