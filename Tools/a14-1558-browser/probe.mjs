import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { StringDecoder } from 'node:string_decoder';
import { setTimeout as delay } from 'node:timers/promises';
const origin = 'http://127.0.0.1:4194';
const runPage=origin+'/?view=2.5d';

const baselineRow='최초 발견 현우 · 현재 보유 4/4명 · 전체 전파 완료';
const candidateRow='최초 발견 현우 · 현재 지식 기록 4/4명 (관찰이나 가설 포함) · 재현 가능 2/4명';
const canonical='5b3751df151c6138e667fbcee25a4c373b0ed1f9b82092217f72ee82fa3f232b';
const hash=b=>createHash('sha256').update(b).digest('hex');
const design='섬유 끈 만들기';
const rowSel='dialog[open] .observation-event';
const textHangul = string => [...string].filter(c=>/\p{Script=Hangul}/u.test(c))
  .map(c=>c.codePointAt(0));
const allHangul = [...new Set([design,baselineRow,candidateRow].flatMap(textHangul))];
const nameKey = s => s.trim().toLowerCase();
const hasPoint = (face, point) => face.ranges.some(([a,b])=>point>=a&&point<=(b??a));

function chromeEnvironment(input) {
  const env = Object.fromEntries(['PATH','HOME','TMPDIR','LANG','LC_ALL'].filter(k=>input[k]).map(k=>[k,input[k]]));
  if (input.C04_ISOLATED_FONT_ROOT) {
    assert(input.RUNNER_TEMP,'Missing official runner temporary root');
    const root=resolve(input.C04_ISOLATED_FONT_ROOT);
    assert.equal(root,input.C04_ISOLATED_FONT_ROOT,'Noncanonical isolated font root');
    assert(dirname(root)===resolve(input.RUNNER_TEMP)&&/^c04-font\.[A-Za-z0-9]+$/.test(basename(root)),
      'Unverified isolated font root');
    for (const [key,value] of [['XDG_DATA_HOME',join(root,'unpacked/usr/share')],['XDG_CACHE_HOME',join(root,'cache')]]) {
      assert.equal(input[key],value,'Invalid scoped '+key);
      env[key]=value;
    }
  }
  return env;
}

function fontconfig(env) {
  const r=spawnSync('fc-list',['--format','%{postscriptname}\t%{family}\t%{index}\t%{charset}\n'],
    {encoding:'utf8',timeout:8000,maxBuffer:4*1024*1024,env});
  assert(!r.error&&r.status===0,'FONTCONFIG_UNVERIFIED: '+(r.error?.message??r.status));
  const faces=r.stdout.trim().split('\n').flatMap(line=>{
    const [name,family,index,charset]=line.split('\t');
    if (!name||!charset) return [];
    const tokens=charset.trim().split(/\s+/);
    assert(tokens.every(t=>/^[\da-f]+(?:-[\da-f]+)?$/i.test(t)),'Invalid Fontconfig charset');
    const ranges=tokens.map(s=>s.split('-').map(n=>parseInt(n,16)));
    return [{ps:nameKey(name),family,index,ranges}];
  });
  assert(faces.length,'FONTCONFIG_UNVERIFIED: empty inventory');
  return faces;
}

function fontInventory(faces) {
  const matches=faces.filter(f=>allHangul.every(c=>hasPoint(f,c))).map(({ps,family,index})=>({ps,family,index}));
  return {scope:'OS font inventory only; actual visible label proof requires CDP',required:allHangul.length,count:faces.length,matches};
}

function glyphProof(text, usage, faces) {
  const points=textHangul(text), unique=[...new Set(points)];
  assert(points.length&&Array.isArray(usage),'PLATFORM_FONTS_UNVERIFIED');
  const rows=usage.filter(r=>r.isCustomFont===false&&Number.isSafeInteger(r.glyphCount)&&r.glyphCount>0&&r.postScriptName)
    .map(r=>({r,matches:faces.filter(f=>f.ps===nameKey(r.postScriptName))}));
  // Use the reported PostScript face(s), never infer from a generic family.
  const covers=(row,cp)=>row.matches.length>0&&row.matches.every(f=>hasPoint(f,cp));
  const missing=unique.filter(cp=>!rows.some(row=>covers(row,cp))).map(cp=>'U+'+cp.toString(16).toUpperCase());
  const proven=rows.filter(row=>unique.some(cp=>covers(row,cp))).reduce((n,row)=>n+row.r.glyphCount,0);
  return {text,required:points.length,proven,missing,usage,pass:missing.length===0&&proven>=points.length};
}

