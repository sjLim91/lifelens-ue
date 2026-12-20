import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {compareAARaster,decodeMeasuredRGBA,ORIGINAL_COORDS} from './aa-raster.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
const color=(buf,w,h,x,y,rgba)=>Buffer.from(rgba).copy(buf,4*((h-1-y)*w+x));
test('GREEN full identical buffer, known coordinates inspected but no mismatch',()=>{
 const rgba=Buffer.alloc(3*4*4,0xab);
 const q=compareAARaster(rgba,Buffer.from(rgba),3,4,[[1,0,[171,171,171,171],[172,171,171,171]]]);
 assert.equal(q.rasterExact,true);assert.equal(q.witnesses.length,1);assert.equal(q.differingPixels,0);
 assert.equal(q.maxAbsChannelDelta,0);assert.equal(q.originalDynamicTupleCount,0);
});
test('RED one least significant channel bit at known pixel fails full raster, y inverted only once',()=>{
 const A=Buffer.alloc(3*4*4),B=Buffer.from(A), p=[17,22,33,255],q=[17,22,34,255];
 color(A,3,4,1,0,p);color(B,3,4,1,0,q);
 const r=compareAARaster(A,B,3,4,[[1,0,p,q],[1,3,p,q]]);
 assert.equal(r.rasterExact,false);assert.equal(r.differingPixels,1);assert.equal(r.originalDynamicTupleCount,1);
 assert.deepEqual(r.bboxHalfOpenTopLeft,[1,0,2,1]);assert.equal(r.maxAbsChannelDelta,1);
 assert.deepEqual(r.witnesses[0].a,p);assert.deepEqual(r.witnesses[0].b,q);
 assert.equal(r.witnesses[1].changed,false);
 assert.equal(compareAARaster(B,A,3,4,[[1,0,p,q]]).originalDynamicTupleCount,1,'reversed arm order is equally informative');
});
test('RED one outside witness also fails; varying original coordinate with different tuple is separate',()=>{
 const A=Buffer.alloc(16),B=Buffer.from(A);
 color(B,2,2,1,1,[1,2,3,0]);
 assert.deepEqual(compareAARaster(A,B,2,2,[[0,0,[0,0,0,0],[1,0,0,0]]]).bboxHalfOpenTopLeft,[1,1,2,2]);
 const r=compareAARaster(A,B,2,2,[[1,1,[0,0,0,0],[0,0,1,0]]]);
 assert.equal(r.rasterExact,false);assert.equal(r.originalDynamicTupleCount,0);
 assert.equal(r.differingKnownCoordinates,1);assert.equal(r.differingOtherPixels,0);
});
test('RED framing and SHA mismatch invalid evidence, GREEN intact 390x784 byte input',()=>{
 const data=Buffer.alloc(390*784*4,214),enc=data.toString('base64');
 assert.deepEqual(decodeMeasuredRGBA(enc,{width:390,height:784,sha:sha(data)}),data);
 assert.throws(()=>decodeMeasuredRGBA(enc,{width:391,height:784,sha:sha(data)}),/dimensions/);
 assert.throws(()=>decodeMeasuredRGBA(enc.slice(0,100),{width:390,height:784,sha:sha(data)}),/incomplete/);
 assert.throws(()=>decodeMeasuredRGBA(enc,{width:390,height:784,sha:sha(Buffer.alloc(20))}),/SHA|hash/);
});
test('design pins each observed 9+2 nonzero source coordinate, not dynamic training',()=>{
 assert.deepEqual(Object.keys(ORIGINAL_COORDS),['Hare-near-start','Deer-mid-finish']);
 const counts=Object.values(ORIGINAL_COORDS).map(items=>new Set(items.map(([x,y])=>x+':'+y)).size);
 assert.deepEqual(counts,[9,2]);
});
test('A/A method preserves default A/B, contact gate, heads and existing normal Chromium requirements',()=>{
 const p=readFileSync(new URL('./probe.mjs',import.meta.url),'utf8');
 const sh=readFileSync(new URL('./run-c01-1547.sh',import.meta.url),'utf8');
 assert(p.includes("process.env.C01_1547_COMPARE_MODE??'ab'"));
 assert(p.includes("chromiumSandbox:true") && p.includes("Seccomp-BPF sandbox") && p.includes("PID namespaces"));
 assert(p.includes("if(aa&&!((preset.species==='Hare'&&tier==='near')||(preset.species==='Deer'&&tier==='mid')))continue"));
 assert(p.includes("for(const q of [0,1,2,3])assert.deepEqual"));
 assert(p.indexOf("await writeFile(resolve(output,'aa-raster-exact.json')")<p.indexOf("assert(report.pairs.every(p=>p.rasterExact)"));
 assert(sh.includes('second="$base"')&&sh.includes('second="$cand"'));
 assert(sh.includes('test "$(git rev-parse HEAD:web)"')&&sh.includes('cmp "$out/baseline-dist-bundle.sha256"'));
 for(const pin of ['6b4faf5949f4298e1c22b488a7ccf01e284bbacd','8b78560ba2e2b095d785824376c6e6d972d008e5','2a74defb4682f0415cf139514c77091872c1eb6b16e2a25fd08b99dfd4dbfd7e','== 26.04','v24.22.3'])
  assert(sh.includes(pin),pin);
});
test('A/A launches and checks process-isolated Chrome arms, leaving A/B ref untouched',()=>{
 const p=readFileSync(new URL('./probe.mjs',import.meta.url),'utf8');
 const sh=readFileSync(new URL('./run-c01-1547.sh',import.meta.url),'utf8');
 assert(p.includes("const shared=aa?null:await launchNormalChrome('ab-shared')"));
 assert(p.includes("aa?await launchNormalChrome(i?'a2':'a1'):shared"));
 assert(p.includes("if(aa){await browser.close();activeBrowsers.delete(browser);}"));
 assert(p.includes("session.send('SystemInfo.getProcessInfo')"));
 assert(p.includes("new Set(browserProcesses.map(p=>p.browserPid)).size,2"));
 assert(sh.includes('refs/heads/validation/c01-native-contact-1547-aa')&&sh.includes('497a96ddd6ddac7234a69cbdb6221eb727752075'));
});
