import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const profile=await fs.mkdtemp('/tmp/ll-g04-live-atlas-');
const base=process.env.SOAK_BASE||'http://127.0.0.1:8924';
const chrome=spawn(process.env.CHROME_BIN||'/tmp/chromium',['--headless=new','--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});
let chromeLog='';chrome.stderr.on('data',s=>{chromeLog=(chromeLog+s).slice(-4000);});
let ws;
const fail=setTimeout(()=>{console.error('time limit');chrome.kill();process.exit(1)},180000);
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
await call('Page.navigate',{url:base+'/tiger-source-review.html'});
const result=await until('window.__qaTigerSourceResult',300);
assert(result.ok,result.error);
assert.equal(result.frames.length,48);
assert(result.edited>=12&&result.maxShift<=.075,'native edit bound');
assert.equal(result.hash,'8cf6b59382cb18fb15f30f06705f560388df19601502578339144a4b23dd732c');
for(const x of result.frames){
 assert(x.alpha>40&&x.alpha<4900,'subject is empty or overfills the 80px tile');

 await fs.writeFile('results/tiger-'+x.clip+'-'+x.phase+'-'+x.azimuth+'-'+x.mode+'-'+x.framing+'.png',Buffer.from(x.png.split(',')[1],'base64'));delete x.png;
}
assert.deepEqual(errors,[]);
assert.deepEqual(failedResponses.filter(s=>!s.url.endsWith('/favicon.ico')),[]);
await fs.writeFile('results/tiger-native-source-review.json',JSON.stringify(result,null,2));
console.log('G04_TIGER_FRONT_80PX '+JSON.stringify(result));
assert(result.frames.filter(x=>x.framing==='wide').every(x=>!x.clips),'shared wider viewpoint still clips at least one native animation pose');
}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
