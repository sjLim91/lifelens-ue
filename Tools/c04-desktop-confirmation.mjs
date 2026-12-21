// #1581 independent read-only GitHub test runner. No Playwright, fake clock, app
// patch, install of a browser, deployment, user fixture, or application submission.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { cpSync, createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync, appendFileSync } from 'node:fs';
import { join, resolve, extname, sep } from 'node:path';
import { StringDecoder } from 'node:string_decoder';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const base='c1ff5c1251a264ec342f1bebcd31b136ebb875fb';
const head='614a68eb677c9c55043c957c513305da26ceb9a0';
const tree='65813fe698a3e3986dc3d8420943ff946910b29f';
const coreTree='eb65bfc55f2ffd5f90f6c11ceac0fa5da69af4b3';
const pages='3d53198214ab9b16fc87620c6c1f4cdaac7b334e';
const loader='d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642';
const wasm='d26cec748e70ce8f0d470a5cc0fc1ad485829450d08cb5ec92e072f3961de385';
const floor='4543e71b3aad26444b0b3567ebfe2b60e49ee177';
const floorWasm='93b1c937c80754d5a60c0f353f218ac9d78d1075c47d57b3726cead81e89250e';
const qaPath=['.github/workflows/c04-desktop-confirmation.yml','Tools/c04-desktop-confirmation.mjs'];
const diffPath=['web/src/App.tsx','web/tests/runtime-resilience/world-lifecycle.mjs'];
const sha=b=>createHash('sha256').update(b).digest('hex');
const run=(name,args,opts={})=>execFileSync(name,args,{encoding:'utf8',maxBuffer:20_000_000,...opts}).trim();
const git=(...args)=>run('git',args);
const root=git('rev-parse','--show-toplevel');
process.chdir(root);
const output=join(root,'artifacts/c04-desktop-confirmation');
mkdirSync(output,{recursive:true});
const status=(msg)=>writeFileSync(join(output,'status.txt'),msg+'\n');
status('NOT EXECUTED; checking allowlisted job and pinned inputs');
const fixtureMinute=600, aSeed='874213954', other='4242001';
const viewport={width:1280,height:900,deviceScaleFactor:1,mobile:false};
const prefix=join(root,'.c04-immutable-pages'), compat='runtime-compat/'+floor;
const chrome='/usr/bin/google-chrome';
let child, closed=false, wireError, eventTap=()=>{}, seq=0;
const pending=new Map(), hosts=[];
const fail=e=>{wireError??=e;for(const p of pending.values())p.reject(wireError);pending.clear();};
const send=(method,params={},sessionId)=>wireError?Promise.reject(wireError):new Promise((resolve,reject)=>{
  const id=++seq;
  const timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout '+method));},method==='Runtime.evaluate'?20000:10000);
  pending.set(id,{resolve(x){clearTimeout(timer);resolve(x);},reject(e){clearTimeout(timer);reject(e);}});
  child.stdio[3].write(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})})+'\0',e=>{if(e)fail(e);});
});
const evaluate=async(sid,expression,awaitPromise=false)=>{
  const answer=await send('Runtime.evaluate',{expression,awaitPromise,returnByValue:true},sid);
  assert(!answer.exceptionDetails, 'browser script rejected: '+(answer.exceptionDetails?.text??''));
  return answer.result.value;
};
async function wait(test,text,ms=15000){
 const until=Date.now()+ms;do{if(wireError)throw wireError;const answer=await test();if(answer)return answer;await delay(55);}
 while(Date.now()<until);throw Error(text);
}
const filesChanged=(prev,next)=>git('diff','--no-renames','--name-only',prev,next).split('\n').sort();
function checkTop(repo){
 const raw=()=>run('git',['-C',repo,'config','--local','--list']);
 assert(!/^http\..*\.extraheader=/im.test(raw()),'persisted checkout auth header');
}
function checkRuntime(folder,revision,kernel){
 assert.equal(readFileSync(join(folder,'RUNTIME_COMMIT.txt'),'utf8').trim(),revision);
 assert.equal(sha(readFileSync(join(folder,'lifelens_core.js'))),loader);
 assert.equal(sha(readFileSync(join(folder,'lifelens_core.wasm'))),kernel);
 run('sha256sum',['--strict','--check','SHA256SUMS.txt'],{cwd:folder});
}
function safeEnv(){
 const env=Object.fromEntries(['PATH','HOME','TMPDIR','LANG','LC_ALL'].filter(k=>k in process.env).map(k=>[k,process.env[k]]));
 return {...env,CI:'true',VITE_LIFELENS_RUNTIME_FLOOR:floor};
}
function build(temp,name,revision){
 const cwd=join(temp,name);git('worktree','add','--detach',cwd,revision);
 assert.equal(run('git',['-C',cwd,'rev-parse','HEAD']),revision);
 assert.equal(run('git',['-C',cwd,'rev-parse','HEAD:Source/LifeLensCore']),coreTree);
 const web=join(cwd,'web');
 for(const k of ['runtime',compat]){
   assert(!existsSync(join(web,'public',k)));mkdirSync(resolve(web,'public',k,'..'),{recursive:true});
   cpSync(join(prefix,k),join(web,'public',k),{recursive:true});
 }
 mkdirSync(join(web,'public/vendor/characters'),{recursive:true});
 for(const [file,blob] of [['character.glb','b3fd79533fdb9fcedd077744f7e120920eb6cc97'],
   ['ual1.glb','4fccf561b9b2ef73f611efe21981ef8739080065'],['ual2.glb','dc684c2a664927964307e8eb7b27b0000ebf6a18']]){
   const src=join(prefix,'vendor/characters',file);
   assert.equal(run('git',['-C',prefix,'hash-object',src]),blob);
   cpSync(src,join(web,'public/vendor/characters',file));
 }
 const lock=readFileSync(join(web,'package-lock.json'));
 for(const p of Object.values(JSON.parse(lock).packages).filter(p=>p.resolved)){
  const u=new URL(p.resolved);assert(u.origin==='https://registry.npmjs.org'&&!u.username&&!u.password&&/^sha512-/.test(p.integrity??''));
 }
 const fd=join(output,name+'-build.log'), npmTemp=join(temp,name+'-npm-temp');
 mkdirSync(npmTemp);
 const npmUser=join(npmTemp,'npm-user.rc'),npmGlobal=join(npmTemp,'npm-global.rc');
 writeFileSync(npmUser,'');writeFileSync(npmGlobal,'');
 const env={...safeEnv(),RUNNER_TEMP:npmTemp,npm_config_registry:'https://registry.npmjs.org',npm_config_userconfig:npmUser,npm_config_globalconfig:npmGlobal};
 for(const [exe,args] of [['bash',['scripts/install-ci-dependencies.sh']],['npm',['run','build']]]){
   try{appendFileSync(fd,run(exe,args,{cwd:web,env,timeout:480000})+'\n');}
   catch(e){appendFileSync(fd,String(e.stdout??'')+'\n'+String(e.stderr??'')+'\n');throw Error(name+' clean build failed');}
 }
 assert.equal(run('git',['-C',cwd,'diff','--name-only']),'','build modified tracked source');
 const dist=join(web,'dist'), html=readFileSync(join(dist,'index.html'),'utf8');
 const entry=html.match(/<script[^>]*\ssrc="(?:\.\/|\/)?(assets\/index-[^"\/]+\.js)"/)?.[1];
 assert(entry,'index script not found');
 checkRuntime(join(dist,'runtime'),base,wasm);
 const paths=['index.html',entry,'runtime/RUNTIME_COMMIT.txt','runtime/SHA256SUMS.txt','runtime/lifelens_core.js','runtime/lifelens_core.wasm'];
 const pins=Object.fromEntries(paths.map(k=>[k,sha(readFileSync(join(dist,k)))]));
 writeFileSync(join(output,name+'-pins.json'),JSON.stringify({sourceHead:revision,coreCommit:base,pages,lockfile:sha(lock),entry,pins},null,2));
 return {revision,dist,entry,pins};
}
function profileBody(body,rows){
 const yes=k=>rows.some(([a,b])=>a.toLowerCase()===k&&/^yes$/i.test(b));
 assert(body.includes('You are adequately sandboxed.')&&yes('pid namespaces')&&yes('seccomp-bpf sandbox'),'SANDBOX_UNVERIFIED');
}
function launch(temp){
 const profile=join(temp,'chrome');
 child=spawn(chrome,['--headless=new','--lang=en-US','--no-first-run','--remote-debugging-pipe',
   '--disable-background-networking','--user-data-dir='+profile,'about:blank'],
   {env:safeEnv(),stdio:['ignore','ignore','pipe','pipe','pipe']});
 child.once('close',()=>{closed=true;if(pending.size)fail(Error('Chrome closed with CDP work pending'));});
 child.on('error',fail);
 child.stderr.setEncoding('utf8').on('data',s=>{
   if(/no usable sandbox|remote debugging .* (?:not allowed|disabled|disallowed).*policy/i.test(s))
     fail(Error('normal Chrome sandbox or diagnostic pipe denied; no fallback'));
 });
 for(const f of [3,4])child.stdio[f].on('error',fail);
 const decoder=new StringDecoder('utf8');let backlog='';
 child.stdio[4].on('data',piece=>{
   try{
     backlog+=decoder.write(piece);assert(backlog.length<16*1024*1024);
     for(let ix;(ix=backlog.indexOf('\0'))>=0;){
       const item=backlog.slice(0,ix);backlog=backlog.slice(ix+1);if(!item)continue;
       const m=JSON.parse(item);
       if(m.id){const p=pending.get(m.id);pending.delete(m.id);if(m.error)p?.reject(Error(m.error.message));else p?.resolve(m.result);}
       else eventTap(m);
     }
   }catch(e){fail(e);}
 });
}
async function attach(targetId){
 const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
 await send('Page.enable',{},sessionId);return sessionId;
}
async function startHost(config){
 const mime={'.html':'text/html; charset=utf-8','.mjs':'text/javascript','.js':'text/javascript','.wasm':'application/wasm',
   '.css':'text/css','.png':'image/png','.webp':'image/webp','.json':'application/json','.glb':'model/gltf-binary','.txt':'text/plain'};
 const server=createServer((req,res)=>{
  if(req.method!=='GET'){res.writeHead(405).end();return;}
  const path=new URL(req.url,'http://127.0.0.1').pathname;
  if(path==='/__synthetic_c04_A__'){res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'}).end('<!doctype html><title>Synthetic fixture</title>');return;}
  let file;
  try{file=resolve(config.dist,'.'+(path==='/'?'/index.html':decodeURIComponent(path)));}
  catch{res.writeHead(400).end();return;}
  if(!file.startsWith(config.dist+sep)||!existsSync(file)||!statSync(file).isFile()){res.writeHead(404).end();return;}
  res.writeHead(200,{'Content-Type':mime[extname(file)]??'application/octet-stream','Cache-Control':'no-store'});
  createReadStream(file).pipe(res);
 });
 await new Promise((ok,bad)=>{server.once('error',bad);server.listen(0,'127.0.0.1',ok);});hosts.push(server);
 const origin='http://127.0.0.1:'+server.address().port;
 for(const [name,digest] of Object.entries(config.pins)){
   const r=await fetch(origin+'/'+name,{redirect:'error',signal:AbortSignal.timeout(4500)});
   assert.equal(r.status,200);assert.equal(sha(Buffer.from(await r.arrayBuffer())),digest,'HTTP mismatch '+name);
 }
 return origin;
}
async function synthetic(){
 const runtime=join(prefix,'runtime');
 const source=readFileSync(join(runtime,'lifelens_core.js'));
 const factory=(await import('data:text/javascript;base64,'+source.toString('base64'))).default;
 const con=await factory({wasmBinary:readFileSync(join(runtime,'lifelens_core.wasm')),locateFile(name){
   assert.equal(name,'lifelens_core.wasm');return pathToFileURL(join(runtime,name)).href;
 }});
 const client=new con.LifeLensWebClient();
 try{
   assert(client.newGame(aSeed,'',4));client.runMinutes(fixtureMinute-480);
   const snapshotBase64=client.saveSnapshotBase64();
   const a={key:'active-world',schemaVersion:1,worldSeed:aSeed,minute:fixtureMinute,
      savedAtWallMs:Date.now()-120000,snapshotBase64,earthOrigin:null};
   describe(a);return a;
 }finally{client.delete();}
}
function describe(row){
 const b=Buffer.from(row.snapshotBase64,'base64');assert(b.toString('base64')===row.snapshotBase64);
 assert.equal(b.toString('utf8',0,8),'LLSNAP01');assert.equal(b.readInt32LE(16),row.minute);
 assert.equal(b.readBigUInt64LE(20).toString(),row.worldSeed);
 return {seed:row.worldSeed,minute:row.minute,earth:row.earthOrigin,bytes:b.length,sha256:sha(b),savedAtWallMs:row.savedAtWallMs};
}
const db=String.raw`(setup)=>new Promise((ok,bad)=>{
 const o=indexedDB.open('LifeLensContinuingWorld',1);o.onupgradeneeded=()=>o.result.createObjectStore('checkpoints',{keyPath:'key'});o.onerror=()=>bad(o.error);
 o.onsuccess=()=>{const d=o.result,t=d.transaction('checkpoints',setup?'readwrite':'readonly'),s=t.objectStore('checkpoints');let row;
 if(setup){s.put(setup);row=setup;}else{const r=s.get('active-world');r.onsuccess=()=>row=r.result;}
 t.oncomplete=()=>{d.close();ok(row??null);};t.onerror=t.onabort=()=>{d.close();bad(t.error);};};})`;
const trace=String.raw`(()=>{const target={ready:false,writes:[],oldPayload:''};
 Object.defineProperty(window,'__c04Probe',{value:target});const put=IDBObjectStore.prototype.put;
 IDBObjectStore.prototype.put=function(row,...args){const request=put.call(this,row,...args);
 if(!target.ready||this.name!=='checkpoints'||row?.key!=='active-world')return request;
 const x={seed:row.worldSeed,minute:row.minute,earth:row.earthOrigin,savedAtWallMs:row.savedAtWallMs,
  hasOldPayload:row.snapshotBase64===target.oldPayload,phase:'started',
  visibleTime:document.querySelector('.world-overlay #timeLabel')?.textContent?.trim()??'',
  notice:document.querySelector('.offline-world-banner')?.textContent??''};target.writes.push(x);Object.defineProperty(x,'privatePayload',{value:row.snapshotBase64,enumerable:false});
 this.transaction.addEventListener('complete',()=>x.phase='complete',{once:true});
 this.transaction.addEventListener('abort',()=>x.phase='abort',{once:true});return request;};
 })()`;
const parseMinute=s=>{const m=/^(\d+)일차 · (\d+):(\d+)$/.exec(s??'');return m?(Number(m[1])-1)*1440+Number(m[2])*60+Number(m[3]):null;};
const desk='aside#observer-panel';
const time="document.querySelector('.world-overlay #timeLabel')?.textContent?.trim()";
async function input(sid,q,label){
 const expression='(()=>{const x=[...document.querySelectorAll('+JSON.stringify(q)+')].find(e=>'+(label?'e.textContent.trim()==='+JSON.stringify(label):'true')+
  ');if(!x||x.disabled)return null;x.scrollIntoView({block:"center",inline:"center",behavior:"instant"});const r=x.getBoundingClientRect(), a=r.left+r.width*.5,b=r.top+r.height*.5;return x.contains(document.elementFromPoint(a,b))?{x:a,y:b}:null;})()';
 const {x,y}=await wait(()=>evaluate(sid,expression),'exact desktop control unavailable: '+q+' '+label);
 for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1},sid);
}
async function nav(sid,url){const r=await send('Page.navigate',{url},sid);assert(!r.errorText,r.errorText);}
async function waitBoot(sid,url,lo,hi){
 await nav(sid,url);
 await wait(()=>evaluate(sid,"document.querySelector('#status.ready')!==null && !!document.querySelector('aside#observer-panel')?.getClientRects().length"),
    'normal app did not reach visible desktop ready');
 const size=await evaluate(sid,'[innerWidth,innerHeight,matchMedia("(pointer:coarse)").matches]');
 assert.deepEqual(size,[1280,900,false]);
 const pause=desk+' .time-speed-control button[title="일시정지"]';
 if(!await evaluate(sid,'document.querySelector('+JSON.stringify(pause)+')?.getAttribute("aria-pressed")==="true"'))await input(sid,pause);
 const text=await wait(async()=>{
   if(!await evaluate(sid,'document.querySelector('+JSON.stringify(pause)+')?.getAttribute("aria-pressed")==="true"'))return false;
   return evaluate(sid,time);
 },'visible UI Pause did not settle');
 const m=parseMinute(text);
 assert(m!==null&&m>=lo&&m<=hi,'screen not on expected world time window: '+text);
 return {time:text,minute:m};
}
function sameWorld(actual,previous,label){
 assert(actual && previous && actual.worldSeed===previous.worldSeed &&
   JSON.stringify(actual.earthOrigin)===JSON.stringify(previous.earthOrigin),label+': seed or origin changed');
}
function sameStoredAtMinute(actual,previous,label){
 sameWorld(actual,previous,label);
 assert(actual.minute===previous.minute && actual.snapshotBase64===previous.snapshotBase64,label+': durable payload changed');
}
function monotonicStore(actual,previous,maxShown,label){
 sameWorld(actual,previous,label);
 assert(actual.minute>=previous.minute && actual.minute<=maxShown,label+': non-monotonic durable/UI minute');
 if(actual.minute===previous.minute)sameStoredAtMinute(actual,previous,label);
}
async function caseRun(host,a,browser,mode,name,approve){
 const origin=host.origin, path=host.config, stamp=[mode,name,approve?'accept':'dismiss'].join('-');
 const prime=origin+'/__synthetic_c04_A__', boot=origin+'/index.html?view=2.5d';
 const {browserContextId}=await send('Target.createBrowserContext',{disposeOnDetach:true});
 const {targetId}=await send('Target.createTarget',{url:'about:blank',browserContextId});
 const sid=await attach(targetId);
 const confirmations=[],errors=[],pageRedirects=[],reported=new Map(),bodyDone=new Set();
 eventTap=m=>{
   if(m.sessionId!==sid)return;const z=m.params??{};
   if(m.method==='Runtime.exceptionThrown')errors.push(z.exceptionDetails?.text??'Runtime exception');
   if(m.method==='Runtime.consoleAPICalled'&&z.type==='error')errors.push(z.args?.[0]?.value??'Console error');
   if(m.method==='Page.javascriptDialogOpening'){
      confirmations.push({type:z.type,message:z.message});
      void send('Page.handleJavaScriptDialog',{accept:mode==='candidate'&&approve&&z.type==='confirm'},sid).catch(fail);
   }
   if(m.method==='Fetch.requestPaused'){
      const u=new URL(z.request.url), deny=u.origin!==origin||u.pathname.startsWith('/runtime-compat/')||u.pathname.startsWith('/api/runtime/');
      if(deny&&!pageRedirects.includes(u.origin+u.pathname))pageRedirects.push(u.origin+u.pathname);
      void send(deny?'Fetch.failRequest':'Fetch.continueRequest',{requestId:z.requestId,...(deny?{errorReason:'BlockedByClient'}:{})},sid).catch(fail);
   }
   if(m.method==='Network.responseReceived'&&z.response.status===200&&!z.response.fromDiskCache&&!z.response.fromServiceWorker){
     const u=new URL(z.response.url);
     if(u.origin===origin&&Object.hasOwn(path.pins,u.pathname.slice(1)))reported.set(z.requestId,u.pathname.slice(1));
   }
   if(m.method==='Network.loadingFinished'&&reported.has(z.requestId))bodyDone.add(z.requestId);
 };
 try {
   await send('Runtime.enable',{},sid);await send('Network.enable',{maxTotalBufferSize:16_000_000,maxResourceBufferSize:8_000_000},sid);
   await send('Network.setCacheDisabled',{cacheDisabled:true},sid);
   await send('Network.setBypassServiceWorker',{bypass:true},sid);
   await send('Fetch.enable',{patterns:[{urlPattern:'http*',requestStage:'Request'}]},sid);
   await send('Emulation.setDeviceMetricsOverride',viewport,sid);
   await send('Page.addScriptToEvaluateOnNewDocument',{source:trace},sid);
   await nav(sid,prime);
   await wait(()=>evaluate(sid,'location.href==='+JSON.stringify(prime)+'&&document.readyState!=="loading"'),'fixture setup document not ready');
   assert.deepEqual(await evaluate(sid,'indexedDB.databases()',true),[]);
   sameStoredAtMinute(await evaluate(sid,'('+db+')('+JSON.stringify(a)+')',true),a,'synthetic fixture seed');
   const screenA=await waitBoot(sid,boot,fixtureMinute,fixtureMinute+45);
   const loadNeed=new Set(['index.html',path.entry,'runtime/lifelens_core.js','runtime/lifelens_core.wasm']);
   for(const id of bodyDone){
      const key=reported.get(id);if(!loadNeed.has(key))continue;
      const r=await send('Network.getResponseBody',{requestId:id},sid);
      assert.equal(sha(Buffer.from(r.body,r.base64Encoded?'base64':'utf8')),path.pins[key],key);
      loadNeed.delete(key);
   }
   assert.equal(loadNeed.size,0,'exact asset response proof missing: '+[...loadNeed].join(','));
   const pre=await evaluate(sid,'('+db+')(null)',true);sameStoredAtMinute(pre,a,'synthetic A before interaction');
   await evaluate(sid,'__c04Probe.oldPayload='+JSON.stringify(a.snapshotBase64)+';__c04Probe.ready=true');
   const same=name.startsWith('same'), target=same?aSeed:other;
   if(name==='random')await input(sid,desk+' button','새 월드');
   else{
     await input(sid,desk+' details.seed-replay summary');
     await input(sid,desk+' details.seed-replay input[placeholder="재현할 시드 입력"]');
     await send('Input.insertText',{text:target},sid);
     if(name.endsWith('enter')){
       await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13},sid);
       await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13},sid);
     }else await input(sid,desk+' details.seed-replay button','이 시드로 생성');
   }
   if(mode==='candidate'){
      await wait(()=>confirmations.length===1,'candidate emitted no native confirm');
      const [d]=confirmations;assert.equal(d.type,'confirm');assert(d.message.includes('현재 세계를 종료'));
      if(name!=='random')assert(d.message.includes('#'+target));
   }else assert.deepEqual(confirmations,[],'stock no longer reproduces missing confirm');
   let beforeReload,writes,initialCommitted=null,pausedBeforeLeaving;
   if(mode==='candidate'&&!approve){
      await delay(1000);
      writes=await evaluate(sid,'__c04Probe.writes');
      assert(writes.every(z=>z.hasOldPayload),'replacement attempted after dismiss');
      beforeReload=await evaluate(sid,'('+db+')(null)',true);
      sameStoredAtMinute(beforeReload,pre,'dismiss before leaving');
      assert.equal(await evaluate(sid,time),screenA.time,'dismiss changed paused world');
      pausedBeforeLeaving=screenA;
   }else{
      writes=await wait(async()=>{
         const all=await evaluate(sid,'__c04Probe.writes');return all.some(x=>!x.hasOldPayload&&x.phase!=='started')?all:null;
      },'no real replacement transaction completed');
      const paid=writes.filter(x=>!x.hasOldPayload);
      assert.equal(paid.length,1);assert.equal(paid[0].phase,'complete');
      assert.equal(paid[0].minute,480);assert.equal(paid[0].visibleTime,screenA.time);
      assert.equal(paid[0].notice.includes('새 월드를 저장하고 있습니다.'),!same);
      const issued=await evaluate(sid,'(()=>{const r=__c04Probe.writes.find(x=>!x.hasOldPayload&&x.phase==="complete");return r&&{worldSeed:r.seed,minute:r.minute,earthOrigin:r.earth,savedAtWallMs:r.savedAtWallMs,snapshotBase64:r.privatePayload};})()');
      assert(issued && issued.minute===480 && issued.earthOrigin===null,'no exact initial durable m480 write');
      assert(issued.snapshotBase64!==a.snapshotBase64 && paid[0].seed===issued.worldSeed,'replacement payload not committed as intended');
      initialCommitted=describe(issued);
      if(name==='random')assert.notEqual(issued.worldSeed,aSeed);else assert.equal(issued.worldSeed,target);
      await wait(async()=>{const m=parseMinute(await evaluate(sid,time));return m!==null&&m>=480&&m<fixtureMinute;},'UI did not switch to new world time');
      const newWorldPause=desk+' .time-speed-control button[title="일시정지"]';
      if(!await evaluate(sid,'document.querySelector('+JSON.stringify(newWorldPause)+')?.getAttribute("aria-pressed")==="true"'))await input(sid,newWorldPause);
      assert(await evaluate(sid,'document.querySelector('+JSON.stringify(newWorldPause)+')?.getAttribute("aria-pressed")==="true"'));
      await delay(650);
      // Subsequent m481+ autosaves are not duplicate requests for Genesis.
      // Count a late second m480 replacement issued by this one browser input.
      writes=await evaluate(sid,'__c04Probe.writes');
      const replacements=writes.filter(x=>!x.hasOldPayload&&x.minute===480);
      assert.equal(replacements.length,1,'unexpected late m480 transaction for one input');
      assert.equal(replacements[0].phase,'complete');
      const shown=await evaluate(sid,time);pausedBeforeLeaving={time:shown,minute:parseMinute(shown)};
      assert(pausedBeforeLeaving.minute!==null);
      beforeReload=await evaluate(sid,'('+db+')(null)',true);
      monotonicStore(beforeReload,issued,pausedBeforeLeaving.minute,'settled before new document');
   }
   assert.deepEqual(errors,[]);
   const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false},sid);
   const png=Buffer.from(shot.data,'base64');assert.equal(png.readUInt32BE(16),1280);assert.equal(png.readUInt32BE(20),900);
   writeFileSync(join(output,stamp+'.png'),png);
   await nav(sid,prime);
   await wait(()=>evaluate(sid,'location.href==='+JSON.stringify(prime)+'&&document.readyState!=="loading"'),'fresh document precondition');
   const slot=await evaluate(sid,'('+db+')(null)',true);
   monotonicStore(slot,beforeReload,pausedBeforeLeaving.minute,'durable after normal pagehide');
   const screenReopened=await waitBoot(sid,boot,slot.minute,slot.minute+45);
   const confirmed=await evaluate(sid,'('+db+')(null)',true);
   monotonicStore(confirmed,slot,screenReopened.minute,'fresh document durable state');
   assert.deepEqual(errors,[]);assert.equal(confirmations.length,mode==='candidate'?1:0);
   appendFileSync(join(output,'cases.jsonl'),JSON.stringify({stamp,sourceHead:path.revision,browser,viewport,
     before:describe(a),stableBefore:describe(pre),initialCommitted,settledBeforeReload:describe(beforeReload),
     durableAfterPagehide:describe(slot),confirmed:describe(confirmed),screenA,pausedBeforeLeaving,screenReopened,confirmations,writes,pageRedirects,errors,outcome:'PASS'})+'\n');
 }catch(e){
   appendFileSync(join(output,'cases.jsonl'),JSON.stringify({stamp,sourceHead:path.revision,confirmations,errors,
      message:e.message,outcome:'UNVERIFIED'})+'\n');throw e;
 }finally{
   await send('Target.disposeBrowserContext',{browserContextId}).catch(()=>{});eventTap=()=>{};
 }
}

