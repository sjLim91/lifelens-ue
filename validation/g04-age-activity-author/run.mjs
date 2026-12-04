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
await call('Page.navigate',{url:base+'/age-activity-author.html'});
const rows=await until('window.__ageReview',2000);
assert.equal(rows.length,12);
const complete=[];
for(const r of rows){
 const png=Buffer.from(r.image.split(',')[1],'base64');delete r.image;
 const file='activity-'+r.age+'-'+r.sex+'-'+(r.woven?'woven':'base')+'.png';
 r.file=file;r.sha256=createHash('sha256').update(png).digest('hex');r.bytes=png.length;
 await fs.writeFile('results/'+file,png);
 complete.push({...r,empty:r.cells.filter(c=>c.n===0).length,clipped:r.cells.filter(c=>c.bounds[0]===0||c.bounds[1]===0||c.bounds[2]===95||c.bounds[3]===111).length});
}
await fs.writeFile('results/age-activity-manifest.json',JSON.stringify({artOnly:true,animation:'existing UAL rotations',notReadyForRuntime:true,complete},null,2));
for (const r of complete) {
 for(const x of r.motions){
  assert.equal(x.tracks,65);
  assert(x.frames.every(f=>Math.abs(Math.min(...f.feet))<1e-6&&Number.isFinite(f.minBody)));
  const drift=Math.max(...x.frames.map(f=>Math.hypot(...f.wrist.map((v,k)=>v-x.frames[0].wrist[k]))));
  assert(drift>.05,'static source pose '+x.source+' '+r.age+' '+r.sex);
 }
}
console.log('G04_AUTHORED_AGE_ACTIVITY '+JSON.stringify(complete.map(({cells,motions,...r})=>({...r,clips:motions.map(x=>[x.source,x.tracks,x.frames.length])}))));
assert(complete.every(r=>r.cells.length===144&&r.empty===0&&r.clipped===0));
assert.equal(errors.length,0,JSON.stringify(errors));
assert.deepEqual(failedResponses.filter(r=>!r.url.endsWith('/favicon.ico')),[]);
}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
