
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,sep} from 'node:path';
import {StringDecoder} from 'node:string_decoder';
import {setTimeout as delay} from 'node:timers/promises';

const origin='http://127.0.0.1:4194';
const core='e79ea98dc8fe2aeced74cd89995a214d728b18d9';
const viewport={width:390,height:844,deviceScaleFactor:1,mobile:true};
const loader='d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642';
const kernel='5a21656c426345d0fb33a432672470a3a385989d6c6ef88f309446bf4418f2a7';
const asset='field/wildlife-freshwater-fish.webp';
const ids=Array.from({length:7},(_,i)=>'-14:-14:949046921970004788'+(i+1));
const sha=b=>createHash('sha256').update(b).digest('hex');
function readFrames(onFrame){
 const decoder=new StringDecoder('utf8');let pending='';
 return chunk=>{
  pending+=decoder.write(chunk);assert(pending.length<16*1024*1024,'CDP frame exceeds limit');
  for(let i;(i=pending.indexOf('\0'))>=0;){
   const frame=pending.slice(0,i);pending=pending.slice(i+1);
   if(frame)onFrame(JSON.parse(frame));
  }
 };
}
function checkSandbox(body,rows){
 const yes=k=>rows.some(([label,value])=>label.toLowerCase()===k&&/^yes$/i.test(value));
 assert(body.includes('You are adequately sandboxed.')&&yes('pid namespaces')&&yes('seccomp-bpf sandbox'),
  'SANDBOX_UNVERIFIED');
}
function validatedFramePng(shot){
  assert(typeof shot?.canvasPng==='string'&&shot.canvasPng.startsWith('data:image/png;base64,'),'End frame missing');
  const raw=Buffer.from(shot.canvasPng.slice('data:image/png;base64,'.length),'base64');
  assert(raw.length>24&&raw.toString('hex',0,8)==='89504e470d0a1a0a','End frame is not a canvas PNG');
  assert.equal(raw.readUInt32BE(16),shot.viewport.w);assert.equal(raw.readUInt32BE(20),shot.viewport.h);
  return raw;
}
const assess=(reference,variant,stamps=[],controls=[],repeat)=>{
  assert.equal(reference.errors.length,0);
  assert.deepEqual(reference.observed.map(a=>a.id),ids);
  if(variant==='legacy'){
    assert.deepEqual(reference.rows,[]);assert.deepEqual(reference.attempts,{});assert.deepEqual(reference.scopes,[]);
    return [];
  }
  assert.deepEqual(reference.rows.map(r=>r.id).sort(),ids);
  assert(ids.every(id=>reference.attempts[id]===true));
  assert(reference.rows.every(r=>!r.omitted&&r.immediateChanged>0&&r.owner?.[0]===-14&&r.owner?.[1]===-14&&
    r.maskAlpha?.length===r.b.w*r.b.h),'A normal fish stamp or its actual projected owner mask is missing');
  assert(reference.scopes.every(s=>s.skips===0),'Normal A must never omit a clip');
  assert(repeat.comparison?.whole===0&&repeat.errors.length===0,'Normal A-repeat is not the identical final canvas');
  assert(repeat.scopes.every(s=>s.skips===0),'Normal A-repeat omitted a clip');
  assert.deepEqual(stamps.map(r=>r.comparison.id),ids);assert.deepEqual(controls.map(r=>r.comparison.id),ids);
  const results=[];
  for(const [i,id] of ids.entries()){
    const stamp=stamps[i],control=controls[i],r=stamp.comparison,q=control.comparison;
    assert.equal(stamp.errors.length,0);assert.equal(control.errors.length,0);
    assert.equal(r.mode,'omit');assert.equal(q.mode,'unclip');
    assert.equal(r.whole,r.insideBox);assert(r.insideWet>0&&r.footprint.opaque>0);
    assert.equal(r.footprint.uncovered,0,'Normal final canvas changed outside its actual raster mask: '+id);
    assert(r.footprint.opaque+r.footprint.partial===r.whole);
    assert(stamp.scopes.every(s=>s.skips===0),'Stamp omission must not omit a clip');
    assert.equal(stamp.rows.filter(x=>x.omitted&&x.id===id&&x.immediateChanged===0).length,1);
    assert(control.rows.every(x=>!x.omitted),'Mask control must keep every actual atlas stamp');
    const actualScope=control.scopes.filter(s=>s.skips!==0);
    const ordinaryScope=reference.scopes.find(s=>s.id===id);
    assert(actualScope.length===1&&actualScope[0].skips===1&&actualScope[0].calls===1&&
      actualScope[0].id===id&&actualScope[0].ordinal===ordinaryScope?.ordinal,'Wrong owner clip was isolated');
    assert.equal(q.whole,q.insideBox,'Mask control touched outside target sprite');
    assert.equal(q.footprint.opaque,0,'Mask control touched a fully covered normal pixel: '+id);
    if(i<6)assert.equal(q.whole,0,'Non-edge fish changed when only its clip was omitted: '+id);
    else assert(q.whole>0&&q.footprint.uncovered>0,'Edge control failed to recover out-of-mask sprite contribution');
    results.push({id,ordinaryPixels:r.whole,ordinaryCoverage:r.footprint,unclippedDelta:q.whole,unclippedCoverage:q.footprint});
  }
  return results;
};
if(process.argv[2]==='--self-test'){
  const observed=ids.map(id=>({id}));
  const legacy={observed,rows:[],attempts:{},scopes:[],errors:[]};assess(legacy,'legacy');
  const rows=ids.map(id=>({id,immediateChanged:2,omitted:false,owner:[-14,-14],maskAlpha:[255,128,0],b:{x:0,y:0,w:3,h:1}}));
  const scopes=ids.map((id,ordinal)=>({id,ordinal,calls:1,skips:0})),attempts=Object.fromEntries(ids.map(id=>[id,true]));
  const ordinary={observed,rows,attempts,scopes,errors:[]},repeat={comparison:{whole:0},scopes,errors:[]};
  const stamps=ids.map(id=>({rows:rows.map(r=>r.id===id?{...r,omitted:true,immediateChanged:0}:r),scopes,
    comparison:{id,mode:'omit',whole:2,insideBox:2,insideWet:1,footprint:{opaque:1,partial:1,uncovered:0}},errors:[]}));
  const controls=ids.map((id,i)=>({rows,scopes:scopes.map(s=>s.id===id?{...s,skips:1}:s),
    comparison:{id,mode:'unclip',whole:i===6?1:0,insideBox:i===6?1:0,footprint:{opaque:0,partial:0,uncovered:i===6?1:0}},errors:[]}));
  assert.equal(assess(ordinary,'candidate',stamps,controls,repeat).length,7);
  assert.throws(()=>assess(ordinary,'candidate',stamps,controls,{...repeat,comparison:{whole:1}}),/A-repeat/);
  assert.throws(()=>assess(ordinary,'candidate',[...stamps.slice(0,6),{...stamps[6],comparison:{...stamps[6].comparison,
    footprint:{opaque:1,partial:0,uncovered:1}}}],controls,repeat),/outside/);
  assert.throws(()=>assess(ordinary,'candidate',stamps,[{...controls[0],scopes:controls[1].scopes},...controls.slice(1)],repeat),/Wrong owner/);
  assert.throws(()=>validatedFramePng({}),/End frame missing/);
  console.log('PASS single-scope clip, wrong ordinal rejection, exact repeat, and complete normal frame gates');
} else {
  const [browser,dist,out,variant]=process.argv.slice(2);
  assert(process.env.GITHUB_ACTIONS==='true'&&process.getuid?.()>0,'Requires unprivileged official runner');
  assert(browser?.endsWith('/google-chrome')&&dist&&out&&['candidate','legacy'].includes(variant));
  const app=origin+'/?view=2.5d'+(variant==='legacy'?'&terrain=legacy':'');
  mkdirSync(out,{recursive:true});
  const result={variant,core,viewport,assets:{},errors:[],blocked:[],requests:{wasm:0,fish:0},outcome:'STOPPED'};
  let child,tmp,session,seq=0,wireError,closed=false;
  const pending=new Map();
  const fail=e=>{wireError??=e;for(const p of pending.values())p.reject(wireError);pending.clear();};
  const send=(method,params={},sid)=>wireError?Promise.reject(wireError):new Promise((resolve,reject)=>{
    const id=++seq;
    const tick=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout '+method));},
       method==='Runtime.evaluate'?55000:id===1?30000:9000);
    pending.set(id,{resolve(v){clearTimeout(tick);resolve(v);},reject(e){clearTimeout(tick);reject(e);}});
    child.stdio[3].write(JSON.stringify({id,method,params,...(sid?{sessionId:sid}:{})})+'\0',e=>{if(e)fail(e);});
  });
  const js=async(expression,awaitPromise=false)=>{
    const p=await send('Runtime.evaluate',{expression,awaitPromise,returnByValue:true},session);
    assert(!p.exceptionDetails,'Page error: '+JSON.stringify(p.exceptionDetails));
    return p.result.value;
  };
  const wait=async(test,why,ms=12000)=>{
    const end=Date.now()+ms;
    do{if(wireError)throw wireError;if(result.errors.length)throw Error(result.errors[0]);const x=await test();
      if(x)return x;await delay(120);}while(Date.now()<end);
    throw Error(why);
  };
  try {
    const root=resolve(dist);
    const html=readFileSync(join(root,'index.html'),'utf8');
    const entry=html.match(/<script[^>]*\ssrc="(?:\.\/|\/)?(assets\/index-[^"\/]+\.js)"/)?.[1];
    const style=html.match(/<link[^>]*\shref="(?:\.\/|\/)?(assets\/index-[^"\/]+\.css)"/)?.[1];
    assert(entry&&style,'Cannot identify normal build entry');
    for(const key of ['index.html',entry,style,asset,'runtime/RUNTIME_COMMIT.txt','runtime/SHA256SUMS.txt',
       'runtime/lifelens_core.js','runtime/lifelens_core.wasm']){
      const path=resolve(root,key);assert(path.startsWith(root+sep));
      const expected=readFileSync(path);
      const response=await fetch(new URL(key,origin+'/'),{redirect:'error',signal:AbortSignal.timeout(4500)});
      assert.equal(response.status,200);
      assert.deepEqual(Buffer.from(await response.arrayBuffer()),expected,'Served/build mismatch: '+key);
      result.assets[key]=sha(expected);
    }
    assert.equal(readFileSync(join(root,'runtime/RUNTIME_COMMIT.txt'),'utf8').trim(),core);
    assert.equal(result.assets['runtime/lifelens_core.js'],loader);
    assert.equal(result.assets['runtime/lifelens_core.wasm'],kernel);
    tmp=mkdtempSync(join(tmpdir(),'lifelens-e11-sandbox-'));
    const env=Object.fromEntries(['PATH','HOME','TMPDIR','LANG','LC_ALL'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
    child=spawn(browser,['--headless=new','--lang=en-US','--no-first-run','--remote-debugging-pipe',
      '--disable-background-networking','--user-data-dir='+tmp,'about:blank'],
      {env,stdio:['ignore','ignore','pipe','pipe','pipe']});
    child.once('close',()=>{closed=true;if(pending.size)fail(Error('Chrome closed while commands pending'));});
    child.on('error',fail);
    child.stderr.setEncoding('utf8').on('data',s=>{
      if(/no usable sandbox|remote debugging .* (?:not allowed|disabled|disallowed).*policy/i.test(s))
        fail(Error('Chrome explicitly refused normal sandbox or diagnostic pipe; no fallback'));
    });
    for(const i of [3,4])child.stdio[i].on('error',fail);
    const requests=new Map();
    const reader=readFrames(msg=>{
      if(msg.id){
        const p=pending.get(msg.id);pending.delete(msg.id);
        if(msg.error)p?.reject(Error(msg.error.message));else p?.resolve(msg.result);
      }
      if(msg.sessionId!==session)return;
      const q=msg.params??{};
      if(msg.method==='Runtime.exceptionThrown')result.errors.push(q.exceptionDetails?.text??'Runtime exception');
      if(msg.method==='Runtime.consoleAPICalled'&&q.type==='error')result.errors.push(q.args?.[0]?.value??'Console error');
      if(msg.method==='Page.javascriptDialogOpening')fail(Error('Unexpected dialog; never accepted'));
      if(msg.method==='Fetch.requestPaused'){
        const loc=new URL(q.request.url);
        const denied=loc.origin!==origin||loc.pathname.startsWith('/runtime-compat/')||loc.pathname.startsWith('/api/runtime/');
        if(denied)result.blocked.push(loc.origin+loc.pathname);
        void send(denied?'Fetch.failRequest':'Fetch.continueRequest',
          {requestId:q.requestId,...(denied?{errorReason:'BlockedByClient'}:{})},session).catch(fail);
      }
      if(msg.method==='Network.responseReceived'&&q.response.status===200&&!q.response.fromDiskCache&&!q.response.fromServiceWorker){
        if(q.response.url===origin+'/runtime/lifelens_core.wasm')result.requests.wasm++;
        if(q.response.url===origin+'/'+asset)result.requests.fish++;
      }
      if(msg.method==='Network.requestWillBeSent'&&q.request?.url?.startsWith(origin+'/'))requests.set(q.requestId,q.request.url);
      if(msg.method==='Network.loadingFailed'&&requests.has(q.requestId)&&!q.canceled)
        result.errors.push(requests.get(q.requestId)+': '+q.errorText);
    });
    child.stdio[4].on('data',v=>{try{reader(v);}catch(e){fail(e);}});
    result.browser=(await send('Browser.getVersion')).product;
    const attach=async targetId=>{
      ({sessionId:session}=await send('Target.attachToTarget',{targetId,flatten:true}));
      await send('Page.enable',{},session);
    };
    const a=await send('Target.createTarget',{url:'about:blank'});
    await attach(a.targetId);
    await send('Page.navigate',{url:'chrome://sandbox/'},session);
    result.sandbox=await wait(()=>js("(()=>{const body=document.body?.innerText;const rows=[...document.querySelectorAll('tr')].map(r=>[...r.cells].map(c=>c.innerText.trim()));return location.href==='chrome://sandbox/'&&rows.length?{body,rows}:false})()"),'Sandbox attestation unavailable');
    checkSandbox(result.sandbox.body,result.sandbox.rows);
    await send('Target.closeTarget',{targetId:a.targetId});
    const {browserContextId}=await send('Target.createBrowserContext',{disposeOnDetach:true});
    const t=await send('Target.createTarget',{url:'about:blank',browserContextId});
    await attach(t.targetId);
    await send('Runtime.enable',{},session);
    await send('Network.enable',{},session);
    await send('Network.setCacheDisabled',{cacheDisabled:true},session);
    await send('Fetch.enable',{patterns:[{urlPattern:'http*',requestStage:'Request'}]},session);
    await send('Emulation.setDeviceMetricsOverride',viewport,session);
    await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1},session);
    await send('Page.navigate',{url:app},session);
    await wait(()=>js('Boolean(window.e11SpringVisual)'), 'Validation bridge was not loaded through normal app',20000);
    await js('window.e11SpringVisual.prepare()',true);
    await js('document.fonts.ready.then(()=>true)',true);
    // Fixed, ordinary wheel gesture centered on the current canvas; no programmatic zoom setter.
    const point=await js("(()=>{const r=document.querySelector('#worldCanvas').getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()");
    assert(Number.isFinite(point.x)&&Number.isFinite(point.y));
    for(let i=0;i<2;i++){
      await send('Input.dispatchMouseEvent',{type:'mouseWheel',...point,deltaX:0,deltaY:-96},session);
      await delay(120);
    }
    let warmupError=null;
    if(variant!=='legacy')try {await wait(async()=>{
      const c=await js('window.e11SpringVisual.capture("warmup")',true);
      return ids.every(id=>c.attempts[id]===true)?true:null;
    },'Seven actual fish atlases never painted',10000);}
    catch(e){warmupError=e;result.warmupError=String(e);}
    const shot=await js('window.e11SpringVisual.capture("reference")',true);
    const raw=validatedFramePng(shot);
    writeFileSync(join(out,'exact-canvas.png'),raw);
    result.canvasSha256=sha(raw);
    delete shot.canvasPng;
    result.frame=shot;
    // Save full ordinary canvases and browser pages before any variant-specific acceptance.
    const p=Buffer.from((await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false},session)).data,'base64');
    assert(p.length>16000&&p.readUInt32BE(16)===390&&p.readUInt32BE(20)===844);
    writeFileSync(join(out,'mobile-page.png'),p);result.pageSha256=sha(p);
    if(warmupError)throw warmupError;
    result.stamps=[];result.controls=[];
    if(variant==='candidate'){
      for(const id of ids){
        const stamp=await js('window.e11SpringVisual.capture("omit",'+JSON.stringify(id)+')',true);
        result.stamps.push(stamp);
        const control=await js('window.e11SpringVisual.capture("unclip",'+JSON.stringify(id)+')',true);
        result.controls.push(control);
      }
      result.repeat=await js('window.e11SpringVisual.capture("repeat")',true);
      const repeatPng=validatedFramePng(result.repeat);
      writeFileSync(join(out,'normal-repeat-canvas.png'),repeatPng);result.repeatCanvasSha256=sha(repeatPng);
      delete result.repeat.canvasPng;
    }
    result.prototypesRestored=await js('window.e11SpringVisual.uninstall()');assert(result.prototypesRestored);
    result.coverage=assess(shot,variant,result.stamps,result.controls,result.repeat);assert(result.requests.wasm>=1);
    if(variant!=='legacy')assert(result.requests.fish>=1,'Actual fish sprite network delivery missing');
    assert.deepEqual(result.errors,[]);assert.deepEqual(result.blocked,[]);
    result.outcome=variant==='legacy'?'LEGACY_NO_SPRING_STAMPS':'SAME_APP_CLIP_CONTROLS_PASS';
    await send('Target.disposeBrowserContext',{browserContextId});
  }catch(e){
    result.error=String(e);
    // Failed after a real frame: never delete or rewrite the ordinary PNG. If the exact
    // frame could not be captured, an explicitly non-acceptance page image is best effort.
    if(session&&!result.pageSha256&&!wireError){
      try{
        const fallback=Buffer.from((await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false},session)).data,'base64');
        if(fallback.length>=24){
          writeFileSync(join(out,'failed-state-page.png'),fallback);
          result.failurePageSha256=sha(fallback);
        }
      }catch{}
    }
    try{
      if(session&&!wireError&&!result.prototypesRestored)result.prototypesRestored=await js('window.e11SpringVisual?.uninstall()??false');
    }catch{}
    throw e;
  }
  finally{
    writeFileSync(join(out,'spring-browser.json'),JSON.stringify(result,null,2)+'\n');
    if(child&&!closed){try{await Promise.race([send('Browser.close'),delay(600)]);}catch{}if(!closed)child.kill('SIGTERM');}
    if(tmp){for(let i=0;i<30&&!closed;i++)await delay(75);if(closed)rmSync(tmp,{recursive:true,force:true});}
  }
}
