import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {readFileSync as read,mkdtempSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {digest,pins,same} from './verify.mjs';
import {actualLatest,branch} from './official-pins.mjs';
function normalSandbox(html){
 const sanitized=html.replace(/<!--[\s\S]*?-->/g,' ').replace(/<[^>]*>/g,' ').replace(/&nbsp;|\s+/g,' ').toLowerCase();
 const names=['you are adequately sandboxed.','pid namespaces yes','network namespaces yes','seccomp-bpf sandbox yes','seccomp-bpf sandbox supports tsync yes'];
 if(!names.every(s=>sanitized.includes(s)))throw Error('normal Chromium sandbox not confirmed; stop without fallbacks');
 return {pid:true,network:true,seccomp:true,tsync:true};
}
const [chrome,base,candidate,folder]=process.argv.slice(2);
if(chrome==='--self-test'){
 const row='You are adequately sandboxed. PID namespaces Yes Network namespaces Yes Seccomp-BPF sandbox Yes Seccomp-BPF sandbox supports TSYNC Yes';
 normalSandbox(row);
 let reject=false;try{normalSandbox(row.replace('Network namespaces Yes','Network namespaces No'));}catch{reject=true;}
 same(reject,true,'reject disabled network sandbox');
 console.log('normal-sandbox gate unit checks; not browser verification');process.exit(0);
}
if(!folder)throw Error('node browser-verify.mjs <google-chrome> <e79 dir> <c53 official artifact> <fresh m719 directory>');
same(process.env.GITHUB_ACTIONS,'true','official environment');
same(process.env.GITHUB_REPOSITORY,'sjLim91/lifelens-ue','authorized repo');
if(!['push','workflow_dispatch'].includes(process.env.GITHUB_EVENT_NAME))throw Error('scoped validation run only');
same(process.env.GITHUB_REF,branch,'independent validation branch');
if(process.getuid()===0||!process.env.RUNNER_TEMP)throw Error('normal non-root official runner required');
const build=await actualLatest(candidate);
same(read(join(base,'RUNTIME_COMMIT.txt'),'utf8').trim(),pins.baseCore,'published baseline Core');
const allow=new Map([['/verified-build.json',Buffer.from(JSON.stringify(build),'utf8')]]);
function add(route,file,pin){
 const contents=read(file);allow.set('/'+route,contents);
 if(pin)return digest(contents).then(value=>same(value,pin,'receipt hash '+route));
}
for(const file of ['observe.html','observe.mjs','verify.mjs'])add(file,new URL(file,import.meta.url));
await Promise.all([
 add('runtime.mjs',join(candidate,'lifelens_core.js'),pins.js),
 add('base.wasm',join(base,'lifelens_core.wasm'),pins.baseWasm),
 add('candidate.wasm',join(candidate,'lifelens_core.wasm'),build.wasmSha256),
 add('a1-m719.bin',join(folder,'a1-m719.bin'),pins.a1),
 add('a2-m719.bin',join(folder,'a2-m719.bin'),pins.a2),
]);
same(await digest(read(join(base,'lifelens_core.js'))),pins.js,'identical baseline loader');
const visited=[],denied=[];
const server=createServer((q,r)=>{
 const file=new URL(q.url,'http://127.0.0.1:4202').pathname;
 if(file==='/favicon.ico'){r.writeHead(204);r.end();return;}
 if(q.method!=='GET'||q.headers.host!=='127.0.0.1:4202'||!allow.has(file)){
  denied.push(file);r.writeHead(404);r.end();return;
 }
 visited.push(file);
 const type=file.endsWith('.mjs')?'text/javascript; charset=utf-8':file.endsWith('.html')?'text/html; charset=utf-8':file.endsWith('.wasm')?'application/wasm':file.endsWith('.json')?'application/json; charset=utf-8':'application/octet-stream';
 const buf=allow.get(file);r.writeHead(200,{'Content-Type':type,'Content-Length':buf.length,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});r.end(buf);
});
await new Promise((ok,err)=>{server.once('error',err);server.listen(4202,'127.0.0.1',ok);});
async function inspect(url){
 const profile=mkdtempSync(join(resolve(process.env.RUNNER_TEMP),'qa1534-chrome-'));
 const env=Object.fromEntries(['PATH','HOME','TMPDIR','LANG','LC_ALL'].filter(x=>process.env[x]).map(x=>[x,process.env[x]]));
 const p=spawn(chrome,['--headless=new','--no-first-run','--disable-background-networking','--user-data-dir='+profile,'--dump-dom','--virtual-time-budget=15000',url],{env,stdio:['ignore','pipe','pipe']});
 let out='',err='';p.stdout.setEncoding('utf8').on('data',s=>{out+=s;if(out.length>300000)p.kill('SIGTERM');});
 p.stderr.setEncoding('utf8').on('data',s=>err=(err+s).slice(-4000));
 const id=setTimeout(()=>p.kill('SIGKILL'),45000);
 try{
  const rc=await new Promise((ok,bad)=>{p.once('error',bad);p.once('close',ok);});
  if(rc!==0||/no usable sandbox|running as root without/i.test(err))throw Error('normal Chrome failed; no flags relaxation: '+rc+' '+err.slice(-800));
  return out;
 }finally{clearTimeout(id);rmSync(profile,{recursive:true,force:true});}
}
try{
 const sandbox=normalSandbox(await inspect('chrome://sandbox/'));
 const html=await inspect('http://127.0.0.1:4202/observe.html');
 const body=html.match(/<pre id="proof" data-status="pass">([\s\S]+?)<\/pre>/)?.[1];
 if(!body)throw Error('no completed Chrome product-WASM proof; '+(html.match(/<pre[^>]*>([\s\S]+?)<\/pre>/)?.[1]??'no sentinel'));
 const result=JSON.parse(body.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&'));
 if(!/Chrome\//.test(result.browser))throw Error('missing real Chrome identity');
 for(const x of allow.keys())if(!visited.includes(x))throw Error('scope resource not transported: '+x);
 same(denied.length,0,'unknown requested assets');
 console.log(JSON.stringify({environment:'Chromium isolated official WASM bridge; not deployed React UI',sandbox,visited,build,result},null,2));
}finally{await new Promise(ok=>server.close(ok));}
