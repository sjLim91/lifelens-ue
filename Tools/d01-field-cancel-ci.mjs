// Validation branch only. Product changes and all cloud runners remain separate.
import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {cpSync,existsSync,mkdirSync,mkdtempSync,readFileSync,writeFileSync,symlinkSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {StringDecoder} from 'node:string_decoder';
import {setTimeout as delay} from 'node:timers/promises';
import {probeCanceledFieldPinch} from './probe-field-cancel-chromium.mjs';

const base='4f41dc1b8fe37b9b5814bf52180fcb3ef597796e', baseTree='65813fe698a3e3986dc3d8420943ff946910b29f',
  candidateTree='da1f71fbbf53fb5998d78efc09fba1c12a912261', pages='7c5cd14666d7887630515f9c74cedc0dc19d7967',
  core='c1ff5c1251a264ec342f1bebcd31b136ebb875fb', seed='874213954';
const browser='/usr/bin/google-chrome', viewport={width:390,height:844,deviceScaleFactor:1,mobile:true};
const pins={'lifelens_core.js':'d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642',
  'lifelens_core.wasm':'d26cec748e70ce8f0d470a5cc0fc1ad485829450d08cb5ec92e072f3961de385'};
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const run=(cmd,args,options={})=>execFileSync(cmd,args,{encoding:'utf8',timeout:30000,maxBuffer:3000000,...options}).trim();
const git=(...args)=>run('git',args);
const root=git('rev-parse','--show-toplevel'), out=join(root,'artifacts/d01-field-cancel');
mkdirSync(out,{recursive:true});
const note=(name,value)=>writeFileSync(join(out,name),typeof value==='string'?value+'\n':JSON.stringify(value,null,2)+'\n');
const env=Object.fromEntries(['PATH','HOME','TMPDIR','LANG','LC_ALL','RUNNER_TEMP'].filter(key=>key in process.env).map(key=>[key,process.env[key]]));
const temp=mkdtempSync(join(process.env.RUNNER_TEMP,'lifelens-d01-'));
const expectFiles=['.github/workflows/d01-field-cancel-qa.yml','Tools/d01-field-cancel-ci.mjs','Tools/probe-field-cancel-chromium.mjs',
  'web/src/input/camera-input.ts','web/tests/input/run.mjs'].sort();
const qaFiles=expectFiles.filter(p=>!p.startsWith('web/'));
const pagesDir=join(root,'.d01-pinned-pages'), runtime=join(pagesDir,'runtime');
const stock=join(temp,'stock'), newer=join(temp,'candidate');
let chrome,seq=0,broken,fixture, getEvent=()=>{};
const waiters=new Map(), servers=[];
const block=e=>{broken??=e;for(const p of waiters.values())p.no(broken);waiters.clear();};
function send(method,params={},sessionId){
  if(broken)return Promise.reject(broken);
  return new Promise((ok,no)=>{
    const id=++seq, timer=setTimeout(()=>{waiters.delete(id);no(Error('CDP timeout '+method));},20000);
    waiters.set(id,{ok(v){clearTimeout(timer);ok(v);},no(e){clearTimeout(timer);no(e);}});
    chrome.stdio[3].write(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})})+'\0',err=>{if(err)block(err);});
  });
}
async function wait(check,error){
  const end=Date.now()+60000;
  do{if(broken)throw broken;const result=await check();if(result)return result;await delay(65);}while(Date.now()<end);
  throw Error(error);
}
const evalJS=async(sid,expression)=>{
  const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true},sid);
  if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);
  return r.result.value;
};
async function openTarget(){
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  const {sessionId:sid}=await send('Target.attachToTarget',{targetId,flatten:true});
  await send('Page.enable',{},sid);return {targetId,sid};
}
function launch(){
  assert(existsSync(browser),'no normal Chrome executable, no fallback');
  chrome=spawn(browser,['--headless=new','--lang=en-US','--no-first-run','--remote-debugging-pipe',
    '--disable-background-networking','--user-data-dir='+join(temp,'isolated-profile'),'about:blank'],
    {env,stdio:['ignore','ignore','pipe','pipe','pipe']});
  let stderr='';chrome.stderr.setEncoding('utf8').on('data',s=>{stderr=(stderr+s).slice(-15000);
    note('chrome-stderr.log',stderr);
    if(/no usable sandbox|remote debugging .* (?:not allowed|disabled|disallowed).*policy/i.test(stderr))block(Error('normal sandbox or pipe denied; no fallback'));});
  chrome.once('error',block);chrome.once('close',()=>{if(waiters.size)block(Error('Chrome closed with CDP work pending'));});
  for(const i of [3,4])chrome.stdio[i].on('error',block);
  const decode=new StringDecoder('utf8');let queue='';
  chrome.stdio[4].on('data',s=>{
    try{queue+=decode.write(s);assert(queue.length<20000000);
      for(let n;(n=queue.indexOf('\0'))>=0;){const row=queue.slice(0,n);queue=queue.slice(n+1);if(!row)continue;
        const m=JSON.parse(row);const p=waiters.get(m.id);
        if(p){waiters.delete(m.id);if(m.error)p.no(Error(m.error.message));else p.ok(m.result);}
        else getEvent(m);
      }
    }catch(e){block(e);}
  });
}
async function build(dir,label,vite){
  const web=join(dir,'web');assert(!existsSync(join(web,'public/runtime')));
  cpSync(runtime,join(web,'public/runtime'),{recursive:true});
  writeFileSync(join(web,'public/__d01_fixture.html'),'<!doctype html><title>D01 isolated fixture</title>');
  const check=label==='stock'?baseTree:candidateTree;
  assert.equal(git('-C',dir,'rev-parse','HEAD^{tree}'),check);
  const s=await vite.createServer({root:web,configFile:join(web,'vite.config.ts'),cacheDir:join(temp,label+'-vite-cache'),
    server:{host:'127.0.0.1',port:label==='stock'?4173:4174,strictPort:true,hmr:false},clearScreen:false});
  servers.push(s);await s.listen();
  const address=s.httpServer.address(),origin='http://127.0.0.1:'+address.port;
  for(const [name,digest] of Object.entries(pins)){
    const response=await fetch(origin+'/runtime/'+name,{redirect:'error',signal:AbortSignal.timeout(8000)});
    assert.equal(response.status,200);assert.equal(sha(Buffer.from(await response.arrayBuffer())),digest);
  }
  return origin;
}

