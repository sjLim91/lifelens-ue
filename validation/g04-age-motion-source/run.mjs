import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const profile=await fs.mkdtemp('/tmp/ll-g01-gesture-');
const base=process.env.SOAK_BASE||'http://127.0.0.1:8924';
const chrome=spawn(process.env.CHROME_BIN||'/tmp/chromium',['--headless=new','--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});
let chromeLog='';chrome.stderr.on('data',s=>{chromeLog=(chromeLog+s).slice(-4000);});
let ws;
const fail=setTimeout(()=>{console.error('time limit');chrome.kill();process.exit(1)},(Number(process.env.SOAK_SECONDS||605)+200)*1000);
try{
let page;
for(let i=0;i<330&&!page;i++){
  try{
    const port=+(await fs.readFile(profile+'/DevToolsActivePort','utf8')).split('\n')[0];
    page=(await fetch('http://127.0.0.1:'+port+'/json/list').then(r=>r.json())).find(x=>x.type==='page');
  }catch{}
  if(!page)await delay(100);
}
assert(page,'CDP page did not start: '+chromeLog);console.log('CDP');
ws=new WebSocket(page.webSocketDebuggerUrl);await once(ws,'open');
const jobs=new Map(),errors=[],failedResponses=[];let id=0;
ws.onmessage=e=>{const x=JSON.parse(e.data);if(x.id){const p=jobs.get(x.id);jobs.delete(x.id);if(p)(x.error?p[1]:p[0])(x.error??x.result);}if(x.method==='Runtime.exceptionThrown')errors.push(x.params.exceptionDetails);if(x.method==='Network.responseReceived'&&x.params.response.status>=400)failedResponses.push({url:x.params.response.url,status:x.params.response.status});};
const call=(method,params={})=>new Promise((res,rej)=>{jobs.set(++id,[res,rej]);ws.send(JSON.stringify({id,method,params}));});
const ev=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
const until=async(pred,n=200)=>{for(let i=0;i<n;i++){let got;try{got=await ev(pred);}catch(e){if(i===n-1)throw e;}if(got)return got;await delay(100);}throw Error('wait: '+pred+' '+JSON.stringify(await ev('window.__g02live?.status()??{href:location.href,page:document.body?.innerText?.slice(0,600)}'))+' '+JSON.stringify(failedResponses.slice(-5)));};
console.log('WS');await call('Runtime.enable');await call('Page.enable');await call('Network.enable');
console.log('protocol', await ev('location.href'));
await call('Page.navigate',{url:base+'/age-motion-source.html'});
const rows=await until('window.__ageReview',950);
assert.equal(rows.length,60);
for(const a of rows){
 assert(a.covered>200&&a.maxTranslation<=1e-9);
 assert(Math.abs(Math.min(a.easedFeet.l.min,a.easedFeet.r.min))<1e-5);
 await fs.writeFile('results/motion-'+a.age+'-'+a.sex+'-'+a.name+'-'+a.k+'.png',Buffer.from(a.image.split(',')[1],'base64'));delete a.image;
}
const groups=[];
for(const age of ['young','child','old'])for(const sex of ['female','male']){
 const r=rows.filter(x=>x.age===age&&x.sex===sex&&x.name==='Walk_Loop');
 groups.push({age,sex,frames:r.length,tracked:r[0].trackCount,
    bothFeet:[r.filter(x=>x.sole.l.min<x.sole.r.min).length,r.filter(x=>x.sole.r.min<x.sole.l.min).length],
    verticalCorrection:[Math.min(...r.map(x=>x.fixY)),Math.max(...r.map(x=>x.fixY))],
    allLocalTranslationsRetained:r.every(x=>x.maxTranslation===0)});
}
await fs.writeFile('results/native-age-motion.json',JSON.stringify({artOnly:true,groups,rows},null,2));
console.log('G04_SOURCE_AGE_MOTION '+JSON.stringify(groups));
assert(groups.every(x=>x.bothFeet.every(n=>n>0)));
assert.equal(errors.length,0,JSON.stringify(errors));
assert.deepEqual(failedResponses.filter(r=>!r.url.endsWith('/favicon.ico')),[]);
}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
