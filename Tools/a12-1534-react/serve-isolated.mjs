import assert from 'node:assert/strict';
import {readFile,writeFile,realpath} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {join,resolve,sep,extname,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {pins} from './verify.mjs';
const [pages,out]=process.argv.slice(2),here=dirname(fileURLToPath(import.meta.url));
const sha=b=>createHash('sha256').update(b).digest('hex');
const original=await readFile(join(pages,'index.html'));
assert.equal(createHash('sha1').update('blob '+original.length+'\0').update(original).digest('hex'),'988d62b90bb8faf10c89d87b216314993a59c53d');
const response=await fetch('https://sjlim91.github.io/lifelens-ue/',{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});assert.equal(response.status,200);
assert(original.equals(Buffer.from(await response.arrayBuffer())),'live Pages changed since frozen index: stop, no substitute');
const relevant=/^(content-security-policy(?:-report-only)?|cross-origin-(?:opener|embedder|resource)-policy(?:-report-only)?|x-content-type-options|x-frame-options|referrer-policy|permissions-policy|document-policy(?:-report-only)?|origin-agent-cluster|strict-transport-security)$/;
const security=Object.fromEntries([...response.headers].filter(([k])=>relevant.test(k)));
if(security['clear-site-data']||response.headers.has('clear-site-data')||response.headers.has('set-cookie'))throw Error('non-static stateful deployment headers: cannot mirror');
await writeFile(join(out,'pages-headers.json'),JSON.stringify({url:response.url,security,at:new Date().toISOString(),pagesCommit:'cef1cafdc007a4fe68a753d6e441f3dcb679a9de',indexSHA256:sha(original)},null,2));
const mime={'.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.html':'text/html; charset=utf-8','.json':'application/json','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.glb':'model/gltf-binary','.webp':'image/webp','.woff2':'font/woff2','.jpg':'image/jpeg','.jpeg':'image/jpeg'};

assert.equal(sha(original),'ead0b776ab2fb2789e02b29968a66900aba544dce0d6e930aff0f36b638c6d2e');const root=await realpath(pages);
for(const [i,[arm,kind]] of [['baseline','a1'],['baseline','a2'],['candidate','a1'],['candidate','a2']].entries()){
 const port=46121+i,host='127.0.0.1:'+port,origin='http://'+host,rt={};
 for(const f of ['lifelens_core.js','lifelens_core.wasm']){const b=await readFile(join(arm,f));assert.equal(sha(b),f.endsWith('.js')?pins.js:arm==='baseline'?pins.baseWasm:pins.candidateWasm);rt[f]=b;}
 const server=createServer(async(q,r)=>{try{
 assert.equal(q.headers.host,host);assert(['GET','HEAD'].includes(q.method));const u=new URL(q.url,origin);assert.equal(u.origin,origin);const n=decodeURIComponent(u.pathname),prod=n.startsWith('/lifelens-ue/');let b,ext;
 if(prod){const name=n.slice('/lifelens-ue/'.length)||'index.html';ext=extname(name);if(name==='runtime/lifelens_core.js'||name==='runtime/lifelens_core.wasm')b=rt[name.split('/')[1]];else{assert(!name.includes('\\')&&!name.split('/').includes('..'));assert(!name.startsWith('runtime/'));const f=await realpath(resolve(root,name));assert(f.startsWith(root+sep));b=await readFile(f);}}
 else{assert(['/qa-checkpoint.html','/'+kind+'-m719.bin'].includes(n));ext=extname(n);b=await readFile(n.slice(1));}
 r.writeHead(200,{...(prod?security:{}),'Content-Type':mime[ext]||'application/octet-stream','Cache-Control':'no-store'});r.end(q.method==='HEAD'?undefined:b);}catch{r.writeHead(404);r.end();}});
 await new Promise((ok,bad)=>{server.once('error',bad);server.listen(port,'127.0.0.1',ok)});console.log('READY '+origin);
}
