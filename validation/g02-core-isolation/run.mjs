import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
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
  const order=(process.env.QA_ORDER||'main,worker').split(',');
  assert.deepEqual([...order].sort(),['main','worker']);
  const results={};
  for(const mode of order){
    await cdp('Page.navigate',{url:server+'/g02-core-isolation.html?arm='+mode});
    for(let i=0;i<100;i++){
      if(await evalPage("document.readyState==='complete'&&typeof window.g02CoreExperiment==='function'"))break;
      if(i===99)throw Error('experiment page not ready');
      await delay(100);
    }
    await evalPage(`window.experiment=window.g02CoreExperiment(${JSON.stringify(mode)},${JSON.stringify(fixture)});window.experiment.catch(()=>{});true`);
    for(let i=0;i<100;i++){
      if(await evalPage("window.g02CoreMeasuring()"))break;
      if(i===99)throw Error('measurement did not start');
      await delay(40);
    }
    let active=true, sent=0;
    const drag=(type,touchPoints)=>cdp('Input.dispatchTouchEvent',{type,touchPoints});
    const gestures=(async()=>{
      await drag('touchStart',[{x:80,y:70}]);
      try{
        while(active){
          const late=delay(25);
          await drag('touchMove',[{x:80+((sent*9)%190),y:70+((sent*7)%70)}]);
          sent++;
          await late;
        }
      }finally{await drag('touchEnd',[]);}
    })();
    try{results[mode]=await evalPage('window.experiment');}
    finally {active=false;await gestures;}
    results[mode].touchMessagesSent=sent;
    console.log('realm finished',fixture.label,mode,sent);
  }
  await fs.writeFile('results/core-isolation-raw.json',JSON.stringify({order,errors,results},null,2));
  assert.deepEqual(errors,[],'unexpected browser exceptions');
  const {main,worker}=results;
  for(const key of ['initial','stream','final','reopened','continued','recoveredObservation']){
    assert.deepEqual(main[key],worker[key],key);
  }
  for(const result of [main,worker]){
    assert.equal(result.final,result.reopened,'reopened save bytes');
    assert.ok(result.inputs.length>=5,'real trusted pointer moves');
  }
  assert.equal(main.stream.length,24);
  const stats=xs=>{const s=[...xs].sort((a,b)=>a-b);return {n:s.length,p95:s[Math.ceil(s.length*.95)-1]??0,max:s.at(-1)??0};};
  const summary=Object.fromEntries(Object.entries(results).map(([mode,r])=>[mode,{actualMinutes:r.stream.at(-1).minute, frames:stats(r.frameGaps), input:stats(r.inputs),longTasks:stats(r.longTasks),core:stats(r.timing.map(x=>x.core)),roundTrip:stats(r.timing.map(x=>x.roundTrip)), final:r.final, continued:r.continued}]));
  console.log('G02_CORE_ISOLATION '+JSON.stringify({scene:fixture.label,order,summary}));
  await fs.writeFile('results/core-isolation.json',JSON.stringify({fixture:{label:fixture.label,digest:fixture.digest},order,summary,results},null,2));
} finally {
  clearTimeout(killer);ws?.close();chrome.kill();await once(chrome,'exit').catch(()=>{});
  await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});
}
