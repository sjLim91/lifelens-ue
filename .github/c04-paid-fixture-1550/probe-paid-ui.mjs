import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
const BASE='http://127.0.0.1:4192', APP=BASE+'/?view=2.5d', DB='LifeLensContinuingWorld';
const CORE='e06f573cb96dead3933f35f837320498b9898cfd', PAGES='d10bf008bf4da73caff749f5f76521e04496abbe';
const PRIMER='/runtime/RUNTIME_COMMIT.txt';
const CANDIDATE='2936225a67f8d71d5cc5714c798f370ffbf86a4f', FLOOR='4543e71b3aad26444b0b3567ebfe2b60e49ee177';
const WEB_BASE='cb5cc314f1f3e5024551555df4701418eafca7fa', RELEASE_PAGES='f5f4df9af40fc980369edb6681ac25c093f8b392';
const SOURCE_TREE='92e735d13aa6e12d92eb36c3b10a8c079f6a2921', WEB_TREE='a00bf45ea9137c725a516dcbce7a26cbb7d7eb8f';
const BASELINE={pages:PAGES,job:155725423065,run:50468976240,artifact:17302071910,
 sha256:'664bb8f410b1823804796c61325d54fd2e17b41c0dbd165f739b4c627f5eb6e8'};
const RAW='43c086591288410493ab460684c8f74209a3e0d7113d1597f487fd0b7d7fda76';
const SAVED='4aaaca2d393ed5215d009cdec4f028cd2c8101bb71d13215aaa4fcc357681371';
const SEED='820042', CLOCK='1일차 · 08:00';
const LABEL='건축 2단계 · 정원 5명 · 증축 2/4 · 다음 작업 결속 · 섬유 1개 필요';
const ASSETS=[
 ['launch.svg','5db468f368b49de4b35ae6d061d6b64a068b9a6d'],
 ['runtime/lifelens_core.js','fb0954eb00575ffa7a63f574eac3495aeecee626','d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642'],
 ['runtime/lifelens_core.wasm','11c5749ce2ed09a5b1748dc3c0ac1239b4c15460','9e8f092ee492ce66b5a76f6afad1af9b2237589a9c86afce49f6cce06a314c79'],
 ['runtime/RUNTIME_COMMIT.txt','cabc53084afd194f394a81054b03c9efebf81d16'],
 ['runtime/SHA256SUMS.txt','2ebfcc2c09d1db5259f503c8acbf2a0fb74e9a62'],
];
const sha=(b,alg='sha256')=>createHash(alg).update(b).digest('hex');
const clean=v=>String(v??'').replace(/\s+/g,' ').trim();
function isolated(root,path) {
 const p=relative(resolve(root),resolve(path));return !!p&&p!=='..'&&!p.startsWith('../')&&!isAbsolute(p);
}
function info(b,hash,size) {
 const at=b.indexOf(Buffer.from('LLCIV001'));assert(at>32&&b.indexOf(Buffer.from('LLCIV001'),at+8)<0);
 const x={sha256:sha(b),bytes:b.length,seed:b.readBigUInt64LE(20).toString(),minute:b.readInt32LE(16),outer:b.readUInt32LE(8),civ:b.readUInt32LE(at+8)};
 assert.deepEqual(x,{sha256:hash,bytes:size,seed:SEED,minute:480,outer:8,civ:9});
 assert.equal(b.toString('ascii',0,8),'LLSNAP01');
 return x;
}
export function readReviewedGeneratedInput(dir) {
 assert(dir && resolve(dir)===realpathSync(dir),'runner fixture directory must be direct');
 assert(process.env.RUNNER_TEMP&&isolated(process.env.RUNNER_TEMP,dir)&&dir===process.env.C04_PAID_TMP);
 const status=JSON.parse(readFileSync(join(dir,'report','status.json'),'utf8'));
 assert.deepEqual([status.outcome,status.browser,status.legacy_raw_equal,status.raw_sha256,status.canonical_sha256],['PASS','NOT_RUN',true,RAW,SAVED]);
 const proof=JSON.parse(readFileSync(join(dir,'report','wasm-verification.json'),'utf8'));
 assert.deepEqual([proof.core,proof.pages,proof.previousRawByteEqual,proof.previousCanonicalEqual,proof.reloadBytesAndDTOEqual,proof.browser],[CORE,PAGES,true,true,true,false]);
 assert.deepEqual([proof.raw.sha256,proof.raw.bytes,proof.canonical.sha256,proof.canonical.bytes],[RAW,16688,SAVED,16684]);
 const f=join(dir,'equivalent-paid-arm.bin');assert.equal(realpathSync(f),f);
 const b=readFileSync(f);info(b,RAW,16688);return b;
}
function readCandidateBuild(path) {
 assert.equal(path,realpathSync(path),'candidate receipt must be direct');
 const r=JSON.parse(readFileSync(path,'utf8'));
 assert.deepEqual([r.source,r.head,r.webBase,r.core,r.corePages,r.runtimeReaderFloor,r.sourceTree,r.webTree],
  ['candidate-build-not-published',CANDIDATE,WEB_BASE,CORE,RELEASE_PAGES,FLOOR,SOURCE_TREE,WEB_TREE]);
 assert(/^assets\/index-[A-Za-z0-9_-]+\.js$/.test(r.entry));
 assert(/^assets\/index-[A-Za-z0-9_-]+\.css$/.test(r.css));
 assert.deepEqual(Object.keys(r.files).sort(),['index.html',r.entry,r.css].sort());
 for(const v of Object.values(r.files)){
  assert(/^[0-9a-f]{40}$/.test(v.gitBlob)&&/^[0-9a-f]{64}$/.test(v.sha256));
  assert(Number.isSafeInteger(v.bytes)&&v.bytes>0);
 }
 assert(!['e2904aa9d783dde134fc64fea8b77badb32e7887','f8ff95be8c9c7022c393ba92ed25c3a5ff0710b0'].includes(r.files[r.entry].gitBlob),
  'cannot serve either public comparison JS as the held candidate');
 return r;
}
async function assets(candidate) {
 const evidence={};
 const built=Object.entries(candidate.files).map(([name,b])=>[name,b.gitBlob,b.sha256,b.bytes]);
 for(const [name,blob,digest,size] of [...built,...ASSETS]) {
   const res=await fetch(BASE+'/'+name,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(5500)});
   assert.equal(res.status,200,name);
   const b=Buffer.from(await res.arrayBuffer());
   assert.equal(sha(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b]),'sha1'),blob,name);
   if(digest)assert.equal(sha(b),digest,name);
   if(size!==undefined)assert.equal(b.length,size,name);
   if(name==='runtime/RUNTIME_COMMIT.txt')assert.equal(b.toString().trim(),CORE);
   evidence[name]={gitBlob:blob,sha256:sha(b),bytes:b.length,http:res.status};
 }
 return evidence;
}
async function prime(dbName,snapshotBase64,origin,path,expectedCore) {
 // The published launch.svg is executable and redirects to the default 3D app.
 // Use only the already pinned plain-text release marker as the inert IDB origin.
 const inspecting=snapshotBase64===null;
 if(document.readyState!=='complete'||location.href==='chrome://sandbox/'||location.href==='about:blank'){
   if(inspecting)return null;
   throw Error('inert startup document is not ready; no fixture written');
 }
 if(location.origin!==origin||location.pathname!==path||location.search||location.hash)
   throw Error('inert startup URL changed; no fixture written');
 if(!isSecureContext||document.contentType!=='text/plain'||document.querySelector('script')||
    document.body?.textContent.trim()!==expectedCore)
   throw Error('inert startup document or runtime commit pin is invalid; no fixture written');
 if(inspecting)return {url:location.href,contentType:document.contentType,core:expectedCore,scripts:0};
 if(typeof indexedDB.databases!=='function'||(await indexedDB.databases()).length)throw Error('startup profile not empty/isolated');
 return new Promise((ok,no)=>{
   const q=indexedDB.open(dbName,1);
   q.onupgradeneeded=()=>q.result.createObjectStore('checkpoints',{keyPath:'key'});
   q.onerror=()=>no(q.error);q.onblocked=()=>no(Error('startup DB blocked'));
   q.onsuccess=()=>{
     const db=q.result,tx=db.transaction('checkpoints','readwrite'), savedAtWallMs=Date.now()-120000;
     tx.oncomplete=e=>{db.close();ok({terminal:e.type,trusted:e.isTrusted,savedAtWallMs});};
     tx.onabort=()=>{db.close();no(tx.error??Error('fixture abort'));};
     tx.objectStore('checkpoints').add({key:'active-world',schemaVersion:1,worldSeed:'820042',minute:480,earthOrigin:null,savedAtWallMs,snapshotBase64});
   };
 });
}
function readOnlyRow(dbName) {
 return new Promise((ok,no)=>{
   const q=indexedDB.open(dbName,1);
   q.onupgradeneeded=()=>{q.transaction.abort();no(Error('unexpected creation on readonly'));};
   q.onerror=()=>no(q.error);q.onblocked=()=>no(Error('readonly blocked'));
   q.onsuccess=()=>{
     const db=q.result,tx=db.transaction('checkpoints','readonly'),get=tx.objectStore('checkpoints').get('active-world');
     tx.oncomplete=e=>{db.close();ok({row:get.result??null,terminal:e.type,trusted:e.isTrusted});};
     tx.onabort=()=>{db.close();no(tx.error??Error('readonly abort'));};
   };
 });
}
function observeApp(app,dbName) {
 if(location.href!==app)return;
 const witness=window.__c04Probe={origin:performance.timeOrigin,paused:null,puts:[]};
 // Observe real transactions without changing their arguments, behavior, or return value.
 const orig=IDBObjectStore.prototype.put;
 IDBObjectStore.prototype.put=function(row,...args){
   const ret=Reflect.apply(orig,this,[row,...args]);
   if(this.transaction.db.name===dbName&&this.name==='checkpoints'&&row?.key==='active-world'){
     const x={seed:row.worldSeed,minute:row.minute,wall:row.savedAtWallMs,terminal:null,trusted:false};witness.puts.push(x);
     for(const event of ['complete','abort'])this.transaction.addEventListener(event,e=>{x.terminal=e.type;x.trusted=e.isTrusted;},{once:true});
   }
   return ret;
 };
 // Click the real existing pause control promptly before the first tick.
 // No virtual time, fake visibility/clock, Core hook, or browser policy changes.
 const text=e=>e?.textContent?.replace(/\s+/g,' ').trim()??'';
 const by=(s,t)=>[...document.querySelectorAll(s)].find(e=>!e.disabled&&text(e.querySelector('strong')??e)===t);
 let step=0,seed='';
 const ob=new MutationObserver(tick);
 function tick(){
   if(witness.paused||!document.querySelector('.mobile-observation-controls .world-recenter:not([disabled])'))return;
   if(step===0){const menu=by('.mobile-navigation button','메뉴');if(menu){step++;menu.click();}return;}
   if(step===1){
     const v=document.querySelector('dialog[open] .mobile-world-summary button b'), s=by('dialog[open] .mobile-menu-grid button','월드 설정');
     if(v&&s){seed=text(v);step++;s.click();}return;
   }
   const pause=document.querySelector('dialog[open] .time-speed-control button[title="일시정지"]:not([disabled])');
   if(!pause)return;
   if(step===2){step++;pause.click();}
   if(pause.getAttribute('aria-pressed')==='true'){
     witness.paused={seed,clock:text(document.querySelector('#timeLabel'))};ob.disconnect();
   }
 }
 ob.observe(document,{childList:true,subtree:true,attributes:true,characterData:true});
 document.addEventListener('DOMContentLoaded',tick,{once:true});
}

