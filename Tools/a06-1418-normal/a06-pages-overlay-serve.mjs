// Pre-merge browser proof for Core-only A06 changes. Same exact frozen Pages
// HTML/assets and actual security headers in both arms; candidate differs only
// by paired official WASM/JS. No second Web build or modified product source.
// Usage: node a06-pages-overlay-serve.mjs <pages-dir> <source-pins.json>
//               <actual-gate.json> <stock-artifact.zip> <candidate-artifact.zip> <out-dir>
// Source pins must be verified externally against exact source commits/trees,
// including identical stock/candidate web subtrees and frozen public Pages lineage.
import assert from 'node:assert/strict';
import {readFile,writeFile,realpath} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {join,resolve,sep,extname} from 'node:path';
const [pages,pinsFile,gateFile,stockZip,candidateZip,out]=process.argv.slice(2);
const root=await realpath(pages);
const pins=JSON.parse(await readFile(pinsFile,'utf8'));
const gate=JSON.parse(await readFile(gateFile,'utf8'));
const sha=b=>createHash('sha256').update(b).digest('hex');
const blob=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
const ref=path=>execFileSync('git',['-C',root,'rev-parse',path],{encoding:'utf8'}).trim();
const sha1=x=>assert.match(x,/^[0-9a-f]{40}$/);
for(const name of ['stock','candidate']){
 for(const f of ['commit','tree','webTree'])sha1(pins[name][f]);
}
assert.equal(pins.stock.webTree,pins.candidate.webTree,'only unchanged Web source may reuse published dist');
assert.equal(ref('HEAD'),pins.pages.commit);
const index=await readFile(join(root,'index.html'));
assert.equal(blob(index),pins.pages.indexBlob);
assert.equal(ref('HEAD:index.html'),pins.pages.indexBlob);
assert.equal((await readFile(join(root,'runtime/RUNTIME_COMMIT.txt'),'utf8')).trim(),pins.pages.runtimeCommit);
assert.equal(ref('HEAD:runtime/lifelens_core.js'),pins.pages.runtimeJsBlob);
assert.equal(ref('HEAD:runtime/lifelens_core.wasm'),pins.pages.runtimeWasmBlob);
const publicJS=await readFile(join(root,'runtime/lifelens_core.js'));
const publicWASM=await readFile(join(root,'runtime/lifelens_core.wasm'));
function artifact(zip,proof){
 return readFile(zip).then(bytes=>{
  assert.equal(sha(bytes),proof.artifactZipSHA);
  const paths=execFileSync('unzip',['-Z1',zip],{encoding:'utf8'}).trim().split('\n');
  const get=n=>{
   const chosen=paths.filter(x=>x.split('/').pop()===n);assert.equal(chosen.length,1);
   return execFileSync('unzip',['-p',zip,chosen[0]],{maxBuffer:8000000});
  };
  const js=get('lifelens_core.js'), wasm=get('lifelens_core.wasm');
  assert.equal(sha(js),proof.jsSHA);assert.equal(sha(wasm),proof.wasmSHA);
  return {js,wasm,zipSHA:proof.artifactZipSHA};
 });
}
const stock=await artifact(stockZip,gate.arms.stock),candidate=await artifact(candidateZip,gate.arms.candidate);
assert.deepEqual(stock.js,publicJS,'stock actual public JS differs from exact gate baseline');
assert.deepEqual(stock.wasm,publicWASM,'stock actual public WASM differs from exact gate baseline');
const live=await fetch('https://sjlim91.github.io/lifelens-ue/',{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
assert.equal(live.status,200);assert.deepEqual(Buffer.from(await live.arrayBuffer()),index,'actual public Web entry changed since frozen index; stop');
const securityRe=/^(content-security-policy(?:-report-only)?|cross-origin-(?:opener|embedder|resource)-policy(?:-report-only)?|x-content-type-options|x-frame-options|referrer-policy|permissions-policy|document-policy(?:-report-only)?|origin-agent-cluster|strict-transport-security)$/;
const security=Object.fromEntries([...live.headers].filter(([k])=>securityRe.test(k)));
assert(!live.headers.has('clear-site-data')&&!live.headers.has('set-cookie'),'unexpected stateful public product header');
await writeFile(join(out,'pages-headers.json'),JSON.stringify({url:live.url,at:new Date().toISOString(),security,pagesCommit:pins.pages.commit,indexSHA256:sha(index)},null,2));
const entry=index.toString().match(/src="\.\/(assets\/index-[^"]+\.js)"/)?.[1];assert(entry);
const entryBytes=await readFile(join(root,entry));
assert.equal(blob(entryBytes),ref('HEAD:'+entry),'frozen public entry asset must match git tree');
const buildPins={};
for(const [arm,art] of [['stock',stock],['candidate',candidate]]){
 buildPins[arm]={...pins[arm],html:sha(index),entry,entrySha256:sha(entryBytes),runtimeJsSha256:sha(art.js),runtimeWasmSha256:sha(art.wasm),officialArtifactZipSHA:art.zipSHA,
  scope:'frozen exact same public Web entry and assets; test arms use exact official candidate or stock runtime. Candidate overlay is pre-merge QA, not a public deployment claim'};
}
await writeFile(join(out,'build-pins.json'),JSON.stringify(buildPins,null,2));
const boot=Buffer.from('<!doctype html><html lang="ko"><meta charset="UTF-8"><title>A06 isolated fixture bootstrap</title></html>');
const types={'.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.html':'text/html; charset=utf-8','.json':'application/json','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.glb':'model/gltf-binary','.webp':'image/webp','.woff2':'font/woff2','.jpg':'image/jpeg','.jpeg':'image/jpeg'};
for(const [i,art] of [stock,candidate].entries()){
 const port=4194+i,host='127.0.0.1:'+port,origin='http://'+host;
 const server=createServer(async(q,r)=>{
  try{
   assert(q.headers.host===host&&['GET','HEAD'].includes(q.method));
   const u=new URL(q.url,origin);assert.equal(u.origin,origin);
   const path=decodeURIComponent(u.pathname),prod=path.startsWith('/lifelens-ue/');
   let bytes,mime;
   if(!prod){assert.equal(path,'/__repair_qa_bootstrap__');bytes=boot;mime=types['.html'];}
   else {
    const name=path.slice('/lifelens-ue/'.length)||'index.html';
    if(name==='runtime/lifelens_core.js')bytes=art.js;
    else if(name==='runtime/lifelens_core.wasm')bytes=art.wasm;
    else {const file=await realpath(resolve(root,name));assert(file.startsWith(root+sep));bytes=await readFile(file);}
    mime=types[extname(name)]||'application/octet-stream';
   }
   r.writeHead(200,{...(prod?security:{}),'Content-Type':mime,'Cache-Control':'no-store'});
   r.end(q.method==='HEAD'?undefined:bytes);
  }catch {r.writeHead(404);r.end();}
 });
 await new Promise((ok,bad)=>{server.once('error',bad);server.listen(port,'127.0.0.1',ok);});
 console.log('READY',origin,'exact asset',sha(art.wasm));
}
