import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
function summarizeField(profile){
  const nodes=new Map(profile.nodes.map(n=>[n.id,n]));
  const parents=new Map();
  for(const n of profile.nodes)for(const c of n.children??[])parents.set(c,n.id);
  const mapped=new Map(),leaf=new Map(),phase=new Map(),byFunction=new Map();
  let groundSamples=0,groundSampleMs=0;
  const label=x=>{const f=x.callFrame,name=f.functionName||'(anonymous)',url=f.url?.replace(/^.*\/src\//,'src/').split('?')[0]||'native';return name+' @ '+url+':'+(f.lineNumber+1);};
  const tally=(map,key,ms)=>{const old=map.get(key)??[0,0];old[0]++;old[1]+=ms;map.set(key,old);};
  const rank=m=>[...m].sort((a,b)=>b[1][1]-a[1][1]).slice(0,20).map(([n,[count,ms]])=>[n,count,+ms.toFixed(1)]);
  for(let k=1;k<(profile.samples?.length??0);k++){
    const id=profile.samples[k],dt=profile.timeDeltas[k]/1000;
    if(!Number.isFinite(dt)||dt<0)continue;
    let stack=mapped.get(id);
    if(!stack){
      stack=[];
      let at=nodes.get(id);
      while(at){stack.push(at);at=nodes.get(parents.get(at.id));}
      mapped.set(id,stack);
    }
    const idx=stack.findLastIndex(n=>['drawGround','paintProjectedLayer'].includes(n.callFrame.functionName));
    if(idx<0)continue;
    groundSamples++;groundSampleMs+=dt;
    const scope=stack.slice(0,idx+1);
    const path=scope.map(n=>n.callFrame.functionName||'(anonymous)');
    tally(leaf,label(scope[0]),dt);
    for(const name of new Set(scope.map(label)))tally(byFunction,name,dt);
    const kind=path.some(x=>/TexImage|tex(Sub)?Image|createImageData|readPixels|getImageData|drawImage|transferToImageBitmap/i.test(x))
      ?'browser_canvas_or_gl_call'
      :path.some(x=>/qaFlushDryBatch|paintQaWorld|QaDryTriangleTarget|drawArrays|bufferData/i.test(x))?'native_dry_batch_wrapper'
      :path.some(x=>/paintPendingFaces|paintMesh|texel|barycentric|resolveDryEdges|project/i.test(x)&&x!=='paintProjectedLayer')?'geometry_or_pending_raster'
      :path.some(x=>/paintFieldShore|Wet|Water|Seam|Underlay/i.test(x))?'water_or_seam'
      :'other_ground_code';
    tally(phase,kind,dt);
  }
  return {groundSamples,groundSampleMs:+groundSampleMs.toFixed(1),leaf:rank(leaf),inclusive:rank(byFunction),group:rank(phase)};
}
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const profile=await fs.mkdtemp('/tmp/lifelens-core-experiment-');
const port=Number(process.env.CDP_PORT||9410), server=process.env.QA_BASE||'http://127.0.0.1:8919';
const chrome=spawn(process.env.CHROME_BIN||'chromium',['--headless=new','--no-sandbox','--disable-gpu','--no-first-run','--remote-debugging-port='+port,'--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
const killer=setTimeout(()=>{chrome.kill();process.exit(1);},180000);
let ws;
try {
  let page;
  for(let i=0;i<100&&!page;i++){try{page=(await fetch('http://127.0.0.1:'+port+'/json').then(r=>r.json())).find(x=>x.type==='page');}catch{}if(!page)await delay(100);}
  assert(page,'Chromium CDP not ready');
  ws=new WebSocket(page.webSocketDebuggerUrl);
  await once(ws,'open');
  let sequence=0;
  const pending=new Map(), errors=[];
  ws.onmessage=e=>{
    const msg=JSON.parse(e.data);
    if(msg.method==='Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails);
    if(msg.id&&pending.has(msg.id)){const [resolve,reject]=pending.get(msg.id);pending.delete(msg.id);if(msg.error)reject(Error(JSON.stringify(msg.error)));else resolve(msg.result);}
  };
  const cdp=(method,params={})=>new Promise((resolve,reject)=>{pending.set(++sequence,[resolve,reject]);ws.send(JSON.stringify({id:sequence,method,params}));});
  const evalPage=async expression=>{
    const result=await cdp('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
    if(result.exceptionDetails)throw Error(JSON.stringify(result.exceptionDetails));
    return result.result.value;
  };
  await cdp('Runtime.enable');
  await cdp('Network.enable');
  await cdp('Network.setBlockedURLs',{urls:['https://*','http://localhost*']});
  await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride',{width:412,height:915,deviceScaleFactor:2,mobile:true});
  await cdp('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
  const [fixture]=JSON.parse(await fs.readFile('results/core-landscape-saves.json','utf8'));
  const order=(process.env.QA_ORDER||'off,on').split(',');
  assert.deepEqual([...order].sort(),['off','on']);
  const results={};
  async function ready(query){
    for(let i=0;i<100;i++){
      try{if(await evalPage(`location.search.startsWith(${JSON.stringify(query)})&&document.readyState==='complete'&&typeof window.g02CoreExperiment==='function'`))return;}catch(e){if(!/navigated|context|target closed/i.test(String(e)))throw e;}
      await delay(100);
    }
    throw Error('experiment page not ready');
  }
  const metrics=(wide)=>cdp('Emulation.setDeviceMetricsOverride',{width:wide?915:412,height:wide?412:915,deviceScaleFactor:2,mobile:true});
  const flags='&view=field&terrain=adaptive-g02&g02raster=worker&g02strips=1&g02stable=1&g02pan=chunks&g02bitmap=1&g02flora=cache&g02motion=fast&g02debounce=1&g02shiftraster=1&g02pigment=radial&qaCoverageSumOn=2&qaZoomSingleDraw=1&qaBitmapSurface=1&qaWorldLive=1&qaNativeArray=1&qaFarCanopy=1&g02decor=cache&g02seam=underlay&g04contact=soft&g04walk=bridge&qaRetireOtherMaterial=1&qaFieldSnapshots=1&qaDryStone=2';
  await cdp('Page.addScriptToEvaluateOnNewDocument',{source:"window.__g02RockSlices=[];window.__qaStableMaterialWindow=true;window.__qaMaterialWindows=[];window.__qaCanonicalWet=true;window.__qaEdgeSyncStats=[];"});
  for(const mode of order){
    await metrics(false);
    await cdp('Page.navigate',{url:server+'/g02-core-isolation.html?arm='+mode+'&qaReuseLayer=0'+flags});
    await ready('?arm='+mode);
    console.log('loaded field route',fixture.label,mode);
    await evalPage("new Promise((ok,fail)=>{const r=indexedDB.deleteDatabase('LifeLensContinuingWorld');r.onsuccess=()=>ok(true);r.onerror=()=>fail(r.error);r.onblocked=()=>fail(Error('test DB blocked'));})");
    await evalPage(`window.experiment=window.g02CoreExperiment(${JSON.stringify('chain')},${JSON.stringify(fixture)});window.experiment.catch(()=>{});true`);
    for(let i=0;i<100;i++){
      if(await evalPage("window.g02CoreMeasuring()"))break;
      if(i===99)throw Error('measurement did not start');
      await delay(40);
    }
    console.log('field measurement started',mode);
    if(mode==='on'){await cdp('Profiler.enable');await cdp('Profiler.setSamplingInterval',{interval:1000});await cdp('Profiler.start');}
    let active=true, sent=0,rotations=0;
    const inputStarted=Date.now();
    const drag=(type,touchPoints)=>cdp('Input.dispatchTouchEvent',{type,touchPoints});
    const gestures=(async()=>{
      await drag('touchStart',[{x:80,y:70}]);
      try{
        while(active){
          const late=delay(25);
          if(rotations===0&&Date.now()-inputStarted>=1400){await metrics(true);rotations++;}
          if(rotations===1&&Date.now()-inputStarted>=2800){await metrics(false);rotations++;}
          await drag('touchMove',[{x:80+((sent*9)%190),y:70+((sent*7)%70)}]);
          sent++;
          await late;
        }
      }finally{await drag('touchEnd',[]);}
    })();
    try{results[mode]=await evalPage('window.experiment');}
    finally {active=false;await gestures;}
    if(mode==='on'){
      const {profile}=await cdp('Profiler.stop');
      await cdp('Profiler.disable');
      await fs.writeFile('results/ground-main.cpuprofile',JSON.stringify(profile));
      results[mode].profileSummary=summarizeField(profile);
    }
    results[mode].touchMessagesSent=sent;
    results[mode].rotations=rotations;
    assert.equal(rotations,2,'two actual viewport rotations');
    console.log('field measured',mode,sent);
    const opposite='chain';
    await cdp('Page.navigate',{url:server+'/g02-core-isolation.html?recover='+opposite+flags});
    await ready('?recover='+opposite);
    console.log('loaded recovery route',fixture.label,opposite);
    Object.assign(results[mode],await evalPage(`window.g02CoreRecover(${JSON.stringify(opposite)},${fixture.x},${fixture.y})`));
    console.log('realm finished',fixture.label,mode,sent);
  }
  await fs.writeFile('results/ground-profile-raw.json',JSON.stringify({order,errors,results},null,2));
  assert.deepEqual(errors,[],'unexpected browser exceptions');
  const main=results.off,on=results.on;
  for(const key of ['initial','stream','final','reopened','continued','recoveredObservation','groundProof'])assert.deepEqual(main[key],on[key],key);
  for(const r of [main,on]){
    assert.equal(r.final,r.reopened);
    assert.equal(r.timing.length,96);
    assert.ok(r.inputs.length>=5&&r.resetSpans.length>=15);
  }
  assert.ok(main.resetSpans.every(row=>row.used===0));
  assert.ok(on.resetSpans.every(row=>row.used===0));
  assert.ok(on.profileSummary?.groundSamples>=50,'measurable ground stack samples');
  assert.equal(main.stream.length,24);
  const stats=xs=>{const s=[...xs].sort((a,b)=>a-b);return {n:s.length,p95:s[Math.ceil(s.length*.95)-1]??0,max:s.at(-1)??0};};
  const summary=Object.fromEntries(Object.entries(results).map(([mode,r])=>[mode,{transfer:{full:r.transfer.full,references:r.transfer.references,maxPending:r.transfer.maxPending,rpc:r.transfer.traces.length,dispatch:stats(r.transfer.traces.map(x=>x.dispatch)),worker:stats(r.transfer.traces.map(x=>x.worker)),reply:stats(r.transfer.traces.map(x=>x.reply))},actualMinutes:r.stream.at(-1).minute, frames:stats(r.frameGaps), drawGap:stats(r.drawGaps),drawRate:r.renderMs.length/r.measuredSeconds,measuredSeconds:r.measuredSeconds,late:stats(r.timing.map(x=>x.late)),completed:stats(r.timing.map(x=>x.completed)),render:stats(r.renderMs),rotations:r.rotations, input:stats(r.inputs),longTasks:stats(r.longTasks),core:stats(r.timing.map(x=>x.core)),roundTrip:stats(r.timing.map(x=>x.roundTrip)), final:r.final, continued:r.continued}]));
  const substageMetrics={};
  for(const arm of order){
    const r=results[arm],all=r.resetSpans,points=all.filter(row=>row.matched===1);
    substageMetrics[arm]={full:all.length,matched:points.length,resetUsed:all.filter(row=>row.used===1).length,
      reset:stats(points.map(row=>row.reset)),terrain:stats(points.map(row=>row.terrain)),seam:stats(points.map(row=>row.seam)),copy:stats(points.map(row=>row.copy)),
      drawGap:summary[arm].drawGap,render:summary[arm].render,drawRate:summary[arm].drawRate,input:summary[arm].input,groundProof:r.groundProof.map(x=>x.digest)};
  }
  console.log('G02_GROUND_PROFILE '+JSON.stringify({scene:fixture.label,order,metrics:substageMetrics,profile:on.profileSummary}));
  await fs.writeFile('results/ground-profile.json',JSON.stringify({fixture:{label:fixture.label,digest:fixture.digest},order,summary,results},null,2));
} finally {
  clearTimeout(killer);ws?.close();chrome.kill();if(chrome.exitCode===null&&chrome.signalCode===null)await once(chrome,'exit').catch(()=>{});
  await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});
}