// A read-only witness for the single real CDP click; never synthesize an input.
function observeShelterClick(selector) {
 document.addEventListener('click',event=>{
  window.__c04Probe.shelterClick={
   trusted:event.isTrusted,onExpectedRow:!!event.target?.closest?.(selector),
   button:event.button,x:event.clientX,y:event.clientY
  };
 },{capture:true,once:true});
 return true;
}

function observeShelterDetail(label,selector,align) {
 const row=document.querySelector(selector);
 const box=document.querySelector('dialog[open] .human-trace-detail'),p=box?.querySelector('p');
 const raw=p?.textContent,trimmed=raw?.trim(),pressed=row?.getAttribute('aria-pressed');
 const exact=trimmed===label,selected=pressed==='true';
 if(align&&exact&&selected)p.scrollIntoView({block:'center',behavior:'instant'});
 const hit=node=>{
  if(!node)return null;
  const r=node.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
  const center=document.elementFromPoint(x,y);
  return {rect:[r.left,r.top,r.width,r.height],point:[x,y],inside:node.contains(center)};
 };
 const rowCenter=hit(row),labelCenter=hit(p);
 let firstDifference=null;
 if(trimmed!==undefined&&!exact){
  firstDifference=0;
  while(firstDifference<Math.min(label.length,trimmed.length)&&
      label[firstDifference]===trimmed[firstDifference])firstDifference++;
 }
 const diagnostic={
  dialog:!!document.querySelector('dialog[open]'),rowCount:document.querySelectorAll(selector).length,
  pressed:pressed==='true'||pressed==='false'?pressed:null,hasDetail:!!box,viewport:[innerWidth,innerHeight],
  rowCenter,labelCenter,deliveredClick:window.__c04Probe?.shelterClick??null,
  textBoundary:{rawLength:raw?.length??null,trimmedLength:trimmed?.length??null,expectedLength:label.length,exact,firstDifference}
 };
 const detail=align&&exact&&selected&&labelCenter?.inside
  ? {title:box.querySelector('strong')?.textContent.trim(),label:p.textContent.trim(),
     clock:document.querySelector('#timeLabel')?.textContent.trim(),worker:box.querySelector('small')?.textContent.trim()}
  : null;
 return {diagnostic,detail};
}

