import assert from 'node:assert/strict';
import {readFile,writeFile,realpath} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {join,resolve,sep,extname,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {pins} from './pins.mjs';
const [stock,candidate,pages,out]=process.argv.slice(2),here=dirname(fileURLToPath(import.meta.url));
const sha=b=>createHash('sha256').update(b).digest('hex');
const original=await readFile(join(pages,'index.html'));
const built=JSON.parse(await readFile(join(out,'build-pins.json'),'utf8'));
assert.equal(createHash('sha1').update('blob '+original.length+'\0').update(original).digest('hex'),'d47eb7514bb9b52a6b56a581dce83e1ff3f805d2');
const response=await fetch('https://sjlim91.github.io/lifelens-ue/',{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});assert.equal(response.status,200);
assert(original.equals(Buffer.from(await response.arrayBuffer())),'live Pages changed since frozen index: stop, no substitute');
const relevant=/^(content-security-policy(?:-report-only)?|cross-origin-(?:opener|embedder|resource)-policy(?:-report-only)?|x-content-type-options|x-frame-options|referrer-policy|permissions-policy|document-policy(?:-report-only)?|origin-agent-cluster|strict-transport-security)$/;
const security=Object.fromEntries([...response.headers].filter(([k])=>relevant.test(k)));
if(security['clear-site-data']||response.headers.has('clear-site-data')||response.headers.has('set-cookie'))throw Error('non-static stateful deployment headers: cannot mirror');
await writeFile(join(out,'pages-headers.json'),JSON.stringify({url:response.url,security,at:new Date().toISOString(),pagesCommit:pins.pages,indexSHA256:sha(original)},null,2));
const mime={'.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.html':'text/html; charset=utf-8','.json':'application/json','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.glb':'model/gltf-binary','.webp':'image/webp','.woff2':'font/woff2','.jpg':'image/jpeg','.jpeg':'image/jpeg'};
for(const [i,dist] of [stock,candidate].entries()){
 const root=await realpath(dist),port=4194+i,host='127.0.0.1:'+port,origin='http://'+host;
 const js=await readFile(join(root,'runtime/lifelens_core.js')),wasm=await readFile(join(root,'runtime/lifelens_core.wasm'));assert.equal(sha(js),pins.js);assert.equal(sha(wasm),pins.wasm);
 const idx=await readFile(join(root,'index.html'));const m=idx.toString().match(/src="\.\/(assets\/index-[^"]+\.js)"/);assert(m);const pin=built[i===0?'baseline':'candidate'];assert.equal(sha(idx),pin.html);assert.equal(m[1],pin.entry);assert.equal(sha(await readFile(join(root,m[1]))),pin.entrySha256);if(i===0){assert(idx.equals(original),'stock rebuilt index must match exact published index');
 const assets=[...idx.toString().matchAll(/(?:src|href)="\.\/(assets\/[^"]+\.(?:css|js))"/g)].map(m=>m[1]);assert(assets.some(x=>x.endsWith('.js')));for(const f of assets)assert((await readFile(join(root,f))).equals(await readFile(join(pages,f))),'stock entry JS/CSS must match exact published bytes');}
 const server=createServer(async(q,r)=>{try{
 assert.equal(q.headers.host,host);assert(['GET','HEAD'].includes(q.method));const u=new URL(q.url,origin);assert.equal(u.origin,origin);const n=decodeURIComponent(u.pathname);
 let f,prod=n.startsWith('/lifelens-ue/');if(prod){const name=n.slice('/lifelens-ue/'.length)||'index.html';f=await realpath(resolve(root,name));assert(f.startsWith(root+sep));}
 else{assert(n==='/__repair_qa_bootstrap__');f=join(here,'qa-checkpoint.html');}
 const b=await readFile(f);r.writeHead(200,{...(prod?security:{}),'Content-Type':mime[extname(f)]||'application/octet-stream','Cache-Control':'no-store'});r.end(q.method==='HEAD'?undefined:b);
 }catch{r.writeHead(404);r.end();}});
 await new Promise((ok,bad)=>{server.once('error',bad);server.listen(port,'127.0.0.1',ok);});console.log('READY '+origin);
}