function renderedLabel(selector, text, interactive) {
  const matches=document.querySelectorAll(selector);
  if(matches.length!==1)return null;
  const node=matches[0];
  if(node.textContent.trim()!==text||!node.checkVisibility({opacityProperty:true,visibilityProperty:true,contentVisibilityAuto:true}))return null;
  const range=document.createRange();
  range.selectNodeContents(node);
  const rects=[...range.getClientRects()].filter(r=>r.width>0&&r.height>0);
  if(!rects.length||!rects.every(r=>r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight))return null;
  // The CSS banner intentionally has pointer-events:none. Keep its CSS and
  // use its actual layout + visible PNG; use hit testing for the modal alert.
  if(interactive&&!rects.every(r=>node.contains(document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2))))return null;
  return node;
}

function sandboxOkay(text, rows) {
  return text.includes('You are adequately sandboxed.')
    && ['pid namespaces', 'seccomp-bpf sandbox'].every(name =>
      rows.some(([k, v]) => k.toLowerCase() === name && v === 'Yes'));
}



function getRow(selector,name,scroll){
  const wrapper=[...document.querySelectorAll(selector)].filter(p=>p.querySelector('strong')?.textContent.trim()===name);
  if(wrapper.length!==1)return null;
  const node=wrapper[0].querySelector('.observation-event-detail');
  if(!node?.checkVisibility())return null;
  if(scroll)node.scrollIntoView({block:'center',inline:'nearest'});
  return node;
}
function getMinute(text) {
  const m=/(\d+)\s*일차?\s*·\s*(\d\d):(\d\d)/.exec(text??'');
  assert(m,'actual product world clock missing: '+text);
  const n=(+m[1]-1)*1440+ +m[2]*60+ +m[3];
  assert(n>=3990&&n<=4110,'natural fixture clock outside verified per-minute window');
  return n;
}
function verify(row,mode){assert.equal(row,mode==='baseline'?baselineRow:candidateRow);}
async function seedTestOrigin(snapshotBase64){
  if (location.origin!=='http://127.0.0.1:4194' || location.pathname!=='/runtime/RUNTIME_COMMIT.txt') throw Error('Unexpected fixture origin');
  if ((await indexedDB.databases()).length || localStorage.length || sessionStorage.length) throw Error('Profile not empty');
  const db=await new Promise((ok,bad)=>{
    const r=indexedDB.open('LifeLensContinuingWorld',1);
    r.onerror=()=>bad(r.error);
    r.onupgradeneeded=()=>r.result.createObjectStore('checkpoints',{keyPath:'key'});
    r.onsuccess=()=>ok(r.result);
  });
  await new Promise((ok,bad)=>{
    const tx=db.transaction('checkpoints','readwrite');
    tx.objectStore('checkpoints').add({key:'active-world',schemaVersion:1,worldSeed:'17',minute:3990,savedAtWallMs:Date.now(),snapshotBase64,earthOrigin:null});
    tx.oncomplete=ok; tx.onabort=()=>bad(tx.error);
  });
  const row=await new Promise((ok,bad)=>{
    const tx=db.transaction('checkpoints','readonly'), req=tx.objectStore('checkpoints').get('active-world');
    tx.oncomplete=()=>ok(req.result);tx.onabort=()=>bad(tx.error);
  });
  db.close();
  const bytes=Uint8Array.from(atob(row.snapshotBase64),x=>x.charCodeAt(0)), dig=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  return {seed:row.worldSeed,minute:row.minute,bytes:bytes.length,sha256:Array.from(dig,x=>x.toString(16).padStart(2,'0')).join('')};
}
async function main(){
  if(process.argv[2]==='--self-test'){
    verify(baselineRow,'baseline');verify(candidateRow,'candidate');
    assert.throws(()=>verify(baselineRow,'candidate'));
    assert.equal(getMinute('3일차 · 18:30'),3990);assert.equal(getMinute('3일차 · 20:30'),4110);
    assert.throws(()=>getMinute('3일차 · 20:31'));assert.throws(()=>getMinute('3일차 · 18:29'));
    assert(sandboxOkay('You are adequately sandboxed.',[['PID namespaces','Yes'],['Seccomp-BPF sandbox','Yes']]));
    assert(!sandboxOkay('You are adequately sandboxed.',[['PID namespaces','No'],['Seccomp-BPF sandbox','Yes']]));
    console.log('Assertion self-test: PASS, no browser launched');return;
  }
  if(process.argv[2]==='--inventory-preflight'){
    const faces=fontconfig(chromeEnvironment(process.env)), info=fontInventory(faces);
    console.log(JSON.stringify(info));if(!info.matches.length)process.exitCode=1;return;
  }
  const [chrome,out,mode,expectedCore,fixture]=process.argv.slice(2);
  assert(chrome?.startsWith('/')&&['google-chrome','google-chrome-stable'].includes(basename(chrome)));
  assert(['baseline','candidate'].includes(mode)&&/^[a-f0-9]{40}$/.test(expectedCore));
  assert.equal(process.env.GITHUB_ACTIONS,'true');
  assert(['workflow_dispatch','push'].includes(process.env.GITHUB_EVENT_NAME));
  assert.equal(process.env.GITHUB_REPOSITORY,'sjLim91/lifelens-ue');
  assert.notEqual(process.getuid(),0);
  const input=readFileSync(fixture); assert.equal(input.length,288750);assert.equal(hash(input),canonical);
  const marker=origin+'/runtime/RUNTIME_COMMIT.txt';
  const profile=mkdtempSync(join(process.env.RUNNER_TEMP,'a14-1558-chrome-'));
  const output={mode,core:expectedCore,scope:'untouched seed17 actual product Web/Core with natural snapshot, viewport only',outcome:'STOPPED',loadedExpectedWasm:false,errors:[],blockedExternalOrigins:[]};
  const env=chromeEnvironment(process.env),faces=fontconfig(env);
  output.fontEnvironment=fontInventory(faces);assert(output.fontEnvironment.matches.length);
  const child = spawn(chrome, ['--headless=new','--lang=en-US','--no-first-run','--disable-background-networking','--remote-debugging-pipe','--user-data-dir='+profile,'about:blank'],
    {env,stdio:['ignore','ignore','pipe','pipe','pipe']});
  const exited = new Promise(ok => child.once('close',ok));
  let alive=true; exited.then(() => { alive=false; });
  let err, wireText='', stderr='', next=0, session;
  const pending = new Map(), decoder = new StringDecoder('utf8');
  const fail = e => { err ??= e; for (const p of pending.values()) p.reject(err); pending.clear(); };
  exited.then(() => fail(Error('Chrome exited')));
  function send(method, params={}, sessionId=undefined) {
    if (err) return Promise.reject(err);
    return new Promise((resolve,reject) => {
      const id=++next;
      const t=setTimeout(()=>{ pending.delete(id); reject(Error('CDP timeout: '+method)); },id===1?20000:6000);
      pending.set(id, { resolve:v=>{clearTimeout(t);resolve(v);}, reject:e=>{clearTimeout(t);reject(e);} });
      child.stdio[3].write(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})})+'\0', e=>{if(e) fail(e);});
    });
  }
  child.on('error',fail);
  for (const i of [3,4]) child.stdio[i].on('error',fail);
  child.stderr.setEncoding('utf8').on('data',v=>{
    stderr=(stderr+v).slice(-3500);
    if (/no usable sandbox|remote debugging .* (?:not allowed|disabled|disallowed).*policy/i.test(stderr))
      fail(Error('Normal Chrome sandbox or permitted diagnostics refused; no fallback'));
  });
  child.stdio[4].on('data',v=>{
    wireText+=decoder.write(v);
    try {
      for (let at; (at=wireText.indexOf('\0'))!==-1;) {
        const m=JSON.parse(wireText.slice(0,at)); wireText=wireText.slice(at+1);
        if (m.id) {
          const p=pending.get(m.id); pending.delete(m.id);
          if (m.error) p?.reject(Error(m.error.message)); else p?.resolve(m.result);
        }
        if (m.sessionId!==session) continue;
        const q=m.params;
        if (m.method==='Fetch.requestPaused') {
          const destination=new URL(q.request.url);
          if (destination.origin!==origin) {
            output.blockedExternalOrigins.push(destination.origin);
            void send('Fetch.failRequest',{requestId:q.requestId,errorReason:'BlockedByClient'},session).catch(fail);
          } else void send('Fetch.continueRequest',{requestId:q.requestId},session).catch(fail);
        }
        if (m.method==='Page.javascriptDialogOpening') fail(Error('Unexpected dialog'));
        if (m.method==='Network.responseReceived') { const url=new URL(q.response.url); if(url.pathname==='/runtime/lifelens_core.wasm' && url.origin===origin && q.response.status===200 && !q.response.fromDiskCache && !q.response.fromServiceWorker) output.loadedExpectedWasm=true; }
        if (m.method==='Runtime.exceptionThrown') output.errors.push(q.exceptionDetails?.text??'Runtime exception');
        if (m.method==='Runtime.consoleAPICalled'&&q.type==='error') output.errors.push(q.args?.[0]?.value??'Console error');
      }
    } catch(e){ fail(e); }
  });
  async function evaluate(expression, awaitPromise=false) {
    const r=await send('Runtime.evaluate',{expression,awaitPromise,returnByValue:true},session);
    assert(!r.exceptionDetails,'Page evaluation threw: '+r.exceptionDetails?.text);
    return r.result.value;
  }
  async function wait(label, check, ms=4000) {
    const end=Date.now()+ms;
    do {
      if(err) throw err;
      assert.deepEqual(output.errors,[]);
      const val=await check(); if(val) return val; await delay(50);
    } while(Date.now()<end);
    throw Error('Timed out: '+label);
  }
  async function open(browserContextId) {
    const t=await send('Target.createTarget',{url:'about:blank',...(browserContextId?{browserContextId}:{})});
    ({sessionId:session}=await send('Target.attachToTarget',{targetId:t.targetId,flatten:true}));
    await send('Page.enable',{},session);
    return t.targetId;
  }
  async function tap(selector, text) {
    const point=await wait('visible, unobstructed control: '+text,()=>evaluate("("+(function(sel,label) {
      const norm=x=>x.trim().replace(/\s+/g,' ');
      const a=[...document.querySelectorAll(sel)].filter(n=>!n.disabled&&n.getClientRects().length&&norm(n.textContent)===label);
      if(a.length!==1)return false;
      const n=a[0]; n.scrollIntoView({block:'center',inline:'nearest'});
      const r=n.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
      return n.contains(document.elementFromPoint(x,y))?{x,y}:false;
    }).toString()+")("+JSON.stringify(selector)+","+JSON.stringify(text)+")"));
    await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]},session);
    await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]},session);
  }

  const rowExpression=scroll=>'('+getRow.toString()+')('+JSON.stringify(rowSel)+','+JSON.stringify(design)+','+scroll+')';
  async function shot(suffix) {
    const r=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false},session);
    const p=Buffer.from(r.data,'base64');
    assert(p.length>1000&&p.readUInt32BE(16)===390&&p.readUInt32BE(20)===844);
    writeFileSync(join(out,mode+'-'+suffix+'.png'),p);return hash(p);
  }
  try{
    output.browser=(await send('Browser.getVersion')).product;
    const attestation=await open(); await send('Page.navigate',{url:'chrome://sandbox/'},session);
    output.sandbox=await wait('sandbox health',()=>evaluate("location.href==='chrome://sandbox/' && document.querySelector('tr') && ({text:document.body.innerText,rows:[...document.querySelectorAll('tr')].map(r=>[...r.cells].map(c=>c.innerText.trim()))})"));
    assert(sandboxOkay(output.sandbox.text,output.sandbox.rows));
    await send('Target.closeTarget',{targetId:attestation});
    const {browserContextId}=await send('Target.createBrowserContext',{disposeOnDetach:true});
    await open(browserContextId);
    await send('Runtime.enable',{},session);await send('Network.enable',{},session);
    await send('Network.setCacheDisabled',{cacheDisabled:true},session);await send('Network.setBypassServiceWorker',{bypass:true},session);
    await send('Fetch.enable',{patterns:[{urlPattern:'http://*'},{urlPattern:'https://*'}]},session);
    await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true},session);
    await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1},session);
    await send('Page.navigate',{url:marker},session);
    await wait('correct runtime marker',()=>evaluate('location.href==='+JSON.stringify(marker)+' && document.body?.textContent.trim()==='+JSON.stringify(expectedCore)));
    output.initial=await evaluate('('+seedTestOrigin.toString()+')('+JSON.stringify(input.toString('base64'))+')',true);
    assert.deepEqual(output.initial,{seed:'17',minute:3990,bytes:288750,sha256:canonical});
    const nav=await send('Page.navigate',{url:runPage},session); assert(!nav.errorText);
    await wait('connected exact Core in real observer',()=>evaluate("document.querySelector('#status')?.textContent.includes('시뮬레이션 코어 연결됨')"),20000);
    assert(output.loadedExpectedWasm,'No verified network load from the primary pinned runtime');

    await tap('nav[aria-label="주요 관찰 메뉴"] button','메뉴');
    await tap('dialog[open] .mobile-menu-grid button strong','월드 활동');
    const expected=mode==='baseline'?baselineRow:candidateRow;
    const observed=await wait('actual FiberCordage row in World Activity',()=>evaluate(rowExpression(true)+'?.textContent.trim()'),12000);
    verify(observed,mode);
    output.after=observed;
    output.afterTime=await evaluate("document.querySelector('#timeLabel')?.textContent.trim()");
    output.worldMinute=getMinute(output.afterTime);
    await send('DOM.enable',{},session);await send('CSS.enable',{},session);await send('DOM.getDocument',{depth:0},session);
    await evaluate('document.fonts.ready.then(()=>true)',true);
    const rr=await send('Runtime.evaluate',{expression:'(()=>{const p='+rowExpression(false)+'; if(!p)return null; const r=document.createRange();r.selectNodeContents(p); if(![...r.getClientRects()].every(x=>x.width>0&&x.height>0&&x.bottom<=innerHeight&&x.top>=0&&x.left>=0&&x.right<=innerWidth))return null; return p;})()',returnByValue:false},session);
    const objectId=rr.result?.objectId; assert(objectId&&!rr.exceptionDetails,'target label not laid out fully in viewport');
    const {nodeId}=await send('DOM.requestNode',{objectId},session);
    assert(nodeId>0);const {fonts}=await send('CSS.getPlatformFontsForNode',{nodeId},session);
    output.korean=glyphProof(expected,fonts,faces);assert(output.korean.pass,'Hangul platform glyph proof missing');
    output.afterPng=await shot('after');output.afterCaptureWorldMinute=getMinute(await evaluate("document.querySelector('#timeLabel')?.textContent.trim()"));
    assert.equal(await evaluate(rowExpression(false)+'?.textContent.trim()'),expected);
    assert.deepEqual(output.errors,[]);assert.deepEqual(output.blockedExternalOrigins,[]);
    await send('Target.disposeBrowserContext',{browserContextId});
    output.outcome=mode==='baseline'?'REPRODUCED_FALSE_COMPLETE_DIFFUSION':'PASS_DISTINCT_NATURAL_COUNTS';
  } catch(e){output.failure=e.message;throw e;}
  finally{
    if(alive&&!err)void send('Browser.close').catch(()=>{});
    if(alive)await Promise.race([exited,delay(1400)]);
    if(alive){child.kill('SIGTERM');await Promise.race([exited,delay(1400)]);}
    if(!alive)rmSync(profile,{recursive:true,force:true});else {output.outcome='STOPPED';process.exitCode=1;}
    output.stderr=stderr;
    writeFileSync(join(out,mode+'-probe.json'),JSON.stringify(output,null,2)+'\n');
  }
}
await main();
