import assert from 'node:assert/strict';import {readFile,writeFile,realpath} from 'node:fs/promises';import {createHash} from 'node:crypto';import {createServer} from 'node:http';import {join,resolve,sep,extname} from 'node:path';import {pins} from './pins.mjs';
const [rootPath,pages,out]=process.argv.slice(2),root=await realpath(rootPath),sha=b=>createHash('sha256').update(b).digest('hex');
const original=await readFile(join(pages,'index.html'));assert.equal(createHash('sha1').update('blob '+original.length+'\0').update(original).digest('hex'),pins.index);
const response=await fetch('https://sjlim91.github.io/lifelens-ue/',{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});assert.equal(response.status,200);assert(original.equals(Buffer.from(await response.arrayBuffer())),'actual public index superseded');
const liveRuntime={};
for(const [file,expected] of [['RUNTIME_COMMIT.txt',pins.runtimeCommit],['lifelens_core.js',pins.js],['lifelens_core.wasm',pins.wasm]]){
 const r=await fetch('https://sjlim91.github.io/lifelens-ue/runtime/'+file,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000)});assert.equal(r.status,200);const b=Buffer.from(await r.arrayBuffer());assert.equal(file.endsWith('.txt')?b.toString().trim():sha(b),expected,'live runtime '+file);liveRuntime[file]={bytes:b.length,sha256:sha(b)};
}
const relevant=/^(content-security-policy(?:-report-only)?|cross-origin-(?:opener|embedder|resource)-policy(?:-report-only)?|x-content-type-options|x-frame-options|referrer-policy|permissions-policy|document-policy(?:-report-only)?|origin-agent-cluster|strict-transport-security)$/;
const security=Object.fromEntries([...response.headers].filter(([k])=>relevant.test(k)));assert(!response.headers.has('clear-site-data')&&!response.headers.has('set-cookie'));
await writeFile(join(out,'pages-headers.json'),JSON.stringify({url:response.url,security,at:new Date().toISOString(),pagesCommit:pins.pages,indexSHA256:sha(original),liveRuntime},null,2));
const mime={'.mjs':'text/javascript','.js':'text/javascript','.html':'text/html; charset=utf-8','.wasm':'application/wasm'};
for(const port of [46681,46682]){
 const host='127.0.0.1:'+port,origin='http://'+host;
 const server=createServer(async(q,r)=>{try{
   assert.equal(q.headers.host,host);assert(['GET','HEAD'].includes(q.method));const u=new URL(q.url,origin);assert.equal(u.origin,origin);
   const f=await realpath(resolve(root,'.'+decodeURIComponent(u.pathname)));assert(f.startsWith(root+sep));const b=await readFile(f);
   r.writeHead(200,{...security,'Content-Type':mime[extname(f)]||'application/octet-stream','Cache-Control':'no-store'});r.end(q.method==='HEAD'?undefined:b);
 }catch{r.writeHead(404);r.end()}});
 await new Promise((ok,bad)=>{server.once('error',bad);server.listen(port,'127.0.0.1',ok)});console.log('READY '+origin);
}
