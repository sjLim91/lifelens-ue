import assert from 'node:assert/strict';
import {readFile,writeFile,realpath} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {join,resolve,sep,extname,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {pins} from './check.mjs';
const [stock,candidate,pages,out]=process.argv.slice(2);
const sha=b=>createHash('sha256').update(b).digest('hex');
const original=await readFile(join(pages,'index.html'));
assert.equal(createHash('sha1').update('blob '+original.length+'\0').update(original).digest('hex'),'bc328aadc0cbff37060954637b6ada0c246a6fde');
const response=await fetch('https://sjlim91.github.io/lifelens-ue/',{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});assert.equal(response.status,200);
assert(original.equals(Buffer.from(await response.arrayBuffer())),'live Pages changed since frozen index: stop, no substitute');
const relevant=/^(content-security-policy(?:-report-only)?|cross-origin-(?:opener|embedder|resource)-policy(?:-report-only)?|x-content-type-options|x-frame-options|referrer-policy|permissions-policy|document-policy(?:-report-only)?|origin-agent-cluster|strict-transport-security)$/;
const security=Object.fromEntries([...response.headers].filter(([k])=>relevant.test(k)));
if(security['clear-site-data']||response.headers.has('clear-site-data')||response.headers.has('set-cookie'))throw Error('non-static stateful deployment headers: cannot mirror');
await writeFile(join(out,'pages-headers.json'),JSON.stringify({url:response.url,security,at:new Date().toISOString(),pagesCommit:pins.pages,indexSHA256:sha(original)},null,2));

const mime={'.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.html':'text/html; charset=utf-8','.json':'application/json','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.glb':'model/gltf-binary','.webp':'image/webp','.woff2':'font/woff2','.jpg':'image/jpeg','.jpeg':'image/jpeg'};
for(const [i,[arm,dist]] of [['stock',stock],['stock',stock],['candidate',candidate],['candidate',candidate]].entries()){
 const root=await realpath(dist),port=46201+i,host='127.0.0.1:'+port,origin='http://'+host;
 const identity=JSON.parse(await readFile(join(root,'c04-identity.json'),'utf8'));assert.equal(identity.commit,pins[arm]);assert.equal(identity.pages,pins.pages);
 for(const [ext,h] of [['js',pins.js],['wasm',pins.wasm]])assert.equal(sha(await readFile(join(root,'runtime/lifelens_core.'+ext))),h);
 const server=createServer(async(q,r)=>{try{
  assert.equal(q.headers.host,host);assert(['GET','HEAD'].includes(q.method));const u=new URL(q.url,origin);assert.equal(u.origin,origin);
  const f=await realpath(resolve(root,'.'+decodeURIComponent(u.pathname)));assert(f.startsWith(root+sep));const b=await readFile(f);
  r.writeHead(200,{...security,'Content-Type':mime[extname(f)]||'application/octet-stream','Cache-Control':'no-store'});r.end(q.method==='HEAD'?undefined:b);
 }catch{r.writeHead(404);r.end();}});
 await new Promise((ok,bad)=>{server.once('error',bad);server.listen(port,'127.0.0.1',ok);});console.log('READY '+origin);
}
