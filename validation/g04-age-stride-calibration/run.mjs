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
await call('Page.navigate',{url:base+'/age-stride-calibration.html'});
const rows=await until('window.__ageReview',1000);
assert.equal(rows.length,144);
for(const row of rows){
 assert(row.maxTranslation===0 && row.sole.l.padN>0 && row.sole.r.padN>0);
 if(row.image)await fs.writeFile('results/stride-'+row.age+'-'+row.sex+'-'+row.k+'.png',Buffer.from(row.image.split(',')[1],'base64'));
 delete row.image;
}
const results=[];
const med=v=>{const a=v.slice().sort((x,y)=>x-y);return (a[Math.floor((a.length-1)/2)]+a[Math.ceil((a.length-1)/2)])/2};
for(const age of ['young','child','old'])for(const sex of ['female','male']){
 const group=rows.filter(r=>r.age===age&&r.sex===sex);
 const steps=[];
 for(let n=0;n<group.length;n++){
   const a=group[n],b=group[(n+1)%group.length];
   const below=r=>Math.abs(r.sole.l.min-r.sole.r.min)>.018?(r.sole.l.min<r.sole.r.min?'l':'r'):null;
   const l=below(a);if(l&&l===below(b)){
      const [x,z]=a.sole[l].pad,[u,v]=b.sole[l].pad;
      steps.push({n,support:l,dx:u-x,dz:v-z});
   }
 }
 assert(steps.length>8,age+' '+sex+' not enough loaded stance samples');
 const dx=med(steps.map(s=>s.dx)),dz=med(steps.map(s=>s.dz));
 const before=steps.map(s=>Math.hypot(s.dx,s.dz)),after=steps.map(s=>Math.hypot(s.dx-dx,s.dz-dz));
 results.push({age,sex,n:steps.length,feet:[steps.filter(s=>s.support==='l').length,steps.filter(s=>s.support==='r').length],
   wholeCyclePlanarDisplacement:[-24*dx,-24*dz],medianBefore:med(before),medianAfter:med(after),medianForward:dz,steps});
}
await fs.writeFile('results/stride-calibration.json',JSON.stringify({measureOnly:true,rows,results},null,2));
console.log('G04_AGE_HORIZONTAL_STANCE '+JSON.stringify(results.map(({steps,...r})=>r)));
assert.equal(errors.length,0,JSON.stringify(errors));
assert.deepEqual(failedResponses.filter(r=>!r.url.endsWith('/favicon.ico')),[]);
}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
