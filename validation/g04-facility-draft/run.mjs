import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import fs from 'node:fs/promises';
const base='http://127.0.0.1:8924';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const profile=await fs.mkdtemp('/tmp/ll-g04-facility-');
const chrome=spawn(process.env.CHROME_BIN,['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
const limit=setTimeout(()=>{chrome.kill();process.exit(1);},135000);
let ws,port,debug;
try {
 for(let k=0;k<150;k++){
  try {
   port=+(await fs.readFile(profile+'/DevToolsActivePort','utf8')).split('\n')[0];
   debug=(await fetch('http://127.0.0.1:'+port+'/json/list').then(x=>x.json())).find(p=>p.type==='page');
   if(debug)break;
  } catch{}
  await delay(100);
 }
 assert(debug);
 ws=new WebSocket(debug.webSocketDebuggerUrl);await once(ws,'open');
 let id=0;const jobs=new Map(),intentionalFailures=[],pageErrors=[];let target=null;
 function call(method,params={}){
  return new Promise((resolve,reject)=>{jobs.set(++id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
 }
 ws.onmessage=e=>{
  const x=JSON.parse(e.data);
  if(x.id){
   const p=jobs.get(x.id);jobs.delete(x.id);
   if(p)x.error?p.reject(x.error):p.resolve(x.result);
  } else if(x.method==='Fetch.requestPaused'){
   const p=x.params;const u=new URL(p.request.url),name=u.pathname.split('/').at(-1);
   if(name===target+'.webp'&&u.origin===base){
    intentionalFailures.push(name);
    void call('Fetch.failRequest',{requestId:p.requestId,errorReason:'Failed'});
   } else void call('Fetch.continueRequest',{requestId:p.requestId});
  } else if(x.method==='Runtime.exceptionThrown') pageErrors.push(x.params.exceptionDetails.text);
 };
 await call('Page.enable');await call('Runtime.enable');await call('Network.enable');
 await call('Network.setCacheDisabled',{cacheDisabled:true});
 await call('Fetch.enable',{patterns:[{urlPattern:base+'/field/*.webp',requestStage:'Request'}]});
 await call('Emulation.setDeviceMetricsOverride',{width:412,height:915,deviceScaleFactor:2,mobile:true});
 const ids=['hut','workbench','store','sleeping','furnace','fire','farm','site','flag'];
 const results=[];
 const fit=process.env.FACILITY_FIT==='1';
 for(const [seq,failure] of [null,...ids].entries()){
  target=failure;
  const url=base+'/facility-qa.html?seq='+seq+(fit?'&terrain=adaptive-g02&g04facility=fit':'');
  await call('Page.navigate',{url});
  let ready=false;
  for(let k=0;k<200;k++){
   const e=await call('Runtime.evaluate',{expression:'location.href==='+JSON.stringify(url)+'&&!!window.__facilityQA',returnByValue:true});
   if(e?.result?.value){ready=true;break;}await delay(50);
  }
  assert(ready,'QA module loaded');
  const x=await call('Runtime.evaluate',{expression:'window.__facilityQA('+JSON.stringify(ids)+')',awaitPromise:true,returnByValue:true});
  assert(!x.exceptionDetails,JSON.stringify(x.exceptionDetails));
  const res=x.result.value;
  assert.equal(res.ids.length,ids.length);
  assert.deepEqual(res.roles,[
   ['Shelter','Operational','hut',null],['PrimitiveStorage','Operational','store',null],['WorkSurface','Operational','workbench',null],
   ['SleepingPlace','Operational','sleeping',null],['FirePit','Operational','fire',null],['Furnace','Operational','furnace',null],
   ['CultivatedPlot','Operational','farm',null],['Shelter','UnderConstruction','site',null],
   ['Shelter','Planned','site','Planned'],['Shelter','Ruined','site','Ruined'],
   ['Furnace','UnderConstruction','site','UnderConstruction'],['Unknown','Operational','site','Unknown'],
  ]);
  if(!failure)assert(res.ids.every(r=>r.path.endsWith(r.name+'.webp')));
  else for(const row of res.ids){
   const normal=results[0].ids.find(y=>y.name===row.name);
   assert.equal(row.path.endsWith('.svg'), row.name===failure);
   assert.deepEqual(row.slot,normal.slot);
   if(!fit||row.name!==failure)assert.deepEqual(row.dest,normal.dest);
   if(row.name!==failure)assert.deepEqual(row.box,normal.box);
  }
  for(const row of res.ids){
    if(failure===null||row.name===failure){await fs.writeFile('results/'+(fit?'fit-':'original-')+(failure?'fallback-':'normal-')+row.name+'.png',Buffer.from(row.png,'base64'));}
    delete row.png;
  }
  results.push({failure,...res});
 }
 assert.deepEqual(intentionalFailures.sort(),ids.map(x=>x+'.webp').sort());
 assert.deepEqual(pageErrors,[]);
 const manifest=results[0].ids.map(x=>{const trial=results.find(r=>r.failure===x.name).ids.find(r=>r.name===x.name);return {name:x.name,webp:x.box,svg:trial.box,destination:x.dest,whenMissing:trial.path};});
 await fs.writeFile('results/facility-fallback-'+(fit?'fit':'baseline')+'.json',JSON.stringify({intentionalFailures,manifest,roleChecks:results[0].roles},null,2)+'\n');
 console.log('FACILITY_FALLBACK '+JSON.stringify(manifest));
}finally{clearTimeout(limit);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true,maxRetries:6,retryDelay:100}).catch(()=>{});}
