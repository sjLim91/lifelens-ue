import assert from 'node:assert/strict';
import {readFile,writeFile,realpath} from 'node:fs/promises';
import {createHash} from 'node:crypto';import {createServer} from 'node:http';import {join,resolve,sep,extname,dirname} from 'node:path';import {fileURLToPath} from 'node:url';
import {pins} from './pins.mjs';
const [pages,candidate,out]=process.argv.slice(2),here=dirname(fileURLToPath(import.meta.url)),sha=b=>createHash('sha256').update(b).digest('hex');
const pagesRoot=await realpath(pages),candidateRoot=await realpath(candidate);
const original=await readFile(join(pagesRoot,'index.html'));assert.equal(createHash('sha1').update('blob '+original.length+'\0').update(original).digest('hex'),pins.pagesIndexBlob);
const response=await fetch('https://sjlim91.github.io/lifelens-ue/',{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});assert.equal(response.status,200);const live=Buffer.from(await response.arrayBuffer());const liveBlob=createHash('sha1').update('blob '+live.length+'\0').update(live).digest('hex');assert(live.equals(original),'current live Pages differs from exact latest pinned product source; stop and repin, no substitute');
// Live Pages may have identical HTML across Core releases. Verify actual
// currently served runtime bytes too; cache or newer release is a hard stop.
const liveRuntime={};
for(const [file,expected] of [['RUNTIME_COMMIT.txt',pins.stock.commit],['lifelens_core.js',pins.stock.js],['lifelens_core.wasm',pins.stock.wasm]]){
 const liveResponse=await fetch('https://sjlim91.github.io/lifelens-ue/runtime/'+file,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000)});
 assert.equal(liveResponse.status,200);
 const bytes=Buffer.from(await liveResponse.arrayBuffer());
 assert.equal(file.endsWith('.txt')?bytes.toString().trim():sha(bytes),expected,'live runtime '+file);
 liveRuntime[file]={bytes:bytes.length,sha256:sha(bytes)};
}
const relevant=/^(content-security-policy(?:-report-only)?|cross-origin-(?:opener|embedder|resource)-policy(?:-report-only)?|x-content-type-options|x-frame-options|referrer-policy|permissions-policy|document-policy(?:-report-only)?|origin-agent-cluster|strict-transport-security)$/;
const security=Object.fromEntries([...response.headers].filter(([k])=>relevant.test(k)));
if(response.headers.has('clear-site-data')||response.headers.has('set-cookie'))throw Error('non-static stateful deployment headers');
await writeFile(join(out,'pages-headers.json'),JSON.stringify({url:response.url,security,at:new Date().toISOString(),pagesCommit:pins.pages,indexSHA256:sha(original),liveIndexBlob:liveBlob,liveIndexSHA256:sha(live),liveIndexMatchesFrozen:live.equals(original),liveHeaderPagesCommit:pins.pages,liveRuntime},null,2));
const mime={'.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.html':'text/html; charset=utf-8','.json':'application/json','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.glb':'model/gltf-binary','.webp':'image/webp','.woff2':'font/woff2','.jpg':'image/jpeg','.jpeg':'image/jpeg'};
for(const [i,arm] of ['stock','candidate'].entries()){
 const port=46271+i,host='127.0.0.1:'+port,origin='http://'+host,root=arm==='candidate'?candidateRoot:join(pagesRoot,'runtime');
 for(const [ext,key] of [['js','js'],['wasm','wasm']])assert.equal(sha(await readFile(join(root,'lifelens_core.'+ext))),pins[arm][key]);
 const manifest={};
 for(const kind of ['normal','urgent']){
  const name=kind==='normal'?'normal':arm+'-urgent';
  const b=Buffer.from((await readFile(join(here,'input-'+name+'.base64'),'utf8')).trim(),'base64');
  assert.equal(sha(b),pins.fixtures[name]);manifest[kind]={sha:sha(b),size:b.length,minute:kind==='normal'?480:481};
  await writeFile(join(out,arm+'-'+kind+'-input.bin'),b);
 }
 await writeFile(join(out,arm+'-fixture-manifest.json'),JSON.stringify(manifest));
 const server=createServer(async(q,r)=>{try{
   assert.equal(q.headers.host,host);assert(['GET','HEAD'].includes(q.method));const u=new URL(q.url,origin);assert.equal(u.origin,origin);
   const n=decodeURIComponent(u.pathname),prod=n.startsWith('/lifelens-ue/');let b,ext;
   if(prod){
    const name=n.slice('/lifelens-ue/'.length)||'index.html';
    if(name==='runtime/lifelens_core.js'||name==='runtime/lifelens_core.wasm'){
     b=await readFile(join(root,name.substring('runtime/'.length)));ext=extname(name);
    }else if(arm==='candidate'&&name==='runtime/RUNTIME_COMMIT.txt'){
     b=Buffer.from(pins.candidate.commit+'\n');ext='.txt';
    }else if(arm==='candidate'&&name==='runtime/SHA256SUMS.txt'){
     b=Buffer.from(pins.candidate.js+'  lifelens_core.js\n'+pins.candidate.wasm+'  lifelens_core.wasm\n');ext='.txt';
    }else{const f=await realpath(resolve(pagesRoot,name));assert(f.startsWith(pagesRoot+sep));b=await readFile(f);ext=extname(f)}
   }else if(n==='/manifest.json'){b=Buffer.from(JSON.stringify(manifest));ext='.json'}
   else if(['/input-normal.bin','/input-urgent.bin'].includes(n)){b=await readFile(join(out,arm+'-'+n.slice(7,-4)+'-input.bin'));ext='.bin'}
   else{assert(['/qa-checkpoint.html','/seed.mjs'].includes(n));const f=join(here,n.slice(1));b=await readFile(f);ext=extname(f)}
   r.writeHead(200,{...(prod?security:{}),'Content-Type':mime[ext]||'application/octet-stream','Cache-Control':'no-store'});r.end(q.method==='HEAD'?undefined:b);
 }catch(e){console.warn(String(e));r.writeHead(404);r.end()}});
 await new Promise((ok,bad)=>{server.once('error',bad);server.listen(port,'127.0.0.1',ok)});console.log('READY '+origin);
}