try{
 assert(process.env.GITHUB_ACTIONS==='true'&&process.getuid?.()>0);
 assert.equal(process.env.GITHUB_REPOSITORY,'sjLim91/lifelens-ue');
 assert.equal(process.env.GITHUB_EVENT_NAME,'push');
 assert.equal(process.env.GITHUB_REF,'refs/heads/validation/c04-1581-desktop-confirmation-locator');
 assert.equal(process.env.ImageOS,'ubuntu26');
 assert.equal(process.env.ImageVersion,'20261214.36.1');
 assert.equal(process.versions.node,'24.22.3');
 assert.equal(git('rev-parse','HEAD'),process.env.GITHUB_SHA);
 assert.equal(git('rev-parse','HEAD^'),head);
 assert.equal(git('rev-parse',head+'^'),base);
 assert.equal(git('rev-parse',head+'^{tree}'),tree);
 assert.deepEqual(filesChanged(head,'HEAD'),qaPath);
 assert.deepEqual(filesChanged(base,head),diffPath);
 assert.equal(run('git',['-C',prefix,'rev-parse','HEAD']),pages);
 checkTop(root);checkTop(prefix);
 checkRuntime(join(prefix,'runtime'),base,wasm);
 checkRuntime(join(prefix,compat),floor,floorWasm);
 const browserInfo=run(chrome,['--version']);assert(/\b159\.\d/.test(browserInfo),'Chrome major not previously qualified');
 const temp=mkdtempSync(join(process.env.RUNNER_TEMP,'lifelens-c04-exact.'));
 status('BUILDING candidate and stock from clean immutable source');
 const stockBuild=build(temp,'stock',base), candidateBuild=build(temp,'candidate',head);
 assert.notEqual(stockBuild.pins[stockBuild.entry],candidateBuild.pins[candidateBuild.entry]);
 const stock={origin:await startHost(stockBuild),config:stockBuild}, candidate={origin:await startHost(candidateBuild),config:candidateBuild};
 const fixture=await synthetic();
 status('BROWSER TEST: verifying normal Chrome sandbox before app');
 launch(temp);
 const {product}=await send('Browser.getVersion');
 const t=await send('Target.createTarget',{url:'about:blank'});
 const sid=await attach(t.targetId);await nav(sid,'chrome://sandbox/');
 const policy=await wait(()=>evaluate(sid,"(()=>{const rows=[...document.querySelectorAll('tr')].map(r=>[...r.cells].map(c=>c.innerText.trim()));return location.href==='chrome://sandbox/'&&rows.length?{body:document.body.innerText,rows}:null;})()"),'sandbox attestation missing');
 profileBody(policy.body,policy.rows);
 await send('Target.closeTarget',{targetId:t.targetId});
 writeFileSync(join(output,'provenance.json'),JSON.stringify({base,head,tree,coreTree,pages,coreWasm:wasm,coreLoader:loader,
  app:process.env.GITHUB_SHA,browser:product,browserInfo,viewport,sandbox:policy.rows,image:process.env.ImageVersion,
  fixture:describe(fixture),fixtureProvenance:'fresh generated pinned Core seed; no user save',
  runnerSHA:sha(readFileSync(join(root,'Tools/c04-desktop-confirmation.mjs'))),
  workflowSHA:sha(readFileSync(join(root,'.github/workflows/c04-desktop-confirmation.yml')))},null,2));
 await caseRun(stock,fixture,product,'stock','different-click',true);
 for(const name of ['random','different-click','different-enter','same-click','same-enter'])
   for(const approve of [false,true])await caseRun(candidate,fixture,product,'candidate',name,approve);
 status('PASS: exact two builds; desktop native confirm plus real IndexedDB and fresh document (no deploy)');
}catch(e){status('STOPPED: '+e.message+'; browser gate not satisfied');process.exitCode=1;}
finally{
 if(child&&!closed){
   try{await Promise.race([send('Browser.close'),delay(950)]);}catch{}
   if(!closed)child.kill('SIGTERM');
 }
 for(const s of hosts)await new Promise(ok=>{s.closeAllConnections();s.close(ok);});
 // Jobs are ephemeral; worktrees and all test profiles are never uploaded.
}