export async function verifyC04PaidBuildingReload({send,sessionId,app,generatedDirectory,out,sandbox,errors=[]}) {
 assert.equal(process.env.GITHUB_ACTIONS,'true');assert(process.getuid?.()>0);
 assert(sandbox?.body?.includes('You are adequately sandboxed.'));
 for(const mark of ['pid namespaces','seccomp-bpf sandbox'])assert(sandbox.rows.some(([k,v])=>k.toLowerCase()===mark&&/^yes$/i.test(v)));
 assert.equal(new URL(app).href,APP);
 assert(process.env.RUNNER_TEMP&&isolated(process.env.RUNNER_TEMP,out)&&isolated(process.env.RUNNER_TEMP,generatedDirectory));
 const fixture=readReviewedGeneratedInput(generatedDirectory);
 const candidate=readCandidateBuild(join(out,'candidate-build.json'));
 mkdirSync(out,{recursive:true});
 const evidence={outcome:'STOPPED',candidate,immutableCore:CORE,immutableFixtureSourcePages:PAGES,immutableCandidateRuntimePages:RELEASE_PAGES,publicFailureReference:BASELINE,fixture:info(fixture,RAW,16688),viewport:[390,844],browser:'sanctioned runner',fixtureProvenance:'local regenerated input byte-identical to approved archive',prerequisiteRun:50463878476,prerequisiteJob:155709413718,prerequisiteArtifact:17299659441,prerequisiteArtifactSHA256:'68cce9250705f239cb6ba0249df6f5e8d47cc1b61d8f78568cd4e2bdefb10853'};
 const end=Date.now()+82000, cmd=(method,params={})=>send(method,params,sessionId);
 const js=async(fn,...args)=>{
   const r=await cmd('Runtime.evaluate',{expression:'('+fn.toString()+')('+args.map(x=>JSON.stringify(x)).join(',')+')',returnByValue:true,awaitPromise:true});
   assert(!r.exceptionDetails,r.exceptionDetails?.exception?.description??r.exceptionDetails?.text);
   return r.result.value;
 };
 async function wait(label,act,ms=14000){
   const stop=Math.min(end,Date.now()+ms);
   while(Date.now()<stop){
     assert.equal(errors.length,0,'browser errors: '+errors.slice(0,3).join('; '));
     try{const r=await act();if(r)return r;}catch(e){
       if(!/context.*destroyed|cannot find context|inspected target navigated/i.test(e.message))throw e;
     }
     await delay(60);
   }
   throw Error('Timed out: '+label);
 }
 async function click(selector,label=null) {
   const point=await wait('real UI: '+(label??selector),()=>js((s,label)=>{
     const t=e=>String(e?.textContent??'').replace(/\s+/g,' ').trim();
     const n=[...document.querySelectorAll(s)].find(e=>!e.disabled&&e.getClientRects().length&&(!label||t(e)===label||t(e.querySelector('strong'))===label));
     if(!n)return null;n.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
     const b=n.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2;
     return n.contains(document.elementFromPoint(x,y))?{x,y}:null;
   },selector,label));
   for(const type of ['mousePressed','mouseReleased'])await cmd('Input.dispatchMouseEvent',{type,button:'left',clickCount:1,...point});
   return point;
 }
 const closed=()=>wait('modal closes',()=>js(()=>!document.querySelector('dialog[open]')));
 async function menu(label){await click('.mobile-navigation button','메뉴');await click('dialog[open] .mobile-menu-grid button',label);}
 function receipt(r,hash,bytes){
   assert.deepEqual([r.terminal,r.trusted],['complete',true]);const o=r.row;assert(o);
   assert.deepEqual([o.key,o.schemaVersion,o.worldSeed,o.minute,o.earthOrigin],['active-world',1,SEED,480,null]);
   return {...info(Buffer.from(o.snapshotBase64,'base64'),hash,bytes),wall:o.savedAtWallMs,terminal:r.terminal,trusted:r.trusted};
 }
 async function ui(tag){
   const paused=await wait('actual paused restore',()=>js(()=>window.__c04Probe?.paused??null),33000);
   assert.deepEqual(paused,{seed:'#'+SEED,clock:CLOCK});
   const page=await js(()=>({
     origin:performance.timeOrigin,width:innerWidth,height:innerHeight,
     scripts:[...document.querySelectorAll('script[src]')].map(e=>e.src),
     styles:[...document.querySelectorAll('link[rel="stylesheet"]')].map(e=>e.href),
     core:[...new Set(performance.getEntriesByType('resource').filter(e=>/lifelens_core\.(js|wasm)(?:\?|$)/.test(e.name)).map(e=>e.name))].sort()
   }));
   assert.deepEqual([page.width,page.height],[390,844]);
   assert(page.scripts.includes(BASE+'/'+candidate.entry));
   assert(page.styles.includes(BASE+'/'+candidate.css));
   assert.deepEqual(page.core,[BASE+'/runtime/lifelens_core.js',BASE+'/runtime/lifelens_core.wasm']);
   await click('dialog[open] .mobile-modal-close');await closed();await menu('월드 활동');
   const card=await wait('restore paid facility row',()=>js(label=>{
     const a=[...document.querySelectorAll('dialog[open] .mobile-modal-activity .observation-event-button')].filter(x=>x.querySelector('strong')?.textContent.trim()==='쉼터 · 가동 중'&&x.querySelector('.observation-event-detail')?.textContent.includes(label));
     return a.length===1?a[0].textContent.trim():false;
   },LABEL));
   await click('dialog[open] .mobile-modal-activity .observation-event-button','쉼터 · 가동 중');await closed();await menu('생활 흔적');
   const s='dialog[open] button.human-trace-item[aria-label="쉼터, 사용 가능, 이 장소 보기"]';
   assert.equal(await wait('actual nearby structure trace',()=>js(s=>document.querySelectorAll(s).length,s)),1);
   if(await js(s=>!!document.querySelector(s)?.closest('details:not([open])'),s))await click('dialog[open] .human-trace-list details:not([open]) > summary');
   const shelter=(evidence.shelterDiagnostics??={})[tag]={};
   shelter.beforeClick=(await js(observeShelterDetail,LABEL,s,false)).diagnostic;
   await js(observeShelterClick,s);
   shelter.dispatchPoint=await click(s);
   const detail=await wait('selected shelter detail visible',async()=>{
     const sample=await js(observeShelterDetail,LABEL,s,true);
     shelter.firstAfterClick??=sample.diagnostic;
     shelter.lastAfterClick=sample.diagnostic;
     return sample.detail;
   });
   assert(!await js(()=>document.querySelector('dialog.settlement-dialog[open]')!==null),
    'a facility tap must not open another modal on mobile');
   assert.equal(detail.title,'쉼터');assert.equal(detail.clock,CLOCK);
   assert(detail.worker?.startsWith('최근 작업한 주민 · '));
   await js(async()=>{await document.fonts.ready;return true;});
   await cmd('DOM.enable');await cmd('CSS.enable');const doc=await cmd('DOM.getDocument');
   const {nodeId}=await cmd('DOM.querySelector',{nodeId:doc.root.nodeId,selector:'dialog[open] .human-trace-detail > p'});
   assert(nodeId);const {fonts}=await cmd('CSS.getPlatformFontsForNode',{nodeId});
   assert(fonts.some(f=>f.glyphCount>0&&/Noto Sans CJK KR/i.test(f.familyName+' '+f.postScriptName)),'selected Korean label has no verified Korean font');
   const png=Buffer.from((await cmd('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64');
   assert(png.length>1000&&png.readUInt32BE(16)===390&&png.readUInt32BE(20)===844);
   writeFileSync(join(out,tag+'.png'),png);
   return {paused,page,card:clean(card),detail,fonts,screenshotSHA256:sha(png)};
 }
 try{
   evidence.served=await assets(candidate);
   await cmd('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
   const setup=await cmd('Page.navigate',{url:BASE+PRIMER});assert(!setup.errorText,setup.errorText);
   evidence.inertFixtureDocument=await wait('exact isolated inert release marker',()=>js(prime,DB,null,BASE,PRIMER,CORE));
   evidence.fixtureTransaction=await js(prime,DB,fixture.toString('base64'),BASE,PRIMER,CORE);
   assert.deepEqual([evidence.fixtureTransaction.terminal,evidence.fixtureTransaction.trusted],['complete',true]);
   evidence.planted=receipt(await js(readOnlyRow,DB),RAW,16688);
   await cmd('Page.addScriptToEvaluateOnNewDocument',{source:'('+observeApp.toString()+')('+JSON.stringify(APP)+','+JSON.stringify(DB)+');'});
   const nav=await cmd('Page.navigate',{url:APP});assert(!nav.errorText,nav.errorText);
   evidence.before=await ui('c04-e06-paid-before-reload');
   await wait('ordinary app put committed',()=>js(()=>{
     const writes=window.__c04Probe?.puts??[];
     if(writes.some(x=>x.terminal==='abort'||x.seed!=='820042'||x.minute!==480))throw Error('unexpected app transaction');
     return writes.find(x=>x.terminal==='complete'&&x.trusted)??false;
   }),19000);
   evidence.committed=receipt(await js(readOnlyRow,DB),SAVED,16684);
   evidence.appPut=await js(wall=>window.__c04Probe.puts.find(x=>x.wall===wall&&x.terminal==='complete'&&x.trusted)??null,evidence.committed.wall);
   assert(evidence.appPut&&evidence.appPut.wall>evidence.planted.wall,'durable row lacks the native matching app commit');
   await cmd('Page.reload',{ignoreCache:true});
   await wait('fresh document after real reload',()=>js((origin,app)=>location.href===app&&performance.timeOrigin!==origin&&!!window.__c04Probe,evidence.before.page.origin,APP),28000);
   evidence.after=await ui('c04-e06-paid-after-reload');
   assert.notEqual(evidence.before.page.origin,evidence.after.page.origin);
   assert.deepEqual(evidence.before.detail,evidence.after.detail);
   assert.equal(evidence.before.card,evidence.after.card);
   evidence.afterReload=receipt(await js(readOnlyRow,DB),SAVED,16684);
   assert(evidence.afterReload.wall>=evidence.committed.wall);

   // Separately show a deliberate settlement choice still works, without altering the tight shelter gate.
   const settlement='dialog.settlement-dialog[open]';
   const settlementTitle=async label=>await wait(label,()=>js(sel=>{
     const box=document.querySelector(sel), h=box?.querySelector('#settlement-title');
     if(!h||h.textContent.trim()!=='정착지 2')return false;
     const b=h.getBoundingClientRect();
     return box.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)) &&
      {title:h.textContent.trim(),clock:document.querySelector('#timeLabel')?.textContent.trim(),viewport:[innerWidth,innerHeight]};
   },settlement));
   const closeSettlement=async()=>{
     await click(settlement+' button[aria-label="정착지 정보 닫기"]');
     await wait('explicit settlement closes',()=>js(sel=>!document.querySelector(sel),settlement));
   };
   await click('dialog[open] .mobile-modal-close');await closed();await menu('월드 활동');
   await click('dialog[open] .mobile-modal-activity .observation-event-button','정착지 2 · 정착 기반 형성');
   evidence.mobileExplicit=await settlementTitle('actual explicit settlement is on top');
   assert.deepEqual(evidence.mobileExplicit,{title:'정착지 2',clock:CLOCK,viewport:[390,844]});
   await closeSettlement();
   assert(await js(()=>!!document.querySelector('dialog[open] .mobile-modal-activity')));
   await click('dialog[open] .mobile-modal-close');await closed();

   // Same document stays paused. Desktop intentionally keeps its older behavior.
   await cmd('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
   await wait('desktop observer',()=>js(()=>innerWidth===1440&&innerHeight===900&&!!document.querySelector('.desktop-observer')));
   const desktopRow='.desktop-observer button.human-trace-item[aria-label="쉼터, 사용 가능, 이 장소 보기"]';
   if(await js(s=>!!document.querySelector(s)?.closest('details:not([open])'),desktopRow))
     await click('.desktop-observer .human-trace-list details:not([open]) > summary');
   await click(desktopRow);
   evidence.desktop=await settlementTitle('actual retained desktop representative settlement');
   assert.deepEqual(evidence.desktop,{title:'정착지 2',clock:CLOCK,viewport:[1440,900]});
   assert(await js((s,label)=>document.querySelector(s)?.getAttribute('aria-pressed')==='true'&&
     document.querySelector('.desktop-observer .human-trace-detail > p')?.textContent.trim()===label,desktopRow,LABEL));
   await closeSettlement();
   evidence.afterUiArms=receipt(await js(readOnlyRow,DB),SAVED,16684);
   assert.equal(errors.length,0);
   evidence.outcome='PASS';return evidence;
 }catch(e){evidence.failure=String(e?.message??e);throw e;}
 finally{
   evidence.errors=errors.slice();
   writeFileSync(join(out,'c04-e06-paid-actual-reload.json'),JSON.stringify(evidence,null,2)+'\n');
 }
}
if(import.meta.main){
 assert.equal(process.argv[2],'--verified-input','module never launches Chrome itself');
 console.log(JSON.stringify({fixture:info(readReviewedGeneratedInput(process.argv[3]),RAW,16688),core:CORE,pages:PAGES,browser:false}));
}
