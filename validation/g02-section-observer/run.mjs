import a from 'node:assert/strict';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
const profile=await fs.mkdtemp('/tmp/ll-resident-id-');
const chrome=spawn(process.env.CHROME_BIN,['--headless=new','--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const cap=setTimeout(()=>{chrome.kill();process.exit(1);},90000);
let ws;
try{
 let page;
 for(let i=0;i<330&&!page;i++){
  try{const p=+(await fs.readFile(profile+'/DevToolsActivePort','utf8')).split('\n')[0];page=(await fetch('http://127.0.0.1:'+p+'/json/list').then(r=>r.json())).find(x=>x.type==='page');}catch{}
  if(!page)await delay(100);
 }
 a(page);ws=new WebSocket(page.webSocketDebuggerUrl);await once(ws,'open');
 let id=0;const pending=new Map(),errors=[],requests=[];
 const call=(method,params={})=>new Promise((res,rej)=>{pending.set(++id,[res,rej]);ws.send(JSON.stringify({id,method,params}));});
 ws.onmessage=e=>{
   const t=JSON.parse(e.data);if(t.id){const p=pending.get(t.id);pending.delete(t.id);if(p)(t.error?p[1]:p[0])(t.error??t.result);}
   else if(t.method==='Runtime.exceptionThrown')errors.push(t.params.exceptionDetails.text);
   else if(t.method==='Network.responseReceived'&&t.params.response.status>=400)requests.push(t.params.response.url);
 };
 await call('Page.enable');await call('Runtime.enable');await call('Network.enable');
 await call('Emulation.setDeviceMetricsOverride',{width:412,height:915,deviceScaleFactor:2,mobile:true});
 await call('Page.navigate',{url:'http://127.0.0.1:8924/section-qa.html'});
 let ready=false;
 for(let i=0;i<120&&!ready;i++){const d=await call('Runtime.evaluate',{expression:"!!window.__skyQA",returnByValue:true});ready=d.result.value;if(!ready)await delay(100);}
 a(ready,'application fixture ready '+JSON.stringify({errors,requests}));
 const result=await call('Runtime.evaluate',{expression:'__skyQA()',awaitPromise:true,returnByValue:true});
 a(!result.exceptionDetails,JSON.stringify(result.exceptionDetails));
 const data=result.result.value;
 a.equal(data.length,4);
 a.deepEqual(errors,[]);a.deepEqual(requests.filter(u=>!u.endsWith('/favicon.ico')),[]);
 for(const r of data){
  await fs.writeFile('results/'+r.name+'-'+r.mode+'.png',Buffer.from(r.png,'base64'));
  delete r.png;
 }
 await fs.writeFile('results/section-browser.json',JSON.stringify(data,null,2)+'\n');
 console.log('G02_TERRAIN_SECTION '+JSON.stringify(data.map(({name,mode,view,triangles})=>({name,mode,view,triangles}))));
 a(data.filter(x=>x.mode==='section').every(x=>x.view.samples===81&&x.view.range>.015&&x.view.joinErrors.every(e=>e<=1e-6)),'real terrain section unstable');
 for(const name of ['ridge','valley'])a.notEqual(data.find(x=>x.name===name&&x.mode==='overview').view.art,data.find(x=>x.name===name&&x.mode==='section').view.art,'section clip ineffective');
}finally{clearTimeout(cap);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true,maxRetries:6,retryDelay:100}).catch(()=>{});}