function seedDedicatedProfile(value){
  return new Promise((resolve,reject)=>{
    if(location.pathname!=='/__d01_fixture.html')return reject(Error('isolated setup URI only'));
    const request=indexedDB.open('LifeLensContinuingWorld',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('checkpoints',{keyPath:'key'});
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{
      const db=request.result,tx=db.transaction('checkpoints','readwrite');
      tx.objectStore('checkpoints').add(value);
      tx.oncomplete=()=>{db.close();resolve(true);};
      tx.onerror=tx.onabort=()=>{db.close();reject(tx.error??Error('isolated setup aborted'));};
    };
  });
}
async function makeFixture(){
  const code=readFileSync(join(runtime,'lifelens_core.js'));
  const wasmBinary=readFileSync(join(runtime,'lifelens_core.wasm'));
  const factory=(await import('data:text/javascript;base64,'+code.toString('base64'))).default;
  const core=await factory({wasmBinary,locateFile:name=>pathToFileURL(join(runtime,name)).href});
  const client=new core.LifeLensWebClient();
  try{
    assert(client.newGame(seed,'',4));client.runMinutes(120);
    const overview=JSON.parse(client.worldOverviewJson()),snapshotBase64=client.saveSnapshotBase64();
    assert.equal(overview.worldSeed,seed);assert.equal(overview.minute,600);
    assert.equal(overview.livingResidents,4);
    const bytes=Buffer.from(snapshotBase64,'base64');
    note('fixture-provenance.json',{seed,minute:overview.minute,bytes:bytes.length,sha256:sha(bytes),populationSeed:overview.populationSeed,
      origin:'fresh pinned Core synthetic test world, not user save'});
    return {key:'active-world',schemaVersion:1,worldSeed:seed,minute:overview.minute,savedAtWallMs:Date.now()-120000,snapshotBase64,earthOrigin:null};
  }finally{client.delete();}
}

async function caseRun(label,origin){
  const {targetId,sid}=await openTarget();
  const errors=[];
  getEvent=z=>{if(z.sessionId===sid&&z.method==='Runtime.exceptionThrown')errors.push(z.params.exceptionDetails.text);};
  try{
    await send('Runtime.enable',{},sid);
    await send('Emulation.setDeviceMetricsOverride',viewport,sid);
    await send('Network.enable',{},sid);
    await send('Network.setBlockedURLs',{urls:['https://*']},sid);
    await send('Page.addScriptToEvaluateOnNewDocument',{source:"try{localStorage.setItem('lifelens.web.renderMode','field-canvas');}catch{}"},sid);
    const setupUrl=origin+'/__d01_fixture.html';
    const setup=await send('Page.navigate',{url:setupUrl},sid);assert(!setup.errorText);
    await wait(()=>evalJS(sid,"location.href==="+JSON.stringify(setupUrl)+"&&document.title==='D01 isolated fixture'"),'isolated fixture page not loaded');
    await evalJS(sid,'('+seedDedicatedProfile.toString()+')('+JSON.stringify(fixture)+')');
    const nav=await send('Page.navigate',{url:origin+'/?view=2.5d'},sid);assert(!nav.errorText);
    await wait(()=>evalJS(sid,"document.querySelector('#status')?.textContent?.includes('시뮬레이션 코어 연결됨')&&!!document.querySelector('#worldCanvas')"),'real field/Core not ready');
    // Quiesce the normally loaded, fresh fixture using the actual observer
    // action. This setup is recorded separately, not claimed as a UI click.
    await evalJS(sid,"(async()=>{const {observerActions}=await import('/src/state/observer-actions.ts');observerActions.setSimulationSpeed(0);})()");
    const wake=await wait(()=>evalJS(sid,"(async()=>{const {observerStore}=await import('/src/state/observer-store.ts');const {world,simulationSpeed,runtime,residents}=observerStore.getSnapshot();const el=document.querySelector('#worldCanvas');return runtime.status==='ready'&&world.worldSeed==="+JSON.stringify(seed)+"&&simulationSpeed===0&&residents.length===4&&el.width>100&&getComputedStyle(el).opacity!=='0'?{seed:world.worldSeed,minute:world.minute,residents:residents.length}:null;})()"),'paused pinned seed display unavailable');
    const details={setup:wake,testKind:'CDP emulated touch, not physical OS'};
    const options={
      observe:(type,state)=>note(label+'-'+type+'.json',state),
      capture:async type=>{
        const png=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false},sid);
        const data=Buffer.from(png.data,'base64');assert(data.length>15000);writeFileSync(join(out,label+'-'+type+'.png'),data);
      },
    };
    const actual=()=>probeCanceledFieldPinch((method,params)=>send(method,params,method.startsWith('Browser.')?undefined:sid),options);
    if(label==='stock'){
      await assert.rejects(actual, /cancellation moved the live camera/, 'stock must fail because of the actual unexpected transform');
      note(label+'-summary.json',{...details,expectedRed:true,errorCount:errors.length});
    }else{
      const data=await actual();note(label+'-summary.json',{...details,passed:true,data,errorCount:errors.length});
    }
    assert.deepEqual(errors,[],'runtime exceptions cannot satisfy acceptance');
  }finally{getEvent=()=>{};await send('Target.closeTarget',{targetId});}
}
try{
  note('status.txt','NOT EXECUTED; exact revision and sandbox first');
  assert.equal(process.env.GITHUB_REPOSITORY,'sjLim91/lifelens-ue');
  assert.equal(process.env.GITHUB_REF,'refs/heads/validation/d01-4f41dc1b-sandbox');
  assert.equal(git('rev-parse',base+'^{tree}'),baseTree);
  assert.deepEqual(git('diff','--name-only',base,'HEAD').split('\n').sort(),expectFiles);
  assert.equal(git('rev-parse','HEAD:web/src/input/camera-input.ts'),'3b84bea1564870d60349d1ca8abab9de8a6f6feb');
  assert.equal(git('rev-parse','HEAD:web/tests/input/run.mjs'),'072aee5fb7a82c95c91af4541835431c14721b3e');
  assert.equal(git('-C',pagesDir,'rev-parse','HEAD'),pages);
  assert.equal(readFileSync(join(runtime,'RUNTIME_COMMIT.txt'),'utf8').trim(),core);
  for(const [name,digest] of Object.entries(pins))assert.equal(sha(readFileSync(join(runtime,name))),digest);
  launch();
  const att=await openTarget();await send('Page.navigate',{url:'chrome://sandbox/'},att.sid);
  const security=await wait(()=>evalJS(att.sid,"(()=>{const rows=[...document.querySelectorAll('tr')].map(r=>[...r.cells].map(c=>c.innerText.trim()));return location.href==='chrome://sandbox/'&&rows.length?{text:document.body.innerText,rows}:null;})()"),'sandbox attestation incomplete');
  const yes=k=>security.rows.some(([a,b])=>a.toLowerCase()===k&&/^yes$/i.test(b));
  assert(security.text.includes('You are adequately sandboxed.')&&yes('pid namespaces')&&yes('seccomp-bpf sandbox'),'SANDBOX_UNVERIFIED');
  const version=await send('Browser.getVersion');await send('Target.closeTarget',{targetId:att.targetId});
  note('provenance.json',{base,baseTree,candidateTree,pages,core,wasm:pins,viewport,sandbox:security.rows,version,node:process.version});
  git('worktree','add','--detach',stock,base);
  git('worktree','add','--detach',newer,'HEAD');
  // Keep the candidate content tree separate from the three validation files.
  const work=(...a)=>run('git',['-C',newer,...a]);
  work('rm',...qaFiles);
  assert.equal(work('write-tree'),candidateTree);
  assert.equal(work('diff','--name-only',base,'--','web'),'web/src/input/camera-input.ts\nweb/tests/input/run.mjs');
  const web=join(newer,'web'), ls=join(web,'package-lock.json');
  for(const item of Object.values(JSON.parse(readFileSync(ls,'utf8')).packages).filter(p=>p.resolved)){
    const u=new URL(item.resolved);assert(u.origin==='https://registry.npmjs.org'&&!u.username&&!u.password&&/^sha512-/.test(item.integrity??''));
  }
  const npmDir=join(temp,'npm');mkdirSync(npmDir);
  for(const file of ['user.rc','global.rc'])writeFileSync(join(npmDir,file),'');
  note('dependencies.log',run('bash',['scripts/install-ci-dependencies.sh'],{cwd:web,timeout:400000,env:{...env,CI:'true',
    npm_config_userconfig:join(npmDir,'user.rc'),npm_config_globalconfig:join(npmDir,'global.rc'),npm_config_registry:'https://registry.npmjs.org'}}));
  symlinkSync(join(web,'node_modules'),join(stock,'web/node_modules'),'dir');
  const vite=await import(pathToFileURL(join(web,'node_modules/vite/dist/node/index.js')).href);
  const a=await build(stock,'stock',vite);
  // HEAD contains the QA files; reconstruct the exact candidate git object
  // from the validated staged tree without making a product branch.
  const v=run('git',['-C',newer,'-c','user.name=Local VM','-c','user.email=local-ci@localhost','commit-tree',candidateTree,'-p',base,'-m','Detached D01 QA candidate']);
  work('reset','--soft',v);
  const b=await build(newer,'candidate',vite);
  fixture=await makeFixture();
  await caseRun('stock',a);await caseRun('candidate',b);
  note('status.txt','PASS: exact stock red and candidate green in normal Chromium input pipeline; not physical device');
}catch(e){
  console.error('D01 first failure:',e.stack??e.message);
  note('status.txt','STOPPED: '+e.message+'\nNormal Chromium gate not satisfied.');
  process.exitCode=1;
}finally{
  for(const s of servers)await s.close();
  if(chrome&&!broken){try{await Promise.race([send('Browser.close'),delay(950)]);}catch{}}
  if(chrome&&chrome.exitCode===null)chrome.kill('SIGTERM');
}
